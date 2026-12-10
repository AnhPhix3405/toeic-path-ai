import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AdaptivePracticeSessionResponseDto } from '../../adaptive-practice/dto/response/adaptive-practice-session-response.dto';
import { AdaptivePracticeMode } from '../../adaptive-practice/enums/adaptive-practice-mode.enum';
import { AdaptivePracticeService } from '../../adaptive-practice/services/adaptive-practice.service';
import { QuestionStatus } from '../../questions/enums/question-status.enum';
import { QueryReviewScheduleDto } from '../dto/request/query-review-schedule.dto';
import { StartReviewSessionDto } from '../dto/request/start-review-session.dto';
import { UpdateReviewScheduleStatusDto } from '../dto/request/update-review-schedule-status.dto';
import {
  ReviewScheduleByPartDto,
  ReviewScheduleItemResponseDto,
  ReviewScheduleListResponseDto,
  ReviewScheduleSummaryDto,
} from '../dto/response/review-schedule-response.dto';
import { ReviewSchedule } from '../entities/review-schedule.entity';
import { ReviewScheduleStatus } from '../enums/review-schedule-status.enum';
import { ReviewSourceType } from '../enums/review-source-type.enum';
import {
  addDaysDateVN,
  computeLeitnerTransition,
  getTodayDateVN,
  ReviewOutcomeType,
} from '../utils/leitner-scheduler.util';

export interface ReviewOutcomeInput {
  questionId: string;
  partNumber: number;
  outcome: ReviewOutcomeType;
}

