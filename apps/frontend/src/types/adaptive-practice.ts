export type AdaptivePracticeMode =
  | "daily_recommended"
  | "part_focus"
  | "review_due"
  | "roadmap_item";

export type AdaptivePracticeStatus =
  | "in_progress"
  | "completed"
  | "abandoned";

export type AdaptiveSelectionReason =
  | "review_due"
  | "weak_part"
  | "weak_skill"
  | "difficulty_mix"
  | "roadmap_target"
  | "fallback";

export type PostProcessingStatus = "pending" | "done" | "partial_failed";

export interface AdaptiveMediaResource {
  id: string;
  fileUrl: string;
  resourceType: string;
  mimeType: string;
}

export interface AdaptiveQuestionGroup {
  id: string;
  title: string | null;
  context: string | null;
  mediaResources: AdaptiveMediaResource[];
}

export interface AdaptiveOption {
  id: string;
  label: string;
  content: string | null;
}

export interface AdaptivePracticeItem {
  id: string;
  questionId: string;
  questionGroupId: string | null;
  partNumber: number;
  orderIndex: number;
  selectionReason: AdaptiveSelectionReason;
  content: string | null;
  options: AdaptiveOption[];
  mediaResources: AdaptiveMediaResource[];
  selectedOptionId: string | null;
  timeSpentSeconds: number;
  answeredAt: string | null;
  isCorrect?: boolean | null;
  correctOptionId?: string;
  explanation?: string | null;
  transcript?: string | null;
}

export interface AdaptivePracticeSession {
  id: string;
  mode: AdaptivePracticeMode;
  status: AdaptivePracticeStatus;
  targetQuestionCount: number;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  accuracyPercentage: number | null;
  durationSpentSeconds: number | null;
  roadmapItemId: string | null;
  postProcessingStatus: PostProcessingStatus;
  startedAt: string;
  completedAt: string | null;
  questionGroups: AdaptiveQuestionGroup[];
  items: AdaptivePracticeItem[];
}

export interface AdaptiveSessionProgress {
  answeredCount: number;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  accuracyPercentage: number;
}

export interface AdaptiveAnswerFeedback {
  itemId: string;
  questionId: string;
  selectedOptionId: string;
  isCorrect: boolean;
  correctOptionId: string;
  explanation: string | null;
  transcript: string | null;
  sessionProgress: AdaptiveSessionProgress;
}

export interface AdaptivePartBreakdownItem {
  partNumber: number;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  accuracyPercentage: number;
}

export interface AdaptivePracticeSummary {
  sessionId: string;
  mode: AdaptivePracticeMode;
  status: AdaptivePracticeStatus;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  accuracyPercentage: number;
  durationSpentSeconds: number;
  completedAt: string;
  postProcessingStatus: PostProcessingStatus;
  partBreakdown: AdaptivePartBreakdownItem[];
  competencyDelta: Record<string, unknown> | null;
}

export interface AdaptiveHistoryItem {
  id: string;
  mode: AdaptivePracticeMode;
  status: AdaptivePracticeStatus;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  accuracyPercentage: number | null;
  durationSpentSeconds: number | null;
  postProcessingStatus: PostProcessingStatus;
  startedAt: string;
  completedAt: string | null;
}

export interface PaginatedAdaptiveHistoryResponse {
  items: AdaptiveHistoryItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface StartAdaptivePracticeDto {
  mode?: AdaptivePracticeMode;
  targetQuestionCount?: number;
  partNumbers?: number[];
  skillIds?: string[];
  roadmapItemId?: string;
  strictReviewOnly?: boolean;
  resumeIfActive?: boolean;
}

export interface SubmitAdaptiveAnswerDto {
  selectedOptionId: string;
  timeSpentSeconds?: number;
}

export interface QueryAdaptiveHistoryParams {
  mode?: AdaptivePracticeMode;
  status?: AdaptivePracticeStatus;
  page?: number;
  limit?: number;
}

export interface AdaptiveSessionConflictData {
  id: string;
  mode: AdaptivePracticeMode;
  answeredCount: number;
  totalQuestions: number;
  startedAt: string;
}
