import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SingleQuestionForm } from "@/features/questions/components/single-question-form";
import { questionsService } from "@/services/questions.service";
import * as classificationHooks from "@/hooks/use-classification";
import { Question } from "@/types/question";

vi.mock("@/services/questions.service");
vi.mock("@/hooks/use-classification");
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
  }),
}));

const mockParts = [
  { id: "11111111-1111-4111-a111-111111111111", partNumber: 5, name: "Incomplete Sentences", description: null },
];

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

describe("SingleQuestionForm Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(classificationHooks.useToeicParts).mockReturnValue({
      data: mockParts,
      isLoading: false,
    } as unknown as ReturnType<typeof classificationHooks.useToeicParts>);

    vi.mocked(classificationHooks.useTopics).mockReturnValue({
      data: [],
      isLoading: false,
    } as unknown as ReturnType<typeof classificationHooks.useTopics>);

    vi.mocked(classificationHooks.useSkills).mockReturnValue({
      data: [],
      isLoading: false,
    } as unknown as ReturnType<typeof classificationHooks.useSkills>);
  });

  it("renders form controls, textareas, and live preview card", () => {
    renderWithQuery(<SingleQuestionForm mode="create" />);

    expect(screen.getByPlaceholderText(/Nhập nội dung câu hỏi TOEIC/i)).toBeDefined();
    expect(screen.getByPlaceholderText(/Nội dung phương án A/i)).toBeDefined();
    expect(screen.getByPlaceholderText(/Nội dung phương án B/i)).toBeDefined();
    expect(screen.getByText("Mô phỏng đề thi TOEIC")).toBeDefined();
    expect(screen.getByText("Lưu câu hỏi mới")).toBeDefined();
  });

  it("shows read-only guard and hides submit button when editing published question (PM Point 2)", () => {
    const publishedQuestion: Question = {
      id: "q-pub",
      content: "Published content",
      questionType: "single_choice",
      status: "published",
      groupOrder: null,
      explanation: null,
      options: [
        { id: "o-1", label: "A", content: "A opt", isCorrect: true, position: 1 },
        { id: "o-2", label: "B", content: "B opt", isCorrect: false, position: 2 },
      ],
      part: mockParts[0],
      difficulty: "easy",
      topics: [],
      skills: [],
      createdAt: "2026-03-01T00:00:00Z",
      updatedAt: "2026-03-01T00:00:00Z",
    };

    renderWithQuery(<SingleQuestionForm mode="edit" initialQuestion={publishedQuestion} />);

    expect(
      screen.getByText(/Câu hỏi đã xuất bản hoặc đang chờ duyệt không thể chỉnh sửa trực tiếp/i)
    ).toBeDefined();
    expect(screen.queryByText("Cập nhật câu hỏi")).toBeNull();
  });

  it("validates and prevents submission when content is empty", async () => {
    renderWithQuery(<SingleQuestionForm mode="create" />);

    const submitBtn = screen.getByText("Lưu câu hỏi mới");
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText("Nội dung câu hỏi phải có ít nhất 3 ký tự")).toBeDefined();
    });
  });

  it("allows empty question content and empty option texts for Part 1 (#1002)", async () => {
    const part1 = {
      id: "22222222-2222-4222-a222-222222222222",
      partNumber: 1,
      name: "Photographs",
      description: null,
    };
    vi.mocked(classificationHooks.useToeicParts).mockReturnValue({
      data: [part1, ...mockParts],
      isLoading: false,
    } as unknown as ReturnType<typeof classificationHooks.useToeicParts>);

    const draftPart1Question: Question = {
      id: "q-p1",
      questionCode: "Q-00001",
      content: "",
      questionType: "single_choice",
      status: "draft",
      groupOrder: null,
      explanation: null,
      options: [
        { id: "o-1", label: "A", content: "", isCorrect: true, position: 1 },
        { id: "o-2", label: "B", content: "", isCorrect: false, position: 2 },
        { id: "o-3", label: "C", content: "", isCorrect: false, position: 3 },
        { id: "o-4", label: "D", content: "", isCorrect: false, position: 4 },
      ],
      part: part1,
      difficulty: "easy",
      topics: [],
      skills: [],
      createdAt: "2026-03-01T00:00:00Z",
      updatedAt: "2026-03-01T00:00:00Z",
    };

    vi.mocked(questionsService.updateQuestion).mockResolvedValue(draftPart1Question);
    vi.mocked(questionsService.updateClassification).mockResolvedValue(draftPart1Question);
    vi.mocked(questionsService.setCorrectAnswer).mockResolvedValue(draftPart1Question.options[0]);

    renderWithQuery(<SingleQuestionForm mode="edit" initialQuestion={draftPart1Question} />);

    expect(
      screen.getByText(/Part 1: Không bắt buộc \(nội dung nằm trong Audio\)/i)
    ).toBeDefined();

    fireEvent.click(screen.getByText("Cập nhật câu hỏi"));

    await waitFor(() => {
      expect(questionsService.updateQuestion).toHaveBeenCalledWith("q-p1", {
        content: "",
        explanation: undefined,
      });
    });
  });

  it("supports Markdown editing and live preview for explanation (Lời giải chi tiết)", () => {
    renderWithQuery(<SingleQuestionForm mode="create" />);

    const explanationTextarea = screen.getByPlaceholderText(
      /Giải thích vì sao đáp án này đúng/i
    );
    fireEvent.change(explanationTextarea, {
      target: { value: "**Đáp án A đúng** vì:\n- Có dấu hiệu thì hiện tại đơn" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Xem trước/i }));

    const preview = screen.getByTestId("explanation-markdown-preview");
    expect(preview.querySelector("strong")?.textContent).toBe("Đáp án A đúng");
    expect(preview.querySelector("li")?.textContent).toContain(
      "Có dấu hiệu thì hiện tại đơn"
    );
  });

  it("submits edit form on Ctrl+S shortcut and ignores Ctrl+S in read-only mode", async () => {
    const draftQuestion: Question = {
      id: "q-shortcut",
      questionCode: "Q-00099",
      content: "The manager _____ the report before the meeting.",
      questionType: "single_choice",
      status: "draft",
      groupOrder: null,
      explanation: null,
      options: [
        { id: "o-1", label: "A", content: "reviewed", isCorrect: true, position: 1 },
        { id: "o-2", label: "B", content: "reviewing", isCorrect: false, position: 2 },
        { id: "o-3", label: "C", content: "reviews", isCorrect: false, position: 3 },
        { id: "o-4", label: "D", content: "review", isCorrect: false, position: 4 },
      ],
      part: mockParts[0],
      difficulty: "medium",
      topics: [],
      skills: [],
      createdAt: "2026-03-01T00:00:00Z",
      updatedAt: "2026-03-01T00:00:00Z",
    };

    vi.mocked(questionsService.updateQuestion).mockResolvedValue(draftQuestion);
    vi.mocked(questionsService.updateClassification).mockResolvedValue(draftQuestion);
    vi.mocked(questionsService.setCorrectAnswer).mockResolvedValue(draftQuestion.options[0]);

    const { unmount } = renderWithQuery(
      <SingleQuestionForm mode="edit" initialQuestion={draftQuestion} />
    );

    fireEvent.keyDown(window, { key: "s", ctrlKey: true });

    await waitFor(() => {
      expect(questionsService.updateQuestion).toHaveBeenCalledWith("q-shortcut", {
        content: "The manager _____ the report before the meeting.",
        explanation: undefined,
      });
    });

    unmount();
    vi.clearAllMocks();

    renderWithQuery(
      <SingleQuestionForm
        mode="edit"
        initialQuestion={{ ...draftQuestion, status: "published" }}
      />
    );
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    expect(questionsService.updateQuestion).not.toHaveBeenCalled();
  });
});
