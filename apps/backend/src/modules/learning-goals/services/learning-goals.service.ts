import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  CompetencyProfileService,
  ProfileSummaryForGoals,
} from '../../competency/services/competency-profile.service';
import { UpsertLearningGoalDto } from '../dto/request/upsert-learning-goal.dto';
import {
  LearningGoalItemDto,
  LearningGoalResponseDto,
} from '../dto/response/learning-goal-response.dto';
import { LearningGoal } from '../entities/learning-goal.entity';
import { LearningFocusMode } from '../enums/learning-focus-mode.enum';

const MIN_TOEIC_SCORE = 10;
const MAX_TOEIC_SCORE = 990;
const TOEIC_SCORE_STEP = 5;
const DEFAULT_DAILY_STUDY_MINUTES = 45;
const DEFAULT_WEEKLY_STUDY_DAYS = 5;
const DEFAULT_FOCUS_MODE = LearningFocusMode.BALANCED;
const MIN_EXAM_DATE_OFFSET_DAYS = 7;
const MAX_EXAM_DATE_OFFSET_YEARS = 3;
const MS_PER_DAY = 86_400_000;

interface UpsertedLearningGoalRow {
  id: string;
  currentScore: number | null;
  targetScore: number;
  targetExamDate: string | Date | null;
  dailyStudyMinutes: number;
  weeklyStudyDays: number;
  focusMode: LearningFocusMode;
  version: number;
  updatedAt: Date | string;
}

@Injectable()
export class LearningGoalsService {
  constructor(
    @InjectRepository(LearningGoal)
    private readonly learningGoalRepo: Repository<LearningGoal>,
    private readonly competencyProfileService: CompetencyProfileService,
  ) {}

  async getMyGoal(userId: string): Promise<LearningGoalResponseDto> {
    const [goal, competencySummary] = await Promise.all([
      this.learningGoalRepo.findOne({ where: { userId } }),
      this.competencyProfileService.getProfileSummaryForGoals(userId),
    ]);

    if (!goal) {
      return this.buildResponse(null, competencySummary);
    }

    const mappedGoal: LearningGoalItemDto = {
      id: goal.id,
      currentScore: goal.currentScore ?? null,
      targetScore: goal.targetScore,
      targetExamDate: this.normalizeDateOnly(goal.targetExamDate),
      dailyStudyMinutes: goal.dailyStudyMinutes,
      weeklyStudyDays: goal.weeklyStudyDays,
      focusMode: goal.focusMode,
      version: goal.version,
      updatedAt: goal.updatedAt,
    };

    return this.buildResponse(mappedGoal, competencySummary);
  }

  async upsertMyGoal(userId: string, dto: UpsertLearningGoalDto): Promise<LearningGoalResponseDto> {
    this.validateToeicScore(dto.targetScore, 'targetScore');

    const currentScore = dto.currentScore ?? null;
    if (currentScore !== null) {
      this.validateToeicScore(currentScore, 'currentScore');
      if (dto.targetScore < currentScore) {
        throw new BadRequestException({
          errorCode: 'ERR_TARGET_SCORE_BELOW_CURRENT',
          message: 'Điểm mục tiêu (targetScore) không được thấp hơn điểm hiện tại (currentScore)',
        });
      }
    }

    const targetExamDate = dto.targetExamDate ?? null;
    if (targetExamDate !== null) {
      this.validateTargetExamDate(targetExamDate);
    }

    const dailyStudyMinutes = dto.dailyStudyMinutes ?? DEFAULT_DAILY_STUDY_MINUTES;
    const weeklyStudyDays = dto.weeklyStudyDays ?? DEFAULT_WEEKLY_STUDY_DAYS;
    const focusMode = dto.focusMode ?? DEFAULT_FOCUS_MODE;

    const rawResult = await this.learningGoalRepo.query<
      UpsertedLearningGoalRow[] | [UpsertedLearningGoalRow[], number]
    >(
      `INSERT INTO "learning_goals" (
         "user_id",
         "current_score",
         "target_score",
         "target_exam_date",
         "daily_study_minutes",
         "weekly_study_days",
         "focus_mode",
         "version"
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, 1)
       ON CONFLICT ("user_id")
       DO UPDATE SET
         "current_score" = EXCLUDED."current_score",
         "target_score" = EXCLUDED."target_score",
         "target_exam_date" = EXCLUDED."target_exam_date",
         "daily_study_minutes" = EXCLUDED."daily_study_minutes",
         "weekly_study_days" = EXCLUDED."weekly_study_days",
         "focus_mode" = EXCLUDED."focus_mode",
         "version" = "learning_goals"."version" + 1,
         "updated_at" = NOW()
       RETURNING
         "id",
         "current_score" AS "currentScore",
         "target_score" AS "targetScore",
         TO_CHAR("target_exam_date", 'YYYY-MM-DD') AS "targetExamDate",
         "daily_study_minutes" AS "dailyStudyMinutes",
         "weekly_study_days" AS "weeklyStudyDays",
         "focus_mode" AS "focusMode",
         "version",
         "updated_at" AS "updatedAt"`,
      [
        userId,
        currentScore,
        dto.targetScore,
        targetExamDate,
        dailyStudyMinutes,
        weeklyStudyDays,
        focusMode,
      ],
    );

    const rows = (
      Array.isArray(rawResult) && Array.isArray(rawResult[0]) ? rawResult[0] : rawResult
    ) as UpsertedLearningGoalRow[];
    const upserted = rows[0];
    if (!upserted) {
      throw new InternalServerErrorException('Không thể lưu mục tiêu học tập');
    }

    const competencySummary = await this.competencyProfileService.getProfileSummaryForGoals(userId);

    const mappedGoal: LearningGoalItemDto = {
      id: upserted.id,
      currentScore: upserted.currentScore === null ? null : Number(upserted.currentScore),
      targetScore: Number(upserted.targetScore),
      targetExamDate: this.normalizeDateOnly(upserted.targetExamDate),
      dailyStudyMinutes: Number(upserted.dailyStudyMinutes),
      weeklyStudyDays: Number(upserted.weeklyStudyDays),
      focusMode: upserted.focusMode,
      version: Number(upserted.version),
      updatedAt:
        upserted.updatedAt instanceof Date ? upserted.updatedAt : new Date(upserted.updatedAt),
    };

    return this.buildResponse(mappedGoal, competencySummary);
  }

