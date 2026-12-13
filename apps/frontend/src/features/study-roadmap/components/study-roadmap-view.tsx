"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  ChevronDown,
  ChevronUp,
  Compass,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { AdaptiveSessionConflictDialog } from "@/features/adaptive-practice/components/adaptive-session-conflict-dialog";
import {
  useAbandonAdaptivePractice,
  useStartAdaptivePractice,
} from "@/hooks/use-adaptive-practice";
import {
  useGenerateStudyRoadmap,
  useMyStudyRoadmap,
  useRebalanceStudyRoadmap,
  useUpdateRoadmapItemStatus,
} from "@/hooks/use-study-roadmap";
import { formatDateVN } from "@/lib/date-format";
import { cn } from "@/lib/utils";
import { extractApiErrorMeta } from "@/lib/validations/exam-attempt.schema";
import {
  extractAdaptiveSessionConflict,
  GenerateStudyRoadmapFormValues,
  generateStudyRoadmapSchema,
} from "@/lib/validations/sprint9.schema";
import { AdaptiveSessionConflictData } from "@/types/adaptive-practice";
import { RoadmapItem, RoadmapItemStatus } from "@/types/study-roadmap";
import { RoadmapItemCard } from "./roadmap-item-card";

const WEEK_PRESETS = [2, 4, 8, 12];

