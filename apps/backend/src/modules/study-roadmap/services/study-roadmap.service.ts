import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { StudentCompetencyProfile } from '../../competency/entities/student-competency-profile.entity';
import { StudentPartCompetency } from '../../competency/entities/student-part-competency.entity';
import { StudentSkillCompetency } from '../../competency/entities/student-skill-competency.entity';
import { PracticeCompletedEvent } from '../../learning-activity/interfaces/practice-completed-event.interface';
import { LearningGoal } from '../../learning-goals/entities/learning-goal.entity';
import { LearningFocusMode } from '../../learning-goals/enums/learning-focus-mode.enum';
import { addDaysDateVN, getTodayDateVN } from '../../review-schedule/utils/leitner-scheduler.util';
import { GenerateStudyRoadmapDto } from '../dto/request/generate-study-roadmap.dto';
import { UpdateRoadmapItemStatusDto } from '../dto/request/update-roadmap-item-status.dto';
import {
  RoadmapItemResponseDto,
  StudyRoadmapDetailDto,
  StudyRoadmapResponseDto,
  StudyRoadmapWeekDto,
} from '../dto/response/study-roadmap-response.dto';
import { RoadmapItem } from '../entities/roadmap-item.entity';
import { StudyRoadmap } from '../entities/study-roadmap.entity';
import { RoadmapItemStatus } from '../enums/roadmap-item-status.enum';
import { RoadmapStatus } from '../enums/roadmap-status.enum';
import {
  buildWeekTheme,
  calculateCompletionPercentage,
  computeCurrentWeekNumber,
  generateRoadmapItems,
  prioritizePartsForFocus,
  rebalancePendingItems,
  resolveDurationWeeks,
} from '../utils/study-roadmap-generator.util';

const ACTIVE_ROADMAP_INDEX = 'uq_user_single_active_roadmap';
const OUTDATED_SCORE_DELTA_THRESHOLD = 50;
const WEAK_MASTERY_THRESHOLD = 0.65;

