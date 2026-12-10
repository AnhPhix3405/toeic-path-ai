import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AdaptivePracticeMode } from '../../adaptive-practice/enums/adaptive-practice-mode.enum';
import { AdaptivePracticeService } from '../../adaptive-practice/services/adaptive-practice.service';
import { ExamAttemptAnswer } from '../../exam-attempts/entities/exam-attempt-answer.entity';
import { ExamAttemptSnapshot } from '../../exam-attempts/entities/exam-attempt-snapshot.entity';
import { ReviewSchedule } from '../entities/review-schedule.entity';
import { ReviewScheduleStatus } from '../enums/review-schedule-status.enum';
import { ReviewSourceType } from '../enums/review-source-type.enum';
import { ReviewScheduleEventHandler } from '../handlers/review-schedule-event.handler';
import { ReviewScheduleService } from './review-schedule.service';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const Q1_ID = '22222222-2222-4222-8222-222222222221';
const Q2_ID = '22222222-2222-4222-8222-222222222222';
const SCHEDULE_ID = '33333333-3333-4333-8333-333333333331';

describe('ReviewScheduleService & ReviewScheduleEventHandler (UC36)', () => {
  let mockUpsertQb: {
    insert: jest.Mock;
    into: jest.Mock;
    values: jest.Mock;
    orUpdate: jest.Mock;
    execute: jest.Mock;
  };
  let mockLockQb: {
    setLock: jest.Mock;
    where: jest.Mock;
    andWhere: jest.Mock;
    orderBy: jest.Mock;
    getMany: jest.Mock;
  };
  let mockManager: {
    createQueryBuilder: jest.Mock;
    getRepository: jest.Mock;
  };
  let mockDataSource: { transaction: jest.Mock };
  let mockReviewRepo: {
    createQueryBuilder: jest.Mock;
    findOne: jest.Mock;
    save: jest.Mock;
  };
  let mockAdaptivePracticeService: { startSession: jest.Mock };
  let service: ReviewScheduleService;

  beforeEach(() => {
    mockUpsertQb = {
      insert: jest.fn().mockReturnThis(),
      into: jest.fn().mockReturnThis(),
      values: jest.fn().mockReturnThis(),
      orUpdate: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({}),
    };
    mockLockQb = {
      setLock: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    };
    mockManager = {
      createQueryBuilder: jest.fn().mockReturnValue(mockUpsertQb),
      getRepository: jest.fn().mockReturnValue({
        createQueryBuilder: jest.fn().mockReturnValue(mockLockQb),
      }),
    };
    mockDataSource = {
      transaction: jest.fn((cb: (m: EntityManager) => Promise<unknown>) =>
        cb(mockManager as unknown as EntityManager),
      ),
    };
    mockReviewRepo = {
      createQueryBuilder: jest.fn(),
      findOne: jest.fn(),
      save: jest.fn((entity: ReviewSchedule) => Promise.resolve(entity)),
    };
    mockAdaptivePracticeService = {
      startSession: jest.fn(),
    };

    service = new ReviewScheduleService(
      mockDataSource as unknown as DataSource,
      mockReviewRepo as unknown as Repository<ReviewSchedule>,
      mockAdaptivePracticeService as unknown as AdaptivePracticeService,
    );
  });

  it('recordQuestionOutcomes locks sorted rows FOR UPDATE, upserts with orUpdate, and skips idempotent duplicate occurredAt', async () => {
    const occurredAt = new Date('2026-04-10T10:00:00.000Z');
    mockLockQb.getMany.mockResolvedValueOnce([
      {
        id: 'dup-1',
        userId: USER_ID,
        questionId: Q1_ID,
        partNumber: 5,
        boxLevel: 1,
        status: ReviewScheduleStatus.ACTIVE,
        dueDate: '2026-04-11',
        lapseCount: 1,
        reviewCount: 0,
        lastReviewedAt: new Date(occurredAt.getTime()),
      } as ReviewSchedule,
    ]);

    const updatedCount = await service.recordQuestionOutcomes(
      USER_ID,
      ReviewSourceType.ADAPTIVE_PRACTICE,
      [
        { questionId: Q2_ID, partNumber: 6, outcome: 'wrong' },
        { questionId: Q1_ID, partNumber: 5, outcome: 'wrong' },
      ],
      occurredAt,
    );

    expect(updatedCount).toBe(1);
    expect(mockLockQb.setLock).toHaveBeenCalledWith('pessimistic_write');
    expect(mockUpsertQb.orUpdate).toHaveBeenCalledWith(
      [
        'part_number',
        'box_level',
        'status',
        'due_date',
        'lapse_count',
        'review_count',
        'last_source_type',
        'last_reviewed_at',
        'updated_at',
      ],
      ['user_id', 'question_id'],
    );
    const insertedValues = mockUpsertQb.values.mock.calls[0][0] as Array<{ questionId: string }>;
    expect(insertedValues).toHaveLength(1);
    expect(insertedValues[0].questionId).toBe(Q2_ID);
  });

  it('startReviewSession throws 404 ERR_NO_DUE_REVIEWS when 0 published due items exist, and delegates to UC32 otherwise', async () => {
    const countQb = {
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getCount: jest.fn(),
    };
    mockReviewRepo.createQueryBuilder.mockReturnValue(countQb);

    countQb.getCount.mockResolvedValueOnce(0);
    await expect(service.startReviewSession(USER_ID, { targetQuestionCount: 10 })).rejects.toThrow(
      NotFoundException,
    );

    countQb.getCount.mockResolvedValueOnce(3);
    mockAdaptivePracticeService.startSession.mockResolvedValueOnce({
      session: { id: 'sess-1' },
      isResumed: false,
    });

    const result = await service.startReviewSession(USER_ID, {
      targetQuestionCount: 10,
      resumeIfActive: true,
    });

    expect(result.isResumed).toBe(false);
    expect(mockAdaptivePracticeService.startSession).toHaveBeenCalledWith(USER_ID, {
      mode: AdaptivePracticeMode.REVIEW_DUE,
      targetQuestionCount: 10,
      strictReviewOnly: true,
      resumeIfActive: true,
    });
  });

  it('updateStatus toggles active <-> suspended, blocks mastered items (400), and throws 404 when not found', async () => {
    mockReviewRepo.findOne.mockResolvedValueOnce(null);
    await expect(
      service.updateStatus(USER_ID, SCHEDULE_ID, { status: ReviewScheduleStatus.SUSPENDED }),
    ).rejects.toThrow(NotFoundException);

    mockReviewRepo.findOne.mockResolvedValueOnce({
      id: SCHEDULE_ID,
      userId: USER_ID,
      status: ReviewScheduleStatus.MASTERED,
    });
    await expect(
      service.updateStatus(USER_ID, SCHEDULE_ID, { status: ReviewScheduleStatus.SUSPENDED }),
    ).rejects.toThrow(BadRequestException);

    mockReviewRepo.findOne.mockResolvedValueOnce({
      id: SCHEDULE_ID,
      userId: USER_ID,
      questionId: Q1_ID,
      partNumber: 5,
      boxLevel: 2,
      status: ReviewScheduleStatus.SUSPENDED,
      dueDate: null,
      lapseCount: 1,
      reviewCount: 1,
      lastSourceType: ReviewSourceType.EXAM_ATTEMPT,
      lastReviewedAt: null,
      question: { questionCode: 'Q-001', difficulty: null },
    });

    const updated = await service.updateStatus(USER_ID, SCHEDULE_ID, {
      status: ReviewScheduleStatus.ACTIVE,
    });
    expect(updated.status).toBe(ReviewScheduleStatus.ACTIVE);
    expect(updated.dueDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('ReviewScheduleEventHandler.handleExamSubmitted includes skipped questions from snapshot LEFT JOIN answers', async () => {
    const mockSnapshotRepo = {
      findOne: jest.fn().mockResolvedValue({
        attemptId: 'att-1',
        shuffledQuestions: [
          { id: Q1_ID, partNumber: 5 },
          { id: Q2_ID, partNumber: 5 },
        ],
      }),
    };
    const mockAnswerRepo = {
      find: jest.fn().mockResolvedValue([
        { questionId: Q1_ID, selectedOptionId: 'opt-1', isCorrect: true },
        // Q2_ID has no row -> skipped!
      ]),
    };
    const recordSpy = jest.spyOn(service, 'recordQuestionOutcomes').mockResolvedValue(1);
    const handler = new ReviewScheduleEventHandler(
      service,
      mockSnapshotRepo as unknown as Repository<ExamAttemptSnapshot>,
      mockAnswerRepo as unknown as Repository<ExamAttemptAnswer>,
    );

    const submittedAt = new Date('2026-04-10T10:00:00.000Z');
    await handler.handleExamSubmitted({ attemptId: 'att-1', userId: USER_ID, submittedAt });

    expect(recordSpy).toHaveBeenCalledWith(
      USER_ID,
      ReviewSourceType.EXAM_ATTEMPT,
      [
        { questionId: Q1_ID, partNumber: 5, outcome: 'correct' },
        { questionId: Q2_ID, partNumber: 5, outcome: 'skipped' },
      ],
      submittedAt,
    );
  });
});
