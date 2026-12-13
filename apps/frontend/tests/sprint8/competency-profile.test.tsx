import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CompetencyProfileView } from "@/features/competency/components/competency-profile-view";
import {
  CompetencyProfileResponse,
  PaginatedCompetencyHistoryResponse,
} from "@/types/competency";

const mockReplace = vi.fn();
const mockHistoryRefetch = vi.fn();
let mockSearchParams = new URLSearchParams();
let mockHistoryArgs: { page?: number; limit?: number } | undefined;

let mockProfileQuery: {
  data: CompetencyProfileResponse | undefined;
  isLoading: boolean;
  isError: boolean;
  refetch: ReturnType<typeof vi.fn>;
};

let mockHistoryQuery: {
  data: PaginatedCompetencyHistoryResponse | undefined;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  refetch: typeof mockHistoryRefetch;
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
  usePathname: () => "/competency",
  useSearchParams: () => mockSearchParams,
}));

vi.mock("@/hooks/use-competency-profile", () => ({
  useMyCompetencyProfile: () => mockProfileQuery,
  useMyCompetencyHistory: (params?: { page?: number; limit?: number }) => {
    mockHistoryArgs = params;
    return mockHistoryQuery;
  },
}));

vi.mock("@/hooks/use-learning-goals", () => ({
  useMyLearningGoal: () => ({
    data: {
      hasGoal: true,
      goal: { targetScore: 750 },
    },
  }),
}));

const initializedProfile: CompetencyProfileResponse = {
  isInitialized: true,
  initializedAt: "2026-12-08T10:00:00.000Z",
  initializedFromAttemptId: "att-1",
  estimatedListeningScore: null,
  estimatedReadingScore: 340,
  estimatedTotalScore: null,
  overallMastery: 0.68,
  overallConfidence: 0.55,
  totalAttemptsProcessed: 2,
  totalQuestionsEvaluated: 60,
  updatedAt: "2026-12-10T10:00:00.000Z",
  partCompetencies: [
    {
      partId: "p-1",
      partNumber: 1,
      partName: "Part 1 - Photographs",
      skillType: "listening",
      masteryScore: 0.4,
      confidenceScore: 0.3,
      level: "weak",
      totalQuestions: 6,
      correctCount: 2,
      wrongCount: 4,
      skippedCount: 0,
      avgTimeSeconds: 18,
      lastPracticedAt: null,
    },
    {
      partId: "p-5",
      partNumber: 5,
      partName: "Part 5 - Incomplete Sentences",
      skillType: "reading",
      masteryScore: 0.8,
      confidenceScore: 0.7,
      level: "proficient",
      totalQuestions: 30,
      correctCount: 24,
      wrongCount: 6,
      skippedCount: 0,
      avgTimeSeconds: 20,
      lastPracticedAt: "2026-12-10T10:00:00.000Z",
    },
  ],
  skillCompetencies: [
    {
      skillId: "s-1",
      skillCode: "GRAMMAR_TENSE",
      skillName: "Verb Tenses",
      masteryScore: 0.5,
      confidenceScore: 0.5,
      level: "developing",
      totalQuestions: 10,
      correctCount: 5,
      wrongCount: 5,
      skippedCount: 0,
      avgTimeSeconds: 19,
      lastPracticedAt: "2026-12-10T10:00:00.000Z",
    },
  ],
  weakParts: [
    {
      partId: "p-1",
      partNumber: 1,
      partName: "Part 1 - Photographs",
      skillType: "listening",
      masteryScore: 0.4,
      confidenceScore: 0.3,
      level: "weak",
      totalQuestions: 6,
      correctCount: 2,
      wrongCount: 4,
      skippedCount: 0,
      avgTimeSeconds: 18,
      lastPracticedAt: null,
    },
  ],
  strongParts: [
    {
      partId: "p-5",
      partNumber: 5,
      partName: "Part 5 - Incomplete Sentences",
      skillType: "reading",
      masteryScore: 0.8,
      confidenceScore: 0.7,
      level: "proficient",
      totalQuestions: 30,
      correctCount: 24,
      wrongCount: 6,
      skippedCount: 0,
      avgTimeSeconds: 20,
      lastPracticedAt: "2026-12-10T10:00:00.000Z",
    },
  ],
  weakSkills: [],
  strongSkills: [],
};

