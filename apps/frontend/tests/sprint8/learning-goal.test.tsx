import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LearningGoalPageView } from "@/features/learning-goals/components/learning-goal-page-view";
import { LearningGoalResponse } from "@/types/learning-goal";

const mockMutateAsync = vi.fn();
const mockRefetch = vi.fn();
let mockGoalQuery: {
  data: LearningGoalResponse | undefined;
  isLoading: boolean;
  isError: boolean;
  refetch: typeof mockRefetch;
};
let mockIsPending = false;

vi.mock("@/hooks/use-learning-goals", () => ({
  useMyLearningGoal: () => mockGoalQuery,
  useUpsertLearningGoal: () => ({
    mutateAsync: mockMutateAsync,
    isPending: mockIsPending,
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe("LearningGoalPageView (UC07)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsPending = false;
    mockGoalQuery = {
      data: {
        hasGoal: false,
        goal: null,
        competencySummary: { isInitialized: false, estimatedTotalScore: null },
        derived: {
          effectiveCurrentScore: null,
          scoreGap: null,
          daysRemaining: null,
          isTargetAchieved: false,
          shouldTakePlacementTest: true,
        },
      },
      isLoading: false,
      isError: false,
      refetch: mockRefetch,
    };
  });

  it("renders Cold Start defaults and CTA to /placement-test", () => {
    render(<LearningGoalPageView />);
    expect(screen.getByText(/Mục tiêu học tập TOEIC/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Điểm TOEIC mục tiêu/i)).toHaveValue(650);
    const placementLink = screen.getByRole("link", {
      name: /Làm bài đánh giá đầu vào/i,
    });
    expect(placementLink).toHaveAttribute("href", "/placement-test");
  });

  it("pre-fills populated goal, formats targetExamDate as DD/MM/YYYY (#1011) and updates via presets", async () => {
    mockGoalQuery.data = {
      hasGoal: true,
      goal: {
        id: "g-1",
        currentScore: 550,
        targetScore: 750,
        targetExamDate: "2027-06-30",
        dailyStudyMinutes: 60,
        weeklyStudyDays: 5,
        focusMode: "reading",
        version: 2,
        updatedAt: "2026-12-10T08:00:00.000Z",
      },
      competencySummary: { isInitialized: true, estimatedTotalScore: 600 },
      derived: {
        effectiveCurrentScore: 600,
        scoreGap: 150,
        daysRemaining: 200,
        isTargetAchieved: false,
        shouldTakePlacementTest: false,
      },
    };

    render(<LearningGoalPageView />);
    expect(screen.getByLabelText(/Điểm TOEIC mục tiêu/i)).toHaveValue(750);
    expect(screen.getByLabelText(/Ngày thi dự kiến/i)).toHaveValue("30/06/2027");
    expect(screen.getByText("30/06/2027")).toBeInTheDocument();
    expect(screen.getByText(/Cần tăng \+150 điểm/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "850" }));
    expect(screen.getByLabelText(/Điểm TOEIC mục tiêu/i)).toHaveValue(850);
    await waitFor(() => {
      expect(screen.getByText(/Cần tăng \+250 điểm/i)).toBeInTheDocument();
    });
  });

  it("blocks submit and shows inline role=alert errors (#1009) for invalid score & minutes", async () => {
    render(<LearningGoalPageView />);

    fireEvent.change(screen.getByLabelText(/Điểm TOEIC mục tiêu/i), {
      target: { value: "753" },
    });
    fireEvent.change(screen.getByLabelText(/Thời lượng học mỗi ngày/i), {
      target: { value: "10" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Lưu mục tiêu học tập/i })
    );

    await waitFor(() => {
      const alerts = screen.getAllByRole("alert");
      expect(alerts.length).toBeGreaterThanOrEqual(2);
    });
    expect(screen.getByLabelText(/Điểm TOEIC mục tiêu/i)).toHaveAttribute(
      "aria-invalid",
      "true"
    );
    expect(mockMutateAsync).not.toHaveBeenCalled();
  });

  it("submits valid DTO payload to PUT /learning-goals/me", async () => {
    mockMutateAsync.mockResolvedValueOnce(mockGoalQuery.data);
    render(<LearningGoalPageView />);

    fireEvent.click(screen.getByRole("button", { name: "750" }));
    fireEvent.click(screen.getByRole("radio", { name: /Tập trung Đọc/i }));
    fireEvent.change(screen.getByLabelText(/Ngày thi dự kiến/i), {
      target: { value: "15082027" },
    });
    expect(screen.getByLabelText(/Ngày thi dự kiến/i)).toHaveValue("15/08/2027");
    fireEvent.click(
      screen.getByRole("button", { name: /Lưu mục tiêu học tập/i })
    );

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          targetScore: 750,
          targetExamDate: "2027-08-15",
          dailyStudyMinutes: 45,
          weeklyStudyDays: 5,
          focusMode: "reading",
        })
      );
    });
  });
});
