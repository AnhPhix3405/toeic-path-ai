import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Repository } from 'typeorm';
import { ExamAttemptSummaryResponseDto } from '../../exam-attempts/dto/response/exam-attempt-summary-response.dto';
import { ExamAttempt } from '../../exam-attempts/entities/exam-attempt.entity';
import { ExamAttemptStatus } from '../../exam-attempts/enums/exam-attempt-status.enum';
import { PartPracticeMode } from '../../exam-attempts/enums/part-practice-mode.enum';
import { ExamAttemptsService } from '../../exam-attempts/services/exam-attempts.service';
import { ExamSection } from '../../exams/entities/exam-section.entity';
import { Exam } from '../../exams/entities/exam.entity';
import { ExamStatus } from '../../exams/enums/exam-status.enum';
import { ExamType } from '../../exams/enums/exam-type.enum';
import { PlacementTestsService } from './placement-tests.service';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const EXAM_1_ID = '33333333-3333-4333-8333-333333333331';
const EXAM_2_ID = '33333333-3333-4333-8333-333333333332';
const EXAM_3_ID = '33333333-3333-4333-8333-333333333333';
const ATTEMPT_1_ID = '55555555-5555-4555-8555-555555555551';

function createChainableQb(overrides: Record<string, jest.Mock> = {}) {
  const qb: Record<string, jest.Mock> = {
    innerJoin: jest.fn().mockReturnThis(),
    innerJoinAndSelect: jest.fn().mockReturnThis(),
    leftJoin: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    groupBy: jest.fn().mockReturnThis(),
    addGroupBy: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(null),
    getMany: jest.fn().mockResolvedValue([]),
    getRawMany: jest.fn().mockResolvedValue([]),
    ...overrides,
  };
  return qb;
}

