import apiClient from "./api-client";
import {
  AdaptiveAnswerFeedback,
  AdaptivePracticeSession,
  AdaptivePracticeSummary,
  PaginatedAdaptiveHistoryResponse,
  QueryAdaptiveHistoryParams,
  StartAdaptivePracticeDto,
  SubmitAdaptiveAnswerDto,
} from "@/types/adaptive-practice";

function unwrap<T>(res: unknown): T {
  if (
    res &&
    typeof res === "object" &&
    "data" in res &&
    (res as { data: unknown }).data !== undefined &&
    !("id" in res) &&
    !("items" in res) &&
    !("sessionId" in res) &&
    !("itemId" in res)
  ) {
    return (res as { data: T }).data;
  }
  return res as T;
}

export const adaptivePracticeService = {
  async startSession(
    dto: StartAdaptivePracticeDto
  ): Promise<AdaptivePracticeSession> {
    const res = await apiClient.post("/adaptive-practice/sessions", dto);
    return unwrap<AdaptivePracticeSession>(res);
  },

  async getSessionDetail(sessionId: string): Promise<AdaptivePracticeSession> {
    const res = await apiClient.get(`/adaptive-practice/sessions/${sessionId}`);
    return unwrap<AdaptivePracticeSession>(res);
  },

  async submitAnswer(
    sessionId: string,
    itemId: string,
    dto: SubmitAdaptiveAnswerDto
  ): Promise<AdaptiveAnswerFeedback> {
    const res = await apiClient.post(
      `/adaptive-practice/sessions/${sessionId}/items/${itemId}/answer`,
      dto
    );
    return unwrap<AdaptiveAnswerFeedback>(res);
  },

  async completeSession(sessionId: string): Promise<AdaptivePracticeSummary> {
    const res = await apiClient.post(
      `/adaptive-practice/sessions/${sessionId}/complete`
    );
    return unwrap<AdaptivePracticeSummary>(res);
  },

  async abandonSession(sessionId: string): Promise<AdaptivePracticeSession> {
    const res = await apiClient.post(
      `/adaptive-practice/sessions/${sessionId}/abandon`
    );
    return unwrap<AdaptivePracticeSession>(res);
  },

  async getHistory(
    params?: QueryAdaptiveHistoryParams
  ): Promise<PaginatedAdaptiveHistoryResponse> {
    const res = await apiClient.get("/adaptive-practice/sessions/history", {
      params,
    });
    return unwrap<PaginatedAdaptiveHistoryResponse>(res);
  },
};
