"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, PanelRightClose, PanelRightOpen } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useExamRoomStore } from "@/stores/exam-room.store";
import { useExamAutosave } from "@/hooks/use-exam-autosave";
import { examAttemptsService } from "@/services/exam-attempts.service";
import { extractApiErrorMeta } from "@/lib/validations/exam-attempt.schema";
import {
  ExamAttemptOverview,
  ExamAttemptQuestionsResponse,
  QuestionGroupDelivery,
} from "@/types/exam-attempt";
import { ExamRoomHeader } from "./exam-room-header";
import { ExamContextPane } from "./exam-context-pane";
import { ExamQuestionCard } from "./exam-question-card";
import { ExamQuestionPalette } from "./exam-question-palette";
import { ExamExpiredOverlay } from "./exam-expired-overlay";
import { SubmitAttemptModal } from "./submit-attempt-modal";
import { AbandonAttemptModal } from "./abandon-attempt-modal";
import { ExamAudioPlayer } from "../shared/exam-audio-player";

export interface ExamRoomWorkspaceProps {
  overview: ExamAttemptOverview;
  delivery: ExamAttemptQuestionsResponse;
  onRefreshOverview?: () => void;
  onSubmitExamAttempt?: () => void;
  onAbandonExamAttempt?: () => Promise<unknown>;
}

