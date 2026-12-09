import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ExamAttemptAnswer } from '../../exam-attempts/entities/exam-attempt-answer.entity';
import { Question } from '../../questions/entities/question.entity';
import { QuestionDifficulty } from '../../questions/enums/question-difficulty.enum';
import { QuestionStatus } from '../../questions/enums/question-status.enum';
import { AdaptivePracticeItem } from '../entities/adaptive-practice-item.entity';
import { AdaptivePracticeMode } from '../enums/adaptive-practice-mode.enum';
import { AdaptiveSelectionReason } from '../enums/adaptive-selection-reason.enum';
import {
  allocateDifficultyCounts,
  normalizeDifficulty,
} from '../utils/adaptive-difficulty-mixer.util';
import { AdaptiveSelectionPlan } from './adaptive-mode-planner.service';

export interface PickerOption {
  id: string;
  label: string;
  content: string | null;
  isCorrect: boolean;
  position: number;
}

export interface PickerCandidate {
  questionId: string;
  questionGroupId: string | null;
  groupOrder: number | null;
  partNumber: number;
  difficulty: QuestionDifficulty | null;
  status: QuestionStatus;
  skillIds: string[];
  options: PickerOption[];
}

export interface RecentlySeenContext {
  seen14d: Set<string>;
  seen3d: Set<string>;
  wrongQuestionIds: Set<string>;
}

export interface PickedCandidate {
  candidate: PickerCandidate;
  reason: AdaptiveSelectionReason;
}

const GROUP_PARTS = new Set([3, 4, 6, 7]);
const MAX_GROUP_OVERSHOOT = 3;

@Injectable()
export class AdaptiveGroupAwarePickerService {
  constructor(
    @InjectRepository(Question)
    private readonly questionRepo: Repository<Question>,
    @InjectRepository(ExamAttemptAnswer)
    private readonly attemptAnswerRepo: Repository<ExamAttemptAnswer>,
    @InjectRepository(AdaptivePracticeItem)
    private readonly practiceItemRepo: Repository<AdaptivePracticeItem>,
  ) {}

  async loadRecentlySeen(userId: string): Promise<RecentlySeenContext> {
    const now = Date.now();
    const cutoff14d = new Date(now - 14 * 24 * 60 * 60 * 1000);
    const cutoff3d = new Date(now - 3 * 24 * 60 * 60 * 1000);

    const [examRows, practiceRows] = await Promise.all([
      this.attemptAnswerRepo
        .createQueryBuilder('a')
        .innerJoin('a.attempt', 'att')
        .select('a.question_id', 'questionId')
        .addSelect('a.answered_at', 'answeredAt')
        .addSelect('a.is_correct', 'isCorrect')
        .where('att.user_id = :userId', { userId })
        .andWhere('a.answered_at >= :cutoff14d', { cutoff14d })
        .getRawMany<{ questionId: string; answeredAt: Date | string; isCorrect: boolean | null }>(),
      this.practiceItemRepo
        .createQueryBuilder('i')
        .innerJoin('i.session', 's')
        .select('i.question_id', 'questionId')
        .addSelect('i.answered_at', 'answeredAt')
        .addSelect('i.is_correct', 'isCorrect')
        .where('s.user_id = :userId', { userId })
        .andWhere('i.answered_at >= :cutoff14d', { cutoff14d })
        .getRawMany<{ questionId: string; answeredAt: Date | string; isCorrect: boolean | null }>(),
    ]);

    const seen14d = new Set<string>();
    const seen3d = new Set<string>();
    const wrongQuestionIds = new Set<string>();

    for (const row of [...examRows, ...practiceRows]) {
      if (!row.questionId) continue;
      seen14d.add(row.questionId);
      const ts = new Date(row.answeredAt).getTime();
      if (ts >= cutoff3d.getTime()) {
        seen3d.add(row.questionId);
      }
      if (row.isCorrect === false) {
        wrongQuestionIds.add(row.questionId);
      }
    }

    return { seen14d, seen3d, wrongQuestionIds };
  }

