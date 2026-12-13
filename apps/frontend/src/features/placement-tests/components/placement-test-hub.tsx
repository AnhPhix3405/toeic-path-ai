"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Clock,
  Loader2,
  Play,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { CodeBadge } from "@/components/common/code-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ActiveAttemptConflictDialog } from "@/features/exam-attempts/components/instructions/active-attempt-conflict-dialog";
import { useAbandonExamAttempt } from "@/hooks/use-exam-attempts";
import {
  usePlacementTestStatus,
  useStartPlacementTest,
} from "@/hooks/use-placement-tests";
import {
  extractAnotherExamConflict,
  extractApiErrorMeta,
} from "@/lib/validations/exam-attempt.schema";
import { AnotherExamInProgressErrorData } from "@/types/exam-attempt";
import { LatestPlacementResultCard } from "./latest-placement-result-card";
import { PlacementExamCard } from "./placement-exam-card";

function formatRemainingTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins} phút ${String(secs).padStart(2, "0")} giây`;
}

export function PlacementTestHub() {
  const router = useRouter();
  const { data, isLoading, isError, refetch } = usePlacementTestStatus();
  const startMutation = useStartPlacementTest();
  const abandonMutation = useAbandonExamAttempt();

  const [conflict, setConflict] =
    useState<AnotherExamInProgressErrorData | null>(null);
  const [pendingExamId, setPendingExamId] = useState<string | undefined>(
    undefined
  );

  const handleStart = async (examId?: string) => {
    setPendingExamId(examId);
    try {
      const summary = await startMutation.mutateAsync(
        examId ? { examId } : {}
      );
      const target = summary.attemptCode || summary.attemptId;
      router.push(`/exam-attempts/${target}`);
    } catch (error) {
      const conflictData = extractAnotherExamConflict(error);
      if (conflictData) {
        setConflict(conflictData);
        return;
      }
      const meta = extractApiErrorMeta(error);
      toast.error(
        meta.message || "Không thể bắt đầu bài đánh giá đầu vào. Vui lòng thử lại."
      );
    }
  };

  const handleResumeOldAttempt = (attemptId: string) => {
    setConflict(null);
    router.push(`/exam-attempts/${attemptId}`);
  };

  const handleAbandonAndStartNew = async (oldAttemptId: string) => {
    try {
      await abandonMutation.mutateAsync(oldAttemptId);
      setConflict(null);
      await handleStart(pendingExamId);
    } catch {
      toast.error("Không thể hủy bài thi cũ. Vui lòng thử lại.");
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-44 w-full rounded-2xl" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-52 rounded-2xl" />
          <Skeleton className="h-52 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card className="rounded-2xl border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/30 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Không thể tải thông tin bài kiểm tra đầu vào
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Vui lòng thử tải lại trang.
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

  const {
    hasCompletedPlacement,
    latestPlacementResult,
    inProgressAttempt,
    availableExams,
  } = data;

  const hasAvailableExams = availableExams.some(
    (e) => e.remainingAttempts === null || e.remainingAttempts > 0
  );

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <ClipboardCheck className="w-6 h-6 text-primary shrink-0" aria-hidden="true" />
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Đánh giá trình độ đầu vào TOEIC
          </h1>
        </div>
        <p className="text-sm text-muted-foreground mt-1">
          Hoàn thành bài kiểm tra nhanh để xác định chính xác điểm mạnh, điểm
          yếu theo từng Part và xây dựng hồ sơ năng lực cá nhân.
        </p>
      </div>

      {/* Priority 1: In-progress attempt banner */}
      {inProgressAttempt && (
        <Card className="rounded-2xl border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
                <h2 className="text-base font-bold">
                  {inProgressAttempt.examType === "placement_test"
                    ? "Bạn đang có bài kiểm tra đầu vào chưa hoàn thành"
                    : "Bạn đang có một bài thi khác chưa hoàn thành"}
                </h2>
              </div>
              <p className="text-sm font-semibold text-foreground">
                {inProgressAttempt.examTitle}
              </p>
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted-foreground">
                <CodeBadge code={inProgressAttempt.attemptCode} />
                {inProgressAttempt.isExpired ? (
                  <span className="font-semibold text-rose-700 dark:text-rose-400">
                    Hết thời gian làm bài — đang chờ chốt điểm
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-medium text-amber-900 dark:text-amber-200">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    Còn lại:{" "}
                    <strong className="font-mono tabular-nums">
                      {formatRemainingTime(inProgressAttempt.remainingSeconds)}
                    </strong>
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 shrink-0">
              {inProgressAttempt.isExpired ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => refetch()}
                  className="min-h-[44px] cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4 mr-1.5" aria-hidden="true" />
                  Làm mới trạng thái
                </Button>
              ) : (
                <Button
                  type="button"
                  disabled={startMutation.isPending}
                  onClick={() => {
                    if (inProgressAttempt.examType === "placement_test") {
                      void handleStart(inProgressAttempt.examId);
                    } else {
                      router.push(
                        `/exam-attempts/${inProgressAttempt.attemptCode || inProgressAttempt.attemptId}`
                      );
                    }
                  }}
                  className="min-h-[44px] cursor-pointer"
                >
                  {startMutation.isPending ? (
                    <Loader2 className="w-4 h-4 mr-1.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Play className="w-4 h-4 mr-1.5" aria-hidden="true" />
                  )}
                  Tiếp tục làm bài
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* Priority 1B: Quick Auto-Select Hero when no in-progress attempt & exams available */}
      {!inProgressAttempt && hasAvailableExams && (
        <Card className="rounded-2xl border-primary/25 bg-gradient-to-br from-primary/5 via-card to-indigo-50/50 dark:to-indigo-950/20 p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Đề xuất nhanh
            </div>
            <h2 className="text-lg font-bold text-foreground">
              {hasCompletedPlacement
                ? "Muốn đánh giá lại trình độ hiện tại?"
                : "Bắt đầu bài kiểm tra đầu vào ngay"}
            </h2>
            <p className="text-sm text-muted-foreground max-w-xl">
              Tự động chọn đề kiểm tra đầu vào phù hợp nhất cho bạn để đo năng
              lực Nghe & Đọc chỉ trong một lần làm bài.
            </p>
          </div>
          <Button
            type="button"
            disabled={startMutation.isPending}
            onClick={() => void handleStart()}
            className="min-h-[44px] px-6 shrink-0 cursor-pointer"
          >
            {startMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" aria-hidden="true" />
                Đang khởi tạo...
              </>
            ) : (
              <>
                <Play className="w-4 h-4 mr-2" aria-hidden="true" />
                Bắt đầu nhanh
              </>
            )}
          </Button>
        </Card>
      )}

      {/* Priority 2: Latest Placement Result */}
      {hasCompletedPlacement && latestPlacementResult && (
        <LatestPlacementResultCard result={latestPlacementResult} />
      )}

      {/* Priority 3: Available Placement Exams or Warm Empty State */}
      {availableExams.length === 0 ? (
        <Card className="rounded-2xl border-border bg-card p-8 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-muted flex items-center justify-center">
            <BookOpen className="w-6 h-6 text-muted-foreground" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-bold text-foreground">
              Hiện chưa có đề kiểm tra đầu vào nào đang mở
            </h2>
            <p className="text-sm text-muted-foreground">
              Bạn vẫn có thể thiết lập mục tiêu học tập hoặc làm một đề thi thử
              TOEIC để khởi tạo hồ sơ năng lực ngay hôm nay.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button asChild className="min-h-[44px] w-full sm:w-auto cursor-pointer">
              <Link href="/exams">
                Khám phá Thư viện đề thi
                <ArrowRight className="w-4 h-4 ml-1.5" aria-hidden="true" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="min-h-[44px] w-full sm:w-auto cursor-pointer"
            >
              <Link href="/learning-goal">Thiết lập mục tiêu học tập</Link>
            </Button>
          </div>
        </Card>
      ) : (
        <div className="space-y-3">
          <h2 className="text-base font-bold text-foreground">
            Danh sách đề đánh giá đầu vào ({availableExams.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {availableExams.map((exam) => (
              <PlacementExamCard
                key={exam.id}
                exam={exam}
                isStarting={startMutation.isPending}
                onStartExam={(id) => void handleStart(id)}
              />
            ))}
          </div>
        </div>
      )}

      <ActiveAttemptConflictDialog
        conflict={conflict}
        isAbandoning={abandonMutation.isPending}
        onClose={() => setConflict(null)}
        onResumeOldAttempt={handleResumeOldAttempt}
        onAbandonAndStartNew={(id) => void handleAbandonAndStartNew(id)}
      />
    </div>
  );
}
