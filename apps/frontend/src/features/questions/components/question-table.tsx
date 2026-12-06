"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Eye,
  FileQuestion,
  Loader2,
  MoreHorizontal,
  Send,
  Trash2,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { QuestionStatusBadge } from "./question-status-badge";
import { QuestionDifficultyBadge } from "./question-difficulty-badge";
import { DeleteQuestionDialog } from "./delete-question-dialog";
import { EmptyQuestionState } from "./empty-question-state";
import { CodeBadge } from "@/components/common/code-badge";
import { useDeleteQuestion, useQuestions } from "@/hooks/use-questions";
import { useSubmitQuestionsForReview } from "@/hooks/use-questions-import";
import { questionsService } from "@/services/questions.service";
import { useQuestionFilterStore } from "@/stores/question-filter.store";
import { Question } from "@/types/question";
import { SkippedReviewItem } from "@/types/question-import";

const OPTION_LABELS = ["A", "B", "C", "D", "E", "F"];

function isQuestionSelectableForReview(question: Question): boolean {
  return (
    question.status === "draft" || question.status === "revision_requested"
  );
}

function isQuestionUnpublished(question: Question): boolean {
  return question.status !== "published";
}

function getCorrectOptionSummary(question: Question): {
  label: string;
  content: string | null;
} | null {
  const opts = question.options || [];
  if (opts.length === 0) return null;
  const sorted = [...opts].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const idx = sorted.findIndex((o) => o.isCorrect);
  if (idx < 0) return null;
  const correct = sorted[idx];
  const label =
    correct.label?.trim() ||
    OPTION_LABELS[idx] ||
    String.fromCharCode(65 + idx);
  return {
    label,
    content: correct.content?.trim() || null,
  };
}