@Injectable()
export class ReviewScheduleService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(ReviewSchedule)
    private readonly reviewRepo: Repository<ReviewSchedule>,
    private readonly adaptivePracticeService: AdaptivePracticeService,
  ) {}

  async recordQuestionOutcomes(
    userId: string,
    sourceType: ReviewSourceType,
    items: ReviewOutcomeInput[],
    occurredAt: Date = new Date(),
  ): Promise<number> {
    if (items.length === 0) {
      return 0;
    }

    // Deduplicate by questionId (preserve last occurrence) and sort ASC to avoid deadlocks
    const itemByQuestionId = new Map<string, ReviewOutcomeInput>();
    for (const item of items) {
      if (item.questionId && item.partNumber >= 1 && item.partNumber <= 7) {
        itemByQuestionId.set(item.questionId, item);
      }
    }
    const sortedQuestionIds = Array.from(itemByQuestionId.keys()).sort((a, b) =>
      a.localeCompare(b),
    );
    if (sortedQuestionIds.length === 0) {
      return 0;
    }

    const todayVN = getTodayDateVN(occurredAt);

    return this.dataSource.transaction(async (manager) => {
      const existingRows = await manager
        .getRepository(ReviewSchedule)
        .createQueryBuilder('r')
        .setLock('pessimistic_write')
        .where('r.user_id = :userId', { userId })
        .andWhere('r.question_id IN (:...questionIds)', { questionIds: sortedQuestionIds })
        .orderBy('r.question_id', 'ASC')
        .getMany();

      const existingByQuestionId = new Map<string, ReviewSchedule>();
      for (const row of existingRows) {
        existingByQuestionId.set(row.questionId, row);
      }

      const upsertPayloads: Array<{
        userId: string;
        questionId: string;
        partNumber: number;
        boxLevel: number;
        status: ReviewScheduleStatus;
        dueDate: string | null;
        lapseCount: number;
        reviewCount: number;
        lastSourceType: ReviewSourceType;
        lastReviewedAt: Date;
        updatedAt: Date;
      }> = [];

      for (const questionId of sortedQuestionIds) {
        const input = itemByQuestionId.get(questionId)!;
        const existing = existingByQuestionId.get(questionId) ?? null;

        const nextState = computeLeitnerTransition(
          existing
            ? {
                boxLevel: existing.boxLevel,
                status: existing.status,
                dueDate: existing.dueDate ?? null,
                lapseCount: existing.lapseCount,
                reviewCount: existing.reviewCount,
                lastReviewedAt: existing.lastReviewedAt ?? null,
              }
            : null,
          input.outcome,
          todayVN,
          occurredAt,
        );

        if (!nextState) {
          continue;
        }

        upsertPayloads.push({
          userId,
          questionId,
          partNumber: input.partNumber,
          boxLevel: nextState.boxLevel,
          status: nextState.status,
          dueDate: nextState.dueDate,
          lapseCount: nextState.lapseCount,
          reviewCount: nextState.reviewCount,
          lastSourceType: sourceType,
          lastReviewedAt: occurredAt,
          updatedAt: new Date(),
        });
      }

      if (upsertPayloads.length === 0) {
        return 0;
      }

      await manager
        .createQueryBuilder()
        .insert()
        .into(ReviewSchedule)
        .values(upsertPayloads)
        .orUpdate(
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
        )
        .execute();

      return upsertPayloads.length;
    });
  }

  async getMySchedules(
    userId: string,
    query: QueryReviewScheduleDto,
  ): Promise<ReviewScheduleListResponseDto> {
    const todayVN = getTodayDateVN();
    const upcomingEndVN = addDaysDateVN(todayVN, 7);
    const bucket = query.bucket ?? 'due';
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 10, 50);

    const [summary, [rows, total]] = await Promise.all([
      this.buildSummary(userId, todayVN, upcomingEndVN),
      this.queryPaginatedItems(userId, { ...query, bucket, page, limit }, todayVN),
    ]);

    const items: ReviewScheduleItemResponseDto[] = rows.map((row) =>
      this.mapToItemDto(row, todayVN),
    );

    return {
      summary,
      items,
      total,
      page,
      limit,
      totalPages: total > 0 ? Math.ceil(total / limit) : 0,
    };
  }

  async startReviewSession(
    userId: string,
    dto: StartReviewSessionDto,
  ): Promise<{ session: AdaptivePracticeSessionResponseDto; isResumed: boolean }> {
    const todayVN = getTodayDateVN();
    const dueCount = await this.reviewRepo
      .createQueryBuilder('r')
      .innerJoin('r.question', 'q')
      .where('r.user_id = :userId', { userId })
      .andWhere('r.status = :status', { status: ReviewScheduleStatus.ACTIVE })
      .andWhere('r.due_date <= :todayVN', { todayVN })
      .andWhere('q.status = :published', { published: QuestionStatus.PUBLISHED })
      .getCount();

    if (dueCount === 0) {
      throw new NotFoundException({
        errorCode: 'ERR_NO_DUE_REVIEWS',
        message: 'No due review questions available right now',
      });
    }

    return this.adaptivePracticeService.startSession(userId, {
      mode: AdaptivePracticeMode.REVIEW_DUE,
      targetQuestionCount: dto.targetQuestionCount ?? 10,
      strictReviewOnly: true,
      resumeIfActive: dto.resumeIfActive === true,
    });
  }

  async updateStatus(
    userId: string,
    scheduleId: string,
    dto: UpdateReviewScheduleStatusDto,
  ): Promise<ReviewScheduleItemResponseDto> {
    const schedule = await this.reviewRepo.findOne({
      where: { id: scheduleId, userId },
      relations: { question: true },
    });

    if (!schedule) {
      throw new NotFoundException({
        errorCode: 'ERR_REVIEW_ITEM_NOT_FOUND',
        message: 'Review schedule item not found',
      });
    }

    if (schedule.status === ReviewScheduleStatus.MASTERED) {
      throw new BadRequestException({
        errorCode: 'ERR_REVIEW_ITEM_ALREADY_MASTERED',
        message: 'Mastered review items cannot be toggled between active and suspended',
      });
    }

    const todayVN = getTodayDateVN();
    schedule.status = dto.status;
    if (dto.status === ReviewScheduleStatus.ACTIVE && !schedule.dueDate) {
      schedule.dueDate = addDaysDateVN(todayVN, 1);
    }

    const saved = await this.reviewRepo.save(schedule);
    return this.mapToItemDto(saved, todayVN);
  }

  private async buildSummary(
    userId: string,
    todayVN: string,
    upcomingEndVN: string,
  ): Promise<ReviewScheduleSummaryDto> {
    const rows = await this.reviewRepo
      .createQueryBuilder('r')
      .select('r.part_number', 'partNumber')
      .addSelect('r.status', 'status')
      .addSelect('r.due_date', 'dueDate')
      .where('r.user_id = :userId', { userId })
      .getRawMany<{
        partNumber: number | string;
        status: ReviewScheduleStatus;
        dueDate: string | null;
      }>();

    let overdueCount = 0;
    let dueTodayCount = 0;
    let upcoming7DaysCount = 0;
    let masteredCount = 0;
    const byPartMap = new Map<number, ReviewScheduleByPartDto>();

    for (const row of rows) {
      const partNumber = Number(row.partNumber);
      const dueDate = row.dueDate ? String(row.dueDate).slice(0, 10) : null;

      if (row.status === ReviewScheduleStatus.MASTERED) {
        masteredCount += 1;
        continue;
      }
      if (row.status !== ReviewScheduleStatus.ACTIVE) {
        continue;
      }

      const partEntry = byPartMap.get(partNumber) ?? {
        partNumber,
        dueCount: 0,
        overdueCount: 0,
        totalActiveCount: 0,
      };
      partEntry.totalActiveCount += 1;

      if (dueDate && dueDate < todayVN) {
        overdueCount += 1;
        partEntry.overdueCount += 1;
        partEntry.dueCount += 1;
      } else if (dueDate && dueDate === todayVN) {
        dueTodayCount += 1;
        partEntry.dueCount += 1;
      } else if (dueDate && dueDate > todayVN && dueDate <= upcomingEndVN) {
        upcoming7DaysCount += 1;
      }

      byPartMap.set(partNumber, partEntry);
    }

    return {
      overdueCount,
      dueTodayCount,
      upcoming7DaysCount,
      masteredCount,
      byPart: Array.from(byPartMap.values()).sort((a, b) => a.partNumber - b.partNumber),
    };
  }

  private async queryPaginatedItems(
    userId: string,
    query: Required<Pick<QueryReviewScheduleDto, 'bucket' | 'page' | 'limit'>> &
      Pick<QueryReviewScheduleDto, 'partNumber' | 'skillId'>,
    todayVN: string,
  ): Promise<[ReviewSchedule[], number]> {
    const qb = this.reviewRepo
      .createQueryBuilder('r')
      .leftJoin('r.question', 'q')
      .addSelect(['q.id', 'q.questionCode', 'q.difficulty'])
      .where('r.user_id = :userId', { userId });

    if (query.bucket === 'due') {
      qb.andWhere('r.status = :active', { active: ReviewScheduleStatus.ACTIVE }).andWhere(
        'r.due_date <= :todayVN',
        { todayVN },
      );
    } else if (query.bucket === 'upcoming') {
      qb.andWhere('r.status = :active', { active: ReviewScheduleStatus.ACTIVE }).andWhere(
        'r.due_date > :todayVN',
        { todayVN },
      );
    } else if (query.bucket === 'mastered') {
      qb.andWhere('r.status = :mastered', { mastered: ReviewScheduleStatus.MASTERED });
    }

    if (query.partNumber) {
      qb.andWhere('r.part_number = :partNumber', { partNumber: query.partNumber });
    }

    if (query.skillId) {
      qb.innerJoin('q.skills', 's', 's.id = :skillId', { skillId: query.skillId });
    }

    qb.orderBy('r.due_date', 'ASC', 'NULLS LAST')
      .addOrderBy('r.lapse_count', 'DESC')
      .addOrderBy('r.created_at', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    return qb.getManyAndCount();
  }

  private mapToItemDto(row: ReviewSchedule, todayVN: string): ReviewScheduleItemResponseDto {
    const dueDate = row.dueDate ? String(row.dueDate).slice(0, 10) : null;
    const isOverdue =
      row.status === ReviewScheduleStatus.ACTIVE && dueDate !== null && dueDate < todayVN;

    return {
      id: row.id,
      questionId: row.questionId,
      questionCode: row.question?.questionCode ?? null,
      partNumber: row.partNumber,
      difficulty: row.question?.difficulty ?? null,
      boxLevel: row.boxLevel,
      status: row.status,
      dueDate,
      isOverdue,
      lapseCount: row.lapseCount,
      reviewCount: row.reviewCount,
      lastSourceType: row.lastSourceType,
      lastReviewedAt: row.lastReviewedAt ?? null,
    };
  }
}
