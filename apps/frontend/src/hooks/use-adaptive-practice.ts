import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { adaptivePracticeService } from "@/services/adaptive-practice.service";
import {
  AdaptivePracticeSession,
  QueryAdaptiveHistoryParams,
  StartAdaptivePracticeDto,
  SubmitAdaptiveAnswerDto,
} from "@/types/adaptive-practice";

export const adaptivePracticeKeys = {
  all: ["adaptive-practice"] as const,
  detail: (sessionId: string) =>
    [...adaptivePracticeKeys.all, "detail", sessionId] as const,
  history: (params?: QueryAdaptiveHistoryParams) =>
    [...adaptivePracticeKeys.all, "history", params ?? {}] as const,
};

export function useAdaptiveSessionDetail(sessionId: string | null) {
  return useQuery({
    queryKey: adaptivePracticeKeys.detail(sessionId ?? ""),
    queryFn: () => adaptivePracticeService.getSessionDetail(sessionId!),
    enabled: Boolean(sessionId),
    refetchOnWindowFocus: false,
  });
}

export function useAdaptivePracticeHistory(
  params?: QueryAdaptiveHistoryParams
) {
  return useQuery({
    queryKey: adaptivePracticeKeys.history(params),
    queryFn: () => adaptivePracticeService.getHistory(params),
    placeholderData: keepPreviousData,
    staleTime: 20_000,
  });
}

export function useStartAdaptivePractice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dto: StartAdaptivePracticeDto) =>
      adaptivePracticeService.startSession(dto),
    onSuccess: (session) => {
      queryClient.setQueryData(adaptivePracticeKeys.detail(session.id), session);
      queryClient.invalidateQueries({
        queryKey: ["adaptive-practice", "history"],
      });
      queryClient.invalidateQueries({ queryKey: ["student-dashboard"] });
    },
  });
}

export function useSubmitAdaptiveAnswer(sessionId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      itemId,
      dto,
    }: {
      itemId: string;
      dto: SubmitAdaptiveAnswerDto;
    }) => adaptivePracticeService.submitAnswer(sessionId, itemId, dto),
    onSuccess: (feedback) => {
      // Merge feedback locally without refetching entire session (#1003)
      queryClient.setQueryData<AdaptivePracticeSession>(
        adaptivePracticeKeys.detail(sessionId),
        (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            answeredCount: feedback.sessionProgress.answeredCount,
            correctCount: feedback.sessionProgress.correctCount,
            wrongCount: feedback.sessionProgress.wrongCount,
            accuracyPercentage: feedback.sessionProgress.accuracyPercentage,
            items: prev.items.map((item) =>
              item.id === feedback.itemId
                ? {
                    ...item,
                    selectedOptionId: feedback.selectedOptionId,
                    isCorrect: feedback.isCorrect,
                    correctOptionId: feedback.correctOptionId,
                    explanation: feedback.explanation,
                    transcript: feedback.transcript,
                    answeredAt: new Date().toISOString(),
                  }
                : item
            ),
          };
        }
      );
    },
  });
}

export function useCompleteAdaptivePractice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (sessionId: string) =>
      adaptivePracticeService.completeSession(sessionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adaptivePracticeKeys.all });
      queryClient.invalidateQueries({ queryKey: ["study-roadmaps"] });
      queryClient.invalidateQueries({ queryKey: ["review-schedules"] });
      queryClient.invalidateQueries({ queryKey: ["student-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["competency-profile"] });
    },
  });
}

export function useAbandonAdaptivePractice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (sessionId: string) =>
      adaptivePracticeService.abandonSession(sessionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adaptivePracticeKeys.all });
      queryClient.invalidateQueries({ queryKey: ["student-dashboard"] });
    },
  });
}
