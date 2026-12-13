import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { reviewScheduleService } from "@/services/review-schedule.service";
import {
  QueryReviewScheduleParams,
  StartReviewSessionDto,
  UpdateReviewScheduleStatusDto,
} from "@/types/review-schedule";
import { adaptivePracticeKeys } from "./use-adaptive-practice";

export const reviewScheduleKeys = {
  all: ["review-schedules"] as const,
  list: (params?: QueryReviewScheduleParams) =>
    [...reviewScheduleKeys.all, "list", params ?? {}] as const,
};

export function useMyReviewSchedules(params?: QueryReviewScheduleParams) {
  return useQuery({
    queryKey: reviewScheduleKeys.list(params),
    queryFn: () => reviewScheduleService.getMySchedules(params),
    placeholderData: keepPreviousData,
    staleTime: 20_000,
  });
}

export function useStartReviewSession() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dto: StartReviewSessionDto = {}) =>
      reviewScheduleService.startReviewSession(dto),
    onSuccess: (session) => {
      queryClient.setQueryData(adaptivePracticeKeys.detail(session.id), session);
      queryClient.invalidateQueries({ queryKey: ["student-dashboard"] });
    },
  });
}

export function useUpdateReviewScheduleStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      scheduleId,
      dto,
    }: {
      scheduleId: string;
      dto: UpdateReviewScheduleStatusDto;
    }) => reviewScheduleService.updateStatus(scheduleId, dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: reviewScheduleKeys.all });
      queryClient.invalidateQueries({ queryKey: ["student-dashboard"] });
    },
  });
}
