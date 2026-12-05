"use client";

import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import { examAttemptsService } from "@/services/exam-attempts.service";
import {
  buildConditionalSavePayload,
  clampTimeSpentSeconds,
  extractApiErrorMeta,
} from "@/lib/validations/exam-attempt.schema";
import { useExamRoomStore } from "@/stores/exam-room.store";
import { ExamSyncStatus } from "@/types/exam-attempt";

export interface UseExamAutosaveParams {
  attemptId: string;
  activeQuestionId: string | null;
  isLocked: boolean;
  onRefreshOverview?: () => void;
}

const DEBOUNCE_MS = 400;
const MAX_BATCH_SIZE = 200;

function isRetryableSyncError(error: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return true;
  }
  const meta = extractApiErrorMeta(error);
  if (meta.isNetworkError) return true;
  if (meta.status === 429) return true;
  if (meta.status !== null && meta.status >= 500) return true;
  return false;
}

export function useExamAutosave({
  attemptId,
  activeQuestionId,
  isLocked,
  onRefreshOverview,
}: UseExamAutosaveParams) {
  const syncStatus = useExamRoomStore((s) => s.syncStatus);
  const pendingCount = useExamRoomStore((s) =>
    s.sessions[attemptId]?.pendingSyncQueue
      ? Object.keys(s.sessions[attemptId].pendingSyncQueue).length
      : 0
  );

  // PMR 025 #5: Zero re-render delta time tracking via refs + visibilitychange
  const questionEnteredAtRef = useRef<number>(0);
  const accumulatedHiddenSafeMsRef = useRef<number>(0);
  const prevQuestionIdRef = useRef<string | null>(activeQuestionId);
  const debounceTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );
  const inFlightQuestionSavesRef = useRef<Map<string, Promise<void>>>(
    new Map()
  );
  const activeFlushPromiseRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    if (questionEnteredAtRef.current === 0) {
      questionEnteredAtRef.current = Date.now();
    }
  }, []);

  const captureCurrentQuestionDelta = useCallback((): number => {
    if (isLocked) return 0;
    const now = Date.now();
    const isHidden = typeof document !== "undefined" && document.hidden;
    const activeMs =
      isHidden || questionEnteredAtRef.current === 0
        ? 0
        : Math.max(0, now - questionEnteredAtRef.current);
    const totalSeconds = clampTimeSpentSeconds(
      (accumulatedHiddenSafeMsRef.current + activeMs) / 1000
    );
    accumulatedHiddenSafeMsRef.current = 0;
    questionEnteredAtRef.current = now;
    return totalSeconds;
  }, [isLocked]);

  // Pause timer when tab becomes hidden; resume when visible (PMR 025 #5)
  useEffect(() => {
    const handleVisibility = () => {
      if (isLocked) return;
      if (document.hidden) {
        accumulatedHiddenSafeMsRef.current += Math.max(
          0,
          Date.now() - questionEnteredAtRef.current
        );
      } else {
        questionEnteredAtRef.current = Date.now();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibility);
  }, [isLocked]);

  // Commit elapsed delta into store when switching active question (PMR 025 #5)
  useEffect(() => {
    const prevId = prevQuestionIdRef.current;
    if (prevId && prevId !== activeQuestionId && !isLocked) {
      const delta = captureCurrentQuestionDelta();
      if (delta > 0) {
        useExamRoomStore
          .getState()
          .addQuestionDeltaSeconds(attemptId, prevId, delta);
      }
    }
    prevQuestionIdRef.current = activeQuestionId;
    questionEnteredAtRef.current = Date.now();
    accumulatedHiddenSafeMsRef.current = 0;
  }, [attemptId, activeQuestionId, isLocked, captureCurrentQuestionDelta]);

  const clearAllDebounceTimers = useCallback(() => {
    for (const timer of debounceTimersRef.current.values()) {
      clearTimeout(timer);
    }
    debounceTimersRef.current.clear();
  }, []);

  const handleTerminalOrRetryableError = useCallback(
    (error: unknown, _questionIds: string[]) => {
      const store = useExamRoomStore.getState();
      const meta = extractApiErrorMeta(error);

      // PMR 025 #3: Terminal errors must NOT stay in pendingSyncQueue (anti-poison-pill)
      if (meta.errorCode === "ERR_ATTEMPT_EXPIRED") {
        clearAllDebounceTimers();
        store.clearPendingQueue(attemptId);
        store.lockExpired(attemptId);
        store.setSyncStatus("synced");
        toast.warning("Đã hết thời gian làm bài (bao gồm 30 giây ân hạn).");
        return;
      }

      if (
        meta.errorCode === "ERR_ATTEMPT_NOT_IN_PROGRESS" ||
        meta.status === 403
      ) {
        clearAllDebounceTimers();
        store.clearPendingQueue(attemptId);
        store.lockExpired(attemptId);
        store.setSyncStatus("error");
        toast.error(meta.message);
        return;
      }

      if (isRetryableSyncError(error)) {
        const isOffline =
          typeof navigator !== "undefined" && !navigator.onLine;
        store.setSyncStatus(isOffline ? "offline" : "error");
        return;
      }

      // Non-retryable 400 validation error
      store.setSyncStatus("error");
      toast.error(meta.message);
    },
    [attemptId, clearAllDebounceTimers]
  );

  const flushPendingBatch = useCallback(
    async (options?: {
      manual?: boolean;
      allowWhenLocked?: boolean;
      silent?: boolean;
    }) => {
      if (activeFlushPromiseRef.current) {
        await activeFlushPromiseRef.current;
        if (!options?.allowWhenLocked && !options?.manual) {
          return;
        }
      }

      if (isLocked && !options?.allowWhenLocked) return;

      // Cancel pending debounce timers & wait for in-flight single saves so stale writes cannot race
      clearAllDebounceTimers();
      if (inFlightQuestionSavesRef.current.size > 0) {
        await Promise.allSettled(
          Array.from(inFlightQuestionSavesRef.current.values())
        );
      }

      const store = useExamRoomStore.getState();
      const allSnapshots = store.getPendingBatchSnapshot(attemptId);
      if (allSnapshots.length === 0) {
        if (options?.manual && !options?.silent) {
          onRefreshOverview?.();
          toast.success("Tất cả đáp án đã được đồng bộ mới nhất.");
        }
        return;
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        store.setSyncStatus("offline");
        if (options?.manual && !options?.silent) {
          toast.warning(
            "Hiện đang ngoại tuyến. Đáp án sẽ tự đồng bộ khi có mạng."
          );
        }
        return;
      }

      const flushTask = (async () => {
        useExamRoomStore.getState().setSyncStatus("syncing");
        try {
          for (let i = 0; i < allSnapshots.length; i += MAX_BATCH_SIZE) {
            const chunk = allSnapshots.slice(i, i + MAX_BATCH_SIZE);
            const res = await examAttemptsService.batchSaveAnswers(attemptId, {
              answers: chunk.map((item) => item.payload),
            });

            // Remove only unchanged questionIds (preserve newer edits made while batch was in-flight)
            const processedIds = chunk.map((item) => item.payload.questionId);
            const expectedByQuestionId = Object.fromEntries(
              chunk.map((item) => [
                item.payload.questionId,
                {
                  mutationSeq: item.mutationSeq,
                  syncedTimeSpentSeconds: item.payload.timeSpentSeconds ?? 0,
                },
              ])
            );
            useExamRoomStore
              .getState()
              .markBatchSynced(
                attemptId,
                processedIds,
                res.serverTimeNow,
                expectedByQuestionId
              );

            if (res.failedCount > 0 && res.failedItems?.length > 0) {
              toast.warning(
                `Đã đồng bộ ${res.syncedCount} câu; có ${res.failedCount} câu không hợp lệ được bỏ qua.`
              );
            }
          }

          const remainingAfterFlush = useExamRoomStore
            .getState()
            .getPendingCount(attemptId);
          useExamRoomStore
            .getState()
            .setSyncStatus(remainingAfterFlush === 0 ? "synced" : "syncing");
          if (options?.manual && !options?.silent) {
            onRefreshOverview?.();
            toast.success("Đồng bộ đáp án lên máy chủ thành công!");
          }
        } catch (error) {
          handleTerminalOrRetryableError(
            error,
            allSnapshots.map((i) => i.payload.questionId)
          );
        }
      })();

      activeFlushPromiseRef.current = flushTask;
      try {
        await flushTask;
      } finally {
        if (activeFlushPromiseRef.current === flushTask) {
          activeFlushPromiseRef.current = null;
        }
      }
    },
    [
      attemptId,
      isLocked,
      clearAllDebounceTimers,
      onRefreshOverview,
      handleTerminalOrRetryableError,
    ]
  );

  // Serialize single-question saves so an older in-flight PUT never drops or overwrites a newer selection
  const runSingleSave = useCallback(
    (questionId: string) => {
      if (
        inFlightQuestionSavesRef.current.has(questionId) ||
        activeFlushPromiseRef.current !== null
      ) {
        return;
      }

      const initialSnapshot = useExamRoomStore
        .getState()
        .getPendingItemSnapshot(attemptId, questionId);
      if (!initialSnapshot) return;

      const savePromise = (async () => {
        try {
          while (activeFlushPromiseRef.current === null) {
            const currentStore = useExamRoomStore.getState();
            const snapshot = currentStore.getPendingItemSnapshot(
              attemptId,
              questionId
            );
            if (!snapshot) break;

            if (typeof navigator !== "undefined" && !navigator.onLine) {
              currentStore.setSyncStatus("offline");
              break;
            }

            currentStore.setSyncStatus("syncing");
            const res = await examAttemptsService.saveAnswer(
              attemptId,
              snapshot.payload
            );
            useExamRoomStore.getState().markBatchSynced(
              attemptId,
              [questionId],
              res.savedAt,
              {
                [questionId]: {
                  mutationSeq: snapshot.mutationSeq,
                  syncedTimeSpentSeconds:
                    snapshot.payload.timeSpentSeconds ?? 0,
                },
              }
            );
            const remaining = useExamRoomStore
              .getState()
              .getPendingCount(attemptId);
            useExamRoomStore
              .getState()
              .setSyncStatus(remaining === 0 ? "synced" : "syncing");

            // If another debounce timer is pending for this question, let it coalesce further rapid clicks
            if (debounceTimersRef.current.has(questionId)) {
              break;
            }
          }
        } catch (error) {
          handleTerminalOrRetryableError(error, [questionId]);
        } finally {
          inFlightQuestionSavesRef.current.delete(questionId);
        }
      })();

      inFlightQuestionSavesRef.current.set(questionId, savePromise);
    },
    [attemptId, handleTerminalOrRetryableError]
  );

  // PMR 025 #2: Write-through coalescing into pendingSyncQueue BEFORE 400ms debounce
  const scheduleSingleSave = useCallback(
    (questionId: string) => {
      const existingTimer = debounceTimersRef.current.get(questionId);
      if (existingTimer) {
        clearTimeout(existingTimer);
      }

      const timer = setTimeout(() => {
        debounceTimersRef.current.delete(questionId);
        runSingleSave(questionId);
      }, DEBOUNCE_MS);

      debounceTimersRef.current.set(questionId, timer);
    },
    [runSingleSave]
  );

  const handleSelectOption = useCallback(
    (questionId: string, optionId: string) => {
      if (isLocked) return;
      const store = useExamRoomStore.getState();
      const liveDelta = captureCurrentQuestionDelta();
      store.selectOption(attemptId, questionId, optionId, liveDelta);
      const consumedDelta = store.consumeQuestionDeltaSeconds(
        attemptId,
        questionId
      );

      const payload = buildConditionalSavePayload({
        questionId,
        action: { type: "SELECT_OPTION", optionId },
        deltaTimeSpentSeconds: consumedDelta,
      });

      store.enqueueOfflineMutation(
        { ...payload, clientAnsweredAt: new Date().toISOString() },
        attemptId
      );
      scheduleSingleSave(questionId);
    },
    [attemptId, isLocked, captureCurrentQuestionDelta, scheduleSingleSave]
  );

  const handleClearOption = useCallback(
    (questionId: string) => {
      if (isLocked) return;
      const store = useExamRoomStore.getState();
      const liveDelta = captureCurrentQuestionDelta();
      store.selectOption(attemptId, questionId, null, liveDelta);
      const consumedDelta = store.consumeQuestionDeltaSeconds(
        attemptId,
        questionId
      );

      const payload = buildConditionalSavePayload({
        questionId,
        action: { type: "CLEAR_OPTION" },
        deltaTimeSpentSeconds: consumedDelta,
      });

      store.enqueueOfflineMutation(
        { ...payload, clientAnsweredAt: new Date().toISOString() },
        attemptId
      );
      scheduleSingleSave(questionId);
    },
    [attemptId, isLocked, captureCurrentQuestionDelta, scheduleSingleSave]
  );

  const handleToggleReview = useCallback(
    (questionId: string) => {
      if (isLocked) return;
      const store = useExamRoomStore.getState();
      const liveDelta = captureCurrentQuestionDelta();
      const nextReview = store.toggleReview(attemptId, questionId, liveDelta);
      const consumedDelta = store.consumeQuestionDeltaSeconds(
        attemptId,
        questionId
      );

      const payload = buildConditionalSavePayload({
        questionId,
        action: { type: "TOGGLE_REVIEW", isMarkedForReview: nextReview },
        deltaTimeSpentSeconds: consumedDelta,
      });

      store.enqueueOfflineMutation(
        { ...payload, clientAnsweredAt: new Date().toISOString() },
        attemptId
      );
      scheduleSingleSave(questionId);
    },
    [attemptId, isLocked, captureCurrentQuestionDelta, scheduleSingleSave]
  );

  // PMR 025 #2: Cancel debounce timers & immediately flush within 30s GRACE_PERIOD on expiry
  const flushOnExpire = useCallback(async () => {
    clearAllDebounceTimers();
    await flushPendingBatch({ allowWhenLocked: true });
  }, [clearAllDebounceTimers, flushPendingBatch]);

  // Drain all debounce timers, in-flight requests, and queued answers before calling POST /submit
  const flushBeforeSubmit = useCallback(async () => {
    for (let pass = 0; pass < 3; pass++) {
      clearAllDebounceTimers();

      if (inFlightQuestionSavesRef.current.size > 0) {
        await Promise.allSettled(
          Array.from(inFlightQuestionSavesRef.current.values())
        );
      }

      if (activeFlushPromiseRef.current) {
        await activeFlushPromiseRef.current;
      }

      const pendingBefore = useExamRoomStore
        .getState()
        .getPendingCount(attemptId);
      if (pendingBefore === 0) {
        break;
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        break;
      }

      await flushPendingBatch({ allowWhenLocked: true, silent: true });

      const pendingAfter = useExamRoomStore
        .getState()
        .getPendingCount(attemptId);
      if (pendingAfter >= pendingBefore) {
        break;
      }
    }
  }, [attemptId, clearAllDebounceTimers, flushPendingBatch]);

  // PMR 025 #1: Auto-flush any un-synced offline queue on mount & on window "online" event
  useEffect(() => {
    if (
      useExamRoomStore.getState().getPendingCount(attemptId) > 0 &&
      (typeof navigator === "undefined" || navigator.onLine)
    ) {
      void flushPendingBatch();
    }

    const handleOnline = () => {
      useExamRoomStore.getState().setSyncStatus("syncing");
      void flushPendingBatch();
    };
    const handleOffline = () => {
      useExamRoomStore.getState().setSyncStatus("offline");
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [attemptId, flushPendingBatch]);

  // Warn before accidental tab closure if unsynced answers exist
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (useExamRoomStore.getState().getPendingCount(attemptId) > 0) {
        e.preventDefault();
        e.returnValue = "";
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      clearAllDebounceTimers();
    };
  }, [attemptId, clearAllDebounceTimers]);

  return {
    handleSelectOption,
    handleClearOption,
    handleToggleReview,
    flushPendingBatch,
    flushOnExpire,
    flushBeforeSubmit,
    syncStatus: syncStatus as ExamSyncStatus,
    pendingCount,
  };
}
