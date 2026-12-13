import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StudentDashboardView } from "@/features/student-dashboard/components/student-dashboard-view";
import { studentDashboardService } from "@/services/student-dashboard.service";
import { StudentDashboardResponse } from "@/types/student-dashboard";

vi.mock("@/services/student-dashboard.service", () => ({
  studentDashboardService: {
    getStudentDashboard: vi.fn(),
  },
}));

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  );
}

const baseLast7Days = [
  { date: "2026-12-07", studyMinutes: 0, questionsAnswered: 0, isActive: false },
  { date: "2026-12-08", studyMinutes: 20, questionsAnswered: 15, isActive: true },
  { date: "2026-12-09", studyMinutes: 35, questionsAnswered: 25, isActive: true },
  { date: "2026-12-10", studyMinutes: 15, questionsAnswered: 10, isActive: true },
  { date: "2026-12-11", studyMinutes: 0, questionsAnswered: 0, isActive: false },
  { date: "2026-12-12", studyMinutes: 30, questionsAnswered: 20, isActive: true },
  { date: "2026-12-13", studyMinutes: 25, questionsAnswered: 18, isActive: true },
];

const coldStartResponse: StudentDashboardResponse = {
  goalProgress: {
    hasGoal: false,
    targetScore: null,
    effectiveCurrentScore: null,
    scoreGap: null,
    daysRemaining: null,
    isTargetAchieved: false,
    shouldTakePlacementTest: true,
    progressPercentage: null,
  },
  competencySummary: {
    isInitialized: false,
    estimatedTotalScore: null,
    estimatedListeningScore: null,
    estimatedReadingScore: null,
    overallMastery: 0,
    overallConfidence: 0,
    totalAttemptsProcessed: 0,
    totalQuestionsEvaluated: 0,
    topWeakParts: [],
    topWeakSkills: [],
    topStrongParts: [],
  },
  studyStreak: {
    currentStreakDays: 0,
    longestStreakDays: 0,
    studiedToday: false,
    todayStudyMinutes: 0,
    dailyTargetMinutes: 30,
    todayGoalCompleted: false,
    last7Days: baseLast7Days.map((d) => ({
      ...d,
      studyMinutes: 0,
      questionsAnswered: 0,
      isActive: false,
    })),
  },
  todayPlan: {
    activeRoadmap: null,
    reviewSummary: { overdueCount: 0, dueTodayCount: 0, totalDueCount: 0 },
  },
  activeSessions: {
    inProgressExamAttempt: null,
    inProgressAdaptivePractice: null,
  },
  recentActivities: [],
};

const activeDashboardResponse: StudentDashboardResponse = {
  goalProgress: {
    hasGoal: true,
    targetScore: 750,
    effectiveCurrentScore: 600,
    scoreGap: 150,
    daysRemaining: 45,
    isTargetAchieved: false,
    shouldTakePlacementTest: false,
    progressPercentage: 80,
  },
  competencySummary: {
    isInitialized: true,
    estimatedTotalScore: null, // partial-null safety test
    estimatedListeningScore: 320,
    estimatedReadingScore: null,
    overallMastery: 0.62,
    overallConfidence: 0.7,
    totalAttemptsProcessed: 3,
    totalQuestionsEvaluated: 120,
    topWeakParts: [
      {
        partId: "part-7",
        partNumber: 7,
        partName: "Reading Comprehension",
        skillType: "reading",
        masteryScore: 0.42,
        confidenceScore: 0.6,
        level: "weak",
        totalQuestions: 30,
        correctCount: 13,
        wrongCount: 17,
        skippedCount: 0,
        avgTimeSeconds: 55,
        lastPracticedAt: "2026-12-13T09:00:00Z",
      },
    ],
    topWeakSkills: [],
    topStrongParts: [],
  },
  studyStreak: {
    currentStreakDays: 2,
    longestStreakDays: 5,
    studiedToday: true,
    todayStudyMinutes: 25,
    dailyTargetMinutes: 30,
    todayGoalCompleted: false,
    last7Days: baseLast7Days,
  },
  todayPlan: {
    activeRoadmap: {
      id: "rm-1",
      title: "Lộ trình 8 tuần đạt 750 TOEIC",
      completionPercentage: 35,
      currentWeekNumber: 2,
      nextPendingItems: [
        {
          id: "item-1",
          weekNumber: 2,
          orderIndex: 1,
          title: "Luyện tập chuyên sâu Part 7",
          itemType: "adaptive_practice",
          status: "pending",
          estimatedMinutes: 25,
        },
      ],
    },
    reviewSummary: { overdueCount: 2, dueTodayCount: 4, totalDueCount: 6 },
  },
  activeSessions: {
    inProgressExamAttempt: {
      attemptId: "att-123",
      examTitle: "ETS 2024 Test 1",
      remainingSeconds: 1800,
    },
    inProgressAdaptivePractice: {
      sessionId: "prac-456",
      mode: "daily_recommended",
      answeredCount: 5,
      totalQuestions: 10,
    },
  },
  recentActivities: [
    {
      activityType: "adaptive_practice",
      id: "prac-old-1",
      title: "Luyện tập đề xuất hàng ngày",
      accuracyPercentage: 80,
      totalScore: null,
      questionsCount: 10,
      completedAt: "2026-12-13T09:30:00Z",
    },
  ],
};

describe("StudentDashboardView (UC36)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders Cold Start 3-step onboarding checklist when user has no goal and no roadmap", async () => {
    vi.mocked(studentDashboardService.getStudentDashboard).mockResolvedValueOnce(
      coldStartResponse
    );

    renderWithQuery(<StudentDashboardView />);

    await waitFor(() => {
      expect(
        screen.getByText(/Chào mừng bạn đến với TOEIC Path AI/i)
      ).toBeInTheDocument();
    });

    expect(
      screen.getByRole("link", { name: /Thiết lập mục tiêu/i })
    ).toHaveAttribute("href", "/learning-goal");
    expect(
      screen.getByRole("link", { name: /Làm Placement Test/i })
    ).toHaveAttribute("href", "/placement-test");
    expect(
      screen.getByRole("link", { name: /Khởi tạo lộ trình/i })
    ).toHaveAttribute("href", "/learning-path");
  });

  it("renders Quick Resume banners, StudyStreakCard, partial-null competency safely, and recent activities", async () => {
    vi.mocked(studentDashboardService.getStudentDashboard).mockResolvedValueOnce(
      activeDashboardResponse
    );

    renderWithQuery(<StudentDashboardView />);

    await waitFor(() => {
      expect(
        screen.getByText(/Lộ trình 8 tuần đạt 750 TOEIC/i)
      ).toBeInTheDocument();
    });

    // Quick Resume links
    expect(screen.getByRole("link", { name: /Tiếp tục thi/i })).toHaveAttribute(
      "href",
      "/exam-attempts/att-123"
    );
    expect(
      screen.getByRole("link", { name: /Tiếp tục luyện/i })
    ).toHaveAttribute("href", "/practice/prac-456");

    // Partial-null competency safety
    expect(screen.getByText("Chưa đủ dữ liệu")).toBeInTheDocument();
    expect(screen.getByText("320")).toBeInTheDocument();

    // Study streak card
    expect(screen.getByText("2 ngày liên tục")).toBeInTheDocument();
    expect(screen.getByText("25 / 30 phút")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /13\/12: 25 phút, 18 câu/i })
    ).toBeInTheDocument();

    // Recent activity
    expect(screen.getByText("Luyện tập đề xuất hàng ngày")).toBeInTheDocument();
    expect(screen.getByText("80% đúng")).toBeInTheDocument();
  });
});
