import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { QuestionStatus } from '../../questions/enums/question-status.enum';
import { ReviewScheduleStatus } from '../enums/review-schedule-status.enum';

@Injectable()
export class ReviewScheduleMaintenanceService {
  private readonly logger = new Logger(ReviewScheduleMaintenanceService.name);
  private isRunning = false;

  constructor(private readonly dataSource: DataSource) {}

  @Cron('0 5 0 * * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async suspendUnpublishedQuestions(): Promise<{ suspendedCount: number; skipped: boolean }> {
    if (this.isRunning) {
      this.logger.warn('Review schedule maintenance skipped: already running');
      return { suspendedCount: 0, skipped: true };
    }

    this.isRunning = true;
    const startedAt = Date.now();
    try {
      const rawResult: unknown = await this.dataSource.query(
        `UPDATE "review_schedules" AS r
         SET "status" = $1, "updated_at" = NOW()
         FROM "questions" AS q
         WHERE r."question_id" = q."id"
           AND r."status" = $2
           AND q."status" <> $3`,
        [ReviewScheduleStatus.SUSPENDED, ReviewScheduleStatus.ACTIVE, QuestionStatus.PUBLISHED],
      );

      const suspendedCount =
        Array.isArray(rawResult) && typeof rawResult[1] === 'number' ? rawResult[1] : 0;

      this.logger.log({
        event: 'review_schedule.maintenance',
        suspendedCount,
        durationMs: Date.now() - startedAt,
      });

      return { suspendedCount, skipped: false };
    } finally {
      this.isRunning = false;
    }
  }
}
