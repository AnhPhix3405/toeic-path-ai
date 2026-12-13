import apiClient from "./api-client";
import { ExamAttemptSummary } from "@/types/exam-attempt";
import {
  PlacementTestStatusResponse,
  StartPlacementTestDto,
} from "@/types/placement-test";

function unwrap<T>(res: unknown): T {
  if (
    res &&
    typeof res === "object" &&
    "data" in res &&
    (res as { data: unknown }).data !== undefined &&
    !("hasCompletedPlacement" in res) &&
    !("attemptId" in res)
  ) {
    return (res as { data: T }).data;
  }
  return res as T;
}

export const placementTestsService = {
  async getStatus(): Promise<PlacementTestStatusResponse> {
    const res = await apiClient.get("/placement-tests/status");
    return unwrap<PlacementTestStatusResponse>(res);
  },

  async startPlacementTest(
    dto: StartPlacementTestDto = {}
  ): Promise<ExamAttemptSummary> {
    const res = await apiClient.post("/placement-tests/start", dto);
    return unwrap<ExamAttemptSummary>(res);
  },
};
