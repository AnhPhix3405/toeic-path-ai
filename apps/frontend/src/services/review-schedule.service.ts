import apiClient from "./api-client";
import { AdaptivePracticeSession } from "@/types/adaptive-practice";
import {
  QueryReviewScheduleParams,
  ReviewScheduleItem,
  ReviewScheduleListResponse,
  StartReviewSessionDto,
  UpdateReviewScheduleStatusDto,
} from "@/types/review-schedule";

function unwrap<T>(res: unknown): T {
  if (
    res &&
    typeof res === "object" &&
    "data" in res &&
    (res as { data: unknown }).data !== undefined &&
    !("items" in res) &&
    !("id" in res) &&
    !("summary" in res)
  ) {
    return (res as { data: T }).data;
  }
  return res as T;
}

export const reviewScheduleService = {
  async getMySchedules(
    params?: QueryReviewScheduleParams
  ): Promise<ReviewScheduleListResponse> {
    const res = await apiClient.get("/review-schedules/me", { params });
    return unwrap<ReviewScheduleListResponse>(res);
  },

  async startReviewSession(
    dto: StartReviewSessionDto = {}
  ): Promise<AdaptivePracticeSession> {
    const res = await apiClient.post("/review-schedules/start-review", dto);
    return unwrap<AdaptivePracticeSession>(res);
  },

  async updateStatus(
    scheduleId: string,
    dto: UpdateReviewScheduleStatusDto
  ): Promise<ReviewScheduleItem> {
    const res = await apiClient.patch(
      `/review-schedules/${scheduleId}/status`,
      dto
    );
    return unwrap<ReviewScheduleItem>(res);
  },
};
