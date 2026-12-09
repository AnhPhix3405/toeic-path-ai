import { AdaptivePracticeMode } from '../../adaptive-practice/enums/adaptive-practice-mode.enum';

export interface PracticeCompletedItemPayload {
  itemId: string;
  questionId: string;
  partNumber: number;
  selectedOptionId: string | null;
  isCorrect: boolean | null;
  timeSpentSeconds: number;
}

export interface PracticeCompletedEvent {
  sessionId: string;
  userId: string;
  mode: AdaptivePracticeMode;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  accuracyPercentage: number;
  durationSpentSeconds: number;
  roadmapItemId: string | null;
  completedAt: Date;
  items: PracticeCompletedItemPayload[];
}

export interface PracticePostProcessingHandlerFailure {
  name: string;
  error: string;
}

export interface PracticePostProcessingDispatchResult {
  allSucceeded: boolean;
  skipped: boolean;
  results: Record<string, unknown>;
  failedHandlers: PracticePostProcessingHandlerFailure[];
}
