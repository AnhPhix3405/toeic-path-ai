import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { PracticeCompletedEvent } from '../../learning-activity/interfaces/practice-completed-event.interface';
import { LearningActivityBusService } from '../../learning-activity/services/learning-activity-bus.service';
import { QuestionGroup } from '../../question-groups/entities/question-group.entity';
import { MediaResource } from '../../questions/entities/media-resource.entity';
import { Question } from '../../questions/entities/question.entity';
import { QueryAdaptiveHistoryDto } from '../dto/request/query-adaptive-history.dto';
import { StartAdaptivePracticeDto } from '../dto/request/start-adaptive-practice.dto';
import { SubmitAdaptiveAnswerDto } from '../dto/request/submit-adaptive-answer.dto';
import { AdaptiveAnswerFeedbackResponseDto } from '../dto/response/adaptive-answer-feedback-response.dto';
import {
  AdaptiveHistoryItemDto,
  PaginatedAdaptiveHistoryResponseDto,
} from '../dto/response/adaptive-practice-history-response.dto';
import {
  AdaptiveMediaResourceDto,
  AdaptivePracticeItemResponseDto,
  AdaptivePracticeSessionResponseDto,
  AdaptiveQuestionGroupDto,
} from '../dto/response/adaptive-practice-session-response.dto';
import {
  AdaptivePartBreakdownItemDto,
  AdaptivePracticeSummaryResponseDto,
} from '../dto/response/adaptive-practice-summary-response.dto';
import { AdaptivePracticeItem } from '../entities/adaptive-practice-item.entity';
import { AdaptivePracticeSession } from '../entities/adaptive-practice-session.entity';
import { AdaptivePracticeMode } from '../enums/adaptive-practice-mode.enum';
import { AdaptivePracticeStatus } from '../enums/adaptive-practice-status.enum';
import { PostProcessingStatus } from '../enums/post-processing-status.enum';
import { AdaptiveQuestionSelectorService } from './adaptive-question-selector.service';

const ACTIVE_SESSION_INDEX = 'uq_user_single_active_adaptive_session';

