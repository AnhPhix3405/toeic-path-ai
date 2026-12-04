import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ExamRoomWorkspace } from "@/features/exam-attempts/components/room/exam-room-workspace";
import { AttemptHistoryTable } from "@/features/exam-attempts/components/history/attempt-history-table";
import { examAttemptsService } from "@/services/exam-attempts.service";
import { useExamRoomStore } from "@/stores/exam-room.store";
import {
  ExamAttemptHistoryItem,
  ExamAttemptOverview,
  ExamAttemptQuestionsResponse,
} from "@/types/exam-attempt";

const mockReplace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: mockReplace,
    back: vi.fn(),
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

describe("Abandon Exam Attempt Session (Hủy phiên làm bài)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useExamRoomStore.setState({ sessions: {} });
  });

  it("allows student to cancel active session from ExamRoomWorkspace and redirects to /exams", async () => {
    const abandonSpy = vi
      .spyOn(examAttemptsService, "abandonAttempt")
      .mockResolvedValue({
        success: true,
        message: "Đã hủy bài thi thành công",
        abandonedAt: new Date().toISOString(),
      });

    const overview: ExamAttemptOverview = {
      id: "att-uuid-1",
      attemptCode: "att_S43vNNBfin",
      examId: "exam-1",
      examTitle: "ETS TOEIC 2026 Test 01",
      status: "in_progress",
      mode: "full_exam",
      selectedParts: null,
      startedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      remainingSeconds: 3600,
      serverTimeNow: new Date().toISOString(),
      isExpired: false,
      totalQuestions: 1,
      answeredCount: 0,
      markedForReviewCount: 0,
      questionsProgress: [
        {
          questionId: "q-1",
          partNumber: 5,
          orderIndex: 1,
          isAnswered: false,
          isMarkedForReview: false,
        },
      ],
    };

    const delivery: ExamAttemptQuestionsResponse = {
      attemptId: "att-uuid-1",
      partNumber: null,
      totalQuestionsInPart: 1,
      questionGroups: [],
      questions: [
        {
          id: "q-1",
          partNumber: 5,
          orderIndex: 1,
          originalQuestionNumber: 101,
          questionGroupId: null,
          content: "The manager _____ the report yesterday.",
          audioUrl: null,
          imageUrl: null,
          options: [
            { id: "opt-a", label: "A", content: "review" },
            { id: "opt-b", label: "B", content: "reviewed" },
          ],
          selectedOptionId: null,
          isMarkedForReview: false,
        },
      ],
    };

    render(<ExamRoomWorkspace overview={overview} delivery={delivery} />);

    fireEvent.click(
      screen.getByRole("button", { name: /Hủy phiên làm bài/i })
    );

    expect(
      screen.getByText(/Xác nhận hủy phiên làm bài/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/att_S43vNNBfin/i)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Xác nhận hủy phiên/i })
    );

    await waitFor(() => {
      expect(abandonSpy).toHaveBeenCalledWith("att-uuid-1");
      expect(mockReplace).toHaveBeenCalledWith("/exams");
    });
  });

  it("shows Hủy phiên button only on in_progress rows in AttemptHistoryTable and confirms abandon", async () => {
    const onAbandonAttempt = vi.fn().mockResolvedValue(undefined);
    const items: ExamAttemptHistoryItem[] = [
      {
        attemptId: "att-active-1",
        attemptCode: "att_S43vNNBfin",
        examId: "exam-1",
        examTitle: "ETS TOEIC 2026 Test 01",
        mode: "full_exam",
        selectedParts: null,
        status: "in_progress",
        totalQuestions: 200,
        correctCount: null,
        listeningScore: null,
        readingScore: null,
        totalScore: null,
        accuracyPercentage: null,
        isPassed: null,
        durationSpentSeconds: null,
        startedAt: "2026-12-04T09:00:00.000Z",
        submittedAt: null,
      },
      {
        attemptId: "att-done-2",
        attemptCode: "att_DONE1234",
        examId: "exam-1",
        examTitle: "ETS TOEIC 2026 Test 02",
        mode: "full_exam",
        selectedParts: null,
        status: "submitted",
        totalQuestions: 200,
        correctCount: 150,
        listeningScore: 400,
        readingScore: 380,
        totalScore: 780,
        accuracyPercentage: 75,
        isPassed: true,
        durationSpentSeconds: 5400,
        startedAt: "2026-12-03T09:00:00.000Z",
        submittedAt: "2026-12-03T10:30:00.000Z",
      },
    ];

    render(
      <AttemptHistoryTable
        items={items}
        total={2}
        page={1}
        limit={10}
        onRefresh={vi.fn()}
        onModeChange={vi.fn()}
        onStatusChange={vi.fn()}
        onDateRangeChange={vi.fn()}
        onPageChange={vi.fn()}
        onLimitChange={vi.fn()}
        onResetFilters={vi.fn()}
        onAbandonAttempt={onAbandonAttempt}
      />
    );

    const cancelButtons = screen.getAllByRole("button", { name: /Hủy phiên/i });
    expect(cancelButtons).toHaveLength(1);

    fireEvent.click(cancelButtons[0]);

    expect(
      screen.getByText(/Xác nhận hủy phiên làm bài/i)
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Xác nhận hủy phiên/i })
    );

    await waitFor(() => {
      expect(onAbandonAttempt).toHaveBeenCalledWith("att-active-1");
    });
  });
});
