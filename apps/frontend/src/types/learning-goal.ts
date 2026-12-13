export type LearningFocusMode = "balanced" | "listening" | "reading";

export interface UpsertLearningGoalDto {
  targetScore: number;
  currentScore?: number | null;
  targetExamDate?: string | null;
  dailyStudyMinutes?: number | null;
  weeklyStudyDays?: number | null;
  focusMode?: LearningFocusMode | null;
}

export interface LearningGoalItem {
  id: string;
  currentScore: number | null;
  targetScore: number;
  targetExamDate: string | null;
  dailyStudyMinutes: number;
  weeklyStudyDays: number;
  focusMode: LearningFocusMode;
  version: number;
  updatedAt: string;
}

export interface LearningGoalCompetencySummary {
  isInitialized: boolean;
  estimatedTotalScore: number | null;
}

export interface LearningGoalDerived {
  effectiveCurrentScore: number | null;
  scoreGap: number | null;
  daysRemaining: number | null;
  isTargetAchieved: boolean;
  shouldTakePlacementTest: boolean;
}

export interface LearningGoalResponse {
  hasGoal: boolean;
  goal: LearningGoalItem | null;
  competencySummary: LearningGoalCompetencySummary;
  derived: LearningGoalDerived;
}
