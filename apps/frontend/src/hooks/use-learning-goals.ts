import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { learningGoalsService } from "@/services/learning-goals.service";
import { UpsertLearningGoalDto } from "@/types/learning-goal";

export const learningGoalKeys = {
  all: ["learning-goals"] as const,
  me: () => [...learningGoalKeys.all, "me"] as const,
};

export function useMyLearningGoal() {
  return useQuery({
    queryKey: learningGoalKeys.me(),
    queryFn: () => learningGoalsService.getMyGoal(),
    staleTime: 30_000,
  });
}

export function useUpsertLearningGoal() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpsertLearningGoalDto) =>
      learningGoalsService.upsertMyGoal(payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(learningGoalKeys.me(), updated);
      queryClient.invalidateQueries({ queryKey: ["student-dashboard"] });
    },
  });
}
