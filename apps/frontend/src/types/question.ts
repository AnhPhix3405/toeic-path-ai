export type QuestionType = "single_choice";

export type QuestionStatus =
  | "draft"
  | "pending_review"
  | "published"
  | "revision_requested"
  | "rejected";

export type QuestionDifficulty = "easy" | "medium" | "hard";

export interface ToeicPart {
  id: string;
  partNumber: number;
  name: string;
  description: string | null;
}

export interface TaxonomyItem {
  id: string;
  name: string;
  description: string | null;
}

export interface QuestionOption {
  id: string;
  label: string;
  content: string;
  isCorrect: boolean;
  position: number;
}

export interface QuestionCreatorSummary {
  id: string;
  fullName?: string;
  email?: string;
}

export interface QuestionGroupSummary {
  id: string;
  groupCode?: string;
  title: string | null;
  context: string;
}

export interface Question {
  id: string;
  questionCode?: string;
  content: string;
  questionType: QuestionType;
  status: QuestionStatus;
  version?: number;
  createdBy?: string;
  creator?: QuestionCreatorSummary | null;
  questionGroupId?: string | null;
  questionGroup?: QuestionGroupSummary | null;
  groupOrder: number | null;
  explanation: string | null;
  options: QuestionOption[];
  part: ToeicPart | null;
  difficulty: QuestionDifficulty | null;
  topics: TaxonomyItem[];
  skills: TaxonomyItem[];
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedQuestions {
  data: Question[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface QuestionGroup {
  id: string;
  groupCode?: string;
  title: string | null;
  context: string;
  createdAt: string;
  updatedAt: string;
  questions: Question[];
}

export interface QueryQuestionsParams {
  search?: string;
  codes?: string[];
  partId?: string;
  topicIds?: string[];
  skillIds?: string[];
  difficulty?: QuestionDifficulty;
  status?: QuestionStatus;
  questionType?: QuestionType;
  page?: number;
  limit?: number;
  sortBy?: "createdAt" | "questionCode";
  sortOrder?: "ASC" | "DESC";
}

export interface CreateQuestionDto {
  content?: string | null;
  questionType: QuestionType;
  explanation?: string;
}

export interface UpdateQuestionDto {
  content?: string | null;
  explanation?: string;
}

export interface UpdateQuestionClassificationDto {
  partId: string;
  topicIds: string[];
  skillIds: string[];
  difficulty: QuestionDifficulty;
}

export interface AssignQuestionGroupDto {
  questionGroupId: string;
  groupOrder: number;
}

export interface CreateQuestionOptionDto {
  content?: string | null;
  isCorrect?: boolean;
  position: number;
}

export interface UpdateQuestionOptionDto {
  content?: string | null;
  isCorrect?: boolean;
  position?: number;
}

export interface SetCorrectAnswerDto {
  optionId: string;
}

export interface CreateQuestionGroupDto {
  title?: string;
  context: string;
}

export interface UpdateQuestionGroupDto {
  title?: string;
  context?: string;
}

export interface CompositeQuestionInput {
  content?: string | null;
  questionType?: QuestionType;
  explanation?: string;
  partId: string;
  difficulty: QuestionDifficulty;
  topicIds?: string[];
  skillIds?: string[];
  options: {
    content?: string | null;
    isCorrect: boolean;
    position: number;
  }[];
}
