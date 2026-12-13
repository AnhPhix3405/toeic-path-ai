import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { studyRoadmapService } from "@/services/study-roadmap.service";
import {
  GenerateStudyRoadmapDto,
  UpdateRoadmapItemStatusDto,
} from "@/types/study-roadmap";

export const studyRoadmapKeys = {
  all: ["study-roadmaps"] as const,
  me: () => [...studyRoadmapKeys.all, "me"] as const,
};

export function useMyStudyRoadmap() {
  return useQuery({
    queryKey: studyRoadmapKeys.me(),
    queryFn: () => studyRoadmapService.getMyRoadmap(),
    staleTime: 20_000,
  });
}

export function useGenerateStudyRoadmap() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dto: GenerateStudyRoadmapDto = {}) =>
      studyRoadmapService.generateRoadmap(dto),
    onSuccess: (data) => {
      queryClient.setQueryData(studyRoadmapKeys.me(), data);
      queryClient.invalidateQueries({ queryKey: ["student-dashboard"] });
    },
  });
}

export function useUpdateRoadmapItemStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      itemId,
      dto,
    }: {
      itemId: string;
      dto: UpdateRoadmapItemStatusDto;
    }) => studyRoadmapService.updateItemStatus(itemId, dto),
    onSuccess: (data) => {
      queryClient.setQueryData(studyRoadmapKeys.me(), data);
      queryClient.invalidateQueries({ queryKey: ["student-dashboard"] });
    },
  });
}

export function useRebalanceStudyRoadmap() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => studyRoadmapService.rebalanceRoadmap(),
    onSuccess: (data) => {
      queryClient.setQueryData(studyRoadmapKeys.me(), data);
      queryClient.invalidateQueries({ queryKey: ["student-dashboard"] });
    },
  });
}
