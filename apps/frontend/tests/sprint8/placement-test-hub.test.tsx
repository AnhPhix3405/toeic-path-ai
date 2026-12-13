import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PlacementTestHub } from "@/features/placement-tests/components/placement-test-hub";
import { PlacementTestStatusResponse } from "@/types/placement-test";

const mockPush = vi.fn();
const mockRefetch = vi.fn();
const mockStartMutateAsync = vi.fn();
const mockAbandonMutateAsync = vi.fn();

let mockStatusQuery: {
  data: PlacementTestStatusResponse | undefined;
  isLoading: boolean;
  isError: boolean;
  refetch: typeof mockRefetch;
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/hooks/use-placement-tests", () => ({
  usePlacementTestStatus: () => mockStatusQuery,
  useStartPlacementTest: () => ({
    mutateAsync: mockStartMutateAsync,
    isPending: false,
  }),
}));

vi.mock("@/hooks/use-exam-attempts", () => ({
  useAbandonExamAttempt: () => ({
    mutateAsync: mockAbandonMutateAsync,
    isPending: false,
  }),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const sampleExam = {
  id: "33333333-3333-4333-8333-333333333331",
  slug: "placement-01",
  title: "Bài kiểm tra đầu vào TOEIC chuẩn #1",
  description: "Đánh giá nhanh Nghe & Đọc",
  durationMinutes: 45,
  totalQuestions: 60,
  maxAttempts: 2,
  remainingAttempts: 1,
  partsSummary: [
    { partNumber: 1, partName: "Part 1", questionCount: 6 },
    { partNumber: 5, partName: "Part 5", questionCount: 20 },
  ],
};

describe("PlacementTestHub (UC08)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockStatusQuery = {
      data: {
        hasCompletedPlacement: false,
        latestPlacementResult: null,
        inProgressAttempt: null,
        availableExams: [sampleExam],
      },
      isLoading: false,
      isError: false,
      refetch: mockRefetch,
    };
  });

  it("renders NOT_TAKEN quick start CTA and navigates to exam room on start", async () => {
    mockStartMutateAsync.mockResolvedValueOnce({
      attemptId: "att-uuid-1",
      attemptCode: "att_abc123",
    });

    render(<PlacementTestHub />);
    fireEvent.click(screen.getByRole("button", { name: /Bắt đầu nhanh/i }));

    await waitFor(() => {
      expect(mockStartMutateAsync).toHaveBeenCalledWith({});
      expect(mockPush).toHaveBeenCalledWith("/exam-attempts/att_abc123");
    });
  });

  it("disables exam card button when remainingAttempts === 0", () => {
    mockStatusQuery.data = {
      hasCompletedPlacement: false,
      latestPlacementResult: null,
      inProgressAttempt: null,
      availableExams: [{ ...sampleExam, remainingAttempts: 0 }],
    };

    render(<PlacementTestHub />);
    const btn = screen.getByRole("button", { name: /Đã hết lượt làm bài/i });
    expect(btn).toBeDisabled();
  });

  it("handles IN_PROGRESS expired attempt by locking Resume and showing Refresh (Review Focus #2)", () => {
    mockStatusQuery.data = {
      hasCompletedPlacement: false,
      latestPlacementResult: null,
      inProgressAttempt: {
        attemptId: "att-1",
        attemptCode: "att_exp01",
        examId: sampleExam.id,
        examTitle: sampleExam.title,
        examType: "placement_test",
        remainingSeconds: 0,
        isExpired: true,
      },
      availableExams: [sampleExam],
    };

    render(<PlacementTestHub />);
    expect(screen.getByText(/Hết thời gian làm bài/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Tiếp tục làm bài/i })
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Làm mới trạng thái/i })
    );
    expect(mockRefetch).toHaveBeenCalledTimes(1);
  });

  it("displays accuracyPercentage prominently when latestPlacementResult.totalScore is null (Review Focus #3) & links CodeBadge (#1013)", () => {
    mockStatusQuery.data = {
      hasCompletedPlacement: true,
      latestPlacementResult: {
        attemptId: "att-2",
        attemptCode: "att_raw99",
        totalScore: null,
        listeningScore: null,
        readingScore: null,
        accuracyPercentage: 78.5,
        submittedAt: "2026-12-08T10:00:00.000Z",
      },
      inProgressAttempt: null,
      availableExams: [sampleExam],
    };

    render(<PlacementTestHub />);
    expect(screen.getAllByText("78.5%").length).toBeGreaterThanOrEqual(1);
    const link = screen.getByTitle("Xem chi tiết báo cáo điểm số");
    expect(link).toHaveAttribute("href", "/exam-attempts/att_raw99/result");
  });

  it("renders UNAVAILABLE warm empty state when availableExams is empty", () => {
    mockStatusQuery.data = {
      hasCompletedPlacement: false,
      latestPlacementResult: null,
      inProgressAttempt: null,
      availableExams: [],
    };

    render(<PlacementTestHub />);
    expect(
      screen.getByText(/Hiện chưa có đề kiểm tra đầu vào nào đang mở/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Khám phá Thư viện đề thi/i })
    ).toHaveAttribute("href", "/exams");
  });

  it("opens ActiveAttemptConflictDialog on 409 ERR_ANOTHER_EXAM_IN_PROGRESS and retries after abandon", async () => {
    mockStartMutateAsync
      .mockRejectedValueOnce({
        response: {
          status: 409,
          data: {
            errorCode: "ERR_ANOTHER_EXAM_IN_PROGRESS",
            message: "Bạn đang có một bài thi dở dang ở đề thi khác",
            attemptId: "old-att-uuid",
            examTitle: "Full Test ETS 2026 #1",
            startedAt: "2026-12-10T09:00:00.000Z",
            remainingSeconds: 1800,
          },
        },
      })
      .mockResolvedValueOnce({
        attemptId: "new-att-uuid",
        attemptCode: "att_new01",
      });
    mockAbandonMutateAsync.mockResolvedValueOnce({ status: "abandoned" });

    render(<PlacementTestHub />);
    fireEvent.click(screen.getByRole("button", { name: /Bắt đầu nhanh/i }));

    await waitFor(() => {
      expect(screen.getByText("Full Test ETS 2026 #1")).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Hủy bài cũ/i })
    );

    await waitFor(() => {
      expect(mockAbandonMutateAsync).toHaveBeenCalledWith("old-att-uuid");
      expect(mockPush).toHaveBeenCalledWith("/exam-attempts/att_new01");
    });
  });
});