  async loadPublishedCandidates(plan: AdaptiveSelectionPlan): Promise<PickerCandidate[]> {
    const qb = this.questionRepo
      .createQueryBuilder('q')
      .innerJoinAndSelect('q.part', 'part')
      .leftJoinAndSelect('q.options', 'options')
      .leftJoinAndSelect('q.skills', 'skills')
      .where('q.status = :status', { status: QuestionStatus.PUBLISHED });

    if (plan.mode === AdaptivePracticeMode.REVIEW_DUE && plan.strictReviewOnly) {
      if (plan.dueReviewQuestionIds.length === 0) {
        return [];
      }
      qb.andWhere('q.id IN (:...dueIds)', { dueIds: plan.dueReviewQuestionIds });
    } else if (plan.mode === AdaptivePracticeMode.PART_FOCUS && plan.partNumbers.length > 0) {
      qb.andWhere('part.part_number IN (:...partNumbers)', { partNumbers: plan.partNumbers });
    }

    const questions = await qb.getMany();
    return questions.map((q) => ({
      questionId: q.id,
      questionGroupId: q.questionGroupId ?? null,
      groupOrder: q.groupOrder ?? null,
      partNumber: q.part?.partNumber ?? 0,
      difficulty: q.difficulty ?? null,
      status: q.status,
      skillIds: Array.isArray(q.skills) ? q.skills.map((s) => s.id) : [],
      options: Array.isArray(q.options)
        ? q.options.map((o) => ({
            id: o.id,
            label: o.label,
            content: o.content ?? null,
            isCorrect: o.isCorrect === true,
            position: o.position,
          }))
        : [],
    }));
  }

  pickWithRelaxation(
    rawCandidates: PickerCandidate[],
    plan: AdaptiveSelectionPlan,
    recent: RecentlySeenContext,
  ): PickedCandidate[] {
    const validUnits = this.buildValidSelectionUnits(rawCandidates);
    const selected: PickedCandidate[] = [];
    const usedQuestionIds = new Set<string>();
    const usedGroupIds = new Set<string>();
    const target = plan.targetQuestionCount;
    const dueSet = new Set(plan.dueReviewQuestionIds);
    const preferredPartSet = new Set(plan.partNumbers);
    const weakPartSet = new Set(plan.weakPartNumbers);
    const weakSkillSet = new Set(plan.weakSkillIds);

    const addUnit = (unit: PickerCandidate[], reason: AdaptiveSelectionReason): boolean => {
      if (unit.some((c) => usedQuestionIds.has(c.questionId))) {
        return false;
      }
      const groupId = unit[0]?.questionGroupId;
      if (groupId && usedGroupIds.has(groupId)) {
        return false;
      }
      if (selected.length > 0 && selected.length + unit.length > target + MAX_GROUP_OVERSHOOT) {
        return false;
      }
      for (const c of unit) {
        usedQuestionIds.add(c.questionId);
        selected.push({ candidate: c, reason });
      }
      if (groupId) {
        usedGroupIds.add(groupId);
      }
      return true;
    };

    // Step 1: Due review questions (always bypass 14d anti-repetition)
    if (dueSet.size > 0) {
      const reviewCap =
        plan.mode === AdaptivePracticeMode.REVIEW_DUE
          ? target
          : Math.max(1, Math.floor(target * 0.3));
      for (const unit of validUnits) {
        if (selected.length >= reviewCap) break;
        if (unit.some((c) => dueSet.has(c.questionId))) {
          addUnit(unit, AdaptiveSelectionReason.REVIEW_DUE);
        }
      }
      if (plan.mode === AdaptivePracticeMode.REVIEW_DUE && plan.strictReviewOnly) {
        return selected;
      }
    }

    const avgMastery = this.computeAverageMastery(plan);
    const diffBudget = allocateDifficultyCounts(Math.max(0, target - selected.length), avgMastery);
    const diffUsed: Record<QuestionDifficulty, number> = {
      [QuestionDifficulty.EASY]: 0,
      [QuestionDifficulty.MEDIUM]: 0,
      [QuestionDifficulty.HARD]: 0,
    };

    const scoreUnit = (unit: PickerCandidate[], prioritizeWrong: boolean): number => {
      let score = 0;
      const partNumber = unit[0].partNumber;
      const partIdx = plan.partNumbers.indexOf(partNumber);
      if (partIdx >= 0) {
        score += 100 - partIdx * 5;
      }
      if (weakPartSet.has(partNumber)) score += 30;
      if (unit.some((c) => c.skillIds.some((sid) => weakSkillSet.has(sid)))) score += 25;
      if (
        plan.skillIds.length > 0 &&
        unit.some((c) => c.skillIds.some((sid) => plan.skillIds.includes(sid)))
      ) {
        score += 20;
      }
      if (prioritizeWrong && unit.some((c) => recent.wrongQuestionIds.has(c.questionId))) {
        score += 40;
      }
      return score;
    };

    const inferReason = (unit: PickerCandidate[]): AdaptiveSelectionReason => {
      if (unit.some((c) => c.skillIds.some((sid) => weakSkillSet.has(sid)))) {
        return AdaptiveSelectionReason.WEAK_SKILL;
      }
      if (weakPartSet.has(unit[0].partNumber)) {
        return AdaptiveSelectionReason.WEAK_PART;
      }
      if (preferredPartSet.has(unit[0].partNumber)) {
        return AdaptiveSelectionReason.DIFFICULTY_PROGRESSION;
      }
      return AdaptiveSelectionReason.EXPLORATION;
    };

    const runPass = (options: {
      enforceDifficulty: boolean;
      excludeSet: Set<string> | null;
      prioritizeWrong: boolean;
      requirePreferredPart: boolean;
    }): void => {
      const scored = validUnits
        .filter((unit) => {
          if (unit.some((c) => usedQuestionIds.has(c.questionId))) return false;
          if (
            options.requirePreferredPart &&
            preferredPartSet.size > 0 &&
            !preferredPartSet.has(unit[0].partNumber)
          ) {
            return false;
          }
          if (options.excludeSet && unit.some((c) => options.excludeSet!.has(c.questionId))) {
            return false;
          }
          return true;
        })
        .map((unit) => ({ unit, score: scoreUnit(unit, options.prioritizeWrong) }))
        .sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          return a.unit[0].questionId.localeCompare(b.unit[0].questionId);
        });

