export type ReviewScheduleStatus = "active" | "mastered" | "suspended";

export type ReviewSourceType = "exam_attempt" | "adaptive_practice";

export type ReviewScheduleBucket = "due" | "upcoming" | "mastered" | "all";

export interface ReviewScheduleByPart {
  partNumber: number;
  dueCount: number;
  overdueCount: number;
  totalActiveCount: number;
}

export interface ReviewScheduleSummary {
  overdueCount: number;
  dueTodayCount: number;
  upcoming7DaysCount: number;
  masteredCount: number;
  byPart: ReviewScheduleByPart[];
}

export interface ReviewScheduleItem {
  id: string;
  questionId: string;
  questionCode: string | null;
  partNumber: number;
  difficulty: string | null;
  boxLevel: number;
  status: ReviewScheduleStatus;
  dueDate: string | null;
  isOverdue: boolean;
  lapseCount: number;
  reviewCount: number;
  lastSourceType: ReviewSourceType;
  lastReviewedAt: string | null;
}

export interface ReviewScheduleListResponse {
  summary: ReviewScheduleSummary;
  items: ReviewScheduleItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface QueryReviewScheduleParams {
  bucket?: ReviewScheduleBucket;
  partNumber?: number;
  skillId?: string;
  page?: number;
  limit?: number;
}

export interface StartReviewSessionDto {
  targetQuestionCount?: number;
  resumeIfActive?: boolean;
}

export interface UpdateReviewScheduleStatusDto {
  status: "active" | "suspended";
}
