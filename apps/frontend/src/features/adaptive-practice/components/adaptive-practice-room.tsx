"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Flag,
  Loader2,
  XCircle,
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
import { Skeleton } from "@/components/ui/skeleton";
import { ExamAudioPlayer } from "@/features/exam-attempts/components/shared/exam-audio-player";
import {
  useAbandonAdaptivePractice,
  useAdaptiveSessionDetail,
  useCompleteAdaptivePractice,
  useSubmitAdaptiveAnswer,
} from "@/hooks/use-adaptive-practice";
import { cn } from "@/lib/utils";
import { extractApiErrorMeta } from "@/lib/validations/exam-attempt.schema";
import { AdaptivePracticeSummary } from "@/types/adaptive-practice";
import { PracticeModeBadge } from "./adaptive-badges";

export interface AdaptivePracticeRoomProps {
  sessionId: string;
}

function computeElapsedSeconds(startedAtMs: number): number {
  if (startedAtMs <= 0) return 0;
  return Math.min(3600, Math.max(0, Math.round((Date.now() - startedAtMs) / 1000)));
}

export function AdaptivePracticeRoom({ sessionId }: AdaptivePracticeRoomProps) {
  const router = useRouter();
  const { data: session, isLoading, isError, refetch } =
    useAdaptiveSessionDetail(sessionId);
  const submitAnswerMutation = useSubmitAdaptiveAnswer(sessionId);
  const completeMutation = useCompleteAdaptivePractice();
  const abandonMutation = useAbandonAdaptivePractice();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [summary, setSummary] = useState<AdaptivePracticeSummary | null>(null);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [showAbandonModal, setShowAbandonModal] = useState(false);

  const itemStartedAtRef = useRef<number>(0);

  useEffect(() => {
    itemStartedAtRef.current = Date.now();
  }, [currentIndex]);

  const groupMap = useMemo(() => {
    const map = new Map<
      string,
      NonNullable<typeof session>["questionGroups"][number]
    >();
    if (!session) return map;
    for (const g of session.questionGroups) {
      map.set(g.id, g);
    }
    return map;
  }, [session]);

  if (isLoading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-14 w-full rounded-2xl" />
        <Skeleton className="h-[420px] w-full rounded-2xl" />
      </div>
    );
  }

  if (isError || !session) {
    return (
      <Card className="rounded-2xl border-border bg-card p-8 text-center space-y-4">
        <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" aria-hidden="true" />
        <h1 className="text-lg font-bold text-foreground">
          Không tìm thấy phiên luyện tập
        </h1>
        <div className="flex justify-center gap-3">
          <Button variant="outline" onClick={() => refetch()} className="cursor-pointer">
            Thử lại
          </Button>
          <Button asChild className="cursor-pointer">
            <Link href="/practice">Quay lại Luyện tập</Link>
          </Button>
        </div>
      </Card>
    );
  }

  // Summary view after completion (or opening an already-completed session)
  if (summary || session.status === "completed") {
    const accuracy =
      summary?.accuracyPercentage ?? session.accuracyPercentage ?? 0;
    const correct = summary?.correctCount ?? session.correctCount;
    const wrong = summary?.wrongCount ?? session.wrongCount;
    const skipped = summary?.skippedCount ?? session.skippedCount;
    const total = summary?.totalQuestions ?? session.totalQuestions;

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <Card className="rounded-2xl border-emerald-200 dark:border-emerald-900 bg-card p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-emerald-700 dark:text-emerald-400 text-sm font-bold">
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                Hoàn thành phiên luyện tập!
              </div>
              <h1 className="text-2xl font-extrabold text-foreground">
                Tổng kết kết quả
              </h1>
            </div>
            <PracticeModeBadge mode={session.mode} />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
              <p className="text-xs text-muted-foreground">Độ chính xác</p>
              <p className="font-mono text-2xl font-extrabold tabular-nums text-primary mt-0.5">
                {accuracy}%
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/30 p-4">
              <p className="text-xs text-muted-foreground">Câu đúng</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                {correct}/{total}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/30 p-4">
              <p className="text-xs text-muted-foreground">Câu sai</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-rose-700 dark:text-rose-400 mt-0.5">
                {wrong}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/30 p-4">
              <p className="text-xs text-muted-foreground">Bỏ trống</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-foreground mt-0.5">
                {skipped}
              </p>
            </div>
          </div>

          {summary?.partBreakdown && summary.partBreakdown.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-bold text-foreground">
                Kết quả theo từng Part
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {summary.partBreakdown.map((pb) => (
                  <div
                    key={pb.partNumber}
                    className="rounded-xl border border-border px-3.5 py-2.5 flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-foreground">
                      Part {pb.partNumber}
                    </span>
                    <span className="font-mono tabular-nums text-muted-foreground">
                      {pb.correctCount}/{pb.totalQuestions} đúng (
                      <strong className="text-foreground">
                        {pb.accuracyPercentage}%
                      </strong>
                      )
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Button asChild className="min-h-[44px] cursor-pointer">
              <Link href="/dashboard">Về Dashboard</Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="min-h-[44px] cursor-pointer"
            >
              <Link href="/learning-path">Xem Lộ trình học tập</Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="min-h-[44px] cursor-pointer"
            >
              <Link href="/practice">Luyện tập thêm</Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const items = session.items;
  const safeIdx = Math.min(currentIndex, Math.max(0, items.length - 1));
  const currentItem = items[safeIdx];
  const group = currentItem?.questionGroupId
    ? groupMap.get(currentItem.questionGroupId) ?? null
    : null;

  const isAnswered = Boolean(
    currentItem?.answeredAt || currentItem?.selectedOptionId
  );
  const isSubmittingAnswer = submitAnswerMutation.isPending;

  const handleSelectOption = async (optionId: string) => {
    if (!currentItem || isAnswered || isSubmittingAnswer) return;
    const elapsed = computeElapsedSeconds(itemStartedAtRef.current);
    try {
      await submitAnswerMutation.mutateAsync({
        itemId: currentItem.id,
        dto: { selectedOptionId: optionId, timeSpentSeconds: elapsed },
      });
    } catch (error) {
      const meta = extractApiErrorMeta(error);
      toast.error(meta.message || "Không thể ghi nhận đáp án. Vui lòng thử lại.");
    }
  };

  const handleComplete = async () => {
    try {
      const res = await completeMutation.mutateAsync(session.id);
      setShowCompleteModal(false);
      setSummary(res);
      toast.success("Đã hoàn thành phiên luyện tập!");
    } catch (error) {
      const meta = extractApiErrorMeta(error);
      toast.error(meta.message || "Không thể hoàn thành phiên.");
    }
  };

  const handleAbandon = async () => {
    try {
      await abandonMutation.mutateAsync(session.id);
      setShowAbandonModal(false);
      toast.success("Đã hủy phiên luyện tập.");
      router.push("/practice");
    } catch {
      toast.error("Không thể hủy phiên luyện tập.");
    }
  };

  const itemAudio = currentItem?.mediaResources.find((m) =>
    m.resourceType.toLowerCase().includes("audio")
  );
  const itemImage = currentItem?.mediaResources.find((m) =>
    m.resourceType.toLowerCase().includes("image")
  );
  const groupAudio = group?.mediaResources.find((m) =>
    m.resourceType.toLowerCase().includes("audio")
  );
  const groupImage = group?.mediaResources.find((m) =>
    m.resourceType.toLowerCase().includes("image")
  );

  const progressPct =
    items.length > 0
      ? Math.round((session.answeredCount / items.length) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {/* Sticky Header */}
      <Card className="rounded-2xl border-border bg-card p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <PracticeModeBadge mode={session.mode} />
          <span className="text-sm font-bold font-mono tabular-nums text-foreground">
            Câu {safeIdx + 1} / {items.length}
          </span>
          <span className="text-xs text-muted-foreground font-mono tabular-nums">
            (Đã trả lời: {session.answeredCount} • Đúng: {session.correctCount})
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={abandonMutation.isPending}
            onClick={() => setShowAbandonModal(true)}
            className="min-h-[40px] cursor-pointer"
          >
            Hủy phiên
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={completeMutation.isPending}
            onClick={() => setShowCompleteModal(true)}
            className="min-h-[40px] cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
            Hoàn thành phiên
          </Button>
        </div>
      </Card>

      <div
        role="progressbar"
        aria-label={`Tiến độ phiên luyện tập ${progressPct}%`}
        aria-valuenow={progressPct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 w-full overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full rounded-full bg-primary transition-all duration-300 motion-reduce:transition-none"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Main Question Area: Split-screen for grouped questions, centered for singles */}
      {currentItem && (
        <div
          className={cn(
            group
              ? "grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
              : "max-w-3xl mx-auto"
          )}
        >
          {group && (
            <Card className="lg:col-span-5 rounded-2xl border-border bg-card p-5 shadow-sm space-y-4 lg:max-h-[70vh] lg:overflow-y-auto">
              <div className="space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Ngữ cảnh nhóm • Part {currentItem.partNumber}
                </span>
                {group.title && (
                  <h2 className="text-sm font-bold text-foreground">
                    {group.title}
                  </h2>
                )}
              </div>
              {groupAudio && (
                <ExamAudioPlayer
                  src={groupAudio.fileUrl}
                  label="Audio đoạn hội thoại / bài nói"
                />
              )}
              {groupImage && (
                <img
                  src={groupImage.fileUrl}
                  alt={group.title ?? "Hình ảnh minh họa câu hỏi"}
                  className="w-full rounded-xl border border-border object-contain max-h-72"
                />
              )}
              {group.context && (
                <div className="text-sm leading-relaxed text-foreground whitespace-pre-line">
                  {group.context}
                </div>
              )}
            </Card>
          )}

          <Card
            className={cn(
              "rounded-2xl border-border bg-card p-5 sm:p-6 shadow-sm space-y-5",
              group ? "lg:col-span-7" : ""
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-lg bg-muted px-2.5 py-1 text-xs font-bold text-foreground">
                Part {currentItem.partNumber}
              </span>
              <span className="text-xs font-mono text-muted-foreground">
                Câu #{currentItem.orderIndex}
              </span>
            </div>

            {itemAudio && (
              <ExamAudioPlayer
                src={itemAudio.fileUrl}
                label={`Audio câu ${safeIdx + 1}`}
              />
            )}
            {itemImage && (
              <img
                src={itemImage.fileUrl}
                alt={`Hình ảnh câu ${safeIdx + 1}`}
                className="w-full rounded-xl border border-border object-contain max-h-72"
              />
            )}

            {/* Rule #1002 nullable content support */}
            <p className="text-base font-semibold text-foreground leading-relaxed">
              {currentItem.content ??
                "Nghe audio hoặc xem hình ảnh và chọn đáp án đúng nhất."}
            </p>

            {/* Options A-D */}
            <div className="space-y-2.5">
              {currentItem.options.map((opt) => {
                const isSelected = currentItem.selectedOptionId === opt.id;
                const isCorrectOpt =
                  isAnswered && currentItem.correctOptionId === opt.id;
                const isWrongSelected =
                  isAnswered && isSelected && !isCorrectOpt;

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isAnswered || isSubmittingAnswer}
                    onClick={() => void handleSelectOption(opt.id)}
                    className={cn(
                      "w-full min-h-[48px] rounded-xl border p-3.5 text-left flex items-center justify-between gap-3 transition-all cursor-pointer disabled:cursor-default",
                      isCorrectOpt
                        ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40"
                        : isWrongSelected
                          ? "border-rose-500 bg-rose-50/70 dark:bg-rose-950/40"
                          : isSelected
                            ? "border-primary bg-primary/5"
                            : "border-border bg-background hover:bg-accent/50"
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={cn(
                          "w-7 h-7 rounded-lg flex items-center justify-center text-xs font-mono font-bold shrink-0",
                          isCorrectOpt
                            ? "bg-emerald-600 text-white"
                            : isWrongSelected
                              ? "bg-rose-600 text-white"
                              : "bg-muted text-foreground"
                        )}
                      >
                        {opt.label}
                      </span>
                      <span className="text-sm text-foreground">
                        {opt.content ?? `Phương án ${opt.label}`}
                      </span>
                    </div>

                    {isCorrectOpt && (
                      <CheckCircle2
                        className="w-5 h-5 text-emerald-600 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {isWrongSelected && (
                      <XCircle
                        className="w-5 h-5 text-rose-600 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Immediate Feedback Region */}
            {isAnswered && (
              <div
                aria-live="polite"
                className={cn(
                  "rounded-xl border p-4 space-y-2",
                  currentItem.isCorrect
                    ? "border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20"
                    : "border-rose-200 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/20"
                )}
              >
                <p
                  className={cn(
                    "text-sm font-bold flex items-center gap-1.5",
                    currentItem.isCorrect
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-rose-700 dark:text-rose-400"
                  )}
                >
                  {currentItem.isCorrect
                    ? "Chính xác! Làm tốt lắm."
                    : "Chưa chính xác — hãy xem lời giải bên dưới."}
                </p>
                {currentItem.explanation && (
                  <p className="text-xs leading-relaxed text-foreground whitespace-pre-line">
                    <strong>Lời giải:</strong> {currentItem.explanation}
                  </p>
                )}
                {currentItem.transcript && (
                  <p className="text-xs leading-relaxed text-muted-foreground whitespace-pre-line pt-1 border-t border-border">
                    <strong>Lời thoại Audio:</strong> {currentItem.transcript}
                  </p>
                )}
              </div>
            )}

            {/* Navigation Footer */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-border">
              <Button
                type="button"
                variant="outline"
                disabled={safeIdx <= 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="min-h-[44px] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 mr-1.5" aria-hidden="true" />
                Câu trước
              </Button>

              {safeIdx < items.length - 1 ? (
                <Button
                  type="button"
                  onClick={() =>
                    setCurrentIndex((i) => Math.min(items.length - 1, i + 1))
                  }
                  className="min-h-[44px] cursor-pointer"
                >
                  Câu tiếp theo
                  <ArrowRight className="w-4 h-4 ml-1.5" aria-hidden="true" />
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={() => setShowCompleteModal(true)}
                  className="min-h-[44px] cursor-pointer"
                >
                  Hoàn thành phiên
                  <CheckCircle2 className="w-4 h-4 ml-1.5" aria-hidden="true" />
                </Button>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Complete confirmation modal */}
      <Dialog open={showCompleteModal} onOpenChange={setShowCompleteModal}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Hoàn thành phiên luyện tập?</DialogTitle>
            <DialogDescription>
              Bạn đã trả lời{" "}
              <strong>
                {session.answeredCount}/{items.length}
              </strong>{" "}
              câu hỏi.{" "}
              {session.answeredCount < items.length
                ? "Các câu chưa trả lời sẽ được tính là bỏ trống."
                : "Hệ thống sẽ tổng hợp kết quả và cập nhật hồ sơ năng lực ngay."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setShowCompleteModal(false)}
              className="min-h-[44px] cursor-pointer"
            >
              Tiếp tục làm
            </Button>
            <Button
              disabled={completeMutation.isPending}
              onClick={() => void handleComplete()}
              className="min-h-[44px] cursor-pointer"
            >
              {completeMutation.isPending && (
                <Loader2 className="w-4 h-4 mr-1.5 animate-spin" aria-hidden="true" />
              )}
              Xác nhận hoàn thành
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Abandon confirmation modal */}
      <Dialog open={showAbandonModal} onOpenChange={setShowAbandonModal}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Hủy phiên luyện tập này?</DialogTitle>
            <DialogDescription>
              Phiên luyện tập bị hủy sẽ không được tính vào chuỗi ngày học hoặc
              tiến độ lộ trình.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setShowAbandonModal(false)}
              className="min-h-[44px] cursor-pointer"
            >
              Quay lại
            </Button>
            <Button
              variant="destructive"
              disabled={abandonMutation.isPending}
              onClick={() => void handleAbandon()}
              className="min-h-[44px] cursor-pointer"
            >
              {abandonMutation.isPending && (
                <Loader2 className="w-4 h-4 mr-1.5 animate-spin" aria-hidden="true" />
              )}
              Xác nhận hủy
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
