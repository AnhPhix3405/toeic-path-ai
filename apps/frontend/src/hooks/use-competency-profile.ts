import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { competencyProfileService } from "@/services/competency-profile.service";
import { QueryCompetencyHistoryParams } from "@/types/competency";

export const competencyProfileKeys = {
  all: ["competency-profile"] as const,
  me: () => [...competencyProfileKeys.all, "me"] as const,
  history: (params?: QueryCompetencyHistoryParams) =>
    [...competencyProfileKeys.all, "history", params ?? {}] as const,
};

export function useMyCompetencyProfile() {
  return useQuery({
    queryKey: competencyProfileKeys.me(),
    queryFn: () => competencyProfileService.getMyProfile(),
    staleTime: 30_000,
  });
}

export function useMyCompetencyHistory(params?: QueryCompetencyHistoryParams) {
  return useQuery({
    queryKey: competencyProfileKeys.history(params),
    queryFn: () => competencyProfileService.getMyHistory(params),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}
