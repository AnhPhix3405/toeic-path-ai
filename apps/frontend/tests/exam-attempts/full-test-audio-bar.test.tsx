import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ExamRoomWorkspace } from "@/features/exam-attempts/components/room/exam-room-workspace";
import { AnswerReviewWorkspace } from "@/features/exam-attempts/components/review/answer-review-workspace";
import { useExamRoomStore } from "@/stores/exam-room.store";
import {
  ExamAttemptOverview,
  ExamAttemptQuestionsResponse,
  ExamAttemptReviewResponse,
} from "@/types/exam-attempt";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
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

describe("Full Test Top Audio Bar (Exam Room & Answer Review)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useExamRoomStore.setState({ sessions: {} });
  });

  const baseOverview: ExamAttemptOverview = {
    id: "att-full-1",
    attemptCode: "att_FULL001",
    examId: "exam-full-1",
    examTitle: "ETS TOEIC 2026 Full Test 01",
    examType: "full_test",
    fullAudioUrl: "https://cdn.example.com/full-test-01.mp3",
    status: "in_progress",
    mode: "full_exam",
    selectedParts: null,
    startedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 7200_000).toISOString(),
    remainingSeconds: 7200,
    serverTimeNow: new Date().toISOString(),
    isExpired: false,
    totalQuestions: 2,
    answeredCount: 0,
    markedForReviewCount: 0,
    questionsProgress: [
      {
        questionId: "q-1",
        partNumber: 1,
        orderIndex: 1,
        isAnswered: false,
        isMarkedForReview: false,
      },
      {
        questionId: "q-2",
        partNumber: 2,
        orderIndex: 2,
        isAnswered: false,
        isMarkedForReview: false,
      },
    ],
  };

  const baseDelivery: ExamAttemptQuestionsResponse = {
    attemptId: "att-full-1",
    partNumber: null,
    totalQuestionsInPart: 2,
    questionGroups: [],
    questions: [
      {
        id: "q-1",
        partNumber: 1,
        orderIndex: 1,
        originalQuestionNumber: 1,
        questionGroupId: null,
        content: null,
        audioUrl: null,
        imageUrl: "https://cdn.example.com/p1.jpg",
        options: [
          { id: "opt-1a", label: "A", content: null },
          { id: "opt-1b", label: "B", content: null },
        ],
        selectedOptionId: null,
        isMarkedForReview: false,
      },
      {
        id: "q-2",
        partNumber: 2,
        orderIndex: 2,
        originalQuestionNumber: 7,
        questionGroupId: null,
        content: null,
        audioUrl: null,
        imageUrl: null,
        options: [
          { id: "opt-2a", label: "A", content: null },
          { id: "opt-2b", label: "B", content: null },
        ],
        selectedOptionId: null,
        isMarkedForReview: false,
      },
    ],
  };

  it("renders persistent seekable top full audio bar in ExamRoomWorkspace for full_test and keeps it mounted across Part navigation", () => {
    const { container } = render(
      <ExamRoomWorkspace overview={baseOverview} delivery={baseDelivery} />
    );

    const audioBar = screen.getByTestId("full-test-audio-bar");
    expect(audioBar).toBeInTheDocument();
    expect(audioBar).toHaveTextContent(
      /Âm thanh toàn bài thi \(Full Test Listening Part 1–4\)/i
    );

    const audioEl = audioBar.querySelector("audio");
    expect(audioEl).toHaveAttribute(
      "src",
      "https://cdn.example.com/full-test-01.mp3"
    );

    const seekInput = audioBar.querySelector('input[type="range"]');
    expect(seekInput).toBeInTheDocument();
    expect(seekInput).not.toBeDisabled();

    // Switch to Part 2 and verify the exact same <audio> element stays mounted
    fireEvent.click(screen.getByRole("tab", { name: "Part 2" }));
    expect(
      container.querySelector('[data-testid="full-test-audio-bar"] audio')
    ).toBe(audioEl);
  });

  it("does not render full-test-audio-bar in ExamRoomWorkspace for non-full_test exams", () => {
    render(
      <ExamRoomWorkspace
        overview={{
          ...baseOverview,
          examType: "mini_test",
          fullAudioUrl: "https://cdn.example.com/should-not-show.mp3",
        }}
        delivery={baseDelivery}
      />
    );

    expect(screen.queryByTestId("full-test-audio-bar")).not.toBeInTheDocument();
  });

  it("renders top full audio bar in AnswerReviewWorkspace for full_test and hides it for mini_test", () => {
    const baseReview: ExamAttemptReviewResponse = {
      attemptId: "att-full-1",
      examType: "full_test",
      fullAudioUrl: "https://cdn.example.com/full-test-01.mp3",
      filterCounts: { all: 1, correct: 1, wrong: 0, skipped: 0, marked: 0 },
      questionGroups: [],
      questions: [
        {
          id: "q-1",
          partNumber: 1,
          orderIndex: 1,
          originalQuestionNumber: 1,
          questionGroupId: null,
          content: null,
          audioUrl: null,
          imageUrl: "https://cdn.example.com/p1.jpg",
          transcript: "A man is reading a book.",
          options: [
            { id: "opt-1a", label: "A", content: null, isCorrect: true },
          ],
          selectedOptionId: "opt-1a",
          correctOptionId: "opt-1a",
          isCorrect: true,
          isMarkedForReview: false,
          timeSpentSeconds: 10,
          explanation: "Đáp án đúng là A.",
        },
      ],
    };

    const { rerender } = render(
      <AnswerReviewWorkspace
        review={baseReview}
        attemptSlugOrId="att_FULL001"
        availableParts={[1]}
        activeFilter="all"
        onFilterChange={vi.fn()}
        onPartChange={vi.fn()}
      />
    );

    const reviewAudioBar = screen.getByTestId("review-full-test-audio-bar");
    expect(reviewAudioBar).toBeInTheDocument();
    expect(reviewAudioBar.querySelector("audio")).toHaveAttribute(
      "src",
      "https://cdn.example.com/full-test-01.mp3"
    );

    rerender(
      <AnswerReviewWorkspace
        review={{ ...baseReview, examType: "mini_test", fullAudioUrl: null }}
        attemptSlugOrId="att_MINI001"
        availableParts={[1]}
        activeFilter="all"
        onFilterChange={vi.fn()}
        onPartChange={vi.fn()}
      />
    );

    expect(
      screen.queryByTestId("review-full-test-audio-bar")
    ).not.toBeInTheDocument();
  });
});
