import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PracticeCompletedEvent } from '../../learning-activity/interfaces/practice-completed-event.interface';
import { LearningActivityBusService } from '../../learning-activity/services/learning-activity-bus.service';
import { AdaptivePracticeItem } from '../entities/adaptive-practice-item.entity';
import { AdaptivePracticeSession } from '../entities/adaptive-practice-session.entity';
import { AdaptivePracticeStatus } from '../enums/adaptive-practice-status.enum';
import { PostProcessingStatus } from '../enums/post-processing-status.enum';

const RECONCILE_BATCH_LIMIT = 50;
const PENDING_STALE_MINUTES = 2;

@Injectable()
export class AdaptivePostProcessingReconcilerService {
  private readonly logger = new Logger(AdaptivePostProcessingReconcilerService.name);
  private isRunning = false;

  constructor(
    @InjectRepository(AdaptivePracticeSession)
    private readonly sessionRepo: Repository<AdaptivePracticeSession>,
    @InjectRepository(AdaptivePracticeItem)
    private readonly itemRepo: Repository<AdaptivePracticeItem>,
    private readonly learningActivityBus: LearningActivityBusService,
  ) {}

  @Cron('0 */5 * * * *')
  async reconcileFailedSessions(): Promise<{
    processed: number;
    succeeded: number;
    failed: number;
  }> {
    if (this.isRunning) {
      this.logger.warn('Adaptive post-processing reconciliation skipped: already running');
      return { processed: 0, succeeded: 0, failed: 0 };
    }

    this.isRunning = true;
    try {
      const staleThreshold = new Date(Date.now() - PENDING_STALE_MINUTES * 60 * 1000);
      const sessions = await this.sessionRepo
        .createQueryBuilder('s')
        .where('s.status = :completed', { completed: AdaptivePracticeStatus.COMPLETED })
        .andWhere(
          '(s.post_processing_status = :failed OR (s.post_processing_status = :pending AND s.completed_at < :staleThreshold))',
          {
            failed: PostProcessingStatus.FAILED,
            pending: PostProcessingStatus.PENDING,
            staleThreshold,
          },
        )
        .orderBy('s.completed_at', 'ASC')
        .limit(RECONCILE_BATCH_LIMIT)
        .getMany();

      let succeeded = 0;
      let failed = 0;

      for (const session of sessions) {
        const items = await this.itemRepo.find({
          where: { sessionId: session.id },
          order: { orderIndex: 'ASC' },
        });

        const event: PracticeCompletedEvent = {
          sessionId: session.id,
          userId: session.userId,
          mode: session.mode,
          totalQuestions: session.totalQuestions,
          answeredCount: session.answeredCount,
          correctCount: session.correctCount,
          wrongCount: session.wrongCount,
          skippedCount: session.skippedCount,
          accuracyPercentage: session.accuracyPercentage ?? 0,
          durationSpentSeconds: session.durationSpentSeconds ?? 0,
          roadmapItemId: session.roadmapItemId ?? null,
          completedAt: session.completedAt ?? new Date(),
          items: items.map((item) => ({
            itemId: item.id,
            questionId: item.questionId,
            partNumber: item.partNumber,
            selectedOptionId: item.selectedOptionId ?? null,
            isCorrect: item.isCorrect ?? null,
            timeSpentSeconds: item.timeSpentSeconds,
          })),
        };

        const dispatchResult = await this.learningActivityBus.dispatchPracticeCompleted(event);
        if (dispatchResult.allSucceeded) {
          await this.sessionRepo.update(
            { id: session.id },
            {
              postProcessingStatus: PostProcessingStatus.DONE,
              postProcessingError: null,
            },
          );
          succeeded += 1;
        } else {
          const errorText = dispatchResult.failedHandlers
            .map((f) => `${f.name}: ${f.error}`)
            .join('; ')
            .slice(0, 500);
          await this.sessionRepo.update(
            { id: session.id },
            {
              postProcessingStatus: PostProcessingStatus.FAILED,
              postProcessingError: errorText,
            },
          );
          failed += 1;
        }
      }

      return { processed: sessions.length, succeeded, failed };
    } finally {
      this.isRunning = false;
    }
  }
}
