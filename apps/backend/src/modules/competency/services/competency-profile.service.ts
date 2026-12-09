import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { AdaptivePracticeItem } from '../../adaptive-practice/entities/adaptive-practice-item.entity';
import { AdaptivePracticeSession } from '../../adaptive-practice/entities/adaptive-practice-session.entity';
import { AdaptivePracticeStatus } from '../../adaptive-practice/enums/adaptive-practice-status.enum';
import { ExamAttemptAnswer } from '../../exam-attempts/entities/exam-attempt-answer.entity';
import { ExamAttemptSnapshot } from '../../exam-attempts/entities/exam-attempt-snapshot.entity';
import { ExamAttempt } from '../../exam-attempts/entities/exam-attempt.entity';
import { ExamAttemptStatus } from '../../exam-attempts/enums/exam-attempt-status.enum';
import { PartPracticeMode } from '../../exam-attempts/enums/part-practice-mode.enum';
import { Exam } from '../../exams/entities/exam.entity';
import { ExamType } from '../../exams/enums/exam-type.enum';
import { Question } from '../../questions/entities/question.entity';
import { ToeicPart } from '../../questions/entities/toeic-part.entity';
import {
  BAYESIAN_PRIOR_MEAN,
  LAZY_BACKFILL_LIMIT,
  MAX_WEAK_STRONG_PARTS,
  MAX_WEAK_STRONG_SKILLS,
  PART_CONFIDENCE_TAU,
  SKILL_CONFIDENCE_TAU,
  TOEIC_PART_NUMBERS,
} from '../constants/competency-weights.constant';
import { QueryCompetencyHistoryDto } from '../dto/request/query-competency-history.dto';
import {
  CompetencyUpdateLogDto,
  PaginatedCompetencyHistoryResponseDto,
} from '../dto/response/competency-history-response.dto';
import {
  CompetencyProfileResponseDto,
  PartCompetencyItemDto,
  SkillCompetencyItemDto,
} from '../dto/response/competency-profile-response.dto';
import { CompetencyUpdateLog } from '../entities/competency-update-log.entity';
import { StudentCompetencyProfile } from '../entities/student-competency-profile.entity';
import { StudentPartCompetency } from '../entities/student-part-competency.entity';
import { StudentSkillCompetency } from '../entities/student-skill-competency.entity';
import { CompetencyLevel } from '../enums/competency-level.enum';
import { CompetencyTriggerType } from '../enums/competency-trigger-type.enum';
import { CompetencyDeltaSummaryItem } from '../interfaces/competency-delta-summary.interface';
import {
  CompetencyCalculatorService,
  WeightedQuestionOutcome,
} from './competency-calculator.service';

interface CompetencyBucketAccumulator {
  total: number;
  correct: number;
  wrong: number;
  skipped: number;
  totalTimeSeconds: number;
  outcomes: WeightedQuestionOutcome[];
}

export interface ProfileSummaryForGoals {
  isInitialized: boolean;
  estimatedTotalScore: number | null;
}

export interface CompetencyPracticeDeltaResult {
  beforeEstimatedTotalScore: number | null;
  afterEstimatedTotalScore: number | null;
  scoreDelta: number | null;
  beforeOverallMastery: number;
  afterOverallMastery: number;
  deltaSummary: CompetencyDeltaSummaryItem[];
}

const LOG_UNIQUE_CONSTRAINT = 'UQ_competency_logs_attempt_id';
const PRACTICE_LOG_UNIQUE_CONSTRAINT = 'UQ_competency_logs_practice_session_id';

@Injectable()
export class CompetencyProfileService {
  private readonly logger = new Logger(CompetencyProfileService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly calculator: CompetencyCalculatorService,
    @InjectRepository(StudentCompetencyProfile)
    private readonly profileRepo: Repository<StudentCompetencyProfile>,
    @InjectRepository(StudentPartCompetency)
    private readonly partCompRepo: Repository<StudentPartCompetency>,
    @InjectRepository(StudentSkillCompetency)
    private readonly skillCompRepo: Repository<StudentSkillCompetency>,
    @InjectRepository(CompetencyUpdateLog)
    private readonly logRepo: Repository<CompetencyUpdateLog>,
    @InjectRepository(ExamAttempt)
    private readonly attemptRepo: Repository<ExamAttempt>,
    @InjectRepository(AdaptivePracticeSession)
    private readonly practiceSessionRepo?: Repository<AdaptivePracticeSession>,
  ) {}

