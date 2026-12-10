import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { AdaptivePracticeSession } from '../../adaptive-practice/entities/adaptive-practice-session.entity';
import { AdaptivePracticeMode } from '../../adaptive-practice/enums/adaptive-practice-mode.enum';
import { AdaptivePracticeStatus } from '../../adaptive-practice/enums/adaptive-practice-status.enum';
import { CompetencyProfileService } from '../../competency/services/competency-profile.service';
import { ExamAttempt } from '../../exam-attempts/entities/exam-attempt.entity';
import { ExamAttemptStatus } from '../../exam-attempts/enums/exam-attempt-status.enum';
import { ExamAttemptSubmittedEvent } from '../../learning-activity/interfaces/exam-attempt-submitted-event.interface';
import { PracticeCompletedEvent } from '../../learning-activity/interfaces/practice-completed-event.interface';
import { LearningGoalsService } from '../../learning-goals/services/learning-goals.service';
import { ReviewSchedule } from '../../review-schedule/entities/review-schedule.entity';
import { ReviewScheduleStatus } from '../../review-schedule/enums/review-schedule-status.enum';
import { addDaysDateVN, getTodayDateVN } from '../../review-schedule/utils/leitner-scheduler.util';
import { RoadmapItem } from '../../study-roadmap/entities/roadmap-item.entity';
import { StudyRoadmap } from '../../study-roadmap/entities/study-roadmap.entity';
import { RoadmapItemStatus } from '../../study-roadmap/enums/roadmap-item-status.enum';
import { RoadmapStatus } from '../../study-roadmap/enums/roadmap-status.enum';
import { computeCurrentWeekNumber } from '../../study-roadmap/utils/study-roadmap-generator.util';
import {
  DashboardActiveRoadmapDto,
  DashboardActiveSessionsDto,
  DashboardRecentActivityDto,
  DashboardReviewSummaryDto,
  StudentDashboardResponseDto,
} from '../dto/response/student-dashboard-response.dto';
import { DailyStudyActivity } from '../entities/daily-study-activity.entity';
import { computeStudyStreak, DailyActivityRow } from '../utils/study-streak.util';

const STREAK_WINDOW_DAYS = 365;
const MAX_PROCESSED_SESSION_CACHE = 1000;
const MODE_LABELS: Record<AdaptivePracticeMode, string> = {
  [AdaptivePracticeMode.DAILY_RECOMMENDED]: 'Luyện tập gợi ý hằng ngày',
  [AdaptivePracticeMode.WEAK_SKILLS]: 'Luyện tập kỹ năng yếu',
  [AdaptivePracticeMode.PART_FOCUS]: 'Luyện tập theo Part',
  [AdaptivePracticeMode.REVIEW_DUE]: 'Ôn tập ngắt quãng',
  [AdaptivePracticeMode.ROADMAP_ITEM]: 'Nhiệm vụ lộ trình học tập',
};