  private validateToeicScore(score: number, fieldName: 'targetScore' | 'currentScore'): void {
    if (
      !Number.isInteger(score) ||
      score < MIN_TOEIC_SCORE ||
      score > MAX_TOEIC_SCORE ||
      score % TOEIC_SCORE_STEP !== 0
    ) {
      throw new BadRequestException({
        errorCode: 'ERR_INVALID_TOEIC_SCORE',
        message: `${fieldName} phải là số nguyên trong đoạn [${MIN_TOEIC_SCORE}, ${MAX_TOEIC_SCORE}] và chia hết cho ${TOEIC_SCORE_STEP}`,
      });
    }
  }

  private validateTargetExamDate(dateStr: string): void {
    const targetUtcMs = this.parseStrictUtcDateOnly(dateStr);
    const now = new Date();
    const todayYear = now.getUTCFullYear();
    const todayMonth = now.getUTCMonth();
    const todayDate = now.getUTCDate();

    const minAllowedMs = Date.UTC(todayYear, todayMonth, todayDate + MIN_EXAM_DATE_OFFSET_DAYS);
    const maxAllowedMs = this.addUtcYears(
      todayYear,
      todayMonth,
      todayDate,
      MAX_EXAM_DATE_OFFSET_YEARS,
    );

    if (targetUtcMs < minAllowedMs || targetUtcMs > maxAllowedMs) {
      throw new BadRequestException({
        errorCode: 'ERR_INVALID_TARGET_EXAM_DATE',
        message: `targetExamDate phải nằm trong khoảng từ ${MIN_EXAM_DATE_OFFSET_DAYS} ngày đến ${MAX_EXAM_DATE_OFFSET_YEARS} năm kể từ hôm nay (UTC)`,
      });
    }
  }

  private parseStrictUtcDateOnly(dateStr: string): number {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    if (!match) {
      throw new BadRequestException({
        errorCode: 'ERR_INVALID_TARGET_EXAM_DATE',
        message: 'targetExamDate phải có định dạng YYYY-MM-DD hợp lệ',
      });
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const utcMs = Date.UTC(year, month - 1, day);
    const check = new Date(utcMs);

    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day
    ) {
      throw new BadRequestException({
        errorCode: 'ERR_INVALID_TARGET_EXAM_DATE',
        message: 'targetExamDate không phải ngày lịch hợp lệ',
      });
    }

    return utcMs;
  }

  private addUtcYears(year: number, monthIndex: number, day: number, years: number): number {
    const targetYear = year + years;
    const maxDayInTargetMonth = new Date(Date.UTC(targetYear, monthIndex + 1, 0)).getUTCDate();
    const clampedDay = Math.min(day, maxDayInTargetMonth);
    return Date.UTC(targetYear, monthIndex, clampedDay);
  }

  private normalizeDateOnly(value: string | Date | null | undefined): string | null {
    if (value == null) {
      return null;
    }
    if (typeof value === 'string') {
      return value.slice(0, 10);
    }
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, '0');
    const d = String(value.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private computeDaysRemainingUtc(targetExamDate: string | null): number | null {
    if (!targetExamDate) {
      return null;
    }
    const targetUtcMs = this.parseStrictUtcDateOnly(targetExamDate);
    const now = new Date();
    const todayUtcMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    return Math.max(0, Math.floor((targetUtcMs - todayUtcMs) / MS_PER_DAY));
  }

  private buildResponse(
    goal: LearningGoalItemDto | null,
    competencySummary: ProfileSummaryForGoals,
  ): LearningGoalResponseDto {
    const effectiveCurrentScore =
      competencySummary.estimatedTotalScore ?? goal?.currentScore ?? null;
    const shouldTakePlacementTest = !competencySummary.isInitialized;

    if (!goal) {
      return {
        hasGoal: false,
        goal: null,
        competencySummary,
        derived: {
          effectiveCurrentScore,
          scoreGap: null,
          daysRemaining: null,
          isTargetAchieved: false,
          shouldTakePlacementTest,
        },
      };
    }

    const scoreGap =
      effectiveCurrentScore !== null ? Math.max(0, goal.targetScore - effectiveCurrentScore) : null;
    const isTargetAchieved =
      effectiveCurrentScore !== null && effectiveCurrentScore >= goal.targetScore;
    const daysRemaining = this.computeDaysRemainingUtc(goal.targetExamDate);

    return {
      hasGoal: true,
      goal,
      competencySummary,
      derived: {
        effectiveCurrentScore,
        scoreGap,
        daysRemaining,
        isTargetAchieved,
        shouldTakePlacementTest,
      },
    };
  }
}
