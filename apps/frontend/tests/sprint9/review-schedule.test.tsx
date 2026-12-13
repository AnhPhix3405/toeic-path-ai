import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReviewScheduleView } from "@/features/review-schedule/components/review-schedule-view";
import { reviewScheduleService } from "@/services/review-schedule.service";
import { ReviewScheduleListResponse } from "@/types/review-schedule";

const mockPush = vi.fn();
const mockReplace = vi.fn();
let mockSearchParams = new URLSearchParams(
  "page=-3&limit=99&bucket=invalid&partNumber=9"
);

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  usePathname: () => "/review-schedule",
  useSearchParams: () => mockSearchParams,
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock("@/services/review-schedule.service", () => ({
  reviewScheduleService: {
    getMySchedules: vi.fn(),
    startReviewSession: vi.fn(),
    updateStatus: vi.fn(),
  },
}));

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  );
}

const mockListResponse: ReviewScheduleListResponse = {
  summary: {
    overdueCount: 2,
    dueTodayCount: 3,
    upcoming7DaysCount: 5,
    masteredCount: 4,
    byPart: [
      { partNumber: 5, dueCount: 5, overdueCount: 2, totalActiveCount: 10 },
    ],
  },
  items: [
    {
      id: "sched-1",
      questionId: "q-1",
      questionCode: "Q-P5-001",
      partNumber: 5,
      difficulty: "medium",
      boxLevel: 1,
      status: "active",
      dueDate: "2026-12-10",
      isOverdue: true,
      lapseCount: 1,
      reviewCount: 2,
      lastSourceType: "adaptive_practice",
      lastReviewedAt: "2026-12-09T10:00:00Z",
    },
    {
      id: "sched-2",
      questionId: "q-2",
      questionCode: "Q-P6-010",
      partNumber: 6,
      difficulty: "hard",
      boxLevel: 5,
      status: "mastered",
      dueDate: null,
      isOverdue: false,
      lapseCount: 0,
      reviewCount: 6,
      lastSourceType: "exam_attempt",
      lastReviewedAt: "2026-12-08T10:00:00Z",
    },
  ],
  total: 2,
  page: 1,
  limit: 10,
  totalPages: 1,
};

describe("ReviewScheduleView (UC32 & UC33)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams = new URLSearchParams(
      "page=-3&limit=99&bucket=invalid&partNumber=9"
    );
  });

  it("clamps invalid URL params, renders Leitner badges, DD/MM/YYYY date, and toggles active status", async () => {
    vi.mocked(reviewScheduleService.getMySchedules).mockResolvedValueOnce(
      mockListResponse
    );
    vi.mocked(reviewScheduleService.updateStatus).mockResolvedValueOnce({
      ...mockListResponse.items[0],
      status: "suspended",
    });

    renderWithQuery(<ReviewScheduleView />);

    await waitFor(() => {
      expect(reviewScheduleService.getMySchedules).toHaveBeenCalledWith({
        bucket: "due",
        partNumber: undefined,
        page: 1,
        limit: 10,
      });
    });

    expect((await screen.findAllByText("Q-P5-001")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("10/12/2026").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Đã thành thạo").length).toBeGreaterThan(0);

    // Toggle active -> suspended on first item
    const suspendButtons = screen.getAllByRole("button", { name: /Tạm dừng/i });
    fireEvent.click(suspendButtons[0]);

    await waitFor(() => {
      expect(reviewScheduleService.updateStatus).toHaveBeenCalledWith(
        "sched-1",
        { status: "suspended" }
      );
    });
  });

  it("handles 404 ERR_NO_DUE_REVIEWS with positive banner and 409 conflict with dialog", async () => {
    vi.mocked(reviewScheduleService.getMySchedules).mockResolvedValue(
      mockListResponse
    );
    vi.mocked(reviewScheduleService.startReviewSession)
      .mockRejectedValueOnce({
        response: {
          status: 404,
          data: { errorCode: "ERR_NO_DUE_REVIEWS" },
        },
      })
      .mockRejectedValueOnce({
        response: {
          status: 409,
          data: {
            errorCode: "ERR_ADAPTIVE_SESSION_IN_PROGRESS",
            activeSession: {
              id: "sess-conflict-99",
              mode: "review_due",
              answeredCount: 4,
              totalQuestions: 10,
              startedAt: "2026-12-13T08:00:00Z",
            },
          },
        },
      });

    renderWithQuery(<ReviewScheduleView />);

    await waitFor(() => {
      expect(screen.getByText(/Bắt đầu ôn tập ngay/i)).toBeInTheDocument();
    });

    const startBtn = screen.getByRole("button", {
      name: /Bắt đầu ôn tập ngay/i,
    });

    // 1st click -> 404 ERR_NO_DUE_REVIEWS
    fireEvent.click(startBtn);
    await waitFor(() => {
      expect(
        screen.getByText(/không còn câu hỏi nào đến hạn ôn tập hôm nay/i)
      ).toBeInTheDocument();
    });

    // 2nd click -> 409 conflict dialog
    fireEvent.click(startBtn);
    await waitFor(() => {
      expect(
        screen.getByText(/Bạn đang có một phiên luyện tập chưa hoàn thành/i)
      ).toBeInTheDocument();
    });
  });
});
