import { ExamType } from "./exam";
import { PartPracticeMode } from "./exam-attempt";

export type CompetencyLevel = "weak" | "developing" | "proficient" | "mastered";

export type CompetencyTriggerType =
  | "placement_init"
  | "implicit_init"
  | "attempt_update"
  | "recalculation"
  | "adaptive_practice_update";

export interface PartCompetencyItem {
  partId: string;
  partNumber: number;
  partName: string;
  skillType: "listening" | "reading";
  masteryScore: number;
  confidenceScore: number;
  level: CompetencyLevel;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  avgTimeSeconds: number;
  lastPracticedAt: string | null;
}

export interface SkillCompetencyItem {
  skillId: string;
  skillCode: string;
  skillName: string;
  masteryScore: number;
  confidenceScore: number;
  level: CompetencyLevel;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  avgTimeSeconds: number;
  lastPracticedAt: string | null;
}

export interface CompetencyProfileResponse {
  isInitialized: boolean;
  initializedAt: string | null;
  initializedFromAttemptId: string | null;
  estimatedListeningScore: number | null;
  estimatedReadingScore: number | null;
  estimatedTotalScore: number | null;
  overallMastery: number;
  overallConfidence: number;
  totalAttemptsProcessed: number;
  totalQuestionsEvaluated: number;
  updatedAt: string | null;
  partCompetencies: PartCompetencyItem[];
  skillCompetencies: SkillCompetencyItem[];
  weakParts: PartCompetencyItem[];
  strongParts: PartCompetencyItem[];
  weakSkills: SkillCompetencyItem[];
  strongSkills: SkillCompetencyItem[];
}

export interface CompetencyDeltaItem {
  partNumber: number;
  beforeMastery: number;
  afterMastery: number;
  delta: number;
}

export interface CompetencyUpdateLog {
  id: string;
  attemptId: string | null;
  practiceSessionId: string | null;
  attemptCode: string;
  examTitle: string;
  examType: ExamType;
  attemptMode: PartPracticeMode;
  triggerType: CompetencyTriggerType;
  beforeEstimatedTotalScore: number | null;
  afterEstimatedTotalScore: number | null;
  scoreDelta: number | null;
  beforeOverallMastery: number;
  afterOverallMastery: number;
  masteryDelta: number;
  deltaSummary: CompetencyDeltaItem[];
  processedAt: string;
}

export interface PaginatedCompetencyHistoryResponse {
  items: CompetencyUpdateLog[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface QueryCompetencyHistoryParams {
  page?: number;
  limit?: number;
}