@Injectable()
export class StudyRoadmapService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(StudyRoadmap)
    private readonly roadmapRepo: Repository<StudyRoadmap>,
    @InjectRepository(RoadmapItem)
    private readonly itemRepo: Repository<RoadmapItem>,
    @InjectRepository(LearningGoal)
    private readonly goalRepo: Repository<LearningGoal>,
    @InjectRepository(StudentCompetencyProfile)
    private readonly profileRepo: Repository<StudentCompetencyProfile>,
    @InjectRepository(StudentPartCompetency)
    private readonly partCompRepo: Repository<StudentPartCompetency>,
    @InjectRepository(StudentSkillCompetency)
    private readonly skillCompRepo: Repository<StudentSkillCompetency>,
  ) {}

  async getMyRoadmap(userId: string): Promise<StudyRoadmapResponseDto> {
    const [roadmap, goal, profile] = await Promise.all([
      this.roadmapRepo.findOne({ where: { userId, status: RoadmapStatus.ACTIVE } }),
      this.goalRepo.findOne({ where: { userId } }),
      this.profileRepo.findOne({ where: { userId } }),
    ]);

    const canGenerate = Boolean(goal || profile?.isInitialized);

    if (!roadmap) {
      return {
        hasRoadmap: false,
        canGenerate,
        isOutdated: false,
        recommendedAction: canGenerate ? 'GENERATE_ROADMAP' : 'SET_GOAL_OR_GENERATE',
        roadmap: null,
      };
    }

    const items = await this.itemRepo.find({
      where: { roadmapId: roadmap.id },
      order: { weekNumber: 'ASC', orderIndex: 'ASC' },
    });

    const isOutdated = this.computeIsOutdated(roadmap, goal, profile);
    return {
      hasRoadmap: true,
      canGenerate,
      isOutdated,
      recommendedAction: isOutdated ? 'REBALANCE_ROADMAP' : null,
      roadmap: this.mapToRoadmapDetail(roadmap, items, getTodayDateVN()),
    };
  }

  async generateRoadmap(
    userId: string,
    dto: GenerateStudyRoadmapDto,
  ): Promise<StudyRoadmapResponseDto> {
    const todayVN = getTodayDateVN();
    const [goal, profile, partComps, skillComps] = await Promise.all([
      this.goalRepo.findOne({ where: { userId } }),
      this.profileRepo.findOne({ where: { userId } }),
      this.partCompRepo.find({
        where: { userId },
        order: { masteryScore: 'ASC', partNumber: 'ASC' },
      }),
      this.skillCompRepo.find({
        where: { userId },
        order: { masteryScore: 'ASC' },
      }),
    ]);

    const targetScore = goal?.targetScore ?? 650;
    const startingScore = profile?.estimatedTotalScore ?? goal?.currentScore ?? null;
    const dailyStudyMinutes = goal?.dailyStudyMinutes ?? 45;
    const weeklyStudyDays = goal?.weeklyStudyDays ?? 5;
    const focusMode = goal?.focusMode ?? LearningFocusMode.BALANCED;
    const totalWeeks = resolveDurationWeeks(
      dto.durationWeeks,
      goal?.targetExamDate ?? null,
      todayVN,
    );

    const weakPartNumbers = partComps
      .filter((p) => p.totalQuestions > 0 && p.masteryScore < WEAK_MASTERY_THRESHOLD)
      .map((p) => p.partNumber);
    const weakSkillIds = skillComps
      .filter((s) => s.totalQuestions > 0 && s.masteryScore < WEAK_MASTERY_THRESHOLD)
      .map((s) => s.skillId);

    const itemSpecs = generateRoadmapItems({
      totalWeeks,
      weeklyStudyDays,
      dailyStudyMinutes,
      focusMode,
      weakPartNumbers,
      weakSkillIds,
    });

    const startDate = todayVN;
    const endDate = addDaysDateVN(startDate, totalWeeks * 7 - 1);

    try {
      const { savedRoadmap, savedItems } = await this.dataSource.transaction(async (manager) => {
        // Serialize concurrent generate calls for the same user
        await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [userId]);

        await manager.query(
          `UPDATE "study_roadmaps"
           SET "status" = $1, "updated_at" = NOW()
           WHERE "user_id" = $2 AND "status" = $3`,
          [RoadmapStatus.ARCHIVED, userId, RoadmapStatus.ACTIVE],
        );

        const roadmapEntity = manager.create(StudyRoadmap, {
          userId,
          title: `Lộ trình TOEIC mục tiêu ${targetScore} điểm (${totalWeeks} tuần)`,
          status: RoadmapStatus.ACTIVE,
          startDate,
          endDate,
          totalWeeks,
          targetScoreSnapshot: targetScore,
          startingScoreSnapshot: startingScore,
          dailyStudyMinutesSnapshot: dailyStudyMinutes,
          weeklyStudyDaysSnapshot: weeklyStudyDays,
          completionPercentage: 0,
          completedItemsCount: 0,
          totalItemsCount: itemSpecs.length,
          generatedAt: new Date(),
        });
        const persistedRoadmap = await manager.save(StudyRoadmap, roadmapEntity);

        const itemEntities = itemSpecs.map((spec) =>
          manager.create(RoadmapItem, {
            roadmapId: persistedRoadmap.id,
            weekNumber: spec.weekNumber,
            orderIndex: spec.orderIndex,
            title: spec.title,
            description: spec.description,
            itemType: spec.itemType,
            targetPartNumbers: spec.targetPartNumbers,
            targetSkillIds: spec.targetSkillIds,
            estimatedMinutes: spec.estimatedMinutes,
            status: RoadmapItemStatus.PENDING,
            linkedSessionId: null,
            completedAt: null,
          }),
        );
        const persistedItems = await manager.save(RoadmapItem, itemEntities);

        return { savedRoadmap: persistedRoadmap, savedItems: persistedItems };
      });

      return {
        hasRoadmap: true,
        canGenerate: Boolean(goal || profile?.isInitialized),
        isOutdated: false,
        recommendedAction: null,
        roadmap: this.mapToRoadmapDetail(savedRoadmap, savedItems, todayVN),
      };
    } catch (error: unknown) {
      const driverError = (error as { driverError?: { code?: string; constraint?: string } } | null)
        ?.driverError;
      if (driverError?.code === '23505' && driverError?.constraint === ACTIVE_ROADMAP_INDEX) {
        throw new ConflictException({
          errorCode: 'ERR_ROADMAP_GENERATION_CONFLICT',
          message: 'Another roadmap generation request is already in progress',
        });
      }
      throw error;
    }
  }

  async updateItemStatus(
    userId: string,
    itemId: string,
    dto: UpdateRoadmapItemStatusDto,
  ): Promise<StudyRoadmapResponseDto> {
    const todayVN = getTodayDateVN();

    const { savedRoadmap, allItems } = await this.dataSource.transaction(async (manager) => {
      const item = await manager.findOne(RoadmapItem, { where: { id: itemId } });
      if (!item) {
        throw new NotFoundException({
          errorCode: 'ERR_ROADMAP_ITEM_NOT_FOUND',
          message: 'Roadmap item not found',
        });
      }

      const lockedRoadmap = await manager.findOne(StudyRoadmap, {
        where: { id: item.roadmapId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!lockedRoadmap || lockedRoadmap.userId !== userId) {
        throw new NotFoundException({
          errorCode: 'ERR_ROADMAP_ITEM_NOT_FOUND',
          message: 'Roadmap item not found',
        });
      }

      if (lockedRoadmap.status !== RoadmapStatus.ACTIVE) {
        throw new BadRequestException({
          errorCode: 'ERR_ROADMAP_NOT_ACTIVE',
          message: 'Cannot update items of a non-active roadmap',
        });
      }

      if (dto.version !== undefined && item.version !== dto.version) {
        throw new ConflictException({
          errorCode: 'ERR_OPTIMISTIC_LOCK_CONFLICT',
          message: 'Roadmap item was modified concurrently; please refresh and retry',
        });
      }

      item.status = dto.status;
      item.completedAt = dto.status === RoadmapItemStatus.COMPLETED ? new Date() : null;
      // Do NOT manually increment item.version — TypeORM @VersionColumn increments atomically
      await manager.save(RoadmapItem, item);

      const { items } = await this.recalculateAndSaveRoadmapProgress(manager, lockedRoadmap);
      return { savedRoadmap: lockedRoadmap, allItems: items };
    });

    const [goal, profile] = await Promise.all([
      this.goalRepo.findOne({ where: { userId } }),
      this.profileRepo.findOne({ where: { userId } }),
    ]);
    const isOutdated = this.computeIsOutdated(savedRoadmap, goal, profile);

    return {
      hasRoadmap: true,
      canGenerate: Boolean(goal || profile?.isInitialized),
      isOutdated,
      recommendedAction: isOutdated ? 'REBALANCE_ROADMAP' : null,
      roadmap: this.mapToRoadmapDetail(savedRoadmap, allItems, todayVN),
    };
  }

  async rebalanceRoadmap(userId: string): Promise<StudyRoadmapResponseDto> {
    const todayVN = getTodayDateVN();
    const [goal, profile, partComps, skillComps] = await Promise.all([
      this.goalRepo.findOne({ where: { userId } }),
      this.profileRepo.findOne({ where: { userId } }),
      this.partCompRepo.find({
        where: { userId },
        order: { masteryScore: 'ASC', partNumber: 'ASC' },
      }),
      this.skillCompRepo.find({
        where: { userId },
        order: { masteryScore: 'ASC' },
      }),
    ]);

    const focusMode = goal?.focusMode ?? LearningFocusMode.BALANCED;
    const weakPartNumbers = partComps
      .filter((p) => p.totalQuestions > 0 && p.masteryScore < WEAK_MASTERY_THRESHOLD)
      .map((p) => p.partNumber);
    const weakSkillIds = skillComps
      .filter((s) => s.totalQuestions > 0 && s.masteryScore < WEAK_MASTERY_THRESHOLD)
      .map((s) => s.skillId);
    const prioritizedParts = prioritizePartsForFocus(focusMode, weakPartNumbers);

    const { savedRoadmap, allItems } = await this.dataSource.transaction(async (manager) => {
      const lockedRoadmap = await manager.findOne(StudyRoadmap, {
        where: { userId, status: RoadmapStatus.ACTIVE },
        lock: { mode: 'pessimistic_write' },
      });

      if (!lockedRoadmap) {
        throw new NotFoundException({
          errorCode: 'ERR_ACTIVE_ROADMAP_NOT_FOUND',
          message: 'No active study roadmap found to rebalance',
        });
      }

      const items = await manager.find(RoadmapItem, {
        where: { roadmapId: lockedRoadmap.id },
        order: { weekNumber: 'ASC', orderIndex: 'ASC' },
      });

      const pendingItems = items.filter((i) => i.status === RoadmapItemStatus.PENDING);
      const modified = rebalancePendingItems(pendingItems, prioritizedParts, weakSkillIds);
      if (modified.length > 0) {
        await manager.save(RoadmapItem, modified);
      }

      if (goal?.targetScore) {
        lockedRoadmap.targetScoreSnapshot = goal.targetScore;
      }
      if (profile?.estimatedTotalScore != null) {
        lockedRoadmap.startingScoreSnapshot = profile.estimatedTotalScore;
      }
      await manager.save(StudyRoadmap, lockedRoadmap);

      return { savedRoadmap: lockedRoadmap, allItems: items };
    });

    return {
      hasRoadmap: true,
      canGenerate: Boolean(goal || profile?.isInitialized),
      isOutdated: false,
      recommendedAction: null,
      roadmap: this.mapToRoadmapDetail(savedRoadmap, allItems, todayVN),
    };
  }

  async handlePracticeCompleted(
    event: PracticeCompletedEvent,
  ): Promise<Record<string, unknown> | void> {
    if (!event.roadmapItemId || event.totalQuestions <= 0) {
      return undefined;
    }

    const minAnsweredRequired = Math.ceil(event.totalQuestions * 0.5);
    if (event.answeredCount < minAnsweredRequired) {
      return undefined;
    }

    return this.dataSource.transaction(async (manager) => {
      const item = await manager.findOne(RoadmapItem, { where: { id: event.roadmapItemId! } });
      if (!item) {
        return undefined;
      }

      const lockedRoadmap = await manager.findOne(StudyRoadmap, {
        where: { id: item.roadmapId },
        lock: { mode: 'pessimistic_write' },
      });

      if (
        !lockedRoadmap ||
        lockedRoadmap.userId !== event.userId ||
        lockedRoadmap.status !== RoadmapStatus.ACTIVE
      ) {
        return undefined;
      }

      // Idempotent guard: already completed or skipped -> no-op
      if (
        item.status === RoadmapItemStatus.COMPLETED ||
        item.status === RoadmapItemStatus.SKIPPED
      ) {
        return undefined;
      }

      item.status = RoadmapItemStatus.COMPLETED;
      item.linkedSessionId = event.sessionId;
      item.completedAt = event.completedAt;
      await manager.save(RoadmapItem, item);

      const { isRoadmapCompleted } = await this.recalculateAndSaveRoadmapProgress(
        manager,
        lockedRoadmap,
      );

      return {
        completedItemId: item.id,
        roadmapCompleted: isRoadmapCompleted,
      };
    });
  }

  private async recalculateAndSaveRoadmapProgress(
    manager: EntityManager,
    roadmap: StudyRoadmap,
  ): Promise<{ items: RoadmapItem[]; isRoadmapCompleted: boolean }> {
    const items = await manager.find(RoadmapItem, {
      where: { roadmapId: roadmap.id },
      order: { weekNumber: 'ASC', orderIndex: 'ASC' },
    });

    let completedCount = 0;
    let skippedCount = 0;
    let unfinishedCount = 0;

    for (const item of items) {
      if (item.status === RoadmapItemStatus.COMPLETED) {
        completedCount += 1;
      } else if (item.status === RoadmapItemStatus.SKIPPED) {
        skippedCount += 1;
      } else {
        unfinishedCount += 1;
      }
    }

    roadmap.totalItemsCount = items.length;
    roadmap.completedItemsCount = completedCount;
    roadmap.completionPercentage = calculateCompletionPercentage(
      items.length,
      completedCount,
      skippedCount,
    );

    const isRoadmapCompleted = items.length > 0 && unfinishedCount === 0;
    if (isRoadmapCompleted) {
      roadmap.status = RoadmapStatus.COMPLETED;
    }

    await manager.save(StudyRoadmap, roadmap);
    return { items, isRoadmapCompleted };
  }

  private computeIsOutdated(
    roadmap: StudyRoadmap,
    goal: LearningGoal | null,
    profile: StudentCompetencyProfile | null,
  ): boolean {
    if (
      goal &&
      Math.abs(goal.targetScore - roadmap.targetScoreSnapshot) >= OUTDATED_SCORE_DELTA_THRESHOLD
    ) {
      return true;
    }
    if (
      profile?.estimatedTotalScore != null &&
      roadmap.startingScoreSnapshot != null &&
      Math.abs(profile.estimatedTotalScore - roadmap.startingScoreSnapshot) >=
        OUTDATED_SCORE_DELTA_THRESHOLD
    ) {
      return true;
    }
    return false;
  }

  private mapToRoadmapDetail(
    roadmap: StudyRoadmap,
    items: RoadmapItem[],
    todayVN: string,
  ): StudyRoadmapDetailDto {
    const itemsByWeek = new Map<number, RoadmapItem[]>();
    for (const item of items) {
      const list = itemsByWeek.get(item.weekNumber) ?? [];
      list.push(item);
      itemsByWeek.set(item.weekNumber, list);
    }

    const weeks: StudyRoadmapWeekDto[] = Array.from(itemsByWeek.entries())
      .sort(([a], [b]) => a - b)
      .map(([weekNumber, weekItems]) => {
        const completed = weekItems.filter((i) => i.status === RoadmapItemStatus.COMPLETED).length;
        const skipped = weekItems.filter((i) => i.status === RoadmapItemStatus.SKIPPED).length;
        return {
          weekNumber,
          theme: buildWeekTheme(weekNumber, roadmap.totalWeeks, weekItems),
          completionPercentage: calculateCompletionPercentage(weekItems.length, completed, skipped),
          items: weekItems.map((i): RoadmapItemResponseDto => ({
            id: i.id,
            weekNumber: i.weekNumber,
            orderIndex: i.orderIndex,
            title: i.title,
            description: i.description ?? null,
            itemType: i.itemType,
            targetPartNumbers: i.targetPartNumbers ?? [],
            targetSkillIds: i.targetSkillIds ?? [],
            estimatedMinutes: i.estimatedMinutes,
            status: i.status,
            linkedSessionId: i.linkedSessionId ?? null,
            completedAt: i.completedAt ?? null,
            version: i.version,
          })),
        };
      });

    return {
      id: roadmap.id,
      title: roadmap.title,
      status: roadmap.status,
      startDate: String(roadmap.startDate).slice(0, 10),
      endDate: String(roadmap.endDate).slice(0, 10),
      totalWeeks: roadmap.totalWeeks,
      currentWeekNumber: computeCurrentWeekNumber(
        String(roadmap.startDate).slice(0, 10),
        roadmap.totalWeeks,
        todayVN,
      ),
      targetScoreSnapshot: roadmap.targetScoreSnapshot,
      startingScoreSnapshot: roadmap.startingScoreSnapshot ?? null,
      dailyStudyMinutesSnapshot: roadmap.dailyStudyMinutesSnapshot,
      weeklyStudyDaysSnapshot: roadmap.weeklyStudyDaysSnapshot,
      completionPercentage: roadmap.completionPercentage,
      completedItemsCount: roadmap.completedItemsCount,
      totalItemsCount: roadmap.totalItemsCount,
      version: roadmap.version,
      generatedAt: roadmap.generatedAt,
      weeks,
    };
  }
}