describe("CompetencyProfileView (UC30 & UC31)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams = new URLSearchParams();
    mockHistoryArgs = undefined;
    mockProfileQuery = {
      data: initializedProfile,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    };
    mockHistoryQuery = {
      data: {
        items: [
          {
            id: "log-1",
            attemptId: "att-1",
            practiceSessionId: null,
            attemptCode: "att_exam01",
            examTitle: "Placement Test #1",
            examType: "placement_test",
            attemptMode: "full_exam",
            triggerType: "placement_init",
            beforeEstimatedTotalScore: null,
            afterEstimatedTotalScore: 650,
            scoreDelta: 30,
            beforeOverallMastery: 0.5,
            afterOverallMastery: 0.65,
            masteryDelta: 0.15,
            deltaSummary: [
              { partNumber: 5, beforeMastery: 0.5, afterMastery: 0.8, delta: 0.3 },
            ],
            processedAt: "2026-12-10T09:00:00.000Z",
          },
          {
            id: "log-2",
            attemptId: null,
            practiceSessionId: "sess-1",
            attemptCode: "prac_01",
            examTitle: "Luyện tập Part 5",
            examType: "mini_test",
            attemptMode: "part_practice",
            triggerType: "adaptive_practice_update",
            beforeEstimatedTotalScore: 650,
            afterEstimatedTotalScore: 660,
            scoreDelta: 10,
            beforeOverallMastery: 0.65,
            afterOverallMastery: 0.68,
            masteryDelta: 0.03,
            deltaSummary: [],
            processedAt: "2026-12-10T10:00:00.000Z",
          },
        ],
        total: 25,
        page: 1,
        limit: 10,
        totalPages: 3,
      },
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: mockHistoryRefetch,
    };
  });

  it("renders Cold Start state with CTAs to /placement-test and /exams", () => {
    mockProfileQuery.data = {
      ...initializedProfile,
      isInitialized: false,
    };

    render(<CompetencyProfileView />);
    expect(
      screen.getByText(/Hồ sơ năng lực của bạn chưa được khởi tạo/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Làm bài kiểm tra đầu vào/i })
    ).toHaveAttribute("href", "/placement-test");
  });

  it("handles partial-null estimated scores cleanly (Review Focus #4) and exposes accessible progressbars", () => {
    render(<CompetencyProfileView />);
    expect(screen.getByText("Chưa đủ dữ liệu")).toBeInTheDocument();
    expect(screen.getByText("340")).toBeInTheDocument();
    const bars = screen.getAllByRole("progressbar");
    expect(bars.length).toBeGreaterThanOrEqual(2);
    expect(bars[0]).toHaveAttribute("aria-valuenow", "40");
  });

  it("clamps malformed URL query params (Review Focus #5) and verifies #1006, #1007, #1008, #1012, #1013 in History tab", () => {
    mockSearchParams = new URLSearchParams("tab=history&page=-5&limit=99");
    render(<CompetencyProfileView />);

    // Clamped safely to page=1, limit=10
    expect(mockHistoryArgs).toEqual({ page: 1, limit: 10 });

    // Natural Vietnamese trigger labels (#1012)
    expect(screen.getAllByText("Kiểm tra đầu vào").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Luyện tập thích ứng").length).toBeGreaterThanOrEqual(1);

    // Clickable CodeBadge ONLY when attemptId !== null (#1013 + Review Focus #5)
    const examLink = screen.getAllByTitle("Xem kết quả lượt thi att_exam01")[0];
    expect(examLink).toHaveAttribute("href", "/exam-attempts/att_exam01/result");
    expect(
      screen.queryByTitle("Xem kết quả lượt thi prac_01")
    ).not.toBeInTheDocument();

    // Refresh button (#1007)
    fireEvent.click(screen.getByRole("button", { name: /Làm mới/i }));
    expect(mockHistoryRefetch).toHaveBeenCalledTimes(1);

    // Limit 10 -> 20 (#1006 + #1008)
    fireEvent.change(screen.getByLabelText("Số dòng mỗi trang"), {
      target: { value: "20" },
    });
    expect(mockReplace).toHaveBeenCalledWith(
      "/competency?tab=history&page=1&limit=20",
      { scroll: false }
    );

    // Page jump input (#1006)
    fireEvent.change(screen.getByLabelText("Nhập số trang cần xem"), {
      target: { value: "2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Đi tới" }));
    expect(mockReplace).toHaveBeenCalledWith(
      "/competency?tab=history&page=2&limit=10",
      { scroll: false }
    );
  });
});