@Injectable()
export class StudentDashboardService {
  private readonly processedPracticeSessions = new Set<string>();

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(DailyStudyActivity)
    private readonly activityRepo: Repository<DailyStudyActivity>,
    @InjectRepository(ReviewSchedule)
    private readonly reviewRepo: Repository<ReviewSchedule>,
    @InjectRepository(StudyRoadmap)
    private readonly roadmapRepo: Repository<StudyRoadmap>,
    @InjectRepository(RoadmapItem)
    private readonly roadmapItemRepo: Repository<RoadmapItem>,
    @InjectRepository(ExamAttempt)
    private readonly examAttemptRepo: Repository<ExamAttempt>,
    @InjectRepository(AdaptivePracticeSession)
    private readonly practiceRepo: Repository<AdaptivePracticeSession>,
    private readonly learningGoalsService: LearningGoalsService,
    private readonly competencyProfileService: CompetencyProfileService,
  ) {}

  async handlePracticeCompleted(event: PracticeCompletedEvent): Promise<void> {
    if (event.answeredCount <= 0) {
      return;
    }
    if (this.processedPracticeSessions.has(event.sessionId)) {
      return;
    }

    const dateVN = getTodayDateVN(event.completedAt);
    const studyMinutes =
      event.durationSpentSeconds > 0 ? Math.max(1, Math.round(event.durationSpentSeconds / 60)) : 0;

    await this.recordDailyActivity(event.userId, dateVN, {
      studyMinutes,
      questionsAnswered: event.answeredCount,
      examAttemptsSubmitted: 0,
      practiceSessionsCompleted: 1,
    });

    this.rememberProcessedSession(event.sessionId);
  }

  async handleExamSubmitted(event: ExamAttemptSubmittedEvent): Promise<void> {
    const attempt = await this.examAttemptRepo.findOne({
      where: { id: event.attemptId },
      select: {
        id: true,
        answeredCount: true,
        durationSpentSeconds: true,
        submittedAt: true,
      },
    });
    if (!attempt) {
      return;
    }

    const occurredAt = attempt.submittedAt ?? event.submittedAt;
    const dateVN = getTodayDateVN(occurredAt);
    const durationSec = attempt.durationSpentSeconds ?? 0;
    const studyMinutes = durationSec > 0 ? Math.max(1, Math.round(durationSec / 60)) : 0;

    await this.recordDailyActivity(event.userId, dateVN, {
      studyMinutes,
      questionsAnswered: Math.max(0, attempt.answeredCount ?? 0),
      examAttemptsSubmitted: 1,
      practiceSessionsCompleted: 0,
    });
  }

  async getStudentDashboard(userId: string): Promise<StudentDashboardResponseDto> {
    const todayVN = getTodayDateVN();

    // Strictly bounded to 4 parallel branches (CEO Review §7 pool pressure guard)
    const [goalData, competencyData, activityAndReview, planAndSessions] = await Promise.all([
      this.learningGoalsService.getMyGoal(userId),
      this.competencyProfileService.getMyProfile(userId),
      this.loadActivityAndReviewStats(userId, todayVN),
      this.loadPlanSessionsAndRecentActivities(userId, todayVN),
    ]);

    const dailyTargetMinutes = goalData.goal?.dailyStudyMinutes ?? 45;
    const targetScore = goalData.goal?.targetScore ?? null;
    const effectiveCurrentScore = goalData.derived.effectiveCurrentScore;
    const progressPercentage =
      goalData.hasGoal && targetScore && effectiveCurrentScore !== null
        ? Math.min(
            100,
            Math.max(0, Math.round((effectiveCurrentScore / targetScore) * 10000) / 100),
          )
        : null;

    const studyStreak = computeStudyStreak(
      activityAndReview.activities,
      todayVN,
      dailyTargetMinutes,
    );

    return {
      goalProgress: {
        hasGoal: goalData.hasGoal,
        targetScore,
        effectiveCurrentScore,
        scoreGap: goalData.derived.scoreGap,
        daysRemaining: goalData.derived.daysRemaining,
        isTargetAchieved: goalData.derived.isTargetAchieved,
        shouldTakePlacementTest: goalData.derived.shouldTakePlacementTest,
        progressPercentage,
      },
      competencySummary: {
        isInitialized: competencyData.isInitialized,
        estimatedTotalScore: competencyData.estimatedTotalScore,
        estimatedListeningScore: competencyData.estimatedListeningScore,
        estimatedReadingScore: competencyData.estimatedReadingScore,
        overallMastery: competencyData.overallMastery,
        overallConfidence: competencyData.overallConfidence,
        totalAttemptsProcessed: competencyData.totalAttemptsProcessed,
        totalQuestionsEvaluated: competencyData.totalQuestionsEvaluated,
        topWeakParts: (competencyData.weakParts ?? []).slice(0, 3),
        topWeakSkills: (competencyData.weakSkills ?? []).slice(0, 3),
        topStrongParts: (competencyData.strongParts ?? []).slice(0, 3),
      },
      studyStreak,
      todayPlan: {
        activeRoadmap: planAndSessions.activeRoadmap,
        reviewSummary: activityAndReview.reviewSummary,
      },
      activeSessions: planAndSessions.activeSessions,
      recentActivities: planAndSessions.recentActivities,
    };
  }

  private async recordDailyActivity(
    userId: string,
    activityDate: string,
    delta: {
      studyMinutes: number;
      questionsAnswered: number;
      examAttemptsSubmitted: number;
      practiceSessionsCompleted: number;
    },
  ): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO "daily_study_activities"
        ("user_id", "activity_date", "study_minutes", "questions_answered", "exam_attempts_submitted", "practice_sessions_completed")
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT ("user_id", "activity_date")
       DO UPDATE SET
        "study_minutes" = "daily_study_activities"."study_minutes" + EXCLUDED."study_minutes",
        "questions_answered" = "daily_study_activities"."questions_answered" + EXCLUDED."questions_answered",
        "exam_attempts_submitted" = "daily_study_activities"."exam_attempts_submitted" + EXCLUDED."exam_attempts_submitted",
        "practice_sessions_completed" = "daily_study_activities"."practice_sessions_completed" + EXCLUDED."practice_sessions_completed",
        "updated_at" = NOW()`,
      [
        userId,
        activityDate,
        delta.studyMinutes,
        delta.questionsAnswered,
        delta.examAttemptsSubmitted,
        delta.practiceSessionsCompleted,
      ],
    );
  }

  private async loadActivityAndReviewStats(
    userId: string,
    todayVN: string,
  ): Promise<{
    activities: DailyActivityRow[];
    reviewSummary: DashboardReviewSummaryDto;
  }> {
    const windowStartVN = addDaysDateVN(todayVN, -(STREAK_WINDOW_DAYS - 1));

    const activityRows = await this.activityRepo
      .createQueryBuilder('a')
      .select([
        'a.activityDate',
        'a.studyMinutes',
        'a.questionsAnswered',
        'a.examAttemptsSubmitted',
        'a.practiceSessionsCompleted',
      ])
      .where('a.user_id = :userId', { userId })
      .andWhere('a.activity_date >= :windowStartVN', { windowStartVN })
      .orderBy('a.activity_date', 'DESC')
      .limit(STREAK_WINDOW_DAYS)
      .getMany();

    const reviewAgg = await this.reviewRepo
      .createQueryBuilder('r')
      .select(`COUNT(*) FILTER (WHERE r.due_date < :todayVN)`, 'overdueCount')
      .addSelect(`COUNT(*) FILTER (WHERE r.due_date = :todayVN)`, 'dueTodayCount')
      .where('r.user_id = :userId', { userId })
      .andWhere('r.status = :active', { active: ReviewScheduleStatus.ACTIVE })
      .andWhere('r.due_date <= :todayVN', { todayVN })
      .getRawOne<{ overdueCount?: string | number; dueTodayCount?: string | number }>();

    const overdueCount = Number(reviewAgg?.overdueCount ?? 0);
    const dueTodayCount = Number(reviewAgg?.dueTodayCount ?? 0);

    return {
      activities: activityRows.map((r) => ({
        activityDate: String(r.activityDate).slice(0, 10),
        studyMinutes: r.studyMinutes,
        questionsAnswered: r.questionsAnswered,
        examAttemptsSubmitted: r.examAttemptsSubmitted,
        practiceSessionsCompleted: r.practiceSessionsCompleted,
      })),
      reviewSummary: {
        overdueCount,
        dueTodayCount,
        totalDueCount: overdueCount + dueTodayCount,
      },
    };
  }

  private async loadPlanSessionsAndRecentActivities(
    userId: string,
    todayVN: string,
  ): Promise<{
    activeRoadmap: DashboardActiveRoadmapDto | null;
    activeSessions: DashboardActiveSessionsDto;
    recentActivities: DashboardRecentActivityDto[];
  }> {
    // 1. Active roadmap + next 3 pending/in_progress items
    const roadmap = await this.roadmapRepo.findOne({
      where: { userId, status: RoadmapStatus.ACTIVE },
      select: {
        id: true,
        title: true,
        startDate: true,
        totalWeeks: true,
        completionPercentage: true,
      },
    });

    let activeRoadmap: DashboardActiveRoadmapDto | null = null;
    if (roadmap) {
      const pendingItems = await this.roadmapItemRepo.find({
        where: {
          roadmapId: roadmap.id,
          status: In([RoadmapItemStatus.PENDING, RoadmapItemStatus.IN_PROGRESS]),
        },
        select: {
          id: true,
          weekNumber: true,
          orderIndex: true,
          title: true,
          itemType: true,
          status: true,
          estimatedMinutes: true,
        },
        order: { weekNumber: 'ASC', orderIndex: 'ASC' },
        take: 3,
      });

      activeRoadmap = {
        id: roadmap.id,
        title: roadmap.title,
        completionPercentage: roadmap.completionPercentage,
        currentWeekNumber: computeCurrentWeekNumber(
          String(roadmap.startDate).slice(0, 10),
          roadmap.totalWeeks,
          todayVN,
        ),
        nextPendingItems: pendingItems.map((i) => ({
          id: i.id,
          weekNumber: i.weekNumber,
          orderIndex: i.orderIndex,
          title: i.title,
          itemType: i.itemType,
          status: i.status,
          estimatedMinutes: i.estimatedMinutes,
        })),
      };
    }

    // 2. Active sessions (scalar columns only — NO heavy JSONB)
    const activeExamRow = await this.examAttemptRepo
      .createQueryBuilder('att')
      .leftJoin('att.exam', 'exam')
      .select('att.id', 'attemptId')
      .addSelect('exam.title', 'examTitle')
      .addSelect('att.expires_at', 'expiresAt')
      .where('att.user_id = :userId', { userId })
      .andWhere('att.status = :status', { status: ExamAttemptStatus.IN_PROGRESS })
      .orderBy('att.started_at', 'DESC')
      .limit(1)
      .getRawOne<{ attemptId: string; examTitle: string | null; expiresAt: Date | string }>();

    const activePractice = await this.practiceRepo.findOne({
      where: { userId, status: AdaptivePracticeStatus.IN_PROGRESS },
      select: {
        id: true,
        mode: true,
        answeredCount: true,
        totalQuestions: true,
      },
    });

    const nowMs = Date.now();
    const activeSessions: DashboardActiveSessionsDto = {
      inProgressExamAttempt: activeExamRow
        ? {
            attemptId: activeExamRow.attemptId,
            examTitle: activeExamRow.examTitle ?? 'TOEIC Practice Test',
            remainingSeconds: Math.max(
              0,
              Math.floor((new Date(activeExamRow.expiresAt).getTime() - nowMs) / 1000),
            ),
          }
        : null,
      inProgressAdaptivePractice: activePractice
        ? {
            sessionId: activePractice.id,
            mode: activePractice.mode,
            answeredCount: activePractice.answeredCount,
            totalQuestions: activePractice.totalQuestions,
          }
        : null,
    };

    // 3. Top 5 recent activities merged across exam_attempts + adaptive_practice_sessions (scalar only)
    const recentExams = await this.examAttemptRepo
      .createQueryBuilder('att')
      .leftJoin('att.exam', 'exam')
      .select('att.id', 'id')
      .addSelect('exam.title', 'examTitle')
      .addSelect('att.accuracy_percentage', 'accuracyPercentage')
      .addSelect('att.total_score', 'totalScore')
      .addSelect('att.total_questions', 'totalQuestions')
      .addSelect('att.submitted_at', 'completedAt')
      .where('att.user_id = :userId', { userId })
      .andWhere('att.status IN (:...statuses)', {
        statuses: [ExamAttemptStatus.SUBMITTED, ExamAttemptStatus.TIMED_OUT],
      })
      .andWhere('att.submitted_at IS NOT NULL')
      .orderBy('att.submitted_at', 'DESC')
      .limit(5)
      .getRawMany<{
        id: string;
        examTitle: string | null;
        accuracyPercentage: string | number | null;
        totalScore: number | null;
        totalQuestions: number;
        completedAt: Date | string;
      }>();

    const recentPractices = await this.practiceRepo
      .createQueryBuilder('s')
      .select('s.id', 'id')
      .addSelect('s.mode', 'mode')
      .addSelect('s.accuracy_percentage', 'accuracyPercentage')
      .addSelect('s.total_questions', 'totalQuestions')
      .addSelect('s.completed_at', 'completedAt')
      .where('s.user_id = :userId', { userId })
      .andWhere('s.status = :status', { status: AdaptivePracticeStatus.COMPLETED })
      .andWhere('s.completed_at IS NOT NULL')
      .orderBy('s.completed_at', 'DESC')
      .limit(5)
      .getRawMany<{
        id: string;
        mode: AdaptivePracticeMode;
        accuracyPercentage: string | number | null;
        totalQuestions: number;
        completedAt: Date | string;
      }>();

    const merged: DashboardRecentActivityDto[] = [
      ...recentExams.map((e): DashboardRecentActivityDto => ({
        activityType: 'exam_attempt',
        id: e.id,
        title: e.examTitle ?? 'TOEIC Practice Test',
        accuracyPercentage:
          e.accuracyPercentage !== null && e.accuracyPercentage !== undefined
            ? Number(e.accuracyPercentage)
            : null,
        totalScore: e.totalScore ?? null,
        questionsCount: Number(e.totalQuestions ?? 0),
        completedAt: new Date(e.completedAt),
      })),
      ...recentPractices.map((p): DashboardRecentActivityDto => ({
        activityType: 'adaptive_practice',
        id: p.id,
        title: MODE_LABELS[p.mode] ?? 'Luyện tập thích ứng',
        accuracyPercentage:
          p.accuracyPercentage !== null && p.accuracyPercentage !== undefined
            ? Number(p.accuracyPercentage)
            : null,
        totalScore: null,
        questionsCount: Number(p.totalQuestions ?? 0),
        completedAt: new Date(p.completedAt),
      })),
    ];

    merged.sort((a, b) => b.completedAt.getTime() - a.completedAt.getTime());

    return {
      activeRoadmap,
      activeSessions,
      recentActivities: merged.slice(0, 5),
    };
  }

  private rememberProcessedSession(sessionId: string): void {
    this.processedPracticeSessions.add(sessionId);
    if (this.processedPracticeSessions.size > MAX_PROCESSED_SESSION_CACHE) {
      const first = this.processedPracticeSessions.values().next();
      if (!first.done) {
        this.processedPracticeSessions.delete(first.value);
      }
    }
  }
}