export function QuestionTable() {
  const store = useQuestionFilterStore();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuestions({
    search: store.search || undefined,
    partId: store.partId || undefined,
    difficulty: store.difficulty || undefined,
    status: store.status || undefined,
    sortBy: store.sortBy,
    sortOrder: store.sortOrder,
    page: store.page,
    limit: store.limit,
  });

  const deleteMutation = useDeleteQuestion();
  const submitReviewMutation = useSubmitQuestionsForReview();

  const [questionToDelete, setQuestionToDelete] = useState<Question | null>(
    null
  );
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [rawSelectedIds, setSelectedIds] = useState<string[]>([]);
  const [skippedItems, setSkippedItems] = useState<SkippedReviewItem[]>([]);

  const questions = useMemo(() => data?.data || [], [data?.data]);
  const total = data?.total || 0;
  const totalPages = data?.totalPages || 1;

  const [pageJumpInput, setPageJumpInput] = useState(String(store.page));
  const [prevPage, setPrevPage] = useState(store.page);
  if (store.page !== prevPage) {
    setPrevPage(store.page);
    setPageJumpInput(String(store.page));
  }

  const handlePageJumpCommit = (rawVal: string) => {
    const trimmed = rawVal.trim();
    const val = Number(trimmed);
    if (
      trimmed !== "" &&
      Number.isInteger(val) &&
      val >= 1 &&
      val <= totalPages
    ) {
      if (val !== store.page) {
        store.setPage(val);
      }
      setPageJumpInput(String(val));
    } else {
      setPageJumpInput(String(store.page));
    }
  };

  const eligibleQuestionIds = useMemo(
    () =>
      questions
        .filter((q) => isQuestionUnpublished(q))
        .map((q) => q.id),
    [questions]
  );

  // Automatically scope selectedIds to unpublished questions on current page/filter
  const selectedIds = useMemo(
    () => rawSelectedIds.filter((id) => eligibleQuestionIds.includes(id)),
    [rawSelectedIds, eligibleQuestionIds]
  );

  const selectedReviewIds = useMemo(() => {
    const selectedSet = new Set(selectedIds);
    return questions
      .filter((q) => selectedSet.has(q.id) && isQuestionSelectableForReview(q))
      .map((q) => q.id);
  }, [questions, selectedIds]);

  const allEligibleSelected =
    eligibleQuestionIds.length > 0 &&
    eligibleQuestionIds.every((id) => selectedIds.includes(id));

  const handleToggleSelectAll = () => {
    if (eligibleQuestionIds.length === 0) return;
    if (allEligibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(eligibleQuestionIds);
    }
  };

  const handleToggleRow = (question: Question) => {
    if (!isQuestionUnpublished(question)) return;
    setSelectedIds((prev) =>
      prev.includes(question.id)
        ? prev.filter((id) => id !== question.id)
        : [...prev, question.id]
    );
  };

  const handleBulkSubmitForReview = async () => {
    if (selectedReviewIds.length === 0) return;
    setSkippedItems([]);
    const res = await submitReviewMutation.mutateAsync({
      questionIds: selectedReviewIds,
    });
    setSelectedIds([]);
    if (res?.skipped && res.skipped.length > 0) {
      setSkippedItems(res.skipped);
    }
  };

  const handleBulkDeleteConfirm = async () => {
    if (selectedIds.length === 0 || isBulkDeleting) return;
    setIsBulkDeleting(true);
    let deletedCount = 0;
    let failedCount = 0;

    try {
      for (const id of selectedIds) {
        try {
          await questionsService.deleteQuestion(id);
          deletedCount++;
        } catch {
          failedCount++;
        }
      }

      await queryClient.invalidateQueries({ queryKey: ["questions"] });
      setSelectedIds([]);
      setIsBulkDeleteOpen(false);

      if (deletedCount > 0 && failedCount === 0) {
        toast.success(`Đã xóa thành công ${deletedCount} câu hỏi chưa xuất bản.`);
      } else if (deletedCount > 0 && failedCount > 0) {
        toast.warning(
          `Đã xóa ${deletedCount} câu hỏi; có ${failedCount} câu không thể xóa (không đủ quyền hoặc đang được sử dụng).`
        );
      } else {
        toast.error(
          "Không thể xóa các câu hỏi đã chọn. Vui lòng kiểm tra quyền sở hữu hoặc trạng thái câu hỏi."
        );
      }
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!questionToDelete) return;
    await deleteMutation.mutateAsync(questionToDelete.id);
    setQuestionToDelete(null);
  };

  const hasActiveFilters = Boolean(
    store.search || store.partId || store.difficulty || store.status
  );

  if (isLoading) {
    return (
      <div className="space-y-3 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800">
        <div className="flex justify-between items-center mb-4">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-6 w-32" />
        </div>
        {[...Array(6)].map((_, i) => (
          <div key={i} className="flex gap-4 items-center py-2">
            <Skeleton className="h-8 w-12 rounded-lg" />
            <Skeleton className="h-8 flex-1 rounded-lg" />
            <Skeleton className="h-8 w-20 rounded-lg" />
            <Skeleton className="h-8 w-24 rounded-lg" />
            <Skeleton className="h-8 w-16 rounded-lg" />
          </div>
        ))}
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <EmptyQuestionState
        hasFilters={hasActiveFilters}
        onResetFilters={() => store.resetFilters()}
      />
    );
  }

  return (
    <div className="space-y-3">
      {/* Skipped Items Warning Banner (PMR 004 #5 & UC14-A5 Group Atomicity) */}
      {skippedItems.length > 0 && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex items-start justify-between gap-3 text-amber-800 dark:text-amber-300"
        >
          <div className="flex items-start gap-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">
                Có {skippedItems.length} câu hỏi bị bỏ qua khi gửi duyệt:
              </p>
              <ul className="list-disc list-inside space-y-0.5">
                {skippedItems.map((item) => (
                  <li key={item.id}>
                    <span className="font-mono">{item.id.slice(0, 8)}</span>:{" "}
                    {item.reason}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSkippedItems([])}
            aria-label="Đóng cảnh báo"
            className="text-amber-600 hover:text-amber-800 p-1 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bulk Actions Bar: Submit for Review & Bulk Delete Unpublished */}
      {selectedIds.length > 0 && (
        <div className="px-5 py-3 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-medium text-indigo-900 dark:text-indigo-200">
            Đã chọn{" "}
            <strong className="font-bold">{selectedIds.length}</strong> câu hỏi
            chưa xuất bản (khi gửi duyệt sẽ tự động gom trọn bộ nhóm nếu thuộc
            QuestionGroup).
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isBulkDeleting || submitReviewMutation.isPending}
              onClick={() => setSelectedIds([])}
              className="h-8 text-xs text-slate-700 dark:text-slate-300 rounded-xl cursor-pointer"
            >
              Bỏ chọn
            </Button>
            {selectedReviewIds.length > 0 && (
              <Button
                type="button"
                size="sm"
                disabled={submitReviewMutation.isPending || isBulkDeleting}
                onClick={handleBulkSubmitForReview}
                className="h-8 bg-indigo-600 hover:bg-indigo-700 text-white text-xs rounded-xl cursor-pointer"
              >
                {submitReviewMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5 mr-1.5" />
                )}
                Gửi duyệt ({selectedReviewIds.length})
              </Button>
            )}
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isBulkDeleting || submitReviewMutation.isPending}
              onClick={() => setIsBulkDeleteOpen(true)}
              className="h-8 text-xs rounded-xl cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" />
              Xóa đã chọn ({selectedIds.length})
            </Button>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-slate-50/70 dark:bg-slate-800/50">
              <TableRow>
                <TableHead className="w-[44px] text-center">
                  <input
                    type="checkbox"
                    aria-label="Chọn tất cả câu hỏi hợp lệ trên trang"
                    checked={allEligibleSelected}
                    disabled={eligibleQuestionIds.length === 0}
                    onChange={handleToggleSelectAll}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  />
                </TableHead>
                <TableHead className="w-[80px] font-semibold text-slate-700 dark:text-slate-300">
                  Part
                </TableHead>
                <TableHead className="min-w-[280px] font-semibold text-slate-700 dark:text-slate-300">
                  Nội dung câu hỏi
                </TableHead>
                <TableHead className="w-[120px] font-semibold text-slate-700 dark:text-slate-300">
                  Độ khó
                </TableHead>
                <TableHead className="w-[140px] font-semibold text-slate-700 dark:text-slate-300">
                  Trạng thái
                </TableHead>
                <TableHead className="w-[150px] font-semibold text-slate-700 dark:text-slate-300">
                  Đáp án đúng
                </TableHead>
                <TableHead className="w-[110px] font-semibold text-slate-700 dark:text-slate-300">
                  Lựa chọn
                </TableHead>
                <TableHead className="w-[120px] font-semibold text-slate-700 dark:text-slate-300">
                  Ngày tạo
                </TableHead>
                <TableHead className="w-[80px] text-right font-semibold text-slate-700 dark:text-slate-300">
                  Thao tác
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {questions.map((question) => {
                const isLockedFromDelete =
                  question.status === "published" ||
                  question.status === "pending_review";
                const isSelectable = isQuestionUnpublished(question);
                const isSelected = selectedIds.includes(question.id);
                const correctAnswer = getCorrectOptionSummary(question);

                return (
                  <TableRow
                    key={question.id}
                    className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    {/* Bulk Selection Checkbox */}
                    <TableCell className="text-center">
                      <input
                        type="checkbox"
                        data-testid={`select-question-${question.id}`}
                        aria-label={`Chọn câu hỏi ${question.id}`}
                        checked={isSelected}
                        disabled={!isSelectable}
                        onChange={() => handleToggleRow(question)}
                        title={
                          isSelectable
                            ? "Chọn để gửi duyệt hoặc xóa hàng loạt"
                            : "Không thể chọn câu hỏi đã xuất bản (Published)"
                        }
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      />
                    </TableCell>

                    {/* Part */}
                    <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                      {question.part
                        ? `Part ${question.part.partNumber}`
                        : "—"}
                    </TableCell>

                    {/* Content */}
                    <TableCell>
                      <div className="max-w-[480px] space-y-1">
                        {question.questionCode && (
                          <div>
                            <CodeBadge
                              code={question.questionCode}
                              label="Mã câu hỏi"
                            />
                          </div>
                        )}
                        <Link
                          href={`/questions/${question.questionCode || question.id}`}
                          className="text-sm font-medium text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 line-clamp-2"
                        >
                          {question.content || (
                            <span className="italic text-slate-400">
                              (Câu hỏi Audio / Đoạn văn không có văn bản riêng)
                            </span>
                          )}
                        </Link>
                        {question.explanation && (
                          <p className="text-xs text-slate-400 line-clamp-1 mt-0.5">
                            Lời giải: {question.explanation}
                          </p>
                        )}
                      </div>
                    </TableCell>

                    {/* Difficulty */}
                    <TableCell>
                      <QuestionDifficultyBadge
                        difficulty={question.difficulty}
                      />
                    </TableCell>

                    {/* Status */}
                    <TableCell>
                      <QuestionStatusBadge status={question.status} />
                    </TableCell>

                    {/* Correct Answer Column */}
                    <TableCell>
                      {correctAnswer ? (
                        <div className="flex items-center gap-1.5 max-w-[160px]">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800 shrink-0">
                            <CheckCircle2 className="w-3 h-3" />
                            {correctAnswer.label}
                          </span>
                          {correctAnswer.content && (
                            <span
                              title={correctAnswer.content}
                              className="text-xs text-slate-700 dark:text-slate-300 truncate"
                            >
                              {correctAnswer.content}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs italic text-amber-700 dark:text-amber-400">
                          Chưa đặt
                        </span>
                      )}
                    </TableCell>

                    {/* Options Count */}
                    <TableCell>
                      <span className="inline-flex items-center text-xs font-medium text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-full">
                        <FileQuestion className="w-3 h-3 mr-1" />
                        {question.options?.length || 0} lựa chọn
                      </span>
                    </TableCell>

                    {/* Created At */}
                    <TableCell className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(question.createdAt).toLocaleDateString("vi-VN")}
                    </TableCell>

                    {/* Actions */}
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-lg"
                            aria-label="Tùy chọn thao tác"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuItem asChild>
                            <Link
                              href={`/questions/${question.questionCode || question.id}`}
                            >
                              <Eye className="w-4 h-4 mr-2" />
                              Xem chi tiết
                            </Link>
                          </DropdownMenuItem>

                          <DropdownMenuItem asChild>
                            <Link
                              href={`/questions/${question.questionCode || question.id}/edit`}
                            >
                              <Edit2 className="w-4 h-4 mr-2" />
                              Chỉnh sửa
                            </Link>
                          </DropdownMenuItem>

                          {/* Delete Action with Status Guard (PM Point 2) */}
                          <DropdownMenuItem
                            disabled={isLockedFromDelete}
                            onClick={() => {
                              if (!isLockedFromDelete) {
                                setQuestionToDelete(question);
                              }
                            }}
                            className={
                              isLockedFromDelete
                                ? "opacity-50 cursor-not-allowed text-slate-400"
                                : "text-rose-600 focus:text-rose-600 cursor-pointer"
                            }
                            title={
                              isLockedFromDelete
                                ? "Không thể xóa câu hỏi đã xuất bản hoặc đang chờ duyệt"
                                : undefined
                            }
                          >
                            <Trash2 className="w-4 h-4 mr-2" />
                            <span>Xóa câu hỏi</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        {/* Pagination Footer with 10 or 20 Page Size (#1006) */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <div>
              Hiển thị{" "}
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {questions.length}
              </span>{" "}
              trên tổng số{" "}
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {total}
              </span>{" "}
              câu hỏi (Trang {store.page} / {totalPages})
            </div>

            {/* Page Size Selector 10 or 20 (#1006) */}
            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5">
              <button
                type="button"
                onClick={() => store.setLimit(10)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors duration-200 ${
                  store.limit === 10
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                10 dòng
              </button>
              <button
                type="button"
                onClick={() => store.setLimit(20)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors duration-200 ${
                  store.limit === 20
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                20 dòng
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Rule #1006: Page number jump input */}
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 mr-1">
              <label htmlFor="questions-page-jump-input" className="whitespace-nowrap">
                Đi tới trang:
              </label>
              <input
                id="questions-page-jump-input"
                aria-label="Nhập số trang cần xem"
                type="number"
                min={1}
                max={totalPages}
                value={pageJumpInput}
                onChange={(e) => {
                  const raw = e.target.value;
                  setPageJumpInput(raw);
                  const val = Number(raw.trim());
                  if (
                    raw.trim() !== "" &&
                    Number.isInteger(val) &&
                    val >= 1 &&
                    val <= totalPages &&
                    val !== store.page
                  ) {
                    store.setPage(val);
                  }
                }}
                onBlur={(e) => handlePageJumpCommit(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handlePageJumpCommit((e.target as HTMLInputElement).value);
                  }
                }}
                className="w-14 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-center text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => store.setPage(Math.max(1, store.page - 1))}
              disabled={store.page <= 1}
              className="h-8 px-2.5 rounded-lg cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 mr-1" />
              Trước
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                store.setPage(Math.min(totalPages, store.page + 1))
              }
              disabled={store.page >= totalPages}
              className="h-8 px-2.5 rounded-lg cursor-pointer"
            >
              Sau
              <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          </div>
        </div>

        {/* Delete Confirmation Dialog */}
        <DeleteQuestionDialog
          question={questionToDelete}
          isOpen={Boolean(questionToDelete)}
          isDeleting={deleteMutation.isPending}
          onClose={() => setQuestionToDelete(null)}
          onConfirm={handleDeleteConfirm}
        />

        {/* Bulk Delete Unpublished Confirmation Dialog */}
        <Dialog
          open={isBulkDeleteOpen}
          onOpenChange={(open) => {
            if (!open && !isBulkDeleting) {
              setIsBulkDeleteOpen(false);
            }
          }}
        >
          <DialogContent className="sm:max-w-md rounded-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
                <AlertTriangle className="w-5 h-5" />
                Xác nhận xóa hàng loạt câu hỏi
              </DialogTitle>
              <DialogDescription className="text-sm text-slate-700 dark:text-slate-300 pt-1">
                Bạn sắp xóa vĩnh viễn{" "}
                <strong className="font-bold text-slate-900 dark:text-slate-100">
                  {selectedIds.length} câu hỏi chưa xuất bản
                </strong>{" "}
                đang được chọn. Hành động này không thể hoàn tác.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isBulkDeleting}
                onClick={() => setIsBulkDeleteOpen(false)}
                className="rounded-xl cursor-pointer"
              >
                Hủy
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={isBulkDeleting}
                onClick={handleBulkDeleteConfirm}
                className="rounded-xl cursor-pointer"
              >
                {isBulkDeleting ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                    Đang xóa...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4 mr-1.5" />
                    Xác nhận xóa ({selectedIds.length})
                  </>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
