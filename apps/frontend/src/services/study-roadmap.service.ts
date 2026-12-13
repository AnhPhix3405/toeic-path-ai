import apiClient from "./api-client";
import {
  GenerateStudyRoadmapDto,
  StudyRoadmapResponse,
  UpdateRoadmapItemStatusDto,
} from "@/types/study-roadmap";

function unwrap<T>(res: unknown): T {
  if (
    res &&
    typeof res === "object" &&
    "data" in res &&
    (res as { data: unknown }).data !== undefined &&
    !("hasRoadmap" in res)
  ) {
    return (res as { data: T }).data;
  }
  return res as T;
}

export const studyRoadmapService = {
  async getMyRoadmap(): Promise<StudyRoadmapResponse> {
    const res = await apiClient.get("/study-roadmaps/me");
    return unwrap<StudyRoadmapResponse>(res);
  },

  async generateRoadmap(
    dto: GenerateStudyRoadmapDto = {}
  ): Promise<StudyRoadmapResponse> {
    const res = await apiClient.post("/study-roadmaps/generate", dto);
    return unwrap<StudyRoadmapResponse>(res);
  },

  async updateItemStatus(
    itemId: string,
    dto: UpdateRoadmapItemStatusDto
  ): Promise<StudyRoadmapResponse> {
    const res = await apiClient.patch(
      `/study-roadmaps/items/${itemId}/status`,
      dto
    );
    return unwrap<StudyRoadmapResponse>(res);
  },

  async rebalanceRoadmap(): Promise<StudyRoadmapResponse> {
    const res = await apiClient.post("/study-roadmaps/rebalance");
    return unwrap<StudyRoadmapResponse>(res);
  },
};
