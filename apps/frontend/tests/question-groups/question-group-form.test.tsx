import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { QuestionGroupForm } from "@/features/question-groups/components/question-group-form";
import * as groupHooks from "@/hooks/use-question-groups";

vi.mock("@/hooks/use-question-groups");
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
  }),
}));

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

describe("QuestionGroupForm Component", () => {
  const mockCreateMutateAsync = vi.fn();
  const mockUpdateMutateAsync = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(groupHooks.useCreateQuestionGroup).mockReturnValue({
      mutateAsync: mockCreateMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof groupHooks.useCreateQuestionGroup>);

    vi.mocked(groupHooks.useUpdateQuestionGroup).mockReturnValue({
      mutateAsync: mockUpdateMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof groupHooks.useUpdateQuestionGroup>);
  });

  it("renders form inputs and passage preview component", () => {
    renderWithQuery(<QuestionGroupForm mode="create" />);

    expect(screen.getByPlaceholderText(/Ví dụ: Questions 153-155/i)).toBeDefined();
    expect(screen.getByPlaceholderText(/Dán nội dung bài đọc/i)).toBeDefined();
    expect(screen.getByText("Xem trước ngữ cảnh nhóm")).toBeDefined();
    expect(screen.getByText("Tạo nhóm câu hỏi")).toBeDefined();
    const mdLink = screen.getByRole("link", {
      name: /https:\/\/markdownviewer\.pages\.dev/i,
    });
    expect(mdLink).toHaveAttribute("href", "https://markdownviewer.pages.dev");
    expect(mdLink).toHaveAttribute("target", "_blank");
  });

  it("allows submitting with empty context (e.g. Part 3/4 listening groups) and supports Ctrl+S shortcut", async () => {
    mockCreateMutateAsync.mockResolvedValueOnce({ id: "group-empty-ctx" });
    renderWithQuery(<QuestionGroupForm mode="create" />);

    fireEvent.keyDown(window, { key: "s", ctrlKey: true });

    await waitFor(() => {
      expect(mockCreateMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          context: "",
        })
      );
    });
  });

  it("submits valid question group data successfully", async () => {
    mockCreateMutateAsync.mockResolvedValueOnce({ id: "group-1" });

    renderWithQuery(<QuestionGroupForm mode="create" />);

    const contextInput = screen.getByPlaceholderText(/Dán nội dung bài đọc/i);
    fireEvent.change(contextInput, {
      target: {
        value: "This is a detailed memo regarding corporate policy for all staff members.",
      },
    });

    const submitBtn = screen.getByText("Tạo nhóm câu hỏi");
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockCreateMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          context: "This is a detailed memo regarding corporate policy for all staff members.",
        })
      );
    });
  });

  it("shows read-only guard, disables inputs, and hides save/media actions when editing a group with published child questions", () => {
    renderWithQuery(
      <QuestionGroupForm
        mode="edit"
        initialGroup={{
          id: "grp-pub-1",
          groupCode: "QG-00010",
          title: "Published Reading Passage",
          context: "This passage belongs to a published TOEIC exam group.",
          createdAt: "2026-06-01T00:00:00.000Z",
          updatedAt: "2026-06-01T00:00:00.000Z",
          questions: [
            {
              id: "q-pub-1",
              status: "published",
            } as never,
          ],
        }}
      />
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      /khóa chỉnh sửa/i
    );
    expect(
      screen.getByDisplayValue("Published Reading Passage")
    ).toBeDisabled();
    expect(
      screen.getByDisplayValue(
        "This passage belongs to a published TOEIC exam group."
      )
    ).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Lưu thay đổi/i })).toBeNull();
    expect(
      screen.queryByRole("button", { name: /Quản lý tài nguyên/i })
    ).toBeNull();
  });
});