@Injectable()
export class AdaptivePracticeService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(AdaptivePracticeSession)
    private readonly sessionRepo: Repository<AdaptivePracticeSession>,
    @InjectRepository(AdaptivePracticeItem)
    private readonly itemRepo: Repository<AdaptivePracticeItem>,
    @InjectRepository(Question)
    private readonly questionRepo: Repository<Question>,
    @InjectRepository(QuestionGroup)
    private readonly groupRepo: Repository<QuestionGroup>,
    @InjectRepository(MediaResource)
    private readonly mediaRepo: Repository<MediaResource>,
    private readonly questionSelector: AdaptiveQuestionSelectorService,
    private readonly learningActivityBus: LearningActivityBusService,
  ) {}

  async startSession(
    userId: string,
    dto: StartAdaptivePracticeDto,
  ): Promise<{ session: AdaptivePracticeSessionResponseDto; isResumed: boolean }> {
    const mode = dto.mode ?? AdaptivePracticeMode.DAILY_RECOMMENDED;
    const targetQuestionCount = dto.targetQuestionCount ?? 10;

    if (
      mode === AdaptivePracticeMode.PART_FOCUS &&
      (!dto.partNumbers || dto.partNumbers.length === 0)
    ) {
      throw new BadRequestException({
        errorCode: 'ERR_INVALID_PRACTICE_CONFIG',
        message: 'partNumbers is required when mode is part_focus',
      });
    }
    if (mode === AdaptivePracticeMode.ROADMAP_ITEM && !dto.roadmapItemId) {
      throw new BadRequestException({
        errorCode: 'ERR_INVALID_PRACTICE_CONFIG',
        message: 'roadmapItemId is required when mode is roadmap_item',
      });
    }

    const activeSession = await this.sessionRepo.findOne({
      where: { userId, status: AdaptivePracticeStatus.IN_PROGRESS },
    });

    if (activeSession) {
      if (dto.resumeIfActive && activeSession.mode === mode) {
        const hydrated = await this.getSession(userId, activeSession.id);
        return { session: hydrated, isResumed: true };
      }
      throw new ConflictException({
        errorCode: 'ERR_ADAPTIVE_SESSION_IN_PROGRESS',
        message: 'An adaptive practice session is already in progress',
        activeSession: {
          sessionId: activeSession.id,
          mode: activeSession.mode,
          answeredCount: activeSession.answeredCount,
          totalQuestions: activeSession.totalQuestions,
          startedAt: activeSession.startedAt,
        },
      });
    }

    const selected = await this.questionSelector.selectQuestions(userId, {
      mode,
      targetQuestionCount,
      partNumbers: dto.partNumbers,
      skillIds: dto.skillIds,
      roadmapItemId: dto.roadmapItemId,
      strictReviewOnly: dto.strictReviewOnly,
    });

    let createdSession: AdaptivePracticeSession;
    let createdItems: AdaptivePracticeItem[];

    try {
      const saved = await this.dataSource.transaction(async (manager) => {
        const sessionEntity = manager.create(AdaptivePracticeSession, {
          userId,
          mode,
          status: AdaptivePracticeStatus.IN_PROGRESS,
          targetQuestionCount,
          totalQuestions: selected.length,
          answeredCount: 0,
          correctCount: 0,
          wrongCount: 0,
          skippedCount: 0,
          accuracyPercentage: null,
          durationSpentSeconds: null,
          configSnapshot: {
            partNumbers: dto.partNumbers ?? [],
            skillIds: dto.skillIds ?? [],
            strictReviewOnly: dto.strictReviewOnly === true,
          },
          roadmapItemId: dto.roadmapItemId ?? null,
          postProcessingStatus: PostProcessingStatus.PENDING,
          postProcessingError: null,
          startedAt: new Date(),
          completedAt: null,
        });
        const persistedSession = await manager.save(AdaptivePracticeSession, sessionEntity);

        const itemEntities = selected.map((q) =>
          manager.create(AdaptivePracticeItem, {
            sessionId: persistedSession.id,
            questionId: q.questionId,
            questionGroupId: q.questionGroupId,
            partNumber: q.partNumber,
            orderIndex: q.orderIndex,
            selectionReason: q.selectionReason,
            correctOptionId: q.correctOptionId,
            optionsSnapshot: q.optionsSnapshot,
            selectedOptionId: null,
            isCorrect: null,
            timeSpentSeconds: 0,
            answeredAt: null,
          }),
        );
        const persistedItems = await manager.save(AdaptivePracticeItem, itemEntities);
        return { persistedSession, persistedItems };
      });
      createdSession = saved.persistedSession;
      createdItems = saved.persistedItems;
    } catch (error: unknown) {
      const driverError = (error as { driverError?: { code?: string; constraint?: string } } | null)
        ?.driverError;
      if (driverError?.code === '23505' && driverError?.constraint === ACTIVE_SESSION_INDEX) {
        const existing = await this.sessionRepo.findOne({
          where: { userId, status: AdaptivePracticeStatus.IN_PROGRESS },
        });
        throw new ConflictException({
          errorCode: 'ERR_ADAPTIVE_SESSION_IN_PROGRESS',
          message: 'An adaptive practice session is already in progress',
          activeSession: existing
            ? {
                sessionId: existing.id,
                mode: existing.mode,
                answeredCount: existing.answeredCount,
                totalQuestions: existing.totalQuestions,
                startedAt: existing.startedAt,
              }
            : null,
        });
      }
      throw error;
    }

    const hydrated = await this.buildSessionResponse(createdSession, createdItems);
    return { session: hydrated, isResumed: false };
  }

  async getSession(userId: string, sessionId: string): Promise<AdaptivePracticeSessionResponseDto> {
    const session = await this.sessionRepo.findOne({
      where: { id: sessionId, userId },
    });
    if (!session) {
      throw new NotFoundException({
        errorCode: 'ERR_ADAPTIVE_SESSION_NOT_FOUND',
        message: 'Adaptive practice session not found',
      });
    }

    const items = await this.itemRepo.find({
      where: { sessionId: session.id },
      order: { orderIndex: 'ASC' },
    });

    return this.buildSessionResponse(session, items);
  }

  async submitAnswer(
    userId: string,
    sessionId: string,
    itemId: string,
    dto: SubmitAdaptiveAnswerDto,
  ): Promise<AdaptiveAnswerFeedbackResponseDto> {
    const timeSpentSeconds = dto.timeSpentSeconds ?? 0;

    const txResult = await this.dataSource.transaction(async (manager) => {
      const lockedSession = await manager.findOne(AdaptivePracticeSession, {
        where: { id: sessionId, userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!lockedSession) {
        throw new NotFoundException({
          errorCode: 'ERR_ADAPTIVE_SESSION_NOT_FOUND',
          message: 'Adaptive practice session not found',
        });
      }

      if (lockedSession.status !== AdaptivePracticeStatus.IN_PROGRESS) {
        throw new BadRequestException({
          errorCode: 'ERR_ADAPTIVE_SESSION_NOT_IN_PROGRESS',
          message: 'Adaptive practice session is not in progress',
        });
      }

      const item = await manager.findOne(AdaptivePracticeItem, {
        where: { id: itemId, sessionId: lockedSession.id },
      });
      if (!item) {
        throw new NotFoundException({
          errorCode: 'ERR_ADAPTIVE_ITEM_NOT_FOUND',
          message: 'Adaptive practice item not found in this session',
        });
      }

      const validOptionIds = new Set(item.optionsSnapshot.map((o) => o.id));
      if (!validOptionIds.has(dto.selectedOptionId)) {
        throw new BadRequestException({
          errorCode: 'ERR_INVALID_OPTION_FOR_QUESTION',
          message: 'Selected option does not belong to this question',
        });
      }

      // Atomic Conditional UPDATE (Decision D4): prevents double-submit race
      const rawResult: unknown = await manager.query(
        `UPDATE "adaptive_practice_items"
         SET "selected_option_id" = $1,
             "is_correct" = ($1 = "correct_option_id"),
             "time_spent_seconds" = $2,
             "answered_at" = NOW(),
             "updated_at" = NOW()
         WHERE "id" = $3
           AND "session_id" = $4
           AND "selected_option_id" IS NULL
         RETURNING "id", "question_id", "selected_option_id", "is_correct", "correct_option_id"`,
        [dto.selectedOptionId, timeSpentSeconds, item.id, lockedSession.id],
      );

      const updatedRows =
        Array.isArray(rawResult) && Array.isArray(rawResult[0])
          ? (rawResult[0] as Array<{
              id: string;
              question_id: string;
              selected_option_id: string;
              is_correct: boolean;
              correct_option_id: string;
            }>)
          : [];

      if (updatedRows.length === 0) {
        throw new ConflictException({
          errorCode: 'ERR_ITEM_ALREADY_ANSWERED',
          message: 'This question has already been answered',
        });
      }

      const updated = updatedRows[0];
      const isCorrect = updated.is_correct === true;

      lockedSession.answeredCount += 1;
      if (isCorrect) {
        lockedSession.correctCount += 1;
      } else {
        lockedSession.wrongCount += 1;
      }
      await manager.save(AdaptivePracticeSession, lockedSession);

      return {
        itemId: updated.id,
        questionId: updated.question_id,
        questionGroupId: item.questionGroupId ?? null,
        selectedOptionId: updated.selected_option_id,
        isCorrect,
        correctOptionId: updated.correct_option_id,
        answeredCount: lockedSession.answeredCount,
        totalQuestions: lockedSession.totalQuestions,
        correctCount: lockedSession.correctCount,
        wrongCount: lockedSession.wrongCount,
      };
    });

    const [question, group] = await Promise.all([
      this.questionRepo.findOne({ where: { id: txResult.questionId } }),
      txResult.questionGroupId
        ? this.groupRepo.findOne({ where: { id: txResult.questionGroupId } })
        : Promise.resolve(null),
    ]);

    const liveAccuracy =
      txResult.answeredCount > 0
        ? Math.round((txResult.correctCount / txResult.answeredCount) * 10000) / 100
        : 0;

    return {
      itemId: txResult.itemId,
      questionId: txResult.questionId,
      selectedOptionId: txResult.selectedOptionId,
      isCorrect: txResult.isCorrect,
      correctOptionId: txResult.correctOptionId,
      explanation: question?.explanation ?? null,
      transcript: group?.context ?? null,
      sessionProgress: {
        answeredCount: txResult.answeredCount,
        totalQuestions: txResult.totalQuestions,
        correctCount: txResult.correctCount,
        wrongCount: txResult.wrongCount,
        accuracyPercentage: liveAccuracy,
      },
    };
  }

  async completeSession(
    userId: string,
    sessionId: string,
  ): Promise<AdaptivePracticeSummaryResponseDto> {
    const completed = await this.dataSource.transaction(async (manager) => {
      const lockedSession = await manager.findOne(AdaptivePracticeSession, {
        where: { id: sessionId, userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!lockedSession) {
        throw new NotFoundException({
          errorCode: 'ERR_ADAPTIVE_SESSION_NOT_FOUND',
          message: 'Adaptive practice session not found',
        });
      }

      if (lockedSession.status === AdaptivePracticeStatus.COMPLETED) {
        throw new ConflictException({
          errorCode: 'ERR_ADAPTIVE_SESSION_ALREADY_COMPLETED',
          message: 'Adaptive practice session has already been completed',
        });
      }

      if (lockedSession.status !== AdaptivePracticeStatus.IN_PROGRESS) {
        throw new BadRequestException({
          errorCode: 'ERR_ADAPTIVE_SESSION_NOT_IN_PROGRESS',
          message: 'Adaptive practice session is not in progress',
        });
      }

      const items = await manager.find(AdaptivePracticeItem, {
        where: { sessionId: lockedSession.id },
        order: { orderIndex: 'ASC' },
      });

      // Recompute counts directly from items under FOR UPDATE lock
      let answeredCount = 0;
      let correctCount = 0;
      let wrongCount = 0;
      for (const item of items) {
        if (item.selectedOptionId !== null && item.selectedOptionId !== undefined) {
          answeredCount += 1;
          if (item.isCorrect === true) {
            correctCount += 1;
          } else {
            wrongCount += 1;
          }
        }
      }

      const totalQuestions = lockedSession.totalQuestions;
      const skippedCount = Math.max(0, totalQuestions - answeredCount);
      const accuracyPercentage =
        totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 10000) / 100 : 0;
      const completedAt = new Date();
      const durationSpentSeconds = Math.max(
        0,
        Math.floor((completedAt.getTime() - new Date(lockedSession.startedAt).getTime()) / 1000),
      );

      lockedSession.status = AdaptivePracticeStatus.COMPLETED;
      lockedSession.answeredCount = answeredCount;
      lockedSession.correctCount = correctCount;
      lockedSession.wrongCount = wrongCount;
      lockedSession.skippedCount = skippedCount;
      lockedSession.accuracyPercentage = accuracyPercentage;
      lockedSession.durationSpentSeconds = durationSpentSeconds;
      lockedSession.completedAt = completedAt;
      lockedSession.postProcessingStatus = PostProcessingStatus.PENDING;
      lockedSession.postProcessingError = null;

      await manager.save(AdaptivePracticeSession, lockedSession);

      return { session: lockedSession, items };
    });

    const event: PracticeCompletedEvent = {
      sessionId: completed.session.id,
      userId: completed.session.userId,
      mode: completed.session.mode,
      totalQuestions: completed.session.totalQuestions,
      answeredCount: completed.session.answeredCount,
      correctCount: completed.session.correctCount,
      wrongCount: completed.session.wrongCount,
      skippedCount: completed.session.skippedCount,
      accuracyPercentage: completed.session.accuracyPercentage ?? 0,
      durationSpentSeconds: completed.session.durationSpentSeconds ?? 0,
      roadmapItemId: completed.session.roadmapItemId ?? null,
      completedAt: completed.session.completedAt!,
      items: completed.items.map((item) => ({
        itemId: item.id,
        questionId: item.questionId,
        partNumber: item.partNumber,
        selectedOptionId: item.selectedOptionId ?? null,
        isCorrect: item.isCorrect ?? null,
        timeSpentSeconds: item.timeSpentSeconds,
      })),
    };

    const dispatchResult = await this.learningActivityBus.dispatchPracticeCompleted(event);
    const postProcessingStatus = dispatchResult.allSucceeded
      ? PostProcessingStatus.DONE
      : PostProcessingStatus.FAILED;
    const postProcessingError = dispatchResult.allSucceeded
      ? null
      : dispatchResult.failedHandlers
          .map((f) => `${f.name}: ${f.error}`)
          .join('; ')
          .slice(0, 500);

    await this.sessionRepo.update(
      { id: completed.session.id },
      { postProcessingStatus, postProcessingError },
    );

    const competencyDelta =
      dispatchResult.results.competency && typeof dispatchResult.results.competency === 'object'
        ? (dispatchResult.results.competency as Record<string, unknown>)
        : null;

    return {
      sessionId: completed.session.id,
      mode: completed.session.mode,
      status: completed.session.status,
      totalQuestions: completed.session.totalQuestions,
      answeredCount: completed.session.answeredCount,
      correctCount: completed.session.correctCount,
      wrongCount: completed.session.wrongCount,
      skippedCount: completed.session.skippedCount,
      accuracyPercentage: completed.session.accuracyPercentage ?? 0,
      durationSpentSeconds: completed.session.durationSpentSeconds ?? 0,
      completedAt: completed.session.completedAt!,
      postProcessingStatus,
      partBreakdown: this.computePartBreakdown(completed.items),
      competencyDelta,
    };
  }

  async abandonSession(
    userId: string,
    sessionId: string,
  ): Promise<{ sessionId: string; status: AdaptivePracticeStatus }> {
    const session = await this.sessionRepo.findOne({
      where: { id: sessionId, userId },
    });
    if (!session) {
      throw new NotFoundException({
        errorCode: 'ERR_ADAPTIVE_SESSION_NOT_FOUND',
        message: 'Adaptive practice session not found',
      });
    }
    if (session.status !== AdaptivePracticeStatus.IN_PROGRESS) {
      throw new BadRequestException({
        errorCode: 'ERR_ADAPTIVE_SESSION_NOT_IN_PROGRESS',
        message: 'Only an in-progress adaptive practice session can be abandoned',
      });
    }

    const result = await this.sessionRepo.update(
      { id: sessionId, userId, status: AdaptivePracticeStatus.IN_PROGRESS },
      { status: AdaptivePracticeStatus.ABANDONED },
    );
    if (!result.affected) {
      throw new BadRequestException({
        errorCode: 'ERR_ADAPTIVE_SESSION_NOT_IN_PROGRESS',
        message: 'Adaptive practice session is no longer in progress',
      });
    }

    return {
      sessionId,
      status: AdaptivePracticeStatus.ABANDONED,
    };
  }

  async getHistory(
    userId: string,
    query: QueryAdaptiveHistoryDto,
  ): Promise<PaginatedAdaptiveHistoryResponseDto> {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 10, 50);

    const qb = this.sessionRepo.createQueryBuilder('s').where('s.user_id = :userId', { userId });

    if (query.mode) {
      qb.andWhere('s.mode = :mode', { mode: query.mode });
    }
    if (query.status) {
      qb.andWhere('s.status = :status', { status: query.status });
    }

    qb.orderBy('s.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    const items: AdaptiveHistoryItemDto[] = rows.map((s) => ({
      id: s.id,
      mode: s.mode,
      status: s.status,
      totalQuestions: s.totalQuestions,
      answeredCount: s.answeredCount,
      correctCount: s.correctCount,
      wrongCount: s.wrongCount,
      skippedCount: s.skippedCount,
      accuracyPercentage: s.accuracyPercentage ?? null,
      durationSpentSeconds: s.durationSpentSeconds ?? null,
      postProcessingStatus: s.postProcessingStatus,
      startedAt: s.startedAt,
      completedAt: s.completedAt ?? null,
    }));

    return {
      items,
      total,
      page,
      limit,
      totalPages: total > 0 ? Math.ceil(total / limit) : 0,
    };
  }

  private async buildSessionResponse(
    session: AdaptivePracticeSession,
    items: AdaptivePracticeItem[],
  ): Promise<AdaptivePracticeSessionResponseDto> {
    const questionIds = items.map((i) => i.questionId);
    const groupIds: string[] = [];
    const seenGroupIds = new Set<string>();
    for (const item of items) {
      if (item.questionGroupId && !seenGroupIds.has(item.questionGroupId)) {
        seenGroupIds.add(item.questionGroupId);
        groupIds.push(item.questionGroupId);
      }
    }

    const [questions, groups, mediaResources] = await Promise.all([
      questionIds.length > 0 ? this.questionRepo.find({ where: { id: In(questionIds) } }) : [],
      groupIds.length > 0 ? this.groupRepo.find({ where: { id: In(groupIds) } }) : [],
      this.loadMediaResourcesBatch(questionIds, groupIds),
    ]);

    const questionById = new Map<string, Question>();
    for (const q of questions) {
      questionById.set(q.id, q);
    }

    const groupById = new Map<string, QuestionGroup>();
    for (const g of groups) {
      groupById.set(g.id, g);
    }

    const mediaByQuestionId = new Map<string, AdaptiveMediaResourceDto[]>();
    const mediaByGroupId = new Map<string, AdaptiveMediaResourceDto[]>();
    for (const m of mediaResources) {
      const dto: AdaptiveMediaResourceDto = {
        id: m.id,
        fileUrl: m.fileUrl,
        resourceType: m.resourceType,
        mimeType: m.mimeType,
      };
      if (m.questionId) {
        const list = mediaByQuestionId.get(m.questionId) ?? [];
        list.push(dto);
        mediaByQuestionId.set(m.questionId, list);
      }
      if (m.questionGroupId) {
        const list = mediaByGroupId.get(m.questionGroupId) ?? [];
        list.push(dto);
        mediaByGroupId.set(m.questionGroupId, list);
      }
    }

    const questionGroups: AdaptiveQuestionGroupDto[] = groupIds
      .map((gid) => groupById.get(gid))
      .filter((g): g is QuestionGroup => Boolean(g))
      .map((g) => ({
        id: g.id,
        title: g.title ?? null,
        context: g.context ?? null,
        mediaResources: mediaByGroupId.get(g.id) ?? [],
      }));

    const isSessionCompleted = session.status === AdaptivePracticeStatus.COMPLETED;

    // Explicit whitelist DTO mapping (Zero Answer Leakage)
    const responseItems: AdaptivePracticeItemResponseDto[] = items.map((item) => {
      const question = questionById.get(item.questionId);
      const group = item.questionGroupId ? groupById.get(item.questionGroupId) : null;
      const isAnswered = item.selectedOptionId !== null && item.selectedOptionId !== undefined;
      const revealAnswer = isAnswered || isSessionCompleted;

      const dto: AdaptivePracticeItemResponseDto = {
        id: item.id,
        questionId: item.questionId,
        questionGroupId: item.questionGroupId ?? null,
        partNumber: item.partNumber,
        orderIndex: item.orderIndex,
        selectionReason: item.selectionReason,
        content: question?.content ?? null,
        options: item.optionsSnapshot.map((o) => ({
          id: o.id,
          label: o.label,
          content: o.content ?? null,
        })),
        mediaResources: mediaByQuestionId.get(item.questionId) ?? [],
        selectedOptionId: item.selectedOptionId ?? null,
        timeSpentSeconds: item.timeSpentSeconds,
        answeredAt: item.answeredAt ?? null,
      };

      if (revealAnswer) {
        dto.isCorrect = item.isCorrect ?? false;
        dto.correctOptionId = item.correctOptionId;
        dto.explanation = question?.explanation ?? null;
        dto.transcript = group?.context ?? null;
      }

      return dto;
    });

    return {
      id: session.id,
      mode: session.mode,
      status: session.status,
      targetQuestionCount: session.targetQuestionCount,
      totalQuestions: session.totalQuestions,
      answeredCount: session.answeredCount,
      correctCount: session.correctCount,
      wrongCount: session.wrongCount,
      skippedCount: session.skippedCount,
      accuracyPercentage: session.accuracyPercentage ?? null,
      durationSpentSeconds: session.durationSpentSeconds ?? null,
      roadmapItemId: session.roadmapItemId ?? null,
      postProcessingStatus: session.postProcessingStatus,
      startedAt: session.startedAt,
      completedAt: session.completedAt ?? null,
      questionGroups,
      items: responseItems,
    };
  }

  private async loadMediaResourcesBatch(
    questionIds: string[],
    groupIds: string[],
  ): Promise<MediaResource[]> {
    if (questionIds.length === 0 && groupIds.length === 0) {
      return [];
    }

    const qb = this.mediaRepo.createQueryBuilder('m').where('m.is_deleted = false');

    if (questionIds.length > 0 && groupIds.length > 0) {
      qb.andWhere('(m.question_id IN (:...questionIds) OR m.question_group_id IN (:...groupIds))', {
        questionIds,
        groupIds,
      });
    } else if (questionIds.length > 0) {
      qb.andWhere('m.question_id IN (:...questionIds)', { questionIds });
    } else {
      qb.andWhere('m.question_group_id IN (:...groupIds)', { groupIds });
    }

    return qb.getMany();
  }

  private computePartBreakdown(items: AdaptivePracticeItem[]): AdaptivePartBreakdownItemDto[] {
    const byPart = new Map<
      number,
      { total: number; correct: number; wrong: number; skipped: number }
    >();
    for (const item of items) {
      const entry = byPart.get(item.partNumber) ?? { total: 0, correct: 0, wrong: 0, skipped: 0 };
      entry.total += 1;
      if (item.selectedOptionId == null) {
        entry.skipped += 1;
      } else if (item.isCorrect === true) {
        entry.correct += 1;
      } else {
        entry.wrong += 1;
      }
      byPart.set(item.partNumber, entry);
    }

    return Array.from(byPart.entries())
      .sort(([a], [b]) => a - b)
      .map(([partNumber, stats]) => ({
        partNumber,
        totalQuestions: stats.total,
        correctCount: stats.correct,
        wrongCount: stats.wrong,
        skippedCount: stats.skipped,
        accuracyPercentage:
          stats.total > 0 ? Math.round((stats.correct / stats.total) * 10000) / 100 : 0,
      }));
  }
}
