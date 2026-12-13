import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { placementTestsService } from "@/services/placement-tests.service";
import { StartPlacementTestDto } from "@/types/placement-test";

export const placementTestKeys = {
  all: ["placement-tests"] as const,
  status: () => [...placementTestKeys.all, "status"] as const,
};

export function usePlacementTestStatus() {
  return useQuery({
    queryKey: placementTestKeys.status(),
    queryFn: () => placementTestsService.getStatus(),
    staleTime: 15_000,
  });
}

export function useStartPlacementTest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dto: StartPlacementTestDto = {}) =>
      placementTestsService.startPlacementTest(dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: placementTestKeys.all });
      queryClient.invalidateQueries({ queryKey: ["public-exams"] });
    },
  });
}
