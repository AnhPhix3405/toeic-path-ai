"use client";

import React, { useCallback, useState } from "react";
import { AlertCircle, RefreshCw, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useMyLearningGoal,
  useUpsertLearningGoal,
} from "@/hooks/use-learning-goals";
import { LearningFocusMode, UpsertLearningGoalDto } from "@/types/learning-goal";
import { LearningGoalForm } from "./learning-goal-form";
import { LearningGoalSummaryCard } from "./learning-goal-summary-card";

export function LearningGoalPageView() {
  const { data, isLoading, isError, refetch } = useMyLearningGoal();
  const upsertMutation = useUpsertLearningGoal();

  const [draft, setDraft] = useState<{
    targetScore: number;
    currentScore: number | null;
    targetExamDate: string | null;
    dailyStudyMinutes: number;
    weeklyStudyDays: number;
    focusMode: LearningFocusMode;
  }>({
    targetScore: 650,
    currentScore: null,
    targetExamDate: null,
    dailyStudyMinutes: 45,
    weeklyStudyDays: 5,
    focusMode: "balanced",
  });

  const handleDraftChange = useCallback(
    (next: typeof draft) => {
      setDraft(next);
    },
    []
  );

  const handleSubmitGoal = async (payload: UpsertLearningGoalDto) => {
    await upsertMutation.mutateAsync(payload);
  };

  if (isLoading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Skeleton className="h-[480px] rounded-2xl lg:col-span-7" />
          <Skeleton className="h-[340px] rounded-2xl lg:col-span-5" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <Card className="rounded-2xl border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/30 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Không thể tải mục tiêu học tập
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Vui lòng kiểm tra kết nối mạng và thử tải lại.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => refetch()}
          className="min-h-[44px] cursor-pointer"
        >
          <RefreshCw className="w-4 h-4 mr-1.5" aria-hidden="true" />
          Thử lại
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Target className="w-6 h-6 text-primary shrink-0" aria-hidden="true" />
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
              Mục tiêu học tập TOEIC
            </h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {data?.hasGoal
              ? "Điều chỉnh mục tiêu điểm số và lịch học bất cứ lúc nào để lộ trình luôn phù hợp với bạn."
              : "Bắt đầu hành trình chinh phục TOEIC bằng việc đặt mục tiêu điểm số và thời gian học mỗi tuần."}
          </p>
        </div>
      </div>

      {/* Mobile compact summary strip */}
      <div className="lg:hidden rounded-2xl border border-primary/20 bg-primary/5 p-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">Mục tiêu đang chọn</p>
          <p className="font-mono text-xl font-extrabold text-primary tabular-nums">
            {draft.targetScore} điểm
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">Nhịp độ tuần</p>
          <p className="font-mono text-sm font-bold text-foreground tabular-nums">
            {((draft.dailyStudyMinutes * draft.weeklyStudyDays) / 60).toFixed(1)}{" "}
            giờ/tuần
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <LearningGoalForm
            goalResponse={data}
            isSubmitting={upsertMutation.isPending}
            onSubmitGoal={handleSubmitGoal}
            onDraftChange={handleDraftChange}
          />
        </div>
        <div className="lg:col-span-5">
          <LearningGoalSummaryCard
            goalResponse={data}
            draftTargetScore={draft.targetScore}
            draftCurrentScore={draft.currentScore}
            draftTargetExamDate={draft.targetExamDate}
            draftDailyMinutes={draft.dailyStudyMinutes}
            draftWeeklyDays={draft.weeklyStudyDays}
            draftFocusMode={draft.focusMode}
          />
        </div>
      </div>
    </div>
  );
}
