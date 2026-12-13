import { AdaptivePracticeMode } from "./adaptive-practice";
import { PartCompetencyItem, SkillCompetencyItem } from "./competency";
import { RoadmapItemStatus, RoadmapItemType } from "./study-roadmap";

export interface DashboardGoalProgress {
  hasGoal: boolean;
  targetScore: number | null;
  effectiveCurrentScore: number | null;
  scoreGap: number | null;
  daysRemaining: number | null;
  isTargetAchieved: boolean;
  shouldTakePlacementTest: boolean;
  progressPercentage: number | null;
}

export interface DashboardCompetencySummary {
  isInitialized: boolean;
  estimatedTotalScore: number | null;
  estimatedListeningScore: number | null;
  estimatedReadingScore: number | null;
  overallMastery: number;
  overallConfidence: number;
  totalAttemptsProcessed: number;
  totalQuestionsEvaluated: number;
  topWeakParts: PartCompetencyItem[];
  topWeakSkills: SkillCompetencyItem[];
  topStrongParts: PartCompetencyItem[];
}

export interface DailyActivityChartPoint {
  date: string;
  studyMinutes: number;
  questionsAnswered: number;
  isActive: boolean;
}

export interface StudyStreak {
  currentStreakDays: number;
  longestStreakDays: number;
  studiedToday: boolean;
  todayStudyMinutes: number;
  dailyTargetMinutes: number;
  todayGoalCompleted: boolean;
  last7Days: DailyActivityChartPoint[];
}

export interface DashboardPendingRoadmapItem {
  id: string;
  weekNumber: number;
  orderIndex: number;
  title: string;
  itemType: RoadmapItemType;
  status: RoadmapItemStatus;
  estimatedMinutes: number;
}

export interface DashboardActiveRoadmap {
  id: string;
  title: string;
  completionPercentage: number;
  currentWeekNumber: number;
  nextPendingItems: DashboardPendingRoadmapItem[];
}

export interface DashboardReviewSummary {
  overdueCount: number;
  dueTodayCount: number;
  totalDueCount: number;
}

export interface DashboardTodayPlan {
  activeRoadmap: DashboardActiveRoadmap | null;
  reviewSummary: DashboardReviewSummary;
}

export interface DashboardInProgressExam {
  attemptId: string;
  examTitle: string;
  remainingSeconds: number;
}

export interface DashboardInProgressPractice {
  sessionId: string;
  mode: AdaptivePracticeMode;
  answeredCount: number;
  totalQuestions: number;
}

export interface DashboardActiveSessions {
  inProgressExamAttempt: DashboardInProgressExam | null;
  inProgressAdaptivePractice: DashboardInProgressPractice | null;
}

export interface DashboardRecentActivity {
  activityType: "exam_attempt" | "adaptive_practice";
  id: string;
  title: string;
  accuracyPercentage: number | null;
  totalScore: number | null;
  questionsCount: number;
  completedAt: string;
}

export interface StudentDashboardResponse {
  goalProgress: DashboardGoalProgress;
  competencySummary: DashboardCompetencySummary;
  studyStreak: StudyStreak;
  todayPlan: DashboardTodayPlan;
  activeSessions: DashboardActiveSessions;
  recentActivities: DashboardRecentActivity[];
}
