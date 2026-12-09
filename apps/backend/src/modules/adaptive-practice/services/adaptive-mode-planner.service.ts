import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BAYESIAN_PRIOR_MEAN } from '../../competency/constants/competency-weights.constant';
import { StudentCompetencyProfile } from '../../competency/entities/student-competency-profile.entity';
import { StudentPartCompetency } from '../../competency/entities/student-part-competency.entity';
import { StudentSkillCompetency } from '../../competency/entities/student-skill-competency.entity';
import { LearningGoal } from '../../learning-goals/entities/learning-goal.entity';
import { LearningFocusMode } from '../../learning-goals/enums/learning-focus-mode.enum';
import { ReviewSchedule } from '../../review-schedule/entities/review-schedule.entity';
import { ReviewScheduleStatus } from '../../review-schedule/enums/review-schedule-status.enum';
import { RoadmapItem } from '../../study-roadmap/entities/roadmap-item.entity';
import { RoadmapStatus } from '../../study-roadmap/enums/roadmap-status.enum';
import { AdaptivePracticeMode } from '../enums/adaptive-practice-mode.enum';
import { getTodayDateVN } from '../utils/adaptive-difficulty-mixer.util';

export interface AdaptiveSelectionConfig {
  mode: AdaptivePracticeMode;
  targetQuestionCount: number;
  partNumbers?: number[];
  skillIds?: string[];
  roadmapItemId?: string;
  strictReviewOnly?: boolean;
}

export interface AdaptiveSelectionPlan {
  mode: AdaptivePracticeMode;
  targetQuestionCount: number;
  partNumbers: number[];
  skillIds: string[];
  dueReviewQuestionIds: string[];
  strictReviewOnly: boolean;
  masteryByPart: Map<number, number>;
  weakPartNumbers: number[];
  weakSkillIds: string[];
}

const ALL_PARTS = [1, 2, 3, 4, 5, 6, 7];
const LISTENING_PARTS = [1, 2, 3, 4];
const READING_PARTS = [5, 6, 7];
const WEAK_MASTERY_THRESHOLD = 0.65;

@Injectable()
export class AdaptiveModePlannerService {
  constructor(
    @InjectRepository(StudentCompetencyProfile)
    private readonly profileRepo: Repository<StudentCompetencyProfile>,
    @InjectRepository(StudentPartCompetency)
    private readonly partCompRepo: Repository<StudentPartCompetency>,
    @InjectRepository(StudentSkillCompetency)
    private readonly skillCompRepo: Repository<StudentSkillCompetency>,
    @InjectRepository(LearningGoal)
    private readonly goalRepo: Repository<LearningGoal>,
    @InjectRepository(ReviewSchedule)
    private readonly reviewRepo: Repository<ReviewSchedule>,
    @InjectRepository(RoadmapItem)
    private readonly roadmapItemRepo: Repository<RoadmapItem>,
  ) {}

