import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { LearningActivityBusService } from '../../learning-activity/services/learning-activity-bus.service';
import { QuestionGroup } from '../../question-groups/entities/question-group.entity';
import { MediaResource } from '../../questions/entities/media-resource.entity';
import { Question } from '../../questions/entities/question.entity';
import { AdaptivePracticeItem } from '../entities/adaptive-practice-item.entity';
import { AdaptivePracticeSession } from '../entities/adaptive-practice-session.entity';
import { AdaptivePracticeMode } from '../enums/adaptive-practice-mode.enum';
import { AdaptivePracticeStatus } from '../enums/adaptive-practice-status.enum';
import { AdaptiveSelectionReason } from '../enums/adaptive-selection-reason.enum';
import { PostProcessingStatus } from '../enums/post-processing-status.enum';
import { AdaptivePracticeService } from './adaptive-practice.service';
import { AdaptiveQuestionSelectorService } from './adaptive-question-selector.service';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const SESSION_ID = '22222222-2222-4222-8222-222222222222';
const ITEM_ID = '33333333-3333-4333-8333-333333333333';
const QUESTION_ID = '44444444-4444-4444-8444-444444444444';
const OPT_A = '55555555-5555-4555-8555-555555555551';
const OPT_B = '55555555-5555-4555-8555-555555555552';