  /**
   * Concurrency & Idempotency Flow (UC30 / UC31, D2-R1, D3-R2):
   *
   *   preCheck(ExamAttempt)
   *     | (missing / not submitted|timed_out / gradedAt=null) -> return false
   *     v
   *   try {
   *     dataSource.transaction(manager):
   *       1. Upsert-then-Lock: INSERT profile ON CONFLICT DO NOTHING -> SELECT ... FOR UPDATE
   *       2. Post-Lock Idempotency: re-check attempt & CompetencyUpdateLog(attemptId) -> return false
   *       3. Snapshot LEFT JOIN Answers -> compute Part (1..7) & Skill metrics
   *       4. Save 4 tables atomically (UC30: version=1, beforeOverallMastery=0.5000; UC31: version+1)
   *       5. return true
   *   } catch (err) {
   *     // Outer-TX PG 23505 guard (prevents PG 25P02 aborted transaction):
   *     // ONLY swallow UQ_competency_logs_attempt_id -> return false; rethrow all other errors
   *   }
   */
  async processGradedAttempt(attemptId: string): Promise<boolean> {
    const preCheckAttempt = await this.attemptRepo.findOne({
      where: { id: attemptId },
    });

    if (!this.isEligibleGradedAttempt(preCheckAttempt)) {
      return false;
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        await manager.query(
          `INSERT INTO "student_competency_profiles" ("user_id", "is_initialized")
           VALUES ($1, false)
           ON CONFLICT ("user_id") DO NOTHING`,
          [preCheckAttempt.userId],
        );

        const lockedProfile = await manager.findOne(StudentCompetencyProfile, {
          where: { userId: preCheckAttempt.userId },
          lock: { mode: 'pessimistic_write' },
        });

        if (!lockedProfile) {
          throw new InternalServerErrorException(
            `Unable to lock competency profile for user ${preCheckAttempt.userId}`,
          );
        }

        const attempt = await manager.findOne(ExamAttempt, {
          where: { id: attemptId },
        });
        if (!this.isEligibleGradedAttempt(attempt)) {
          return false;
        }

        const existingLog = await manager.findOne(CompetencyUpdateLog, {
          where: { attemptId: attempt.id },
          select: { id: true },
        });
        if (existingLog) {
          return false;
        }

        const snapshot = await manager.findOne(ExamAttemptSnapshot, {
          where: { attemptId: attempt.id },
        });
        if (
          !snapshot ||
          !Array.isArray(snapshot.shuffledQuestions) ||
          snapshot.shuffledQuestions.length === 0
        ) {
          throw new InternalServerErrorException(
            `Missing or empty exam attempt snapshot for attempt ${attempt.id}`,
          );
        }

        const [answers, exam, toeicParts] = await Promise.all([
          manager.find(ExamAttemptAnswer, { where: { attemptId: attempt.id } }),
          // Never filter exams.isDeleted = false so archived exams remain scoreable
          manager.findOne(Exam, { where: { id: attempt.examId } }),
          manager.find(ToeicPart, { order: { partNumber: 'ASC' } }),
        ]);

        const answerByQuestionId = new Map<string, ExamAttemptAnswer>();
        for (const answer of answers) {
          answerByQuestionId.set(answer.questionId, answer);
        }

        const questionIds = snapshot.shuffledQuestions
          .map((q) => String(q.id ?? ''))
          .filter((id) => id.length > 0);

        // Questions have no is_deleted column; never filter status
        const questions =
          questionIds.length > 0
            ? await manager.find(Question, {
                where: { id: In(questionIds) },
                relations: { skills: true, part: true },
              })
            : [];

        const questionById = new Map<string, Question>();
        for (const question of questions) {
          questionById.set(question.id, question);
        }

        const answerKey = snapshot.answerKeySnapshot ?? {};
        const partAccumulators = new Map<number, CompetencyBucketAccumulator>();
        const skillAccumulators = new Map<string, CompetencyBucketAccumulator>();

        for (const rawQuestion of snapshot.shuffledQuestions) {
          const questionId = String(rawQuestion.id ?? '');
          const question = questionById.get(questionId);
          const answer = answerByQuestionId.get(questionId);
          const partNumber = Number(rawQuestion.partNumber ?? question?.part?.partNumber ?? 0);
          const timeSpentSeconds = Math.max(0, Number(answer?.timeSpentSeconds ?? 0));

          let outcome: 'correct' | 'wrong' | 'skipped';
          if (!answer || answer.selectedOptionId == null) {
            outcome = 'skipped';
          } else if (
            answer.isCorrect === true ||
            (answer.isCorrect == null &&
              answerKey[questionId] != null &&
              answer.selectedOptionId === answerKey[questionId])
          ) {
            outcome = 'correct';
          } else {
            outcome = 'wrong';
          }

          const weightedOutcome: WeightedQuestionOutcome = {
            isCorrect: outcome === 'correct',
            difficulty: question?.difficulty ?? null,
          };

          if (partNumber >= 1 && partNumber <= 7) {
            this.accumulateOutcome(
              partAccumulators,
              partNumber,
              outcome,
              timeSpentSeconds,
              weightedOutcome,
            );
          }

          if (question && Array.isArray(question.skills) && question.skills.length > 0) {
            const seenSkillIds = new Set<string>();
            for (const skill of question.skills) {
              if (!skill?.id || seenSkillIds.has(skill.id)) {
                continue;
              }
              seenSkillIds.add(skill.id);
              this.accumulateOutcome(
                skillAccumulators,
                skill.id,
                outcome,
                timeSpentSeconds,
                weightedOutcome,
              );
            }
          }
        }

        const practicedAt = attempt.submittedAt ?? attempt.gradedAt ?? new Date();
        const examType = exam?.type ?? (snapshot.examMetadata?.type as ExamType | undefined);
        const triggerType = !lockedProfile.isInitialized
          ? examType === ExamType.PLACEMENT_TEST
            ? CompetencyTriggerType.PLACEMENT_INIT
            : CompetencyTriggerType.IMPLICIT_INIT
          : CompetencyTriggerType.ATTEMPT_UPDATE;

        await this.applyOutcomesAndSaveCompetency(manager, lockedProfile, {
          userId: attempt.userId,
          toeicParts,
          partAccumulators,
          skillAccumulators,
          evaluatedCount: snapshot.shuffledQuestions.length,
          practicedAt,
          triggerType,
          source: { type: 'attempt', attemptId: attempt.id },
        });

        return true;
      });
    } catch (error: unknown) {
      const driverError = (error as { driverError?: { code?: string; constraint?: string } } | null)
        ?.driverError;
      if (driverError?.code === '23505' && driverError?.constraint === LOG_UNIQUE_CONSTRAINT) {
        return false;
      }
      throw error;
    }
  }

  async processCompletedPracticeSession(
    sessionId: string,
  ): Promise<CompetencyPracticeDeltaResult | null> {
    if (!this.practiceSessionRepo) {
      return null;
    }

    const preCheckSession = await this.practiceSessionRepo.findOne({
      where: { id: sessionId },
    });

    if (
      !preCheckSession ||
      preCheckSession.status !== AdaptivePracticeStatus.COMPLETED ||
      preCheckSession.answeredCount <= 0
    ) {
      return null;
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        await manager.query(
          `INSERT INTO "student_competency_profiles" ("user_id", "is_initialized")
           VALUES ($1, false)
           ON CONFLICT ("user_id") DO NOTHING`,
          [preCheckSession.userId],
        );

        const lockedProfile = await manager.findOne(StudentCompetencyProfile, {
          where: { userId: preCheckSession.userId },
          lock: { mode: 'pessimistic_write' },
        });

        if (!lockedProfile) {
          throw new InternalServerErrorException(
            `Unable to lock competency profile for user ${preCheckSession.userId}`,
          );
        }

        const session = await manager.findOne(AdaptivePracticeSession, {
          where: { id: sessionId },
        });
        if (
          !session ||
          session.status !== AdaptivePracticeStatus.COMPLETED ||
          session.answeredCount <= 0
        ) {
          return null;
        }

        const existingLog = await manager.findOne(CompetencyUpdateLog, {
          where: { practiceSessionId: session.id },
          select: { id: true },
        });
        if (existingLog) {
          return null;
        }

        const [items, toeicParts] = await Promise.all([
          manager.find(AdaptivePracticeItem, { where: { sessionId: session.id } }),
          manager.find(ToeicPart, { order: { partNumber: 'ASC' } }),
        ]);

        if (items.length === 0) {
          return null;
        }

        const questionIds = items.map((item) => item.questionId);
        // Never filter questions by status so updated/archived questions remain scoreable
        const questions = await manager.find(Question, {
          where: { id: In(questionIds) },
          relations: { skills: true, part: true },
        });
        const questionById = new Map<string, Question>();
        for (const question of questions) {
          questionById.set(question.id, question);
        }

        const partAccumulators = new Map<number, CompetencyBucketAccumulator>();
        const skillAccumulators = new Map<string, CompetencyBucketAccumulator>();

        for (const item of items) {
          const question = questionById.get(item.questionId);
          const partNumber = Number(item.partNumber ?? question?.part?.partNumber ?? 0);
          const timeSpentSeconds = Math.max(0, Number(item.timeSpentSeconds ?? 0));

          const outcome: 'correct' | 'wrong' | 'skipped' =
            item.selectedOptionId == null
              ? 'skipped'
              : item.isCorrect === true
                ? 'correct'
                : 'wrong';

          const weightedOutcome: WeightedQuestionOutcome = {
            isCorrect: outcome === 'correct',
            difficulty: question?.difficulty ?? null,
          };

          if (partNumber >= 1 && partNumber <= 7) {
            this.accumulateOutcome(
              partAccumulators,
              partNumber,
              outcome,
              timeSpentSeconds,
              weightedOutcome,
            );
          }

          if (question && Array.isArray(question.skills) && question.skills.length > 0) {
            const seenSkillIds = new Set<string>();
            for (const skill of question.skills) {
              if (!skill?.id || seenSkillIds.has(skill.id)) {
                continue;
              }
              seenSkillIds.add(skill.id);
              this.accumulateOutcome(
                skillAccumulators,
                skill.id,
                outcome,
                timeSpentSeconds,
                weightedOutcome,
              );
            }
          }
        }

        const practicedAt = session.completedAt ?? new Date();
        return this.applyOutcomesAndSaveCompetency(manager, lockedProfile, {
          userId: session.userId,
          toeicParts,
          partAccumulators,
          skillAccumulators,
          evaluatedCount: session.totalQuestions,
          practicedAt,
          triggerType: CompetencyTriggerType.ADAPTIVE_PRACTICE_UPDATE,
          source: { type: 'practice', sessionId: session.id },
        });
      });
    } catch (error: unknown) {
      const driverError = (error as { driverError?: { code?: string; constraint?: string } } | null)
        ?.driverError;
      if (
        driverError?.code === '23505' &&
        driverError?.constraint === PRACTICE_LOG_UNIQUE_CONSTRAINT
      ) {
        return null;
      }
      throw error;
    }
  }

  private async applyOutcomesAndSaveCompetency(
    manager: EntityManager,
    lockedProfile: StudentCompetencyProfile,
    params: {
      userId: string;
      toeicParts: ToeicPart[];
      partAccumulators: Map<number, CompetencyBucketAccumulator>;
      skillAccumulators: Map<string, CompetencyBucketAccumulator>;
      evaluatedCount: number;
      practicedAt: Date;
      triggerType: CompetencyTriggerType;
      source: { type: 'attempt'; attemptId: string } | { type: 'practice'; sessionId: string };
    },
  ): Promise<CompetencyPracticeDeltaResult> {
    const {
      userId,
      toeicParts,
      partAccumulators,
      skillAccumulators,
      evaluatedCount,
      practicedAt,
      triggerType,
      source,
    } = params;

    const wasInitialized = lockedProfile.isInitialized;
    const beforeOverallMastery = wasInitialized
      ? lockedProfile.overallMastery
      : BAYESIAN_PRIOR_MEAN;
    const beforeEstimatedTotalScore = wasInitialized
      ? (lockedProfile.estimatedTotalScore ?? null)
      : null;

    const toeicPartByNumber = new Map<number, ToeicPart>();
    for (const tp of toeicParts) {
      toeicPartByNumber.set(tp.partNumber, tp);
    }

    const existingParts = await manager.find(StudentPartCompetency, {
      where: { userId },
    });
    const existingPartByNumber = new Map<number, StudentPartCompetency>();
    for (const ep of existingParts) {
      existingPartByNumber.set(ep.partNumber, ep);
    }

    const allSevenParts: StudentPartCompetency[] = [];
    const partsToSave: StudentPartCompetency[] = [];
    const deltaSummary: CompetencyDeltaSummaryItem[] = [];

    for (const partNumber of TOEIC_PART_NUMBERS) {
      const toeicPart = toeicPartByNumber.get(partNumber);
      if (!toeicPart) {
        continue;
      }

      const existingPart = existingPartByNumber.get(partNumber);
      const partEntity =
        existingPart ??
        manager.create(StudentPartCompetency, {
          userId,
          partId: toeicPart.id,
          partNumber,
          masteryScore: BAYESIAN_PRIOR_MEAN,
          confidenceScore: 0,
          level: CompetencyLevel.DEVELOPING,
          totalQuestions: 0,
          correctCount: 0,
          wrongCount: 0,
          skippedCount: 0,
          avgTimeSeconds: 0,
          lastPracticedAt: null,
        });

      const acc = partAccumulators.get(partNumber);
      const beforeMastery = existingPart ? existingPart.masteryScore : BAYESIAN_PRIOR_MEAN;

      if (acc && acc.total > 0) {
        const oldTotal = partEntity.totalQuestions;
        const newTotal = oldTotal + acc.total;
        const newMastery =
          oldTotal === 0
            ? this.calculator.calculateBayesianMastery(acc.correct, acc.total)
            : this.calculator.calculateUpdatedMastery(beforeMastery, oldTotal, acc.outcomes);
        const newConfidence = this.calculator.calculateConfidence(newTotal, PART_CONFIDENCE_TAU);
        const newAvgTime = this.calculator.calculateAvgTimeSeconds(
          partEntity.avgTimeSeconds,
          oldTotal,
          acc.totalTimeSeconds,
          acc.total,
        );
        const newLevel = this.calculator.classifyLevel(newMastery, newConfidence);

        partEntity.masteryScore = newMastery;
        partEntity.confidenceScore = newConfidence;
        partEntity.level = newLevel;
        partEntity.totalQuestions = newTotal;
        partEntity.correctCount += acc.correct;
        partEntity.wrongCount += acc.wrong;
        partEntity.skippedCount += acc.skipped;
        partEntity.avgTimeSeconds = newAvgTime;
        partEntity.lastPracticedAt = practicedAt;

        deltaSummary.push({
          partNumber,
          beforeMastery,
          afterMastery: newMastery,
          delta: this.calculator.round4(newMastery - beforeMastery),
        });
        partsToSave.push(partEntity);
      } else if (!existingPart) {
        partsToSave.push(partEntity);
      }

      allSevenParts.push(partEntity);
    }

    if (partsToSave.length > 0) {
      await manager.save(StudentPartCompetency, partsToSave);
    }

    const touchedSkillIds = Array.from(skillAccumulators.keys());
    if (touchedSkillIds.length > 0) {
      const existingSkills = await manager.find(StudentSkillCompetency, {
        where: { userId, skillId: In(touchedSkillIds) },
      });
      const existingSkillById = new Map<string, StudentSkillCompetency>();
      for (const es of existingSkills) {
        existingSkillById.set(es.skillId, es);
      }

      const skillsToSave: StudentSkillCompetency[] = [];
      for (const [skillId, acc] of skillAccumulators.entries()) {
        const existingSkill = existingSkillById.get(skillId);
        const skillEntity =
          existingSkill ??
          manager.create(StudentSkillCompetency, {
            userId,
            skillId,
            masteryScore: BAYESIAN_PRIOR_MEAN,
            confidenceScore: 0,
            level: CompetencyLevel.DEVELOPING,
            totalQuestions: 0,
            correctCount: 0,
            wrongCount: 0,
            skippedCount: 0,
            avgTimeSeconds: 0,
            lastPracticedAt: null,
          });

        const oldTotal = skillEntity.totalQuestions;
        const newTotal = oldTotal + acc.total;
        const newMastery =
          oldTotal === 0
            ? this.calculator.calculateBayesianMastery(acc.correct, acc.total)
            : this.calculator.calculateUpdatedMastery(
                skillEntity.masteryScore,
                oldTotal,
                acc.outcomes,
              );
        const newConfidence = this.calculator.calculateConfidence(newTotal, SKILL_CONFIDENCE_TAU);
        const newAvgTime = this.calculator.calculateAvgTimeSeconds(
          skillEntity.avgTimeSeconds,
          oldTotal,
          acc.totalTimeSeconds,
          acc.total,
        );
        const newLevel = this.calculator.classifyLevel(newMastery, newConfidence);

        skillEntity.masteryScore = newMastery;
        skillEntity.confidenceScore = newConfidence;
        skillEntity.level = newLevel;
        skillEntity.totalQuestions = newTotal;
        skillEntity.correctCount += acc.correct;
        skillEntity.wrongCount += acc.wrong;
        skillEntity.skippedCount += acc.skipped;
        skillEntity.avgTimeSeconds = newAvgTime;
        skillEntity.lastPracticedAt = practicedAt;

        skillsToSave.push(skillEntity);
      }

      await manager.save(StudentSkillCompetency, skillsToSave);
    }

    const overall = this.calculator.calculateOverallAndEtsScores(allSevenParts);

    if (!wasInitialized) {
      lockedProfile.isInitialized = true;
      lockedProfile.initializedAt = practicedAt;
      lockedProfile.version = 1;
      if (source.type === 'attempt') {
        lockedProfile.initializedFromAttemptId = source.attemptId;
      }
    } else {
      lockedProfile.version += 1;
    }

    if (source.type === 'attempt') {
      lockedProfile.lastProcessedAttemptId = source.attemptId;
      lockedProfile.totalAttemptsProcessed += 1;
    }

    lockedProfile.estimatedListeningScore = overall.estimatedListeningScore;
    lockedProfile.estimatedReadingScore = overall.estimatedReadingScore;
    lockedProfile.estimatedTotalScore = overall.estimatedTotalScore;
    lockedProfile.overallMastery = overall.overallMastery;
    lockedProfile.overallConfidence = overall.overallConfidence;
    lockedProfile.totalQuestionsEvaluated += evaluatedCount;

    await manager.save(StudentCompetencyProfile, lockedProfile);

    const logEntity = manager.create(CompetencyUpdateLog, {
      userId,
      attemptId: source.type === 'attempt' ? source.attemptId : null,
      practiceSessionId: source.type === 'practice' ? source.sessionId : null,
      triggerType,
      beforeEstimatedTotalScore,
      afterEstimatedTotalScore: overall.estimatedTotalScore,
      beforeOverallMastery,
      afterOverallMastery: overall.overallMastery,
      deltaSummary,
    });
    await manager.save(CompetencyUpdateLog, logEntity);

    const scoreDelta =
      beforeEstimatedTotalScore !== null && overall.estimatedTotalScore !== null
        ? overall.estimatedTotalScore - beforeEstimatedTotalScore
        : null;

    return {
      beforeEstimatedTotalScore,
      afterEstimatedTotalScore: overall.estimatedTotalScore,
      scoreDelta,
      beforeOverallMastery,
      afterOverallMastery: overall.overallMastery,
      deltaSummary,
    };
  }

  async reconcileMissedAttempts(
    userId: string,
    limit: number = LAZY_BACKFILL_LIMIT,
  ): Promise<number> {
    const missedAttempts = await this.attemptRepo
      .createQueryBuilder('attempt')
      .leftJoin(CompetencyUpdateLog, 'log', 'log.attempt_id = attempt.id')
      .select('attempt.id', 'id')
      .where('attempt.user_id = :userId', { userId })
      .andWhere('attempt.status IN (:...statuses)', {
        statuses: [ExamAttemptStatus.SUBMITTED, ExamAttemptStatus.TIMED_OUT],
      })
      .andWhere('attempt.graded_at IS NOT NULL')
      .andWhere('log.id IS NULL')
      .orderBy('attempt.graded_at', 'ASC')
      .addOrderBy('attempt.id', 'ASC')
      .limit(limit)
      .getRawMany<{ id: string }>();

    let processedCount = 0;
    for (const row of missedAttempts) {
      try {
        const processed = await this.processGradedAttempt(row.id);
        if (processed) {
          processedCount += 1;
        }
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.warn(
          `[LazyBackfill] Failed to process missed attempt ${row.id} for user ${userId}: ${message}`,
        );
      }
    }

    return processedCount;
  }

  async getMyProfile(userId: string): Promise<CompetencyProfileResponseDto> {
    await this.reconcileMissedAttempts(userId, LAZY_BACKFILL_LIMIT);

    const profile = await this.profileRepo.findOne({
      where: { userId },
    });

    if (!profile || !profile.isInitialized) {
      return {
        isInitialized: false,
        initializedAt: null,
        initializedFromAttemptId: null,
        estimatedListeningScore: null,
        estimatedReadingScore: null,
        estimatedTotalScore: null,
        overallMastery: 0,
        overallConfidence: 0,
        totalAttemptsProcessed: 0,
        totalQuestionsEvaluated: 0,
        updatedAt: null,
        partCompetencies: [],
        skillCompetencies: [],
        weakParts: [],
        strongParts: [],
        weakSkills: [],
        strongSkills: [],
      };
    }

    const [partRows, skillRows] = await Promise.all([
      this.partCompRepo.find({
        where: { userId },
        relations: { part: true },
        order: { partNumber: 'ASC' },
      }),
      this.skillCompRepo.find({
        where: { userId },
        relations: { skill: true },
      }),
    ]);

    const partCompetencies: PartCompetencyItemDto[] = partRows.map((row) => ({
      partId: row.partId,
      partNumber: row.partNumber,
      partName: row.part?.name ?? `Part ${row.partNumber}`,
      skillType: this.calculator.getPartSkillType(row.partNumber),
      masteryScore: row.masteryScore,
      confidenceScore: row.confidenceScore,
      level: row.level,
      totalQuestions: row.totalQuestions,
      correctCount: row.correctCount,
      wrongCount: row.wrongCount,
      skippedCount: row.skippedCount,
      avgTimeSeconds: row.avgTimeSeconds,
      lastPracticedAt: row.lastPracticedAt ?? null,
    }));

    const skillCompetencies: SkillCompetencyItemDto[] = skillRows
      .map((row) => ({
        skillId: row.skillId,
        skillCode: row.skill?.code ?? '',
        skillName: row.skill?.name ?? '',
        masteryScore: row.masteryScore,
        confidenceScore: row.confidenceScore,
        level: row.level,
        totalQuestions: row.totalQuestions,
        correctCount: row.correctCount,
        wrongCount: row.wrongCount,
        skippedCount: row.skippedCount,
        avgTimeSeconds: row.avgTimeSeconds,
        lastPracticedAt: row.lastPracticedAt ?? null,
      }))
      .sort((a, b) => {
        if (a.masteryScore !== b.masteryScore) {
          return a.masteryScore - b.masteryScore;
        }
        if (a.confidenceScore !== b.confidenceScore) {
          return b.confidenceScore - a.confidenceScore;
        }
        return a.skillCode.localeCompare(b.skillCode);
      });

    const { weak: weakParts, strong: strongParts } = this.calculator.selectWeakAndStrong(
      partCompetencies,
      (item) => item.partNumber,
      MAX_WEAK_STRONG_PARTS,
    );

    const { weak: weakSkills, strong: strongSkills } = this.calculator.selectWeakAndStrong(
      skillCompetencies,
      (item) => item.skillCode,
      MAX_WEAK_STRONG_SKILLS,
    );

    return {
      isInitialized: true,
      initializedAt: profile.initializedAt ?? null,
      initializedFromAttemptId: profile.initializedFromAttemptId ?? null,
      estimatedListeningScore: profile.estimatedListeningScore ?? null,
      estimatedReadingScore: profile.estimatedReadingScore ?? null,
      estimatedTotalScore: profile.estimatedTotalScore ?? null,
      overallMastery: profile.overallMastery,
      overallConfidence: profile.overallConfidence,
      totalAttemptsProcessed: profile.totalAttemptsProcessed,
      totalQuestionsEvaluated: profile.totalQuestionsEvaluated,
      updatedAt: profile.updatedAt ?? null,
      partCompetencies,
      skillCompetencies,
      weakParts,
      strongParts,
      weakSkills,
      strongSkills,
    };
  }

  async getMyHistory(
    userId: string,
    query: QueryCompetencyHistoryDto,
  ): Promise<PaginatedCompetencyHistoryResponseDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    // Never filter exams.is_deleted = false so history retains archived exam metadata;
    // LEFT JOIN attempt so adaptive-practice logs (attempt_id IS NULL) are never dropped
    const [logs, total] = await this.logRepo
      .createQueryBuilder('log')
      .leftJoinAndSelect('log.attempt', 'attempt')
      .leftJoinAndSelect('attempt.exam', 'exam')
      .where('log.userId = :userId', { userId })
      .orderBy('log.processedAt', 'DESC')
      .addOrderBy('log.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const items: CompetencyUpdateLogDto[] = logs.map((log) => {
      const beforeScore = log.beforeEstimatedTotalScore ?? null;
      const afterScore = log.afterEstimatedTotalScore ?? null;
      const scoreDelta =
        beforeScore !== null && afterScore !== null ? afterScore - beforeScore : null;
      const masteryDelta = this.calculator.round4(
        log.afterOverallMastery - log.beforeOverallMastery,
      );

      return {
        id: log.id,
        attemptId: log.attemptId ?? null,
        practiceSessionId: log.practiceSessionId ?? null,
        attemptCode: log.attempt?.attemptCode ?? '',
        examTitle: log.attempt?.exam?.title ?? '',
        examType: log.attempt?.exam?.type ?? ExamType.MINI_TEST,
        attemptMode: log.attempt?.mode ?? PartPracticeMode.FULL_EXAM,
        triggerType: log.triggerType,
        beforeEstimatedTotalScore: beforeScore,
        afterEstimatedTotalScore: afterScore,
        scoreDelta,
        beforeOverallMastery: log.beforeOverallMastery,
        afterOverallMastery: log.afterOverallMastery,
        masteryDelta,
        deltaSummary: Array.isArray(log.deltaSummary) ? log.deltaSummary : [],
        processedAt: log.processedAt,
      };
    });

    return {
      items,
      total,
      page,
      limit,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    };
  }

  async getProfileSummaryForGoals(userId: string): Promise<ProfileSummaryForGoals> {
    const profile = await this.profileRepo.findOne({
      where: { userId },
      select: { isInitialized: true, estimatedTotalScore: true },
    });

    if (!profile || !profile.isInitialized) {
      return {
        isInitialized: false,
        estimatedTotalScore: null,
      };
    }

    return {
      isInitialized: true,
      estimatedTotalScore: profile.estimatedTotalScore ?? null,
    };
  }

  private isEligibleGradedAttempt(attempt: ExamAttempt | null): attempt is ExamAttempt {
    return (
      attempt !== null &&
      (attempt.status === ExamAttemptStatus.SUBMITTED ||
        attempt.status === ExamAttemptStatus.TIMED_OUT) &&
      attempt.gradedAt != null
    );
  }

  private accumulateOutcome<K>(
    map: Map<K, CompetencyBucketAccumulator>,
    key: K,
    outcome: 'correct' | 'wrong' | 'skipped',
    timeSpentSeconds: number,
    weightedOutcome: WeightedQuestionOutcome,
  ): void {
    let bucket = map.get(key);
    if (!bucket) {
      bucket = {
        total: 0,
        correct: 0,
        wrong: 0,
        skipped: 0,
        totalTimeSeconds: 0,
        outcomes: [],
      };
      map.set(key, bucket);
    }

    bucket.total += 1;
    if (outcome === 'correct') {
      bucket.correct += 1;
    } else if (outcome === 'wrong') {
      bucket.wrong += 1;
    } else {
      bucket.skipped += 1;
    }
    bucket.totalTimeSeconds += timeSpentSeconds;
    bucket.outcomes.push(weightedOutcome);
  }
}
