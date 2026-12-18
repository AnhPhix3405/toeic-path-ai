import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StudyRoadmapView } from "@/features/study-roadmap/components/study-roadmap-view";
import { StudyRoadmapResponse } from "@/types/study-roadmap";

const mockPush = vi.fn();
const mockRefetch = vi.fn();
const mockGenerateMutateAsync = vi.fn();
const mockUpdateItemMutateAsync = vi.fn();
const mockRebalanceMutateAsync = vi.fn();
const mockStartPracticeMutateAsync = vi.fn();
const mockAbandonPracticeMutateAsync = vi.fn();

let mockRoadmapData: StudyRoadmapResponse | undefined;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/hooks/use-study-roadmap", () => ({
  useMyStudyRoadmap: () => ({
    data: mockRoadmapData,
    isLoading: false,
    isError: false,
    refetch: mockRefetch,
  }),
  useGenerateStudyRoadmap: () => ({
    mutateAsync: mockGenerateMutateAsync,
    isPending: false,
  }),
  useUpdateRoadmapItemStatus: () => ({
    mutateAsync: mockUpdateItemMutateAsync,
    isPending: false,
  }),
  useRebalanceStudyRoadmap: () => ({
    mutateAsync: mockRebalanceMutateAsync,
    isPending: false,
  }),
}));

vi.mock("@/hooks/use-adaptive-practice", () => ({
  useStartAdaptivePractice: () => ({
    mutateAsync: mockStartPracticeMutateAsync,
    isPending: false,
  }),
  useAbandonAdaptivePractice: () => ({
    mutateAsync: mockAbandonPracticeMutateAsync,
    isPending: false,
  }),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

describe("StudyRoadmapView (UC34 & UC35)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRoadmapData = {
      hasRoadmap: false,
      canGenerate: true,
      isOutdated: false,
      recommendedAction: null,
      roadmap: null,
    };
  });

  it("renders Cold Start generate form, validates durationWeeks (#1009), and submits", async () => {
    mockGenerateMutateAsync.mockResolvedValueOnce(mockRoadmapData);
    render(<StudyRoadmapView />);

    fireEvent.change(screen.getByLabelText(/Số tuần học/i), {
      target: { value: "25" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Tạo lộ trình học tập/i })
    );
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/tối đa là 24 tuần/i);
    });
    expect(mockGenerateMutateAsync).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "8 tuần" }));
    fireEvent.click(
      screen.getByRole("button", { name: /Tạo lộ trình học tập/i })
    );
    await waitFor(() => {
      expect(mockGenerateMutateAsync).toHaveBeenCalledWith({ durationWeeks: 8 });
    });
  });

  it("handles optimistic lock 409 with auto-refetch (Review Focus #3), starts roadmap practice, and rebalances", async () => {
    mockRoadmapData = {
      hasRoadmap: true,
      canGenerate: true,
      isOutdated: true,
      recommendedAction: "rebalance",
      roadmap: {
        id: "rm-1",
        title: "Lộ trình TOEIC 750 (2 tuần)",
        status: "active",
        startDate: "2026-12-10",
        endDate: "2026-12-24",
        totalWeeks: 2,
        currentWeekNumber: 1,
        targetScoreSnapshot: 750,
        startingScoreSnapshot: 550,
        dailyStudyMinutesSnapshot: 45,
        weeklyStudyDaysSnapshot: 5,
        completionPercentage: 25,
        completedItemsCount: 1,
        totalItemsCount: 4,
        version: 1,
        generatedAt: "2026-12-10T08:00:00.000Z",
        weeks: [
          {
            weekNumber: 1,
            theme: "Nền tảng Part 5",
            completionPercentage: 50,
            items: [
              {
                id: "item-rm-1",
                weekNumber: 1,
                orderIndex: 1,
                title: "Luyện tập Part 5 Ngữ pháp",
                description: null,
                itemType: "adaptive_practice",
                targetPartNumbers: [5],
                targetSkillIds: [],
                estimatedMinutes: 20,
                status: "pending",
                linkedSessionId: null,
                completedAt: null,
                version: 2,
              },
            ],
          },
        ],
      },
    };

    mockUpdateItemMutateAsync.mockRejectedValueOnce({
      response: {
        status: 409,
        data: { errorCode: "ERR_OPTIMISTIC_LOCK_CONFLICT" },
      },
    });
    mockStartPracticeMutateAsync.mockResolvedValueOnce({ id: "sess-rm-1" });
    mockRebalanceMutateAsync.mockResolvedValueOnce(mockRoadmapData);

    render(<StudyRoadmapView />);
    expect(screen.getByText(/10\/12\/2026/)).toBeInTheDocument();

    // Optimistic lock 409 -> refetch
    const statusTrigger = screen.getByLabelText(
      /Trạng thái nhiệm vụ Luyện tập Part 5 Ngữ pháp/i
    );
    fireEvent.keyDown(statusTrigger, { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("option", { name: "Đang học" }));
    await waitFor(() => {
      expect(mockUpdateItemMutateAsync).toHaveBeenCalledWith({
        itemId: "item-rm-1",
        dto: { status: "in_progress", version: 2 },
      });
      expect(mockRefetch).toHaveBeenCalledTimes(1);
    });

    // Start roadmap practice
    fireEvent.click(screen.getByRole("button", { name: /Luyện tập ngay/i }));
    await waitFor(() => {
      expect(mockStartPracticeMutateAsync).toHaveBeenCalledWith({
        mode: "roadmap_item",
        roadmapItemId: "item-rm-1",
        targetQuestionCount: 10,
      });
      expect(mockPush).toHaveBeenCalledWith("/practice/sess-rm-1");
    });

    // Rebalance modal
    fireEvent.click(
      screen.getByRole("button", { name: /Cân bằng lại lộ trình/i })
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Xác nhận cân bằng/i })
    );
    await waitFor(() => {
      expect(mockRebalanceMutateAsync).toHaveBeenCalledTimes(1);
    });
  });
});
