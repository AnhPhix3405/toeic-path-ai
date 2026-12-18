import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AdaptivePracticeHub } from "@/features/adaptive-practice/components/adaptive-practice-hub";
import { AdaptivePracticeRoom } from "@/features/adaptive-practice/components/adaptive-practice-room";
import { AdaptivePracticeSession } from "@/types/adaptive-practice";

const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockStartMutateAsync = vi.fn();
const mockAbandonMutateAsync = vi.fn();
const mockSubmitAnswerMutateAsync = vi.fn();
const mockCompleteMutateAsync = vi.fn();
const mockHistoryRefetch = vi.fn();
let mockSearchParams = new URLSearchParams();
let mockHistoryArgs: Record<string, unknown> | undefined;
let mockSession: AdaptivePracticeSession | undefined;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  usePathname: () => "/practice",
  useSearchParams: () => mockSearchParams,
}));

vi.mock("@/hooks/use-adaptive-practice", () => ({
  useStartAdaptivePractice: () => ({
    mutateAsync: mockStartMutateAsync,
    isPending: false,
  }),
  useAbandonAdaptivePractice: () => ({
    mutateAsync: mockAbandonMutateAsync,
    isPending: false,
  }),
  useAdaptivePracticeHistory: (params?: Record<string, unknown>) => {
    mockHistoryArgs = params;
    return {
      data: {
        items: [
          {
            id: "sess-hist-1",
            mode: "daily_recommended",
            status: "completed",
            totalQuestions: 5,
            answeredCount: 5,
            correctCount: 4,
            wrongCount: 1,
            skippedCount: 0,
            accuracyPercentage: 80,
            durationSpentSeconds: 90,
            postProcessingStatus: "done",
            startedAt: "2026-12-10T09:00:00.000Z",
            completedAt: "2026-12-10T09:05:00.000Z",
          },
        ],
        total: 15,
        page: 1,
        limit: 10,
        totalPages: 2,
      },
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: mockHistoryRefetch,
    };
  },
  useAdaptiveSessionDetail: () => ({
    data: mockSession,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useSubmitAdaptiveAnswer: () => ({
    mutateAsync: mockSubmitAnswerMutateAsync,
    isPending: false,
  }),
  useCompleteAdaptivePractice: () => ({
    mutateAsync: mockCompleteMutateAsync,
    isPending: false,
  }),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

describe("AdaptivePracticeHub & AdaptivePracticeRoom (UC32 & UC33)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams = new URLSearchParams();
    mockHistoryArgs = undefined;
    mockSession = {
      id: "sess-live-1",
      mode: "part_focus",
      status: "in_progress",
      targetQuestionCount: 5,
      totalQuestions: 1,
      answeredCount: 0,
      correctCount: 0,
      wrongCount: 0,
      skippedCount: 0,
      accuracyPercentage: null,
      durationSpentSeconds: null,
      roadmapItemId: null,
      postProcessingStatus: "pending",
      startedAt: "2026-12-10T09:00:00.000Z",
      completedAt: null,
      questionGroups: [],
      items: [
        {
          id: "item-1",
          questionId: "q-1",
          questionGroupId: null,
          partNumber: 1,
          orderIndex: 1,
          selectionReason: "weak_part",
          content: null, // Rule #1002 nullable Part 1
          options: [
            { id: "opt-a", label: "A", content: null },
            { id: "opt-b", label: "B", content: null },
          ],
          mediaResources: [],
          selectedOptionId: null,
          timeSpentSeconds: 0,
          answeredAt: null,
        },
      ],
    };
  });

  it("validates part_focus inline (#1009), clamps malformed URL params (Review Focus #5), and verifies #1006/#1007/#1008", async () => {
    mockSearchParams = new URLSearchParams("page=-3&limit=99&mode=bad");
    render(<AdaptivePracticeHub />);

    expect(mockHistoryArgs).toEqual({ page: 1, limit: 10 });

    // Switch to part_focus and submit without selecting any part -> inline alert
    fireEvent.click(screen.getByRole("radio", { name: /Tập trung theo Part/i }));
    fireEvent.click(screen.getByRole("button", { name: /Bắt đầu luyện tập/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/Part TOEIC/i);
    });
    expect(mockStartMutateAsync).not.toHaveBeenCalled();

    // Refresh & Pagination (#1006, #1007, #1008)
    fireEvent.click(screen.getByRole("button", { name: /Làm mới/i }));
    expect(mockHistoryRefetch).toHaveBeenCalledTimes(1);

    const limitTrigger = screen.getByLabelText(
      "Số dòng lịch sử luyện tập mỗi trang"
    );
    fireEvent.keyDown(limitTrigger, { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("option", { name: "20 dòng" }));
    expect(mockReplace).toHaveBeenCalledWith(
      "/practice?page=1&limit=20",
      { scroll: false }
    );
  });

  it("opens AdaptiveSessionConflictDialog on 409 and retries after abandon", async () => {
    mockStartMutateAsync
      .mockRejectedValueOnce({
        response: {
          status: 409,
          data: {
            errorCode: "ERR_ADAPTIVE_SESSION_IN_PROGRESS",
            activeSession: {
              id: "old-sess-1",
              mode: "roadmap_item",
              answeredCount: 2,
              totalQuestions: 5,
              startedAt: "2026-12-10T09:00:00.000Z",
            },
          },
        },
      })
      .mockResolvedValueOnce({ id: "new-sess-2" });
    mockAbandonMutateAsync.mockResolvedValueOnce({ status: "abandoned" });

    render(<AdaptivePracticeHub />);
    fireEvent.click(screen.getByRole("button", { name: /Bắt đầu luyện tập/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Bạn đang có một phiên luyện tập chưa hoàn thành/i)
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Hủy phiên cũ & mở mới/i })
    );
    await waitFor(() => {
      expect(mockAbandonMutateAsync).toHaveBeenCalledWith("old-sess-1");
      expect(mockPush).toHaveBeenCalledWith("/practice/new-sess-2");
    });
  });

  it("renders Part 1 nullable content (#1002 Review Focus #1), submits answer, and renders feedback + summary", async () => {
    mockSubmitAnswerMutateAsync.mockResolvedValueOnce({
      itemId: "item-1",
      questionId: "q-1",
      selectedOptionId: "opt-a",
      isCorrect: true,
      correctOptionId: "opt-a",
      explanation: "Giải thích Part 1",
      transcript: null,
      sessionProgress: {
        answeredCount: 1,
        totalQuestions: 1,
        correctCount: 1,
        wrongCount: 0,
        accuracyPercentage: 100,
      },
    });
    mockCompleteMutateAsync.mockResolvedValueOnce({
      sessionId: "sess-live-1",
      mode: "part_focus",
      status: "completed",
      totalQuestions: 1,
      answeredCount: 1,
      correctCount: 1,
      wrongCount: 0,
      skippedCount: 0,
      accuracyPercentage: 100,
      durationSpentSeconds: 12,
      completedAt: "2026-12-10T09:01:00.000Z",
      postProcessingStatus: "done",
      partBreakdown: [
        {
          partNumber: 1,
          totalQuestions: 1,
          correctCount: 1,
          wrongCount: 0,
          skippedCount: 0,
          accuracyPercentage: 100,
        },
      ],
      competencyDelta: null,
    });

    render(<AdaptivePracticeRoom sessionId="sess-live-1" />);
    expect(
      screen.getByText(/Nghe audio hoặc xem hình ảnh và chọn đáp án đúng nhất/i)
    ).toBeInTheDocument();
    expect(screen.getByText("Phương án A")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Phương án A/i }));
    await waitFor(() => {
      expect(mockSubmitAnswerMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          itemId: "item-1",
          dto: expect.objectContaining({ selectedOptionId: "opt-a" }),
        })
      );
    });

    // Open complete confirmation & confirm
    fireEvent.click(
      screen.getAllByRole("button", { name: /Hoàn thành phiên/i })[0]
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Xác nhận hoàn thành/i })
    );
    await waitFor(() => {
      expect(screen.getByText(/Hoàn thành phiên luyện tập!/i)).toBeInTheDocument();
      expect(screen.getAllByText("100%").length).toBeGreaterThanOrEqual(1);
    });
  });
});
