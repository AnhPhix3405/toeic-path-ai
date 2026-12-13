import apiClient from "./api-client";
import {
  CompetencyProfileResponse,
  PaginatedCompetencyHistoryResponse,
  QueryCompetencyHistoryParams,
} from "@/types/competency";

function unwrap<T>(res: unknown): T {
  if (
    res &&
    typeof res === "object" &&
    "data" in res &&
    (res as { data: unknown }).data !== undefined &&
    !("isInitialized" in res) &&
    !("items" in res)
  ) {
    return (res as { data: T }).data;
  }
  return res as T;
}

export const competencyProfileService = {
  async getMyProfile(): Promise<CompetencyProfileResponse> {
    const res = await apiClient.get("/competency-profile/me");
    return unwrap<CompetencyProfileResponse>(res);
  },

  async getMyHistory(
    params?: QueryCompetencyHistoryParams
  ): Promise<PaginatedCompetencyHistoryResponse> {
    const res = await apiClient.get("/competency-profile/me/history", {
      params,
    });
    return unwrap<PaginatedCompetencyHistoryResponse>(res);
  },
};
