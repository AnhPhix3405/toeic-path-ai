import React from "react";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ExamSectionsConfigurator } from "@/features/exams/components/builder/exam-sections-configurator";
import { ExamQuestionPickerModal } from "@/features/exams/components/builder/exam-question-picker-modal";
import { ExamStructureWorkspace } from "@/features/exams/components/builder/exam-structure-workspace";

describe("Exam Structure Builder UI (UC17, Approved Open Question 2, Review Focus 3)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("Review Focus 3: blocks invalid placement_test section configuration (< 20 questions or missing Listening/Reading) with inline alert (#1009)", () => {
    const onSaveSections = vi.fn();
    render(
      <ExamSectionsConfigurator
        examType="placement_test"
        version={1}
        initialSections={[
          {
            id: "s-5",
            examId: "ex-1",
            partId: "p-5",
            partNumber: 5,
            partName: "Incomplete Sentences",
            targetQuestionsCount: 15,
            targetDurationMinutes: 10,
          },
        ]}
        isSaving={false}
        onSave={onSaveSections}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Lưu cấu hình Part/i }));
    expect(
      screen.getByRole("alert")
    ).toHaveTextContent(/Placement Test phải có tổng số câu hỏi từ 20 đến 100 câu/i);
    expect(onSaveSections).not.toHaveBeenCalled();
  });

  it("Approved Open Question 2: switches ExamQuestionPickerModal between Single Question mode (Part 5 -> questionIds) and Question Group mode (Part 3 -> questionGroupIds)", async () => {
    const onConfirmAdd = vi.fn();

    const { rerender } = render(
      <ExamQuestionPickerModal
        isOpen={true}
        version={2}
        section={{
          id: "sec-p5",
          examId: "ex-1",
          partId: "part-5-id",
          partNumber: 5,
          partName: "Incomplete Sentences",
          targetQuestionsCount: 30,
          targetDurationMinutes: 12,
        }}
        existingQuestionIds={[]}
        availableSingleQuestions={[
          {
            id: "q-single-101",
            content: "Mr. Tanaka _____ the quarterly budget report.",
            status: "published",
            questionGroupId: null,
            difficulty: "medium",
          } as never,
        ]}
        availableQuestionGroups={[]}
        isSubmitting={false}
        onClose={vi.fn()}
        onConfirmAdd={onConfirmAdd}
      />
    );

    fireEvent.click(screen.getByTestId("pick-single-question-q-single-101"));
    fireEvent.click(screen.getByRole("button", { name: /Thêm vào đề thi/i }));

    expect(onConfirmAdd).toHaveBeenCalledWith({
      version: 2,
      sectionId: "sec-p5",
      questionIds: ["q-single-101"],
    });

    // Rerender for Part 3 (Group mode -> questionGroupIds)
    onConfirmAdd.mockClear();
    rerender(
      <ExamQuestionPickerModal
        isOpen={true}
        version={3}
        section={{
          id: "sec-p3",
          examId: "ex-1",
          partId: "part-3-id",
          partNumber: 3,
          partName: "Conversations",
          targetQuestionsCount: 39,
          targetDurationMinutes: null,
        }}
        existingQuestionIds={[]}
        availableSingleQuestions={[]}
        availableQuestionGroups={[
          {
            id: "grp-conv-1",
            title: "Conversation at Airport Gate",
            context: "Questions 32-34 refer to the following conversation.",
            questions: [
              {
                id: "q-32",
                content: "Where are the speakers?",
                status: "published",
                part: { id: "part-3-id", partNumber: 3 },
              },
              {
                id: "q-33",
                content: "What is the problem?",
                status: "published",
                part: { id: "part-3-id", partNumber: 3 },
              },
            ],
          } as never,
        ]}
        isSubmitting={false}
        onClose={vi.fn()}
        onConfirmAdd={onConfirmAdd}
      />
    );

    fireEvent.click(screen.getByTestId("pick-question-group-grp-conv-1"));
    fireEvent.click(screen.getByRole("button", { name: /Thêm vào đề thi/i }));

    expect(onConfirmAdd).toHaveBeenCalledWith({
      version: 3,
      sectionId: "sec-p3",
      questionGroupIds: ["grp-conv-1"],
    });
  });

  it("Rule #1013: renders clickable code links for single questions and groups contiguous group-part questions into group cards with group-level reorder & links", () => {
    const onReorderQuestions = vi.fn();
    const onRemoveQuestion = vi.fn();

    render(
      <ExamStructureWorkspace
        structure={{
          id: "ex-demo",
          title: "ETS TOEIC DEMO",
          slug: "ets-toeic-demo",
          type: "full_test",
          status: "draft",
          version: 4,
          totalQuestions: 6,
          sections: [
            {
              id: "sec-p1",
              examId: "ex-demo",
              partId: "part-1",
              partNumber: 1,
              partName: "Photographs",
              targetQuestionsCount: 6,
              targetDurationMinutes: null,
              actualQuestionsCount: 2,
            },
            {
              id: "sec-p3",
              examId: "ex-demo",
              partId: "part-3",
              partNumber: 3,
              partName: "Conversations",
              targetQuestionsCount: 39,
              targetDurationMinutes: null,
              actualQuestionsCount: 4,
            },
          ],
          questions: [
            {
              id: "eq-1",
              examId: "ex-demo",
              examSectionId: "sec-p1",
              questionId: "11111111-1111-4111-8111-111111111111",
              questionCode: "Q-00001",
              orderIndex: 1,
              questionGroupId: null,
              groupOrder: null,
              partNumber: 1,
              difficulty: "medium",
              content: null,
            },
            {
              id: "eq-2",
              examId: "ex-demo",
              examSectionId: "sec-p1",
              questionId: "22222222-2222-4222-8222-222222222222",
              orderIndex: 2,
              questionGroupId: null,
              groupOrder: null,
              partNumber: 1,
              difficulty: "easy",
              content: null,
            },
            {
              id: "eq-3",
              examId: "ex-demo",
              examSectionId: "sec-p3",
              questionId: "q-32",
              questionCode: "Q-00032",
              orderIndex: 3,
              questionGroupId: "grp-a",
              groupCode: "QG-00001",
              groupTitle: "Conversation A",
              groupOrder: 1,
              partNumber: 3,
              difficulty: "medium",
              content: "Where are the speakers?",
            },
            {
              id: "eq-4",
              examId: "ex-demo",
              examSectionId: "sec-p3",
              questionId: "q-33",
              questionCode: "Q-00033",
              orderIndex: 4,
              questionGroupId: "grp-a",
              groupCode: "QG-00001",
              groupTitle: "Conversation A",
              groupOrder: 2,
              partNumber: 3,
              difficulty: "medium",
              content: "What does the man suggest?",
            },
            {
              id: "eq-5",
              examId: "ex-demo",
              examSectionId: "sec-p3",
              questionId: "q-34",
              questionCode: "Q-00034",
              orderIndex: 5,
              questionGroupId: "grp-b",
              groupCode: "QG-00002",
              groupTitle: "Conversation B",
              groupOrder: 1,
              partNumber: 3,
              difficulty: "hard",
              content: "Why is the woman calling?",
            },
            {
              id: "eq-6",
              examId: "ex-demo",
              examSectionId: "sec-p3",
              questionId: "q-35",
              questionCode: "Q-00035",
              orderIndex: 6,
              questionGroupId: "grp-b",
              groupCode: "QG-00002",
              groupTitle: "Conversation B",
              groupOrder: 2,
              partNumber: 3,
              difficulty: "hard",
              content: "What will happen next?",
            },
          ],
        }}
        onOpenQuestionPicker={vi.fn()}
        onOpenAutoGenerate={vi.fn()}
        onReorderQuestions={onReorderQuestions}
        onRemoveQuestion={onRemoveQuestion}
      />
    );

    // Part 1 (Single questions): code links with short code & UUID fallback
    const q1Link = screen.getByRole("link", { name: /Q-00001/i });
    expect(q1Link.getAttribute("href")).toBe("/questions/Q-00001");
    expect(q1Link.getAttribute("target")).toBe("_blank");

    const q2FallbackLink = screen.getByRole("link", { name: /22222222/i });
    expect(q2FallbackLink.getAttribute("href")).toBe(
      "/questions/22222222-2222-4222-8222-222222222222"
    );

    // Switch to Part 3 (Grouped part)
    fireEvent.click(screen.getByRole("button", { name: /Part 3/i }));

    expect(screen.getByTestId("exam-group-block-grp-a")).toBeTruthy();
    expect(screen.getByTestId("exam-group-block-grp-b")).toBeTruthy();

    // Group links to /question-groups/:code
    const grpALink = screen.getByRole("link", { name: /QG-00001/i });
    expect(grpALink.getAttribute("href")).toBe("/question-groups/QG-00001");

    // Child question links inside group
    const childLink = screen.getByRole("link", { name: /Q-00032/i });
    expect(childLink.getAttribute("href")).toBe("/questions/Q-00032");

    // Only 1 "Gỡ nhóm" button per group (2 groups -> 2 buttons, not 4)
    expect(screen.getAllByRole("button", { name: /Gỡ nhóm/i })).toHaveLength(2);

    // Moving Group B up reorders the entire contiguous group before Group A
    fireEvent.click(
      screen.getByRole("button", { name: /Di chuyển nhóm QG-00002 lên/i })
    );
    expect(onReorderQuestions).toHaveBeenCalledWith([
      { questionId: "11111111-1111-4111-8111-111111111111", orderIndex: 1 },
      { questionId: "22222222-2222-4222-8222-222222222222", orderIndex: 2 },
      { questionId: "q-34", orderIndex: 3 },
      { questionId: "q-35", orderIndex: 4 },
      { questionId: "q-32", orderIndex: 5 },
      { questionId: "q-33", orderIndex: 6 },
    ]);
  });

  it("supports selecting multiple single questions or groups in Draft mode and confirming bulk removal", async () => {
    const onBulkRemoveQuestions = vi.fn().mockResolvedValue(undefined);

    render(
      <ExamStructureWorkspace
        structure={{
          id: "ex-demo",
          title: "ETS TOEIC DEMO",
          slug: "ets-toeic-demo",
          type: "full_test",
          status: "draft",
          version: 4,
          totalQuestions: 6,
          sections: [
            {
              id: "sec-p1",
              examId: "ex-demo",
              partId: "part-1",
              partNumber: 1,
              partName: "Photographs",
              targetQuestionsCount: 6,
              targetDurationMinutes: null,
              actualQuestionsCount: 2,
            },
            {
              id: "sec-p3",
              examId: "ex-demo",
              partId: "part-3",
              partNumber: 3,
              partName: "Conversations",
              targetQuestionsCount: 39,
              targetDurationMinutes: null,
              actualQuestionsCount: 4,
            },
          ],
          questions: [
            {
              id: "eq-1",
              examId: "ex-demo",
              examSectionId: "sec-p1",
              questionId: "11111111-1111-4111-8111-111111111111",
              questionCode: "Q-00001",
              orderIndex: 1,
              questionGroupId: null,
              groupOrder: null,
              partNumber: 1,
              difficulty: "medium",
              content: null,
            },
            {
              id: "eq-2",
              examId: "ex-demo",
              examSectionId: "sec-p1",
              questionId: "22222222-2222-4222-8222-222222222222",
              questionCode: "Q-00002",
              orderIndex: 2,
              questionGroupId: null,
              groupOrder: null,
              partNumber: 1,
              difficulty: "easy",
              content: null,
            },
            {
              id: "eq-3",
              examId: "ex-demo",
              examSectionId: "sec-p3",
              questionId: "q-32",
              questionCode: "Q-00032",
              orderIndex: 3,
              questionGroupId: "grp-a",
              groupCode: "QG-00001",
              groupTitle: "Conversation A",
              groupOrder: 1,
              partNumber: 3,
              difficulty: "medium",
              content: "Where are the speakers?",
            },
            {
              id: "eq-4",
              examId: "ex-demo",
              examSectionId: "sec-p3",
              questionId: "q-33",
              questionCode: "Q-00033",
              orderIndex: 4,
              questionGroupId: "grp-a",
              groupCode: "QG-00001",
              groupTitle: "Conversation A",
              groupOrder: 2,
              partNumber: 3,
              difficulty: "medium",
              content: "What does the man suggest?",
            },
            {
              id: "eq-5",
              examId: "ex-demo",
              examSectionId: "sec-p3",
              questionId: "q-34",
              questionCode: "Q-00034",
              orderIndex: 5,
              questionGroupId: "grp-b",
              groupCode: "QG-00002",
              groupTitle: "Conversation B",
              groupOrder: 1,
              partNumber: 3,
              difficulty: "hard",
              content: "Why is the woman calling?",
            },
            {
              id: "eq-6",
              examId: "ex-demo",
              examSectionId: "sec-p3",
              questionId: "q-35",
              questionCode: "Q-00035",
              orderIndex: 6,
              questionGroupId: "grp-b",
              groupCode: "QG-00002",
              groupTitle: "Conversation B",
              groupOrder: 2,
              partNumber: 3,
              difficulty: "hard",
              content: "What will happen next?",
            },
          ],
        }}
        onOpenQuestionPicker={vi.fn()}
        onOpenAutoGenerate={vi.fn()}
        onReorderQuestions={vi.fn()}
        onRemoveQuestion={vi.fn()}
        onBulkRemoveQuestions={onBulkRemoveQuestions}
      />
    );

    // Select all in Part 1 (2 single questions)
    fireEvent.click(screen.getByRole("checkbox", { name: /Chọn tất cả Part 1/i }));
    fireEvent.click(screen.getByRole("button", { name: /Gỡ đã chọn \(2 câu\)/i }));

    // Confirm dialog opens and invokes onBulkRemoveQuestions with both questionIds
    fireEvent.click(screen.getByRole("button", { name: /Xác nhận gỡ \(2 câu\)/i }));
    await waitFor(() => {
      expect(onBulkRemoveQuestions).toHaveBeenCalledWith([
        "11111111-1111-4111-8111-111111111111",
        "22222222-2222-4222-8222-222222222222",
      ]);
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    // Switch to Part 3 and select all groups (2 groups -> 4 questions, 2 representative questionIds)
    onBulkRemoveQuestions.mockClear();
    fireEvent.click(screen.getByRole("button", { name: /Part 3/i }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Chọn tất cả Part 3/i }));
    fireEvent.click(screen.getByRole("button", { name: /Gỡ đã chọn \(4 câu\)/i }));
    fireEvent.click(screen.getByRole("button", { name: /Xác nhận gỡ \(4 câu\)/i }));

    await waitFor(() => {
      expect(onBulkRemoveQuestions).toHaveBeenCalledWith(["q-32", "q-34"]);
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("sorts Part 2 single questions by questionCode ascending by default so Select All submits questionIds in ascending order", () => {
    const onConfirmAdd = vi.fn();

    render(
      <ExamQuestionPickerModal
        isOpen={true}
        version={3}
        section={{
          id: "sec-p2",
          examId: "ex-demo",
          partId: "part-2-id",
          partNumber: 2,
          partName: "Question-Response",
          targetQuestionsCount: 25,
          targetDurationMinutes: null,
        }}
        existingQuestionIds={[]}
        availableSingleQuestions={[
          {
            id: "q-9",
            questionCode: "Q-00009",
            content: "Question 9",
            status: "published",
            questionGroupId: null,
            difficulty: "medium",
            createdAt: "2026-06-03T00:00:00Z",
          } as never,
          {
            id: "q-7",
            questionCode: "Q-00007",
            content: "Question 7",
            status: "published",
            questionGroupId: null,
            difficulty: "easy",
            createdAt: "2026-06-01T00:00:00Z",
          } as never,
          {
            id: "q-8",
            questionCode: "Q-00008",
            content: "Question 8",
            status: "published",
            questionGroupId: null,
            difficulty: "medium",
            createdAt: "2026-06-02T00:00:00Z",
          } as never,
        ]}
        availableQuestionGroups={[]}
        isSubmitting={false}
        onClose={vi.fn()}
        onConfirmAdd={onConfirmAdd}
      />
    );

    const sortSelect = screen.getByLabelText("Sắp xếp câu hỏi") as HTMLSelectElement;
    expect(sortSelect.value).toBe("code_asc");

    fireEvent.click(screen.getByRole("button", { name: /Chọn tất cả \(3\)/i }));
    fireEvent.click(screen.getByRole("button", { name: /Thêm vào đề thi/i }));

    expect(onConfirmAdd).toHaveBeenCalledWith({
      version: 3,
      sectionId: "sec-p2",
      questionIds: ["q-7", "q-8", "q-9"],
    });
  });

  it("Rule #1006: paginates questions inside Exam Builder with 10/20 page sizes and page jump input", () => {
    const questions = Array.from({ length: 12 }, (_, idx) => ({
      id: `eq-${idx + 1}`,
      examId: "ex-demo",
      examSectionId: "sec-p2",
      questionId: `q-${idx + 1}`,
      questionCode: `Q-${String(idx + 1).padStart(5, "0")}`,
      orderIndex: idx + 1,
      questionGroupId: null,
      groupOrder: null,
      partNumber: 2,
      difficulty: "medium",
      content: `Part 2 item ${idx + 1}`,
    }));

    render(
      <ExamStructureWorkspace
        structure={{
          id: "ex-demo",
          title: "ETS TOEIC DEMO",
          slug: "ets-toeic-demo",
          type: "full_test",
          status: "draft",
          version: 1,
          totalQuestions: 12,
          sections: [
            {
              id: "sec-p2",
              examId: "ex-demo",
              partId: "part-2",
              partNumber: 2,
              partName: "Question-Response",
              targetQuestionsCount: 25,
              targetDurationMinutes: null,
              actualQuestionsCount: 12,
            },
          ],
          questions,
        }}
        onOpenQuestionPicker={vi.fn()}
        onOpenAutoGenerate={vi.fn()}
        onReorderQuestions={vi.fn()}
        onRemoveQuestion={vi.fn()}
      />
    );

    // Default pageSize=10 -> Q-00001..Q-00010 visible, Q-00011 on page 2
    expect(screen.getByText("Trang 1 / 2")).toBeTruthy();
    expect(screen.getByTestId("exam-single-question-q-10")).toBeTruthy();
    expect(screen.queryByTestId("exam-single-question-q-11")).toBeNull();

    // Jump directly to page 2
    const jumpInput = screen.getByLabelText("Đi tới trang trong Exam Builder");
    fireEvent.change(jumpInput, { target: { value: "2" } });
    fireEvent.keyDown(jumpInput, { key: "Enter" });

    expect(screen.getByText("Trang 2 / 2")).toBeTruthy();
    expect(screen.getByTestId("exam-single-question-q-11")).toBeTruthy();
    expect(screen.getByTestId("exam-single-question-q-12")).toBeTruthy();

    // Switch to 20 items per page -> all 12 items visible on page 1
    const sizeSelect = screen.getByLabelText(
      "Số mục mỗi trang trong Exam Builder"
    );
    fireEvent.change(sizeSelect, { target: { value: "20" } });

    expect(screen.getByText("Trang 1 / 1")).toBeTruthy();
    expect(screen.getByTestId("exam-single-question-q-1")).toBeTruthy();
    expect(screen.getByTestId("exam-single-question-q-12")).toBeTruthy();
  });
});