export function StudyRoadmapView() {
  const router = useRouter();
  const { data, isLoading, isError, refetch } = useMyStudyRoadmap();
  const generateMutation = useGenerateStudyRoadmap();
  const updateItemMutation = useUpdateRoadmapItemStatus();
  const rebalanceMutation = useRebalanceStudyRoadmap();
  const startPracticeMutation = useStartAdaptivePractice();
  const abandonPracticeMutation = useAbandonAdaptivePractice();

  const [expandedWeek, setExpandedWeek] = useState<number | null>(null);
  const [showRebalanceModal, setShowRebalanceModal] = useState(false);
  const [showRegenerateModal, setShowRegenerateModal] = useState(false);
  const [conflict, setConflict] = useState<AdaptiveSessionConflictData | null>(
    null
  );
  const [pendingRoadmapItemId, setPendingRoadmapItemId] = useState<
    string | null
  >(null);

  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors },
  } = useForm<GenerateStudyRoadmapFormValues>({
    resolver: zodResolver(generateStudyRoadmapSchema),
    mode: "onChange",
    defaultValues: { durationWeeks: 4 },
  });

  const watchedWeeks = useWatch({ control, name: "durationWeeks" });

  const handleGenerate = async (values: GenerateStudyRoadmapFormValues) => {
    try {
      await generateMutation.mutateAsync({
        durationWeeks: values.durationWeeks,
      });
      setShowRegenerateModal(false);
      toast.success("Đã tạo lộ trình học tập cá nhân hóa!");
    } catch (error) {
      const meta = extractApiErrorMeta(error);
      toast.error(meta.message || "Không thể tạo lộ trình học tập.");
    }
  };

  const handleRebalance = async () => {
    try {
      await rebalanceMutation.mutateAsync();
      setShowRebalanceModal(false);
      toast.success("Đã cân bằng lại lộ trình học tập!");
    } catch (error) {
      const meta = extractApiErrorMeta(error);
      toast.error(meta.message || "Không thể cân bằng lại lộ trình.");
    }
  };

  const handleStatusChange = async (
    item: RoadmapItem,
    nextStatus: RoadmapItemStatus
  ) => {
    try {
      await updateItemMutation.mutateAsync({
        itemId: item.id,
        dto: { status: nextStatus, version: item.version },
      });
      toast.success("Đã cập nhật trạng thái nhiệm vụ.");
    } catch (error) {
      const meta = extractApiErrorMeta(error);
      if (
        meta.status === 409 ||
        meta.errorCode === "ERR_OPTIMISTIC_LOCK_CONFLICT"
      ) {
        toast.error(
          "Nhiệm vụ vừa được cập nhật ở nơi khác — đang tải lại lộ trình mới nhất."
        );
        void refetch();
        return;
      }
      toast.error(meta.message || "Không thể cập nhật trạng thái nhiệm vụ.");
    }
  };

  const handleStartRoadmapPractice = async (item: RoadmapItem) => {
    setPendingRoadmapItemId(item.id);
    try {
      const session = await startPracticeMutation.mutateAsync({
        mode: "roadmap_item",
        roadmapItemId: item.id,
        targetQuestionCount: 10,
      });
      router.push(`/practice/${session.id}`);
    } catch (error) {
      const conflictData = extractAdaptiveSessionConflict(error);
      if (conflictData) {
        setConflict(conflictData);
        return;
      }
      const meta = extractApiErrorMeta(error);
      toast.error(meta.message || "Không thể bắt đầu phiên luyện tập.");
    }
  };

  const handleAbandonAndRetry = async (oldSessionId: string) => {
    try {
      await abandonPracticeMutation.mutateAsync(oldSessionId);
      setConflict(null);
      if (pendingRoadmapItemId) {
        const session = await startPracticeMutation.mutateAsync({
          mode: "roadmap_item",
          roadmapItemId: pendingRoadmapItemId,
          targetQuestionCount: 10,
        });
        router.push(`/practice/${session.id}`);
      }
    } catch {
      toast.error("Không thể hủy phiên luyện tập cũ.");
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-44 w-full rounded-2xl" />
        <Skeleton className="h-56 w-full rounded-2xl" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card className="rounded-2xl border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/30 p-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>Không thể tải lộ trình học tập.</span>
        </div>
        <Button variant="outline" onClick={() => refetch()} className="cursor-pointer">
          <RefreshCw className="w-4 h-4 mr-1.5" aria-hidden="true" />
          Thử lại
        </Button>
      </Card>
    );
  }

  // Cold Start: no active roadmap
  if (!data.hasRoadmap || !data.roadmap) {
    return (
      <div className="space-y-6">
        <div>
          <div className="flex items-center gap-2">
            <Compass className="w-6 h-6 text-primary shrink-0" aria-hidden="true" />
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
              Lộ trình học tập cá nhân hóa
            </h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Xây dựng kế hoạch học tập từng tuần bám sát mục tiêu điểm số và năng
            lực hiện tại của bạn.
          </p>
        </div>

        <Card className="max-w-2xl rounded-2xl border-border bg-card p-6 sm:p-8 shadow-sm">
          <form
            onSubmit={handleSubmit(handleGenerate)}
            noValidate
            className="space-y-5"
          >
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-foreground">
                Tạo lộ trình học tập đầu tiên của bạn
              </h2>
              <p className="text-xs text-muted-foreground">
                Chọn thời lượng lộ trình mong muốn (từ 1 đến 24 tuần).
              </p>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="durationWeeks"
                className="block text-sm font-semibold text-foreground"
              >
                Số tuần học (1 – 24 tuần)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {WEEK_PRESETS.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() =>
                      setValue("durationWeeks", w, {
                        shouldValidate: true,
                        shouldDirty: true,
                      })
                    }
                    className={cn(
                      "min-h-[44px] min-w-[72px] rounded-xl border px-3 text-xs font-mono font-bold cursor-pointer transition-colors",
                      watchedWeeks === w
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-background text-foreground hover:bg-accent"
                    )}
                  >
                    {w} tuần
                  </button>
                ))}
                <Input
                  id="durationWeeks"
                  type="number"
                  min={1}
                  max={24}
                  aria-invalid={Boolean(errors.durationWeeks)}
                  aria-describedby={
                    errors.durationWeeks ? "durationWeeks-error" : undefined
                  }
                  className="w-24 min-h-[44px] font-mono tabular-nums"
                  {...register("durationWeeks", { valueAsNumber: true })}
                />
              </div>
              {errors.durationWeeks && (
                <p
                  id="durationWeeks-error"
                  role="alert"
                  className="text-xs font-medium text-rose-600 dark:text-rose-400"
                >
                  {errors.durationWeeks.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              disabled={generateMutation.isPending}
              className="min-h-[44px] w-full sm:w-auto px-6 cursor-pointer"
            >
              {generateMutation.isPending ? (
                <>
                  <Loader2
                    className="w-4 h-4 mr-2 animate-spin"
                    aria-hidden="true"
                  />
                  Đang tạo lộ trình...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 mr-2" aria-hidden="true" />
                  Tạo lộ trình học tập
                </>
              )}
            </Button>
          </form>
        </Card>
      </div>
    );
  }

  const roadmap = data.roadmap;
  const activeWeekNum = expandedWeek ?? roadmap.currentWeekNumber;

  return (
    <div className="space-y-6">
      {/* Header Summary Card */}
      <Card className="rounded-2xl border-border bg-card p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Compass className="w-6 h-6 text-primary shrink-0" aria-hidden="true" />
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">
                {roadmap.title}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                {formatDateVN(roadmap.startDate)} →{" "}
                {formatDateVN(roadmap.endDate)}
              </span>
              <span>•</span>
              <span>
                Mục tiêu:{" "}
                <strong className="font-mono text-foreground">
                  {roadmap.targetScoreSnapshot} điểm
                </strong>
              </span>
              <span>•</span>
              <span>
                Tuần hiện tại:{" "}
                <strong className="font-mono text-primary">
                  Tuần {roadmap.currentWeekNumber}/{roadmap.totalWeeks}
                </strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={rebalanceMutation.isPending}
              onClick={() => setShowRebalanceModal(true)}
              className="min-h-[40px] cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 mr-1.5" aria-hidden="true" />
              Cân bằng lại lộ trình
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={generateMutation.isPending}
              onClick={() => setShowRegenerateModal(true)}
              className="min-h-[40px] cursor-pointer"
            >
              <Sparkles className="w-4 h-4 mr-1.5" aria-hidden="true" />
              Tạo lộ trình mới
            </Button>
          </div>
        </div>

        {/* Overall progress */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              Tiến độ hoàn thành:{" "}
              <strong className="font-mono text-foreground">
                {roadmap.completedItemsCount}/{roadmap.totalItemsCount}
              </strong>{" "}
              nhiệm vụ
            </span>
            <span className="font-mono font-bold text-primary tabular-nums">
              {roadmap.completionPercentage}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={`Tiến độ lộ trình ${roadmap.completionPercentage}%`}
            aria-valuenow={roadmap.completionPercentage}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-full bg-primary transition-all duration-300 motion-reduce:transition-none"
              style={{ width: `${roadmap.completionPercentage}%` }}
            />
          </div>
        </div>

        {data.isOutdated && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Mục tiêu hoặc năng lực của bạn vừa thay đổi. Bạn nên cân bằng
                lại lộ trình để nhiệm vụ sát thực tế nhất.
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowRebalanceModal(true)}
              className="h-8 shrink-0 cursor-pointer"
            >
              Cân bằng ngay
            </Button>
          </div>
        )}
      </Card>

      {/* Weekly Timeline */}
      <div className="space-y-4">
        {roadmap.weeks.map((week) => {
          const isOpen = activeWeekNum === week.weekNumber;
          const isCurrent = week.weekNumber === roadmap.currentWeekNumber;
          return (
            <Card
              key={week.weekNumber}
              className={cn(
                "rounded-2xl border bg-card shadow-sm overflow-hidden",
                isCurrent ? "border-primary/40" : "border-border"
              )}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() =>
                  setExpandedWeek(isOpen ? -1 : week.weekNumber)
                }
                className="w-full p-5 text-left flex items-center justify-between gap-3 hover:bg-accent/30 transition-colors cursor-pointer"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold uppercase tracking-wider text-primary">
                      Tuần {week.weekNumber}
                    </span>
                    {isCurrent && (
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
                        Tuần hiện tại
                      </span>
                    )}
                  </div>
                  <h2 className="text-base font-bold text-foreground truncate">
                    {week.theme}
                  </h2>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-xs font-bold tabular-nums text-muted-foreground">
                    {week.completionPercentage}%
                  </span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="px-5 pb-5 space-y-3 border-t border-border pt-4">
                  {week.items.map((item) => (
                    <RoadmapItemCard
                      key={item.id}
                      item={item}
                      isUpdatingStatus={updateItemMutation.isPending}
                      isStartingPractice={startPracticeMutation.isPending}
                      onStatusChange={(it, st) => void handleStatusChange(it, st)}
                      onStartRoadmapPractice={(it) =>
                        void handleStartRoadmapPractice(it)
                      }
                    />
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* Rebalance confirmation modal */}
      <Dialog open={showRebalanceModal} onOpenChange={setShowRebalanceModal}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Cân bằng lại lộ trình học tập?</DialogTitle>
            <DialogDescription>
              Các nhiệm vụ bạn đã hoàn thành hoặc đang học sẽ được giữ nguyên.
              Hệ thống chỉ tối ưu lại các nhiệm vụ chưa học theo năng lực mới
              nhất.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setShowRebalanceModal(false)}
              className="min-h-[44px] cursor-pointer"
            >
              Hủy
            </Button>
            <Button
              disabled={rebalanceMutation.isPending}
              onClick={() => void handleRebalance()}
              className="min-h-[44px] cursor-pointer"
            >
              {rebalanceMutation.isPending && (
                <Loader2 className="w-4 h-4 mr-1.5 animate-spin" aria-hidden="true" />
              )}
              Xác nhận cân bằng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Regenerate modal */}
      <Dialog open={showRegenerateModal} onOpenChange={setShowRegenerateModal}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Tạo lộ trình học tập mới?</DialogTitle>
            <DialogDescription>
              Lộ trình hiện tại sẽ được lưu trữ và thay thế bằng một lộ trình
              mới theo số tuần bạn chọn.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit(handleGenerate)} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="regenDurationWeeks"
                className="block text-sm font-semibold text-foreground"
              >
                Số tuần học (1 – 24)
              </label>
              <Input
                id="regenDurationWeeks"
                type="number"
                min={1}
                max={24}
                className="font-mono min-h-[44px]"
                {...register("durationWeeks", { valueAsNumber: true })}
              />
              {errors.durationWeeks && (
                <p
                  role="alert"
                  className="text-xs font-medium text-rose-600 dark:text-rose-400"
                >
                  {errors.durationWeeks.message}
                </p>
              )}
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowRegenerateModal(false)}
                className="min-h-[44px] cursor-pointer"
              >
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={generateMutation.isPending}
                className="min-h-[44px] cursor-pointer"
              >
                {generateMutation.isPending && (
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" aria-hidden="true" />
                )}
                Tạo lộ trình mới
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AdaptiveSessionConflictDialog
        conflict={conflict}
        isAbandoning={abandonPracticeMutation.isPending}
        onClose={() => setConflict(null)}
        onResumeOldSession={(id) => {
          setConflict(null);
          router.push(`/practice/${id}`);
        }}
        onAbandonAndStartNew={(id) => void handleAbandonAndRetry(id)}
      />
    </div>
  );
}