      for (const { unit } of scored) {
        if (selected.length >= target) break;
        const unitDiff = normalizeDifficulty(unit[0].difficulty);
        if (options.enforceDifficulty) {
          const cap =
            unitDiff === QuestionDifficulty.EASY
              ? diffBudget.easy
              : unitDiff === QuestionDifficulty.HARD
                ? diffBudget.hard
                : diffBudget.medium;
          if (diffUsed[unitDiff] >= cap) {
            continue;
          }
        }
        if (addUnit(unit, inferReason(unit))) {
          diffUsed[unitDiff] += unit.length;
        }
      }
    };

    const strictParts = plan.mode === AdaptivePracticeMode.PART_FOCUS;

    // Pass 0: Strict difficulty + 14-day anti-repetition
    runPass({
      enforceDifficulty: true,
      excludeSet: recent.seen14d,
      prioritizeWrong: false,
      requirePreferredPart: true,
    });

    // Tier 1 Relaxation: Relax difficulty filter, keep 14-day anti-repetition
    if (selected.length < target) {
      runPass({
        enforceDifficulty: false,
        excludeSet: recent.seen14d,
        prioritizeWrong: false,
        requirePreferredPart: true,
      });
    }
    if (selected.length < target && !strictParts) {
      runPass({
        enforceDifficulty: false,
        excludeSet: recent.seen14d,
        prioritizeWrong: false,
        requirePreferredPart: false,
      });
    }

    // Tier 2 Relaxation: Relax 14-day window to 3-day window, prioritizing previously wrong questions
    if (selected.length < target) {
      runPass({
        enforceDifficulty: false,
        excludeSet: recent.seen3d,
        prioritizeWrong: true,
        requirePreferredPart: strictParts,
      });
    }

    // Tier 3 Relaxation: Drop anti-repetition window completely to return available >= 1
    if (selected.length < target) {
      runPass({
        enforceDifficulty: false,
        excludeSet: null,
        prioritizeWrong: true,
        requirePreferredPart: strictParts,
      });
    }

    return selected;
  }

  private buildValidSelectionUnits(candidates: PickerCandidate[]): PickerCandidate[][] {
    const singles: PickerCandidate[][] = [];
    const grouped = new Map<string, PickerCandidate[]>();

    for (const candidate of candidates) {
      if (candidate.status !== QuestionStatus.PUBLISHED) {
        continue;
      }
      const hasCorrectOption = candidate.options.some((o) => o.isCorrect);
      if (GROUP_PARTS.has(candidate.partNumber) && candidate.questionGroupId) {
        const list = grouped.get(candidate.questionGroupId) ?? [];
        list.push(candidate);
        grouped.set(candidate.questionGroupId, list);
      } else if (!GROUP_PARTS.has(candidate.partNumber) && !candidate.questionGroupId) {
        if (hasCorrectOption) {
          singles.push([candidate]);
        }
      }
    }

    const validGroups: PickerCandidate[][] = [];
    for (const items of grouped.values()) {
      // Every child question in the group must be published and have a valid correctOption
      const allValid = items.every(
        (c) => c.status === QuestionStatus.PUBLISHED && c.options.some((o) => o.isCorrect),
      );
      if (!allValid || items.length === 0) {
        continue;
      }
      items.sort((a, b) => {
        const orderA = a.groupOrder ?? Number.MAX_SAFE_INTEGER;
        const orderB = b.groupOrder ?? Number.MAX_SAFE_INTEGER;
        if (orderA !== orderB) return orderA - orderB;
        return a.questionId.localeCompare(b.questionId);
      });
      validGroups.push(items);
    }

    return [...singles, ...validGroups];
  }

  private computeAverageMastery(plan: AdaptiveSelectionPlan): number {
    const parts = plan.partNumbers.length > 0 ? plan.partNumbers : [1, 2, 3, 4, 5, 6, 7];
    let sum = 0;
    for (const part of parts) {
      sum += plan.masteryByPart.get(part) ?? 0.5;
    }
    return sum / parts.length;
  }
}
