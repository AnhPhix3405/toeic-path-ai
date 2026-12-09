import { Repository } from 'typeorm';
import { LearningActivityBusService } from '../../learning-activity/services/learning-activity-bus.service';
import { AdaptivePracticeItem } from '../entities/adaptive-practice-item.entity';
import { AdaptivePracticeSession } from '../entities/adaptive-practice-session.entity';
import { AdaptivePracticeMode } from '../enums/adaptive-practice-mode.enum';
import { AdaptivePracticeStatus } from '../enums/adaptive-practice-status.enum';
import { PostProcessingStatus } from '../enums/post-processing-status.enum';
import { AdaptivePostProcessingReconcilerService } from './adaptive-post-processing-reconciler.service';

describe('AdaptivePostProcessingReconcilerService', () => {
  let mockSessionRepo: { createQueryBuilder: jest.Mock; update: jest.Mock };
  let mockItemRepo: { find: jest.Mock };
  let mockBus: { dispatchPracticeCompleted: jest.Mock };
  let service: AdaptivePostProcessingReconcilerService;

  const makeSession = (id: string, status: PostProcessingStatus): AdaptivePracticeSession =>
    ({
      id,
      userId: '11111111-1111-4111-8111-111111111111',
      mode: AdaptivePracticeMode.DAILY_RECOMMENDED,
      status: AdaptivePracticeStatus.COMPLETED,
      totalQuestions: 5,
      answeredCount: 5,
      correctCount: 4,
      wrongCount: 1,
      skippedCount: 0,
      accuracyPercentage: 80,
      durationSpentSeconds: 90,
      roadmapItemId: null,
      completedAt: new Date(Date.now() - 5 * 60_000),
      postProcessingStatus: status,
    }) as AdaptivePracticeSession;

  beforeEach(() => {
    mockSessionRepo = {
      createQueryBuilder: jest.fn(),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    mockItemRepo = { find: jest.fn().mockResolvedValue([]) };
    mockBus = { dispatchPracticeCompleted: jest.fn() };
    service = new AdaptivePostProcessingReconcilerService(
      mockSessionRepo as unknown as Repository<AdaptivePracticeSession>,
      mockItemRepo as unknown as Repository<AdaptivePracticeItem>,
      mockBus as unknown as LearningActivityBusService,
    );
  });

  it('reconciles failed and stale pending sessions, marking done on success and failed with truncated error on failure', async () => {
    const qb = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      getMany: jest
        .fn()
        .mockResolvedValue([
          makeSession('sess-1', PostProcessingStatus.FAILED),
          makeSession('sess-2', PostProcessingStatus.PENDING),
        ]),
    };
    mockSessionRepo.createQueryBuilder.mockReturnValue(qb);

    mockBus.dispatchPracticeCompleted
      .mockResolvedValueOnce({
        allSucceeded: true,
        skipped: false,
        results: {},
        failedHandlers: [],
      })
      .mockResolvedValueOnce({
        allSucceeded: false,
        skipped: false,
        results: {},
        failedHandlers: [{ name: 'competency', error: 'x'.repeat(600) }],
      });

    const stats = await service.reconcileFailedSessions();

    expect(stats).toEqual({ processed: 2, succeeded: 1, failed: 1 });
    expect(mockSessionRepo.update).toHaveBeenCalledWith(
      { id: 'sess-1' },
      { postProcessingStatus: PostProcessingStatus.DONE, postProcessingError: null },
    );
    const secondCall = mockSessionRepo.update.mock.calls[1] as [
      { id: string },
      { postProcessingStatus: PostProcessingStatus; postProcessingError: string },
    ];
    expect(secondCall[0]).toEqual({ id: 'sess-2' });
    expect(secondCall[1].postProcessingStatus).toBe(PostProcessingStatus.FAILED);
    expect(secondCall[1].postProcessingError.length).toBeLessThanOrEqual(500);
  });

  it('skips overlapping cron execution while a run is already in progress', async () => {
    let release!: () => void;
    const gate = new Promise<AdaptivePracticeSession[]>((resolve) => {
      release = () => resolve([]);
    });
    const qb = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockReturnValue(gate),
    };
    mockSessionRepo.createQueryBuilder.mockReturnValue(qb);

    const run1 = service.reconcileFailedSessions();
    const run2 = await service.reconcileFailedSessions();
    expect(run2).toEqual({ processed: 0, succeeded: 0, failed: 0 });
    expect(qb.getMany).toHaveBeenCalledTimes(1);

    release();
    await run1;
  });
});
