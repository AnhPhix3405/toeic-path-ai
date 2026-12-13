import apiClient from "./api-client";
import {
  LearningGoalResponse,
  UpsertLearningGoalDto,
} from "@/types/learning-goal";

function unwrap<T>(res: unknown): T {
  if (
    res &&
    typeof res === "object" &&
    "data" in res &&
    (res as { data: unknown }).data !== undefined &&
    !("hasGoal" in res)
  ) {
    return (res as { data: T }).data;
  }
  return res as T;
}

export const learningGoalsService = {
  async getMyGoal(): Promise<LearningGoalResponse> {
    const res = await apiClient.get("/learning-goals/me");
    return unwrap<LearningGoalResponse>(res);
  },

  async upsertMyGoal(
    payload: UpsertLearningGoalDto
  ): Promise<LearningGoalResponse> {
    const res = await apiClient.put("/learning-goals/me", payload);
    return unwrap<LearningGoalResponse>(res);
  },
};
