export type RoadmapStatus = "active" | "completed" | "archived";

export type RoadmapItemStatus =
  | "pending"
  | "in_progress"
  | "completed"
  | "skipped";

export type RoadmapItemType =
  | "adaptive_practice"
  | "review_due"
  | "mini_test"
  | "full_test"
  | "placement_test";

export interface RoadmapItem {
  id: string;
  weekNumber: number;
  orderIndex: number;
  title: string;
  description: string | null;
  itemType: RoadmapItemType;
  targetPartNumbers: number[];
  targetSkillIds: string[];
  estimatedMinutes: number;
  status: RoadmapItemStatus;
  linkedSessionId: string | null;
  completedAt: string | null;
  version: number;
}

export interface StudyRoadmapWeek {
  weekNumber: number;
  theme: string;
  completionPercentage: number;
  items: RoadmapItem[];
}

export interface StudyRoadmapDetail {
  id: string;
  title: string;
  status: RoadmapStatus;
  startDate: string;
  endDate: string;
  totalWeeks: number;
  currentWeekNumber: number;
  targetScoreSnapshot: number;
  startingScoreSnapshot: number | null;
  dailyStudyMinutesSnapshot: number;
  weeklyStudyDaysSnapshot: number;
  completionPercentage: number;
  completedItemsCount: number;
  totalItemsCount: number;
  version: number;
  generatedAt: string;
  weeks: StudyRoadmapWeek[];
}

export interface StudyRoadmapResponse {
  hasRoadmap: boolean;
  canGenerate: boolean;
  isOutdated: boolean;
  recommendedAction: string | null;
  roadmap: StudyRoadmapDetail | null;
}

export interface GenerateStudyRoadmapDto {
  durationWeeks?: number;
}

export interface UpdateRoadmapItemStatusDto {
  status: RoadmapItemStatus;
  version?: number;
}
