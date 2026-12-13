import { ExamType } from "./exam";

export interface StartPlacementTestDto {
  examId?: string;
}

export interface PlacementPartSummary {
  partNumber: number;
  partName: string;
  questionCount: number;
}

export interface AvailablePlacementExam {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  durationMinutes: number;
  totalQuestions: number;
  maxAttempts: number | null;
  remainingAttempts: number | null;
  partsSummary: PlacementPartSummary[];
}

export interface LatestPlacementResult {
  attemptId: string;
  attemptCode: string;
  totalScore: number | null;
  listeningScore: number | null;
  readingScore: number | null;
  accuracyPercentage: number | null;
  submittedAt: string | null;
}

export interface InProgressPlacementAttempt {
  attemptId: string;
  attemptCode: string;
  examId: string;
  examTitle: string;
  examType: ExamType;
  remainingSeconds: number;
  isExpired: boolean;
}

export interface PlacementTestStatusResponse {
  hasCompletedPlacement: boolean;
  latestPlacementResult: LatestPlacementResult | null;
  inProgressAttempt: InProgressPlacementAttempt | null;
  availableExams: AvailablePlacementExam[];
}