describe('AdaptivePracticeService (UC32)', () => {
  let mockManager: {
    findOne: jest.Mock;
    find: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    query: jest.Mock;
    update: jest.Mock;
  };
  let mockDataSource: { transaction: jest.Mock };
  let mockSessionRepo: { findOne: jest.Mock; update: jest.Mock; createQueryBuilder: jest.Mock };
  let mockItemRepo: { find: jest.Mock; findOne: jest.Mock };
  let mockQuestionRepo: { find: jest.Mock; findOne: jest.Mock };
  let mockGroupRepo: { find: jest.Mock; findOne: jest.Mock };
  let mockMediaRepo: { createQueryBuilder: jest.Mock };
  let mockSelector: { selectQuestions: jest.Mock };
  let mockBus: { dispatchPracticeCompleted: jest.Mock };
  let service: AdaptivePracticeService;

  beforeEach(() => {
    mockManager = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn((_e: unknown, data: Record<string, unknown>) => ({ ...data })),
      save: jest.fn((_e: unknown, data: unknown) => {
        if (Array.isArray(data)) {
          return Promise.resolve(
            data.map((d, idx) => ({ id: `item-${idx + 1}`, ...(d as Record<string, unknown>) })),
          );
        }
        return Promise.resolve({ id: SESSION_ID, ...(data as Record<string, unknown>) });
      }),
      query: jest.fn(),
      update: jest.fn(),
    };
    mockDataSource = {
      transaction: jest.fn((cb: (m: EntityManager) => Promise<unknown>) =>
        cb(mockManager as unknown as EntityManager),
      ),
    };
    mockSessionRepo = {
      findOne: jest.fn(),
      update: jest.fn(),
      createQueryBuilder: jest.fn(),
    };
    mockItemRepo = { find: jest.fn(), findOne: jest.fn() };
    mockQuestionRepo = { find: jest.fn().mockResolvedValue([]), findOne: jest.fn() };
    mockGroupRepo = { find: jest.fn().mockResolvedValue([]), findOne: jest.fn() };
    mockMediaRepo = {
      createQueryBuilder: jest.fn().mockReturnValue({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      }),
    };
    mockSelector = { selectQuestions: jest.fn() };
    mockBus = {
      dispatchPracticeCompleted: jest.fn().mockResolvedValue({
        allSucceeded: true,
        skipped: false,
        results: {},
        failedHandlers: [],
      }),
    };

    service = new AdaptivePracticeService(
      mockDataSource as unknown as DataSource,
      mockSessionRepo as unknown as Repository<AdaptivePracticeSession>,
      mockItemRepo as unknown as Repository<AdaptivePracticeItem>,
      mockQuestionRepo as unknown as Repository<Question>,
      mockGroupRepo as unknown as Repository<QuestionGroup>,
      mockMediaRepo as unknown as Repository<MediaResource>,
      mockSelector as unknown as AdaptiveQuestionSelectorService,
      mockBus as unknown as LearningActivityBusService,
    );
  });

  it('rejects invalid practice config (part_focus missing partNumbers / roadmap_item missing roadmapItemId)', async () => {
    await expect(
      service.startSession(USER_ID, {
        mode: AdaptivePracticeMode.PART_FOCUS,
        targetQuestionCount: 10,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.startSession(USER_ID, {
        mode: AdaptivePracticeMode.ROADMAP_ITEM,
        targetQuestionCount: 10,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws 409 ERR_ADAPTIVE_SESSION_IN_PROGRESS when active session exists and resumeIfActive is false', async () => {
    mockSessionRepo.findOne.mockResolvedValueOnce({
      id: SESSION_ID,
      userId: USER_ID,
      mode: AdaptivePracticeMode.DAILY_RECOMMENDED,
      status: AdaptivePracticeStatus.IN_PROGRESS,
      answeredCount: 2,
      totalQuestions: 10,
      startedAt: new Date(),
    });

    await expect(
      service.startSession(USER_ID, {
        mode: AdaptivePracticeMode.DAILY_RECOMMENDED,
        targetQuestionCount: 10,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('creates session with Zero Answer Leakage (omits correctOptionId, isCorrect, explanation, transcript on unanswered items) and single-batch media query', async () => {
    mockSessionRepo.findOne.mockResolvedValueOnce(null);
    mockSelector.selectQuestions.mockResolvedValueOnce([
      {
        questionId: QUESTION_ID,
        questionGroupId: null,
        partNumber: 1,
        orderIndex: 1,
        selectionReason: AdaptiveSelectionReason.WEAK_PART,
        correctOptionId: OPT_A,
        optionsSnapshot: [
          { id: OPT_A, label: 'A', content: null },
          { id: OPT_B, label: 'B', content: null },
        ],
      },
    ]);
    mockQuestionRepo.find.mockResolvedValueOnce([
      {
        id: QUESTION_ID,
        content: null,
        explanation: 'SECRET EXPLANATION',
      } as Question,
    ]);

    const result = await service.startSession(USER_ID, {
      mode: AdaptivePracticeMode.DAILY_RECOMMENDED,
      targetQuestionCount: 10,
    });

    expect(result.isResumed).toBe(false);
    expect(result.session.items).toHaveLength(1);
    const item = result.session.items[0];
    expect(item.content).toBeNull();
    expect(item.correctOptionId).toBeUndefined();
    expect(item.isCorrect).toBeUndefined();
    expect(item.explanation).toBeUndefined();
    expect(item.transcript).toBeUndefined();
    expect(mockMediaRepo.createQueryBuilder).toHaveBeenCalledTimes(1);
  });

  it('submitAnswer uses FOR UPDATE session lock + conditional UPDATE and throws 409 ERR_ITEM_ALREADY_ANSWERED on double submit', async () => {
    const activeSession = {
      id: SESSION_ID,
      userId: USER_ID,
      status: AdaptivePracticeStatus.IN_PROGRESS,
      totalQuestions: 5,
      answeredCount: 0,
      correctCount: 0,
      wrongCount: 0,
    } as AdaptivePracticeSession;
    const item = {
      id: ITEM_ID,
      sessionId: SESSION_ID,
      questionId: QUESTION_ID,
      questionGroupId: null,
      correctOptionId: OPT_A,
      optionsSnapshot: [
        { id: OPT_A, label: 'A', content: 'Yes' },
        { id: OPT_B, label: 'B', content: 'No' },
      ],
      selectedOptionId: null,
    } as AdaptivePracticeItem;

    // 1st call: succeeds
    mockManager.findOne.mockResolvedValueOnce(activeSession).mockResolvedValueOnce(item);
    mockManager.query.mockResolvedValueOnce([
      [
        {
          id: ITEM_ID,
          question_id: QUESTION_ID,
          selected_option_id: OPT_A,
          is_correct: true,
          correct_option_id: OPT_A,
        },
      ],
      1,
    ]);
    mockQuestionRepo.findOne.mockResolvedValueOnce({
      id: QUESTION_ID,
      explanation: 'Because A is right',
    });

    const feedback = await service.submitAnswer(USER_ID, SESSION_ID, ITEM_ID, {
      selectedOptionId: OPT_A,
      timeSpentSeconds: 15,
    });

    expect(feedback.isCorrect).toBe(true);
    expect(feedback.correctOptionId).toBe(OPT_A);
    expect(feedback.explanation).toBe('Because A is right');
    expect(feedback.sessionProgress).toEqual({
      answeredCount: 1,
      totalQuestions: 5,
      correctCount: 1,
      wrongCount: 0,
      accuracyPercentage: 100,
    });

    // 2nd call: conditional UPDATE updates 0 rows -> 409
    mockManager.findOne.mockResolvedValueOnce(activeSession).mockResolvedValueOnce(item);
    mockManager.query.mockResolvedValueOnce([[], 0]);

    await expect(
      service.submitAnswer(USER_ID, SESSION_ID, ITEM_ID, {
        selectedOptionId: OPT_A,
        timeSpentSeconds: 15,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('completeSession recomputes counts from items, commits before dispatch, and marks post_processing_status=failed without rolling back on handler failure', async () => {
    const activeSession = {
      id: SESSION_ID,
      userId: USER_ID,
      mode: AdaptivePracticeMode.DAILY_RECOMMENDED,
      status: AdaptivePracticeStatus.IN_PROGRESS,
      totalQuestions: 4,
      answeredCount: 2,
      correctCount: 1,
      wrongCount: 1,
      skippedCount: 0,
      roadmapItemId: null,
      startedAt: new Date(Date.now() - 60_000),
      postProcessingStatus: PostProcessingStatus.PENDING,
    } as AdaptivePracticeSession;

    mockManager.findOne.mockResolvedValueOnce(activeSession);
    mockManager.find.mockResolvedValueOnce([
      {
        id: 'i1',
        questionId: 'q1',
        partNumber: 5,
        selectedOptionId: OPT_A,
        isCorrect: true,
        timeSpentSeconds: 10,
      },
      {
        id: 'i2',
        questionId: 'q2',
        partNumber: 5,
        selectedOptionId: OPT_B,
        isCorrect: false,
        timeSpentSeconds: 15,
      },
      {
        id: 'i3',
        questionId: 'q3',
        partNumber: 5,
        selectedOptionId: null,
        isCorrect: null,
        timeSpentSeconds: 0,
      },
      {
        id: 'i4',
        questionId: 'q4',
        partNumber: 5,
        selectedOptionId: null,
        isCorrect: null,
        timeSpentSeconds: 0,
      },
    ] as AdaptivePracticeItem[]);

    mockBus.dispatchPracticeCompleted.mockResolvedValueOnce({
      allSucceeded: false,
      skipped: false,
      results: {},
      failedHandlers: [{ name: 'competency', error: 'Transient error' }],
    });

    const summary = await service.completeSession(USER_ID, SESSION_ID);

    expect(summary.status).toBe(AdaptivePracticeStatus.COMPLETED);
    expect(summary.answeredCount).toBe(2);
    expect(summary.correctCount).toBe(1);
    expect(summary.wrongCount).toBe(1);
    expect(summary.skippedCount).toBe(2);
    // 1 / 4 = 25% (matches Sprint 7 UC25 formula)
    expect(summary.accuracyPercentage).toBe(25);
    expect(summary.postProcessingStatus).toBe(PostProcessingStatus.FAILED);
    expect(mockSessionRepo.update).toHaveBeenCalledWith(
      { id: SESSION_ID },
      expect.objectContaining({
        postProcessingStatus: PostProcessingStatus.FAILED,
        postProcessingError: expect.stringContaining('competency: Transient error'),
      }),
    );
  });

  it('abandonSession releases active session without invoking handlers and throws NotFoundException on unknown session', async () => {
    mockSessionRepo.findOne.mockResolvedValueOnce(null);
    await expect(service.abandonSession(USER_ID, SESSION_ID)).rejects.toThrow(NotFoundException);

    mockSessionRepo.findOne.mockResolvedValueOnce({
      id: SESSION_ID,
      userId: USER_ID,
      status: AdaptivePracticeStatus.IN_PROGRESS,
    });
    mockSessionRepo.update.mockResolvedValueOnce({ affected: 1 });

    const res = await service.abandonSession(USER_ID, SESSION_ID);
    expect(res).toEqual({ sessionId: SESSION_ID, status: AdaptivePracticeStatus.ABANDONED });
    expect(mockBus.dispatchPracticeCompleted).not.toHaveBeenCalled();
  });
});