describe('PlacementTestsService (UC08)', () => {
  let service: PlacementTestsService;
  let mockExamRepo: { findOne: jest.Mock; createQueryBuilder: jest.Mock };
  let mockExamSectionRepo: { createQueryBuilder: jest.Mock };
  let mockExamAttemptRepo: { findOne: jest.Mock; createQueryBuilder: jest.Mock };
  let mockExamAttemptsService: { startAttempt: jest.Mock };

  beforeEach(() => {
    mockExamRepo = {
      findOne: jest.fn(),
      createQueryBuilder: jest.fn(),
    };
    mockExamSectionRepo = {
      createQueryBuilder: jest.fn(),
    };
    mockExamAttemptRepo = {
      findOne: jest.fn(),
      createQueryBuilder: jest.fn(),
    };
    mockExamAttemptsService = {
      startAttempt: jest.fn(),
    };

    service = new PlacementTestsService(
      mockExamRepo as unknown as Repository<Exam>,
      mockExamSectionRepo as unknown as Repository<ExamSection>,
      mockExamAttemptRepo as unknown as Repository<ExamAttempt>,
      mockExamAttemptsService as unknown as ExamAttemptsService,
    );
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('getStatus returns uncompleted state for new student and populates availableExams via batch partsSummary & usedAttempts (0 N+1)', async () => {
    const latestQb = createChainableQb({ getOne: jest.fn().mockResolvedValue(null) });
    const usedQb = createChainableQb({
      getRawMany: jest.fn().mockResolvedValue([{ examId: EXAM_1_ID, usedCount: '1' }]),
    });
    mockExamAttemptRepo.createQueryBuilder
      .mockReturnValueOnce(latestQb)
      .mockReturnValueOnce(usedQb);
    mockExamAttemptRepo.findOne.mockResolvedValueOnce(null);

    const openExams: Partial<Exam>[] = [
      {
        id: EXAM_1_ID,
        slug: 'placement-test-1',
        title: 'Placement Test 1',
        description: 'Diagnostic test',
        durationMinutes: 45,
        maxAttempts: 2,
      },
      {
        id: EXAM_2_ID,
        slug: 'placement-test-2',
        title: 'Placement Test 2',
        description: null,
        durationMinutes: 60,
        maxAttempts: null,
      },
    ];
    mockExamRepo.createQueryBuilder.mockReturnValueOnce(
      createChainableQb({ getMany: jest.fn().mockResolvedValue(openExams) }),
    );

    const partsQb = createChainableQb({
      getRawMany: jest.fn().mockResolvedValue([
        { examId: EXAM_1_ID, partNumber: '1', partName: 'Part 1', questionCount: '6' },
        { examId: EXAM_1_ID, partNumber: '5', partName: 'Part 5', questionCount: '20' },
        { examId: EXAM_2_ID, partNumber: '2', partName: 'Part 2', questionCount: '15' },
      ]),
    });
    mockExamSectionRepo.createQueryBuilder.mockReturnValueOnce(partsQb);

    const status = await service.getStatus(USER_ID);

    expect(mockExamSectionRepo.createQueryBuilder).toHaveBeenCalledTimes(1);
    expect(status.hasCompletedPlacement).toBe(false);
    expect(status.latestPlacementResult).toBeNull();
    expect(status.inProgressAttempt).toBeNull();
    expect(status.availableExams).toEqual([
      {
        id: EXAM_1_ID,
        slug: 'placement-test-1',
        title: 'Placement Test 1',
        description: 'Diagnostic test',
        durationMinutes: 45,
        totalQuestions: 26,
        maxAttempts: 2,
        remainingAttempts: 1,
        partsSummary: [
          { partNumber: 1, partName: 'Part 1', questionCount: 6 },
          { partNumber: 5, partName: 'Part 5', questionCount: 20 },
        ],
      },
      {
        id: EXAM_2_ID,
        slug: 'placement-test-2',
        title: 'Placement Test 2',
        description: null,
        durationMinutes: 60,
        totalQuestions: 15,
        maxAttempts: null,
        remainingAttempts: null,
        partsSummary: [{ partNumber: 2, partName: 'Part 2', questionCount: 15 }],
      },
    ]);
  });

  it('getStatus preserves hasCompletedPlacement=true and latestPlacementResult (with nullable ETS scores) when exam is soft-deleted (BR08.4)', async () => {
    const submittedAt = new Date('2026-12-01T10:00:00.000Z');
    const latestQb = createChainableQb({
      getOne: jest.fn().mockResolvedValue({
        id: ATTEMPT_1_ID,
        attemptCode: 'att_place01',
        totalScore: null,
        listeningScore: null,
        readingScore: null,
        accuracyPercentage: 72.5,
        submittedAt,
        exam: { id: EXAM_1_ID, type: ExamType.PLACEMENT_TEST, isDeleted: true },
      }),
    });
    mockExamAttemptRepo.createQueryBuilder.mockReturnValueOnce(latestQb);
    mockExamAttemptRepo.findOne.mockResolvedValueOnce(null);
    mockExamRepo.createQueryBuilder.mockReturnValueOnce(
      createChainableQb({ getMany: jest.fn().mockResolvedValue([]) }),
    );

    const status = await service.getStatus(USER_ID);

    // Ensure history query did NOT filter exam.isDeleted
    const andWhereCalls = latestQb.andWhere.mock.calls.map((c) => String(c[0]));
    expect(
      andWhereCalls.some((sql) => sql.includes('isDeleted') || sql.includes('is_deleted')),
    ).toBe(false);

    expect(status.hasCompletedPlacement).toBe(true);
    expect(status.latestPlacementResult).toEqual({
      attemptId: ATTEMPT_1_ID,
      attemptCode: 'att_place01',
      totalScore: null,
      listeningScore: null,
      readingScore: null,
      accuracyPercentage: 72.5,
      submittedAt,
    });
  });

  it('getStatus computes inProgressAttempt remainingSeconds >= 0 and isExpired using 30s grace period', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-09T10:00:40.000Z'));

    // Expired by 40s (> 30s grace) -> remainingSeconds = 0, isExpired = true
    mockExamAttemptRepo.createQueryBuilder.mockReturnValueOnce(
      createChainableQb({ getOne: jest.fn().mockResolvedValue(null) }),
    );
    mockExamAttemptRepo.findOne.mockResolvedValueOnce({
      id: ATTEMPT_1_ID,
      attemptCode: 'att_exp',
      examId: EXAM_1_ID,
      expiresAt: new Date('2026-12-09T10:00:00.000Z'),
      exam: { title: 'Placement 1', type: ExamType.PLACEMENT_TEST },
    });
    mockExamRepo.createQueryBuilder.mockReturnValueOnce(
      createChainableQb({ getMany: jest.fn().mockResolvedValue([]) }),
    );

    const statusExpired = await service.getStatus(USER_ID);
    expect(statusExpired.inProgressAttempt).toEqual({
      attemptId: ATTEMPT_1_ID,
      attemptCode: 'att_exp',
      examId: EXAM_1_ID,
      examTitle: 'Placement 1',
      examType: ExamType.PLACEMENT_TEST,
      remainingSeconds: 0,
      isExpired: true,
    });

    // Within grace period (expired 20s ago <= 30s grace) -> remainingSeconds = 0, isExpired = false
    jest.useFakeTimers().setSystemTime(new Date('2026-12-09T10:00:20.000Z'));
    mockExamAttemptRepo.createQueryBuilder.mockReturnValueOnce(
      createChainableQb({ getOne: jest.fn().mockResolvedValue(null) }),
    );
    mockExamAttemptRepo.findOne.mockResolvedValueOnce({
      id: ATTEMPT_1_ID,
      attemptCode: 'att_grace',
      examId: EXAM_1_ID,
      expiresAt: new Date('2026-12-09T10:00:00.000Z'),
      exam: { title: 'Placement 1', type: ExamType.PLACEMENT_TEST },
    });
    mockExamRepo.createQueryBuilder.mockReturnValueOnce(
      createChainableQb({ getMany: jest.fn().mockResolvedValue([]) }),
    );

    const statusGrace = await service.getStatus(USER_ID);
    expect(statusGrace.inProgressAttempt?.remainingSeconds).toBe(0);
    expect(statusGrace.inProgressAttempt?.isExpired).toBe(false);
  });

  it('startPlacementTest with explicit examId validates existence/type and delegates with mode=FULL_EXAM & ipAddress', async () => {
    // Missing exam -> 404 ERR_EXAM_NOT_AVAILABLE
    mockExamRepo.findOne.mockResolvedValueOnce(null);
    await expect(
      service.startPlacementTest(USER_ID, { examId: EXAM_1_ID }, '1.2.3.4'),
    ).rejects.toThrow(NotFoundException);

    // Non-placement exam -> 400 ERR_NOT_A_PLACEMENT_TEST
    mockExamRepo.findOne.mockResolvedValueOnce({
      id: EXAM_1_ID,
      type: ExamType.FULL_TEST,
      status: ExamStatus.PUBLISHED,
      isDeleted: false,
    });
    await expect(
      service.startPlacementTest(USER_ID, { examId: EXAM_1_ID }, '1.2.3.4'),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ errorCode: 'ERR_NOT_A_PLACEMENT_TEST' }),
    });
    await expect(
      (async () => {
        mockExamRepo.findOne.mockResolvedValueOnce({
          id: EXAM_1_ID,
          type: ExamType.MINI_TEST,
          status: ExamStatus.PUBLISHED,
          isDeleted: false,
        });
        return service.startPlacementTest(USER_ID, { examId: EXAM_1_ID });
      })(),
    ).rejects.toThrow(BadRequestException);

    // Valid placement exam -> delegates with mode = FULL_EXAM
    const summaryDto = {
      attemptId: ATTEMPT_1_ID,
      isResumed: false,
    } as ExamAttemptSummaryResponseDto;
    mockExamRepo.findOne.mockResolvedValueOnce({
      id: EXAM_1_ID,
      type: ExamType.PLACEMENT_TEST,
      status: ExamStatus.PUBLISHED,
      isDeleted: false,
    });
    mockExamAttemptsService.startAttempt.mockResolvedValueOnce(summaryDto);

    const res = await service.startPlacementTest(USER_ID, { examId: EXAM_1_ID }, '1.2.3.4');
    expect(res).toBe(summaryDto);
    expect(mockExamAttemptsService.startAttempt).toHaveBeenCalledWith(
      USER_ID,
      { examId: EXAM_1_ID, mode: PartPracticeMode.FULL_EXAM },
      '1.2.3.4',
    );
  });

  it('startPlacementTest Auto-Select Step 1 resumes non-expired in_progress placement attempt and skips when expired past 30s grace', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-09T10:00:00.000Z'));

    // Non-expired placement attempt -> resumes EXAM_1_ID immediately without querying open exams
    mockExamAttemptRepo.findOne.mockResolvedValueOnce({
      id: ATTEMPT_1_ID,
      examId: EXAM_1_ID,
      status: ExamAttemptStatus.IN_PROGRESS,
      expiresAt: new Date('2026-12-09T10:30:00.000Z'),
      exam: { id: EXAM_1_ID, type: ExamType.PLACEMENT_TEST },
    });
    const resumedDto = {
      attemptId: ATTEMPT_1_ID,
      isResumed: true,
    } as ExamAttemptSummaryResponseDto;
    mockExamAttemptsService.startAttempt.mockResolvedValueOnce(resumedDto);

    const res = await service.startPlacementTest(USER_ID, {}, '10.0.0.1');
    expect(res).toBe(resumedDto);
    expect(mockExamRepo.createQueryBuilder).not.toHaveBeenCalled();
    expect(mockExamAttemptsService.startAttempt).toHaveBeenCalledWith(
      USER_ID,
      { examId: EXAM_1_ID, mode: PartPracticeMode.FULL_EXAM },
      '10.0.0.1',
    );

    // Expired past 30s grace -> skips Step 1, proceeds to Step 2 (no open exams -> 404)
    mockExamAttemptRepo.findOne.mockResolvedValueOnce({
      id: ATTEMPT_1_ID,
      examId: EXAM_1_ID,
      status: ExamAttemptStatus.IN_PROGRESS,
      expiresAt: new Date('2026-12-09T09:59:00.000Z'), // 60s ago > 30s grace
      exam: { id: EXAM_1_ID, type: ExamType.PLACEMENT_TEST },
    });
    mockExamRepo.createQueryBuilder.mockReturnValueOnce(
      createChainableQb({ getMany: jest.fn().mockResolvedValue([]) }),
    );

    await expect(service.startPlacementTest(USER_ID, {})).rejects.toMatchObject({
      response: expect.objectContaining({ errorCode: 'ERR_NO_PLACEMENT_TEST_AVAILABLE' }),
    });
  });

  it('startPlacementTest Auto-Select Step 2 & 3 throws 404 when no open exam and 403 ERR_MAX_ATTEMPTS_EXCEEDED when all exhausted', async () => {
    // Step 2 empty -> 404 ERR_NO_PLACEMENT_TEST_AVAILABLE
    mockExamAttemptRepo.findOne.mockResolvedValueOnce(null);
    mockExamRepo.createQueryBuilder.mockReturnValueOnce(
      createChainableQb({ getMany: jest.fn().mockResolvedValue([]) }),
    );
    await expect(service.startPlacementTest(USER_ID, {})).rejects.toThrow(NotFoundException);

    // Step 3 all exhausted (counting abandoned) -> 403 ERR_MAX_ATTEMPTS_EXCEEDED
    mockExamAttemptRepo.findOne.mockResolvedValueOnce(null);
    mockExamRepo.createQueryBuilder.mockReturnValueOnce(
      createChainableQb({
        getMany: jest
          .fn()
          .mockResolvedValue([
            { id: EXAM_1_ID, maxAttempts: 1, publishedAt: new Date(), createdAt: new Date() },
          ]),
      }),
    );
    mockExamAttemptRepo.createQueryBuilder.mockReturnValueOnce(
      createChainableQb({
        getRawMany: jest.fn().mockResolvedValue([{ examId: EXAM_1_ID, usedCount: '1' }]),
      }),
    );

    await expect(service.startPlacementTest(USER_ID, {})).rejects.toThrow(ForbiddenException);
    mockExamAttemptRepo.findOne.mockResolvedValueOnce(null);
    mockExamRepo.createQueryBuilder.mockReturnValueOnce(
      createChainableQb({
        getMany: jest
          .fn()
          .mockResolvedValue([
            { id: EXAM_1_ID, maxAttempts: 1, publishedAt: new Date(), createdAt: new Date() },
          ]),
      }),
    );
    mockExamAttemptRepo.createQueryBuilder.mockReturnValueOnce(
      createChainableQb({
        getRawMany: jest.fn().mockResolvedValue([{ examId: EXAM_1_ID, usedCount: '1' }]),
      }),
    );
    await expect(service.startPlacementTest(USER_ID, {})).rejects.toMatchObject({
      response: expect.objectContaining({ errorCode: 'ERR_MAX_ATTEMPTS_EXCEEDED' }),
    });
  });

  it('startPlacementTest Auto-Select Step 4 prefers usedAttempts===0 then publishedAt DESC, and propagates 409 ERR_ANOTHER_EXAM_IN_PROGRESS', async () => {
    mockExamAttemptRepo.findOne.mockResolvedValueOnce(null);
    mockExamRepo.createQueryBuilder.mockReturnValueOnce(
      createChainableQb({
        getMany: jest.fn().mockResolvedValue([
          {
            id: EXAM_1_ID, // newest, but already attempted once (maxAttempts=3)
            maxAttempts: 3,
            publishedAt: new Date('2026-12-08T00:00:00.000Z'),
            createdAt: new Date('2026-12-08T00:00:00.000Z'),
          },
          {
            id: EXAM_2_ID, // older, unattempted (usedAttempts=0) -> second among unattempted
            maxAttempts: 2,
            publishedAt: new Date('2026-12-01T00:00:00.000Z'),
            createdAt: new Date('2026-12-01T00:00:00.000Z'),
          },
          {
            id: EXAM_3_ID, // unattempted (usedAttempts=0) & newer publishedAt -> MUST WIN
            maxAttempts: null,
            publishedAt: new Date('2026-12-05T00:00:00.000Z'),
            createdAt: new Date('2026-12-05T00:00:00.000Z'),
          },
        ]),
      }),
    );
    mockExamAttemptRepo.createQueryBuilder.mockReturnValueOnce(
      createChainableQb({
        getRawMany: jest.fn().mockResolvedValue([{ examId: EXAM_1_ID, usedCount: '1' }]),
      }),
    );
    mockExamAttemptsService.startAttempt.mockRejectedValueOnce(
      new ConflictException({
        errorCode: 'ERR_ANOTHER_EXAM_IN_PROGRESS',
        message: 'Bạn đang có một bài thi dở dang ở đề thi khác',
      }),
    );

    await expect(service.startPlacementTest(USER_ID, {}, '2.2.2.2')).rejects.toMatchObject({
      response: expect.objectContaining({ errorCode: 'ERR_ANOTHER_EXAM_IN_PROGRESS' }),
    });
    expect(mockExamAttemptsService.startAttempt).toHaveBeenCalledWith(
      USER_ID,
      { examId: EXAM_3_ID, mode: PartPracticeMode.FULL_EXAM },
      '2.2.2.2',
    );
  });
});
