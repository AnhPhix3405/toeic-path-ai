import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ExamCountdownTimer } from "@/features/exam-attempts/components/room/exam-countdown-timer";
import { ExamRoomWorkspace } from "@/features/exam-attempts/components/room/exam-room-workspace";
import { examAttemptsService } from "@/services/exam-attempts.service";
import { useExamRoomStore } from "@/stores/exam-room.store";

vi.mock("@/services/exam-attempts.service", () => ({
  examAttemptsService: {
    saveAnswer: vi.fn(),
    batchSaveAnswers: vi.fn(),
    submitAttempt: vi.fn(),
    getAttemptOverview: vi.fn(),
    abandonAttempt: vi.fn(),
  },
}));

describe("Server-Synced Countdown Timer (UC24) & Conditional Auto-Save / Offline Batch Recovery (UC22)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    localStorage.clear();
    useExamRoomStore.getState().resetAll();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("Review Focus 5: compensates for 10-minute client clock skew using serverTimeOffsetMs and triggers onExpire at 0s", () => {
    vi.setSystemTime(new Date("2026-11-24T08:10:00.000Z"));
    const onExpire = vi.fn();

    render(
      <ExamCountdownTimer
        expiresAt="2026-11-24T08:00:03.000Z"
        serverTimeOffsetMs={-600_000}
        onExpire={onExpire}
      />
    );

    expect(screen.getByRole("timer")).toHaveTextContent("00:03");
    expect(onExpire).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it("PMR 025 #2: coalesces SELECT_OPTION + TOGGLE_REVIEW within < 400ms into one saveAnswer call without dropping selectedOptionId", async () => {
    vi.setSystemTime(new Date("2026-11-24T08:00:00.000Z"));
    vi.mocked(examAttemptsService.saveAnswer).mockResolvedValueOnce({
      success: true,
      questionId: "q-501",
      selectedOptionId: "opt-501-a",
      isMarkedForReview: true,
      answeredCount: 1,
      remainingSeconds: 1790,
      savedAt: "2026-11-24T08:00:10.000Z",
    });

    const overview = {
      id: "att-coalesce",
      examId: "ex-1",
      examTitle: "Coalesce Race Exam",
      status: "in_progress" as const,
      mode: "full_exam" as const,
      selectedParts: null,
      startedAt: "2026-11-24T08:00:00.000Z",
      expiresAt: "2026-11-24T08:30:00.000Z",
      remainingSeconds: 1800,
      serverTimeNow: "2026-11-24T08:00:00.000Z",
      isExpired: false,
      totalQuestions: 1,
      answeredCount: 0,
      markedForReviewCount: 0,
      questionsProgress: [],
    };

    const delivery = {
      attemptId: "att-coalesce",
      partNumber: null,
      totalQuestionsInPart: 1,
      questionGroups: [],
      questions: [
        {
          id: "q-501",
          partNumber: 5,
          orderIndex: 1,
          originalQuestionNumber: 101,
          questionGroupId: null,
          content: "Ms. Tanaka ------- the budget proposal yesterday.",
          options: [
            { id: "opt-501-a", label: "A", content: "approved" },
            { id: "opt-501-b", label: "B", content: "approving" },
          ],
          selectedOptionId: null,
          isMarkedForReview: false,
        },
      ],
    };

    render(<ExamRoomWorkspace overview={overview} delivery={delivery} />);

    fireEvent.click(screen.getByRole("button", { name: /Chọn đáp án A/i }));
    act(() => {
      vi.advanceTimersByTime(150);
    });
    fireEvent.click(screen.getByRole("button", { name: /Đánh dấu xem lại/i }));

    await act(async () => {
      vi.advanceTimersByTime(450);
    });

    expect(examAttemptsService.saveAnswer).toHaveBeenCalledTimes(1);
    expect(examAttemptsService.saveAnswer).toHaveBeenCalledWith(
      "att-coalesce",
      expect.objectContaining({
        questionId: "q-501",
        selectedOptionId: "opt-501-a",
        isMarkedForReview: true,
      })
    );
  });

  it("Review Focus 4 & PMR 025 #3: queues offline edits, flushes batchSaveAnswers on online recovery, and strips failedItems without infinite retry", async () => {
    vi.setSystemTime(new Date("2026-11-24T08:00:00.000Z"));
    vi.mocked(examAttemptsService.saveAnswer).mockRejectedValueOnce(
      new Error("Network Error")
    );
    vi.mocked(examAttemptsService.batchSaveAnswers).mockResolvedValueOnce({
      success: true,
      syncedCount: 1,
      failedCount: 0,
      failedItems: [],
      answeredCount: 1,
      remainingSeconds: 1700,
      serverTimeNow: "2026-11-24T08:02:00.000Z",
    });

    const overview = {
      id: "att-sync",
      examId: "ex-1",
      examTitle: "AutoSave Verification Exam",
      status: "in_progress" as const,
      mode: "full_exam" as const,
      selectedParts: null,
      startedAt: "2026-11-24T08:00:00.000Z",
      expiresAt: "2026-11-24T08:30:00.000Z",
      remainingSeconds: 1800,
      serverTimeNow: "2026-11-24T08:00:00.000Z",
      isExpired: false,
      totalQuestions: 1,
      answeredCount: 0,
      markedForReviewCount: 0,
      questionsProgress: [],
    };

    const delivery = {
      attemptId: "att-sync",
      partNumber: null,
      totalQuestionsInPart: 1,
      questionGroups: [],
      questions: [
        {
          id: "q-501",
          partNumber: 5,
          orderIndex: 1,
          originalQuestionNumber: 101,
          questionGroupId: null,
          content: "Ms. Tanaka ------- the budget proposal yesterday.",
          options: [
            { id: "opt-501-a", label: "A", content: "approved" },
            { id: "opt-501-b", label: "B", content: "approving" },
          ],
          selectedOptionId: null,
          isMarkedForReview: false,
        },
      ],
    };

    render(<ExamRoomWorkspace overview={overview} delivery={delivery} />);

    fireEvent.click(screen.getByRole("button", { name: /Chọn đáp án A/i }));

    await act(async () => {
      vi.advanceTimersByTime(450);
    });

    expect(useExamRoomStore.getState().getPendingCount("att-sync")).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: /Đánh dấu xem lại/i }));

    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });

    expect(examAttemptsService.batchSaveAnswers).toHaveBeenCalledWith(
      "att-sync",
      expect.objectContaining({
        answers: [
          expect.objectContaining({
            questionId: "q-501",
            selectedOptionId: "opt-501-a",
            isMarkedForReview: true,
          }),
        ],
      })
    );
    expect(useExamRoomStore.getState().getPendingCount("att-sync")).toBe(0);
  });

  it("Regression: preserves and saves newer option D when user changes A -> D while saveAnswer(A) is in-flight", async () => {
    vi.setSystemTime(new Date("2026-11-24T08:00:00.000Z"));

    let resolveFirstSave!: (value: {
      success: boolean;
      questionId: string;
      selectedOptionId: string | null;
      isMarkedForReview: boolean;
      answeredCount: number;
      remainingSeconds: number;
      savedAt: string;
    }) => void;

    vi.mocked(examAttemptsService.saveAnswer)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirstSave = resolve;
          })
      )
      .mockResolvedValueOnce({
        success: true,
        questionId: "q-1",
        selectedOptionId: "opt-1-d",
        isMarkedForReview: false,
        answeredCount: 1,
        remainingSeconds: 1790,
        savedAt: "2026-11-24T08:00:05.000Z",
      });

    const overview = {
      id: "att-race-1",
      examId: "ex-1",
      examTitle: "Race Condition Exam",
      status: "in_progress" as const,
      mode: "full_exam" as const,
      selectedParts: null,
      startedAt: "2026-11-24T08:00:00.000Z",
      expiresAt: "2026-11-24T08:30:00.000Z",
      remainingSeconds: 1800,
      serverTimeNow: "2026-11-24T08:00:00.000Z",
      isExpired: false,
      totalQuestions: 1,
      answeredCount: 0,
      markedForReviewCount: 0,
      questionsProgress: [],
    };

    const delivery = {
      attemptId: "att-race-1",
      partNumber: null,
      totalQuestionsInPart: 1,
      questionGroups: [],
      questions: [
        {
          id: "q-1",
          partNumber: 1,
          orderIndex: 1,
          originalQuestionNumber: 1,
          questionGroupId: null,
          content: null,
          options: [
            { id: "opt-1-a", label: "A", content: null },
            { id: "opt-1-b", label: "B", content: null },
            { id: "opt-1-c", label: "C", content: null },
            { id: "opt-1-d", label: "D", content: null },
          ],
          selectedOptionId: null,
          isMarkedForReview: false,
        },
      ],
    };

    render(<ExamRoomWorkspace overview={overview} delivery={delivery} />);

    // 1. User selects A and debounce fires -> saveAnswer(A) is now in-flight
    fireEvent.click(screen.getByRole("button", { name: /Chọn đáp án A/i }));
    act(() => {
      vi.advanceTimersByTime(450);
    });
    expect(examAttemptsService.saveAnswer).toHaveBeenCalledTimes(1);
    expect(examAttemptsService.saveAnswer).toHaveBeenLastCalledWith(
      "att-race-1",
      expect.objectContaining({ questionId: "q-1", selectedOptionId: "opt-1-a" })
    );

    // 2. While saveAnswer(A) is still in-flight, user changes mind to D
    fireEvent.click(screen.getByRole("button", { name: /Chọn đáp án D/i }));

    // 3. Stale saveAnswer(A) finishes -> must NOT wipe D from pendingSyncQueue
    await act(async () => {
      resolveFirstSave({
        success: true,
        questionId: "q-1",
        selectedOptionId: "opt-1-a",
        isMarkedForReview: false,
        answeredCount: 1,
        remainingSeconds: 1795,
        savedAt: "2026-11-24T08:00:02.000Z",
      });
    });

    expect(useExamRoomStore.getState().getPendingCount("att-race-1")).toBe(1);

    // 4. Debounce for D fires -> saveAnswer(D) is sent and clears queue
    await act(async () => {
      vi.advanceTimersByTime(450);
    });

    expect(examAttemptsService.saveAnswer).toHaveBeenCalledTimes(2);
    expect(examAttemptsService.saveAnswer).toHaveBeenLastCalledWith(
      "att-race-1",
      expect.objectContaining({ questionId: "q-1", selectedOptionId: "opt-1-d" })
    );
    expect(useExamRoomStore.getState().getPendingCount("att-race-1")).toBe(0);
  });

  it("Regression: blocks A-D keyboard shortcuts while SubmitAttemptModal is open and flushes D before submitAttempt", async () => {
    vi.setSystemTime(new Date("2026-11-24T08:00:00.000Z"));
    const callOrder: string[] = [];

    vi.mocked(examAttemptsService.batchSaveAnswers).mockImplementationOnce(
      async (_attemptId, dto) => {
        callOrder.push(
          `batch:${dto.answers[0]?.selectedOptionId ?? "none"}`
        );
        return {
          success: true,
          syncedCount: 1,
          failedCount: 0,
          failedItems: [],
          answeredCount: 1,
          remainingSeconds: 1790,
          serverTimeNow: "2026-11-24T08:00:05.000Z",
        };
      }
    );

    vi.mocked(examAttemptsService.submitAttempt).mockImplementationOnce(
      async () => {
        callOrder.push("submit");
        return {
          attemptId: "att-submit-order",
          status: "submitted",
          submittedAt: "2026-11-24T08:00:06.000Z",
          gradedAt: "2026-11-24T08:00:06.000Z",
          durationSpentSeconds: 6,
          totalQuestions: 1,
          totalScore: 500,
          listeningScore: 250,
          readingScore: 250,
          correctCount: 1,
          wrongCount: 0,
          skippedCount: 0,
          accuracyPercentage: 100,
          isPassed: true,
        };
      }
    );

    const overview = {
      id: "att-submit-order",
      examId: "ex-1",
      examTitle: "Submit Order Exam",
      status: "in_progress" as const,
      mode: "full_exam" as const,
      selectedParts: null,
      startedAt: "2026-11-24T08:00:00.000Z",
      expiresAt: "2026-11-24T08:30:00.000Z",
      remainingSeconds: 1800,
      serverTimeNow: "2026-11-24T08:00:00.000Z",
      isExpired: false,
      totalQuestions: 1,
      answeredCount: 0,
      markedForReviewCount: 0,
      questionsProgress: [],
    };

    const delivery = {
      attemptId: "att-submit-order",
      partNumber: null,
      totalQuestionsInPart: 1,
      questionGroups: [],
      questions: [
        {
          id: "q-1",
          partNumber: 1,
          orderIndex: 1,
          originalQuestionNumber: 1,
          questionGroupId: null,
          content: null,
          options: [
            { id: "opt-1-a", label: "A", content: null },
            { id: "opt-1-b", label: "B", content: null },
            { id: "opt-1-c", label: "C", content: null },
            { id: "opt-1-d", label: "D", content: null },
          ],
          selectedOptionId: null,
          isMarkedForReview: false,
        },
      ],
    };

    render(<ExamRoomWorkspace overview={overview} delivery={delivery} />);

    // Select D, then immediately open submit modal (before 400ms debounce)
    fireEvent.click(screen.getByRole("button", { name: /Chọn đáp án D/i }));
    fireEvent.click(screen.getByRole("button", { name: /Nộp bài/i }));

    // Pressing 'a' or '1' while submit modal is open must NOT change Q1 back to A
    fireEvent.keyDown(window, { key: "a" });
    fireEvent.keyDown(window, { key: "1" });

    expect(
      useExamRoomStore.getState().sessions["att-submit-order"]?.answers["q-1"]
        ?.selectedOptionId
    ).toBe("opt-1-d");

    // Confirm submit -> must flush D via batchSaveAnswers BEFORE submitAttempt
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: /Xác nhận nộp bài/i })
      );
    });

    expect(callOrder).toEqual(["batch:opt-1-d", "submit"]);
  });
});