  async buildPlan(userId: string, config: AdaptiveSelectionConfig): Promise<AdaptiveSelectionPlan> {
    const todayVN = getTodayDateVN();

    const [profile, partComps, skillComps, goal, dueReviews] = await Promise.all([
      this.profileRepo.findOne({ where: { userId } }),
      this.partCompRepo.find({
        where: { userId },
        order: { masteryScore: 'ASC', partNumber: 'ASC' },
      }),
      this.skillCompRepo.find({ where: { userId }, order: { masteryScore: 'ASC' } }),
      this.goalRepo.findOne({ where: { userId } }),
      this.reviewRepo
        .createQueryBuilder('r')
        .select('r.questionId', 'questionId')
        .where('r.user_id = :userId', { userId })
        .andWhere('r.status = :status', { status: ReviewScheduleStatus.ACTIVE })
        .andWhere('r.due_date <= :todayVN', { todayVN })
        .orderBy('r.due_date', 'ASC')
        .addOrderBy('r.lapse_count', 'DESC')
        .limit(config.targetQuestionCount * 2)
        .getRawMany<{ questionId: string }>(),
    ]);

    const masteryByPart = new Map<number, number>();
    for (const part of ALL_PARTS) {
      masteryByPart.set(part, BAYESIAN_PRIOR_MEAN);
    }
    if (profile?.isInitialized) {
      for (const pc of partComps) {
        masteryByPart.set(pc.partNumber, pc.masteryScore);
      }
    }

    const focusParts = this.getFocusParts(goal?.focusMode ?? LearningFocusMode.BALANCED);
    const weakPartNumbers = profile?.isInitialized
      ? partComps
          .filter((p) => p.totalQuestions > 0 && p.masteryScore < WEAK_MASTERY_THRESHOLD)
          .sort((a, b) => {
            const aInFocus = focusParts.includes(a.partNumber) ? 0 : 1;
            const bInFocus = focusParts.includes(b.partNumber) ? 0 : 1;
            if (aInFocus !== bInFocus) return aInFocus - bInFocus;
            if (a.masteryScore !== b.masteryScore) return a.masteryScore - b.masteryScore;
            return a.partNumber - b.partNumber;
          })
          .map((p) => p.partNumber)
      : [];

    const weakSkillIds = profile?.isInitialized
      ? skillComps
          .filter((s) => s.totalQuestions > 0 && s.masteryScore < WEAK_MASTERY_THRESHOLD)
          .map((s) => s.skillId)
      : [];

    const dueReviewQuestionIds = dueReviews.map((r) => r.questionId);

    switch (config.mode) {
      case AdaptivePracticeMode.PART_FOCUS:
        return {
          mode: config.mode,
          targetQuestionCount: config.targetQuestionCount,
          partNumbers: config.partNumbers?.length ? [...new Set(config.partNumbers)] : focusParts,
          skillIds: config.skillIds ?? [],
          dueReviewQuestionIds: [],
          strictReviewOnly: false,
          masteryByPart,
          weakPartNumbers,
          weakSkillIds,
        };

      case AdaptivePracticeMode.WEAK_SKILLS:
        return {
          mode: config.mode,
          targetQuestionCount: config.targetQuestionCount,
          partNumbers: weakPartNumbers.length > 0 ? weakPartNumbers : focusParts,
          skillIds: config.skillIds?.length ? config.skillIds : weakSkillIds,
          dueReviewQuestionIds: [],
          strictReviewOnly: false,
          masteryByPart,
          weakPartNumbers,
          weakSkillIds,
        };

      case AdaptivePracticeMode.REVIEW_DUE:
        return {
          mode: config.mode,
          targetQuestionCount: config.targetQuestionCount,
          partNumbers: weakPartNumbers.length > 0 ? weakPartNumbers : focusParts,
          skillIds: weakSkillIds,
          dueReviewQuestionIds,
          strictReviewOnly: config.strictReviewOnly === true,
          masteryByPart,
          weakPartNumbers,
          weakSkillIds,
        };

      case AdaptivePracticeMode.ROADMAP_ITEM: {
        const roadmapItem = await this.roadmapItemRepo.findOne({
          where: { id: config.roadmapItemId },
          relations: { roadmap: true },
        });
        if (
          !roadmapItem ||
          !roadmapItem.roadmap ||
          roadmapItem.roadmap.userId !== userId ||
          roadmapItem.roadmap.status !== RoadmapStatus.ACTIVE
        ) {
          throw new NotFoundException({
            errorCode: 'ERR_ROADMAP_ITEM_NOT_FOUND',
            message: 'Roadmap item not found or not in an active roadmap',
          });
        }
        const targetParts =
          Array.isArray(roadmapItem.targetPartNumbers) && roadmapItem.targetPartNumbers.length > 0
            ? roadmapItem.targetPartNumbers
            : focusParts;
        const targetSkills = Array.isArray(roadmapItem.targetSkillIds)
          ? roadmapItem.targetSkillIds
          : [];
        return {
          mode: config.mode,
          targetQuestionCount: config.targetQuestionCount,
          partNumbers: targetParts,
          skillIds: targetSkills,
          dueReviewQuestionIds: [],
          strictReviewOnly: false,
          masteryByPart,
          weakPartNumbers,
          weakSkillIds,
        };
      }

      case AdaptivePracticeMode.DAILY_RECOMMENDED:
      default: {
        const orderedParts = [
          ...weakPartNumbers,
          ...focusParts.filter((p) => !weakPartNumbers.includes(p)),
          ...ALL_PARTS.filter((p) => !weakPartNumbers.includes(p) && !focusParts.includes(p)),
        ];
        return {
          mode: AdaptivePracticeMode.DAILY_RECOMMENDED,
          targetQuestionCount: config.targetQuestionCount,
          partNumbers: orderedParts,
          skillIds: weakSkillIds,
          dueReviewQuestionIds,
          strictReviewOnly: false,
          masteryByPart,
          weakPartNumbers,
          weakSkillIds,
        };
      }
    }
  }

  private getFocusParts(focusMode: LearningFocusMode): number[] {
    if (focusMode === LearningFocusMode.LISTENING) {
      return [...LISTENING_PARTS];
    }
    if (focusMode === LearningFocusMode.READING) {
      return [...READING_PARTS];
    }
    return [...ALL_PARTS];
  }
}