export function ExamRoomWorkspace({
  overview,
  delivery,
  onRefreshOverview,
  onSubmitExamAttempt,
  onAbandonExamAttempt,
}: ExamRoomWorkspaceProps) {
  const attemptId = overview.id;
  const router = useRouter();
  const [isPaletteDrawerOpen, setIsPaletteDrawerOpen] = useState(false);
  const [isDesktopPaletteOpen, setIsDesktopPaletteOpen] = useState(true);
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  const [isAbandonModalOpen, setIsAbandonModalOpen] = useState(false);
  const [isAbandoning, setIsAbandoning] = useState(false);
  const isAbandoningRef = useRef(false);

  const hydrateAttempt = useExamRoomStore((s) => s.hydrateAttempt);
  const updateServerClock = useExamRoomStore((s) => s.updateServerClock);
  const clearAttemptSession = useExamRoomStore((s) => s.clearAttemptSession);
  const setActiveOrderIndex = useExamRoomStore((s) => s.setActiveOrderIndex);
  const setActivePart = useExamRoomStore((s) => s.setActivePart);
  const lockExpired = useExamRoomStore((s) => s.lockExpired);
  const readingFontScale = useExamRoomStore((s) => s.readingFontScale);
  const setReadingFontScale = useExamRoomStore((s) => s.setReadingFontScale);

  const session = useExamRoomStore((s) => s.sessions[attemptId]);

  // Hydrate answers only when attemptId or delivery.questions changes so overview refetches never clobber newer answers
  useEffect(() => {
    hydrateAttempt({
      attemptId,
      expiresAt: overview.expiresAt,
      serverTimeNow: overview.serverTimeNow,
      questions: delivery.questions,
      isExpired: overview.isExpired || overview.status !== "in_progress",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId, delivery.questions, hydrateAttempt]);

  useEffect(() => {
    updateServerClock(attemptId, overview.serverTimeNow);
  }, [attemptId, overview.serverTimeNow, updateServerClock]);

  useEffect(() => {
    if (overview.isExpired || overview.status !== "in_progress") {
      lockExpired(attemptId);
    }
  }, [attemptId, overview.isExpired, overview.status, lockExpired]);

  const isLockedExpired =
    Boolean(session?.isLockedExpired) ||
    overview.isExpired ||
    overview.status !== "in_progress";

  const activeOrderIndex = session?.activeOrderIndex ?? 1;

  // O(1) deduplicated questionGroups lookup map (PMR 018)
  const groupMap = useMemo(() => {
    const map = new Map<string, QuestionGroupDelivery>();
    for (const g of delivery.questionGroups) {
      map.set(g.id, g);
    }
    return map;
  }, [delivery.questionGroups]);

  // Strict available Parts derived from the attempt's questions (prevents 400 ERR_PART_NOT_IN_ATTEMPT)
  const availableParts = useMemo(() => {
    const partSet = new Set<number>();
    for (const q of delivery.questions) {
      partSet.add(q.partNumber);
    }
    return Array.from(partSet).sort((a, b) => a - b);
  }, [delivery.questions]);

  const activeQuestion = useMemo(() => {
    return (
      delivery.questions.find((q) => q.orderIndex === activeOrderIndex) ??
      delivery.questions[0] ??
      null
    );
  }, [delivery.questions, activeOrderIndex]);

  const activeGroup = useMemo(() => {
    if (!activeQuestion?.questionGroupId) return null;
    return groupMap.get(activeQuestion.questionGroupId) ?? null;
  }, [activeQuestion, groupMap]);

  const answersMap = session?.answers ?? {};

  const answeredCount = useMemo(() => {
    let count = 0;
    for (const q of delivery.questions) {
      if (answersMap[q.id]?.selectedOptionId) {
        count++;
      }
    }
    return count;
  }, [delivery.questions, answersMap]);

  const {
    handleSelectOption,
    handleClearOption,
    handleToggleReview,
    flushPendingBatch,
    flushOnExpire,
    flushBeforeSubmit,
    syncStatus,
    pendingCount,
  } = useExamAutosave({
    attemptId,
    activeQuestionId: activeQuestion?.id ?? null,
    isLocked: isLockedExpired,
    onRefreshOverview,
  });

  const handleJumpToOrderIndex = useCallback(
    (orderIndex: number) => {
      const target = delivery.questions.find(
        (q) => q.orderIndex === orderIndex
      );
      if (!target) return;
      setActiveOrderIndex(attemptId, target.orderIndex);
      setActivePart(attemptId, target.partNumber);
      setIsPaletteDrawerOpen(false);
    },
    [attemptId, delivery.questions, setActiveOrderIndex, setActivePart]
  );

  const handleSelectPartTab = useCallback(
    (partNumber: number) => {
      const firstInPart = delivery.questions.find(
        (q) => q.partNumber === partNumber
      );
      if (firstInPart) {
        setActiveOrderIndex(attemptId, firstInPart.orderIndex);
        setActivePart(attemptId, partNumber);
      }
    },
    [attemptId, delivery.questions, setActiveOrderIndex, setActivePart]
  );

  const markedCount = useMemo(() => {
    let count = 0;
    for (const q of delivery.questions) {
      if (answersMap[q.id]?.isMarkedForReview) {
        count++;
      }
    }
    return count;
  }, [delivery.questions, answersMap]);

  const handleConfirmSubmit = useCallback(async () => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsSubmitting(true);

    const targetResultPath = `/exam-attempts/${
      overview.attemptCode || overview.id
    }/result`;

    try {
      try {
        await flushBeforeSubmit();
      } catch {
        // Best-effort offline flush before submit
      }

      await examAttemptsService.submitAttempt(overview.id);
      clearAttemptSession(overview.id);
      setIsSubmitModalOpen(false);
      toast.success("Nộp bài thành công! Đang mở báo cáo điểm số...");
      router.replace(targetResultPath);
    } catch (err: unknown) {
      const meta = extractApiErrorMeta(err);
      // PMR 033 #1: Treat 409 ERR_ATTEMPT_ALREADY_SUBMITTED (Cronjob UC24 race) as already submitted
      if (
        meta.status === 409 &&
        meta.errorCode === "ERR_ATTEMPT_ALREADY_SUBMITTED"
      ) {
        clearAttemptSession(overview.id);
        setIsSubmitModalOpen(false);
        toast.info("Bài thi đã được hệ thống tự động chốt điểm.");
        router.replace(targetResultPath);
        return;
      }
      toast.error(meta.message || "Không thể nộp bài thi. Vui lòng thử lại.");
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  }, [
    overview.id,
    overview.attemptCode,
    flushBeforeSubmit,
    clearAttemptSession,
    router,
  ]);

  const handleConfirmAbandon = useCallback(async () => {
    if (isAbandoningRef.current || isSubmittingRef.current) return;
    isAbandoningRef.current = true;
    setIsAbandoning(true);

    try {
      if (onAbandonExamAttempt) {
        await onAbandonExamAttempt();
      } else {
        await examAttemptsService.abandonAttempt(overview.id);
      }
      clearAttemptSession(overview.id);
      setIsAbandonModalOpen(false);
      toast.success("Đã hủy phiên làm bài.");
      router.replace("/exams");
    } catch (err: unknown) {
      const meta = extractApiErrorMeta(err);
      toast.error(meta.message || "Không thể hủy phiên làm bài. Vui lòng thử lại.");
    } finally {
      isAbandoningRef.current = false;
      setIsAbandoning(false);
    }
  }, [overview.id, onAbandonExamAttempt, clearAttemptSession, router]);

  const handleExpire = useCallback(() => {
    lockExpired(attemptId);
    void flushOnExpire();
  }, [attemptId, lockExpired, flushOnExpire]);

  // PMR 025 #4: Global keyboard shortcuts with strict INPUT/TEXTAREA/SELECT/locked guard
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        isLockedExpired ||
        isSubmitModalOpen ||
        isAbandonModalOpen ||
        isPaletteDrawerOpen ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }

      if (!activeQuestion) return;

      if (event.key === "ArrowLeft" && activeOrderIndex > 1) {
        event.preventDefault();
        handleJumpToOrderIndex(activeOrderIndex - 1);
        return;
      }

      if (
        event.key === "ArrowRight" &&
        activeOrderIndex < delivery.questions.length
      ) {
        event.preventDefault();
        handleJumpToOrderIndex(activeOrderIndex + 1);
        return;
      }

      const lower = event.key.toLowerCase();
      if (lower === "f") {
        event.preventDefault();
        handleToggleReview(activeQuestion.id);
        return;
      }

      const optionIndexMap: Record<string, number> = {
        "1": 0,
        a: 0,
        "2": 1,
        b: 1,
        "3": 2,
        c: 2,
        "4": 3,
        d: 3,
      };
      if (lower in optionIndexMap) {
        const opt = activeQuestion.options[optionIndexMap[lower]];
        if (opt) {
          event.preventDefault();
          handleSelectOption(activeQuestion.id, opt.id);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    isLockedExpired,
    isSubmitModalOpen,
    isAbandonModalOpen,
    isPaletteDrawerOpen,
    activeQuestion,
    activeOrderIndex,
    delivery.questions.length,
    handleJumpToOrderIndex,
    handleSelectOption,
    handleToggleReview,
  ]);

  const displayedQuestions = useMemo(() => {
    if (!activeQuestion) return [];
    if (!activeQuestion.questionGroupId) return [activeQuestion];
    return delivery.questions
      .filter((q) => q.questionGroupId === activeQuestion.questionGroupId)
      .sort((a, b) => a.orderIndex - b.orderIndex);
  }, [activeQuestion, delivery.questions]);

  useEffect(() => {
    if (displayedQuestions.length <= 1) return;
    const el = document.getElementById(`exam-question-${activeOrderIndex}`);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [activeOrderIndex, displayedQuestions.length]);

  const isFullTestExamMode =
    overview.examType === "full_test" && overview.mode === "full_exam";
  const hidePerQuestionAudio = Boolean(
    isFullTestExamMode && activeQuestion && activeQuestion.partNumber <= 4
  );

  const hasSplitContext = Boolean(
    activeGroup?.passageText ||
      activeGroup?.imageUrl ||
      activeQuestion?.imageUrl ||
      (!hidePerQuestionAudio &&
        (activeGroup?.audioUrl || activeQuestion?.audioUrl))
  );

  const activePartNumber =
    activeQuestion?.partNumber ?? availableParts[0] ?? 1;

  const modeLabel =
    overview.mode === "part_practice"
      ? `Luyện Part ${(overview.selectedParts ?? availableParts).join(", ")}`
      : "Full Exam";

  const fullTestAudioUrl =
    overview.examType === "full_test" && overview.fullAudioUrl?.trim()
      ? overview.fullAudioUrl.trim()
      : null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <ExamRoomHeader
        examTitle={overview.examTitle}
        modeLabel={modeLabel}
        answeredCount={answeredCount}
        totalQuestions={delivery.questions.length}
        expiresAt={overview.expiresAt}
        serverTimeOffsetMs={session?.serverTimeOffsetMs ?? 0}
        isForceExpired={isLockedExpired}
        syncStatus={syncStatus}
        pendingCount={pendingCount}
        onManualSync={() => void flushPendingBatch({ manual: true })}
        onOpenPaletteDrawer={() => setIsPaletteDrawerOpen(true)}
        onExpire={handleExpire}
        onRequestSubmit={() => setIsSubmitModalOpen(true)}
        isSubmitting={isSubmitting}
        onRequestAbandon={() => setIsAbandonModalOpen(true)}
        isAbandoning={isAbandoning}
      />

      {/* Sticky Full Test Audio Bar (persistent across Part/Question navigation) */}
      {fullTestAudioUrl && (
        <div
          data-testid="full-test-audio-bar"
          className="sticky top-16 z-20 border-b border-indigo-100 dark:border-indigo-900/60 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm"
        >
          <div className="max-w-[1600px] mx-auto px-3 sm:px-5 py-2">
            <ExamAudioPlayer
              src={fullTestAudioUrl}
              label="Âm thanh toàn bài thi (Full Test Listening Part 1–4)"
              compact
            />
          </div>
        </div>
      )}

      {/* Part Tabs Bar */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-5 py-2 flex items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Các phần thi trong bài làm"
            className="flex items-center gap-1.5 overflow-x-auto"
          >
            {availableParts.map((partNum) => {
              const isSelected = partNum === activePartNumber;
              return (
                <button
                  key={partNum}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectPartTab(partNum)}
                  className={cn(
                    "px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-colors cursor-pointer",
                    isSelected
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  )}
                >
                  Part {partNum}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setIsDesktopPaletteOpen((prev) => !prev)}
            aria-expanded={isDesktopPaletteOpen}
            aria-label={
              isDesktopPaletteOpen
                ? "Ẩn bảng câu hỏi"
                : "Hiện bảng câu hỏi"
            }
            className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-300 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors shrink-0 cursor-pointer"
          >
            {isDesktopPaletteOpen ? (
              <>
                <PanelRightClose className="w-3.5 h-3.5" />
                Ẩn bảng câu hỏi
              </>
            ) : (
              <>
                <PanelRightOpen className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                Hiện bảng câu hỏi ({answeredCount}/{delivery.questions.length})
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Workspace */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-5 py-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Question & Context Area */}
          <div
            className={cn(
              "space-y-4",
              isDesktopPaletteOpen ? "lg:col-span-9" : "lg:col-span-12"
            )}
          >
            {activeQuestion ? (
              <div
                className={cn(
                  "grid gap-5 items-start",
                  hasSplitContext ? "grid-cols-1 xl:grid-cols-2" : "grid-cols-1"
                )}
              >
                {hasSplitContext && (
                  <ExamContextPane
                    question={activeQuestion}
                    group={activeGroup}
                    readingFontScale={readingFontScale}
                    onReadingFontScaleChange={setReadingFontScale}
                    hideAudio={hidePerQuestionAudio}
                  />
                )}

                <div className="space-y-4">
                  {displayedQuestions.length > 1 && (
                    <div className="flex items-center justify-between rounded-xl border border-indigo-100 dark:border-indigo-900/50 bg-indigo-50/50 dark:bg-indigo-950/30 px-3.5 py-2 text-xs text-indigo-800 dark:text-indigo-200">
                      <span className="font-semibold">
                        Nhóm câu hỏi Part {activeQuestion.partNumber}: Câu{" "}
                        {displayedQuestions[0].orderIndex} –{" "}
                        {displayedQuestions[displayedQuestions.length - 1].orderIndex}
                      </span>
                      <span className="font-mono tabular-nums text-[11px]">
                        {displayedQuestions.length} câu trong nhóm
                      </span>
                    </div>
                  )}

                  {displayedQuestions.map((q) => {
                    const qAnswerState = answersMap[q.id];
                    const isFocusedInGroup =
                      displayedQuestions.length > 1 &&
                      q.orderIndex === activeOrderIndex;

                    return (
                      <div
                        key={q.id}
                        id={`exam-question-${q.orderIndex}`}
                        onClick={() => {
                          if (q.orderIndex !== activeOrderIndex) {
                            handleJumpToOrderIndex(q.orderIndex);
                          }
                        }}
                        className={cn(
                          "rounded-2xl transition-shadow",
                          isFocusedInGroup &&
                            "ring-2 ring-indigo-500/40 ring-offset-2 ring-offset-slate-50 dark:ring-offset-slate-950"
                        )}
                      >
                        <ExamQuestionCard
                          question={q}
                          selectedOptionId={qAnswerState?.selectedOptionId ?? null}
                          isMarkedForReview={Boolean(
                            qAnswerState?.isMarkedForReview
                          )}
                          isLocked={isLockedExpired}
                          onSelectOption={(qId, optId) => {
                            if (q.orderIndex !== activeOrderIndex) {
                              handleJumpToOrderIndex(q.orderIndex);
                            }
                            handleSelectOption(qId, optId);
                          }}
                          onClearOption={(qId) => {
                            if (q.orderIndex !== activeOrderIndex) {
                              handleJumpToOrderIndex(q.orderIndex);
                            }
                            handleClearOption(qId);
                          }}
                          onToggleReview={(qId) => {
                            if (q.orderIndex !== activeOrderIndex) {
                              handleJumpToOrderIndex(q.orderIndex);
                            }
                            handleToggleReview(qId);
                          }}
                        />
                      </div>
                    );
                  })}

                  {/* Prev / Next Navigation */}
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={activeOrderIndex <= 1}
                      onClick={() =>
                        handleJumpToOrderIndex(activeOrderIndex - 1)
                      }
                      className="rounded-xl text-xs cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4 mr-1" />
                      Câu trước
                    </Button>

                    <span className="text-xs text-slate-500 hidden sm:inline">
                      Phím tắt: A–D / 1–4 chọn • F xem lại • ← → chuyển câu
                    </span>

                    <Button
                      type="button"
                      disabled={activeOrderIndex >= delivery.questions.length}
                      onClick={() =>
                        handleJumpToOrderIndex(activeOrderIndex + 1)
                      }
                      className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs cursor-pointer"
                    >
                      Câu tiếp theo
                      <ChevronRight className="w-4 h-4 ml-1" />
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500">
                Không có câu hỏi nào trong lượt thi này.
              </div>
            )}
          </div>

          {/* Desktop Question Palette Sidebar */}
          {isDesktopPaletteOpen && (
            <aside
              data-testid="desktop-question-palette"
              className="hidden lg:block lg:col-span-3 lg:sticky lg:top-20"
            >
              <ExamQuestionPalette
                questions={delivery.questions}
                answers={answersMap}
                activeOrderIndex={activeOrderIndex}
                onJumpToOrderIndex={handleJumpToOrderIndex}
                onCollapse={() => setIsDesktopPaletteOpen(false)}
              />
            </aside>
          )}
        </div>
      </main>

      {/* Mobile / Tablet Question Palette Drawer */}
      <Dialog
        open={isPaletteDrawerOpen}
        onOpenChange={setIsPaletteDrawerOpen}
      >
        <DialogContent className="sm:max-w-md rounded-2xl p-4">
          <DialogTitle className="sr-only">Bảng điều hướng câu hỏi</DialogTitle>
          <ExamQuestionPalette
            questions={delivery.questions}
            answers={answersMap}
            activeOrderIndex={activeOrderIndex}
            onJumpToOrderIndex={handleJumpToOrderIndex}
          />
        </DialogContent>
      </Dialog>

      {/* Deterministic Expiration Lock Overlay */}
      <ExamExpiredOverlay
        isOpen={isLockedExpired}
        isSyncing={syncStatus === "syncing" || isSubmitting}
        pendingCount={pendingCount}
        answeredCount={answeredCount}
        totalQuestions={delivery.questions.length}
        onRetrySync={() =>
          void flushPendingBatch({ manual: true, allowWhenLocked: true })
        }
        onSubmitExamAttempt={
          onSubmitExamAttempt ?? (() => void handleConfirmSubmit())
        }
      />

      {/* Submit Confirmation Modal */}
      <SubmitAttemptModal
        isOpen={isSubmitModalOpen}
        totalQuestions={delivery.questions.length}
        answeredCount={answeredCount}
        markedCount={markedCount}
        pendingOfflineCount={pendingCount}
        isSubmitting={isSubmitting}
        onClose={() => setIsSubmitModalOpen(false)}
        onConfirmSubmit={() => void handleConfirmSubmit()}
      />

      {/* Abandon Session Confirmation Modal */}
      <AbandonAttemptModal
        isOpen={isAbandonModalOpen}
        examTitle={overview.examTitle}
        attemptCode={overview.attemptCode}
        mode={overview.mode}
        isAbandoning={isAbandoning}
        onClose={() => setIsAbandonModalOpen(false)}
        onConfirmAbandon={() => void handleConfirmAbandon()}
      />
    </div>
  );
}
