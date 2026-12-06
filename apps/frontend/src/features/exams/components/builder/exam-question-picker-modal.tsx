"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FileQuestion,
  Filter,
  Layers,
  Loader2,
  Plus,
  Search,
  Square,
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { QuestionDifficultyBadge } from "@/features/questions/components/question-difficulty-badge";
import { AddExamQuestionsDto, ExamSectionItem } from "@/types/exam";
import { Question, QuestionGroup } from "@/types/question";

export type PickerSortMode = "code_asc" | "code_desc" | "newest";

export interface ExamQuestionPickerModalProps {
  isOpen: boolean;
  version: number;
  section: ExamSectionItem | null;
  existingQuestionIds: string[];
  availableSingleQuestions: Question[];
  availableQuestionGroups: QuestionGroup[];
  isLoadingBank?: boolean;
  isSubmitting?: boolean;
  serverPage?: number;
  serverTotalPages?: number;
  serverTotalItems?: number;
  serverSortMode?: PickerSortMode;
  onServerPageChange?: (page: number) => void;
  onServerSearchChange?: (search: string) => void;
  onServerCodesChange?: (codes: string[]) => void;
  onServerSortModeChange?: (mode: PickerSortMode) => void;
  onClose: () => void;
  onConfirmAdd: (dto: AddExamQuestionsDto) => Promise<void> | void;
}

const GROUP_PART_NUMBERS = [3, 4, 6, 7];

function parseBulkIdentifiers(raw: string): string[] {
  const tokens = raw
    .split(/[\s,;|\[\]"']+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
  return Array.from(new Set(tokens));
}

export function ExamQuestionPickerModal({
  isOpen,
  version,
  section,
  existingQuestionIds,
  availableSingleQuestions,
  availableQuestionGroups,
  isLoadingBank = false,
  isSubmitting = false,
  serverPage = 1,
  serverTotalPages = 1,
  serverTotalItems,
  serverSortMode,
  onServerPageChange,
  onServerSearchChange,
  onServerCodesChange,
  onServerSortModeChange,
  onClose,
  onConfirmAdd,
}: ExamQuestionPickerModalProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [bulkCodesInput, setBulkCodesInput] = useState("");
  const [activeCodesFilter, setActiveCodesFilter] = useState<string[]>([]);
  const [localSortMode, setLocalSortMode] = useState<PickerSortMode>("code_asc");
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);

  const effectiveSortMode: PickerSortMode = serverSortMode ?? localSortMode;

  const handleSortModeChange = (nextMode: PickerSortMode) => {
    setLocalSortMode(nextMode);
    if (onServerSortModeChange) {
      onServerSortModeChange(nextMode);
    }
  };

  const partNumber = section?.partNumber ?? 5;
  const isGroupPart = GROUP_PART_NUMBERS.includes(partNumber);
  const isServerDriven = Boolean(onServerSearchChange);

  const onServerSearchChangeRef = useRef(onServerSearchChange);
  const lastSentSearchRef = useRef("");

  useEffect(() => {
    onServerSearchChangeRef.current = onServerSearchChange;
  }, [onServerSearchChange]);

  // Debounce server-side search query (only fire when trimmed search actually changes)
  useEffect(() => {
    const cb = onServerSearchChangeRef.current;
    if (!cb) return;
    const trimmed = searchQuery.trim();
    if (trimmed === lastSentSearchRef.current) return;
    const timer = setTimeout(() => {
      lastSentSearchRef.current = trimmed;
      onServerSearchChangeRef.current?.(trimmed);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const existingSet = useMemo(
    () => new Set(existingQuestionIds),
    [existingQuestionIds]
  );

  const sectionPartId = section?.partId;
  const sectionPartNumber = section?.partNumber;

  // Filter eligible single questions (published, not in group)
  const filteredSingleQuestions = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    const activeCodesSet = new Set(
      activeCodesFilter.map((c) => c.toLowerCase())
    );
    const filtered = availableSingleQuestions.filter((q) => {
      if (q.status !== "published") return false;
      if (q.questionGroupId) return false;
      if (sectionPartId && q.part?.id && q.part.id !== sectionPartId) {
        return false;
      }
      if (!isServerDriven && activeCodesSet.size > 0) {
        const matchCode =
          (q.questionCode && activeCodesSet.has(q.questionCode.toLowerCase())) ||
          activeCodesSet.has(q.id.toLowerCase());
        if (!matchCode) return false;
      }
      if (!isServerDriven && keyword) {
        const contentMatch = (q.content || "").toLowerCase().includes(keyword);
        const codeMatch = (q.questionCode || "").toLowerCase().includes(keyword);
        const idMatch = q.id.toLowerCase().includes(keyword);
        return contentMatch || codeMatch || idMatch;
      }
      return true;
    });

    if (onServerSortModeChange) {
      return filtered;
    }

    return [...filtered].sort((a, b) => {
      if (effectiveSortMode === "newest") {
        return (b.createdAt || "").localeCompare(a.createdAt || "");
      }
      const codeA = a.questionCode || a.id;
      const codeB = b.questionCode || b.id;
      const cmp = codeA.localeCompare(codeB, undefined, {
        numeric: true,
        sensitivity: "base",
      });
      return effectiveSortMode === "code_desc" ? -cmp : cmp;
    });
  }, [
    availableSingleQuestions,
    searchQuery,
    sectionPartId,
    isServerDriven,
    activeCodesFilter,
    onServerSortModeChange,
    effectiveSortMode,
  ]);

  // Filter eligible question groups (100% child questions published and match part)
  const filteredQuestionGroups = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    const activeCodesSet = new Set(
      activeCodesFilter.map((c) => c.toLowerCase())
    );
    const filtered = availableQuestionGroups.filter((grp) => {
      const qs = grp.questions || [];
      if (qs.length === 0) return false;
      const allPublishedAndMatchPart = qs.every((q) => {
        if (q.status !== "published") return false;
        if (sectionPartId && q.part?.id && q.part.id !== sectionPartId) {
          return false;
        }
        if (
          sectionPartNumber &&
          q.part?.partNumber &&
          q.part.partNumber !== sectionPartNumber
        ) {
          return false;
        }
        return true;
      });
      if (!allPublishedAndMatchPart) return false;
      if (!isServerDriven && activeCodesSet.size > 0) {
        const matchCode =
          (grp.groupCode && activeCodesSet.has(grp.groupCode.toLowerCase())) ||
          (grp.title && activeCodesSet.has(grp.title.toLowerCase())) ||
          activeCodesSet.has(grp.id.toLowerCase());
        if (!matchCode) return false;
      }
      if (!isServerDriven && keyword) {
        const titleMatch = (grp.title || "").toLowerCase().includes(keyword);
        const contextMatch = (grp.context || "").toLowerCase().includes(keyword);
        const codeMatch = (grp.groupCode || "").toLowerCase().includes(keyword);
        return titleMatch || contextMatch || codeMatch;
      }
      return true;
    });

    if (onServerSortModeChange) {
      return filtered;
    }

    return [...filtered].sort((a, b) => {
      if (effectiveSortMode === "newest") {
        return (b.createdAt || "").localeCompare(a.createdAt || "");
      }
      const codeA = a.groupCode || a.title || a.id;
      const codeB = b.groupCode || b.title || b.id;
      const cmp = codeA.localeCompare(codeB, undefined, {
        numeric: true,
        sensitivity: "base",
      });
      return effectiveSortMode === "code_desc" ? -cmp : cmp;
    });
  }, [
    availableQuestionGroups,
    searchQuery,
    sectionPartId,
    sectionPartNumber,
    activeCodesFilter,
    isServerDriven,
    onServerSortModeChange,
    effectiveSortMode,
  ]);

  if (!section) return null;

  const selectableSingleIdsOnPage = filteredSingleQuestions
    .filter((q) => !existingSet.has(q.id))
    .map((q) => q.id);

  const selectableGroupIdsOnPage = filteredQuestionGroups
    .filter((grp) => !(grp.questions || []).some((q) => existingSet.has(q.id)))
    .map((grp) => grp.id);

  const allSelectableOnPageSelected = isGroupPart
    ? selectableGroupIdsOnPage.length > 0 &&
      selectableGroupIdsOnPage.every((id) => selectedGroupIds.includes(id))
    : selectableSingleIdsOnPage.length > 0 &&
      selectableSingleIdsOnPage.every((id) => selectedQuestionIds.includes(id));

  const handleToggleSelectAllOnPage = () => {
    if (isGroupPart) {
      if (allSelectableOnPageSelected) {
        setSelectedGroupIds((prev) =>
          prev.filter((id) => !selectableGroupIdsOnPage.includes(id))
        );
      } else {
        setSelectedGroupIds((prev) =>
          Array.from(new Set([...prev, ...selectableGroupIdsOnPage]))
        );
      }
    } else {
      if (allSelectableOnPageSelected) {
        setSelectedQuestionIds((prev) =>
          prev.filter((id) => !selectableSingleIdsOnPage.includes(id))
        );
      } else {
        setSelectedQuestionIds((prev) =>
          Array.from(new Set([...prev, ...selectableSingleIdsOnPage]))
        );
      }
    }
  };

  const handleApplyBulkCodesFilter = () => {
    const parsed = parseBulkIdentifiers(bulkCodesInput);
    setActiveCodesFilter(parsed);
    if (onServerCodesChange) {
      onServerCodesChange(parsed);
    }
  };

  const handleClearBulkCodesFilter = () => {
    setBulkCodesInput("");
    setActiveCodesFilter([]);
    if (onServerCodesChange) {
      onServerCodesChange([]);
    }
  };

  const handleToggleSingle = (questionId: string) => {
    if (existingSet.has(questionId)) return;
    setSelectedQuestionIds((prev) =>
      prev.includes(questionId)
        ? prev.filter((id) => id !== questionId)
        : [...prev, questionId]
    );
  };

  const handleToggleGroup = (groupId: string) => {
    setSelectedGroupIds((prev) =>
      prev.includes(groupId)
        ? prev.filter((id) => id !== groupId)
        : [...prev, groupId]
    );
  };

  const handleConfirm = async () => {
    if (isGroupPart) {
      if (selectedGroupIds.length === 0) return;
      await onConfirmAdd({
        version,
        sectionId: section.id,
        questionGroupIds: selectedGroupIds,
      });
      setSelectedGroupIds([]);
    } else {
      if (selectedQuestionIds.length === 0) return;
      await onConfirmAdd({
        version,
        sectionId: section.id,
        questionIds: selectedQuestionIds,
      });
      setSelectedQuestionIds([]);
    }
  };

  const selectedCount = isGroupPart
    ? selectedGroupIds.length
    : selectedQuestionIds.length;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl rounded-2xl max-h-[88vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            {isGroupPart ? (
              <Layers className="w-5 h-5 text-indigo-600" />
            ) : (
              <FileQuestion className="w-5 h-5 text-indigo-600" />
            )}
            Tuyển chọn{" "}
            {isGroupPart ? "Nhóm câu hỏi nguyên khối" : "Câu hỏi đơn lẻ"} — Part{" "}
            {section.partNumber}: {section.partName}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            {isGroupPart
              ? "Hiển thị các nhóm câu hỏi có đầy đủ câu hỏi con đã xuất bản thuộc phần thi này."
              : "Hiển thị các câu hỏi đơn đã xuất bản. Hỗ trợ phân trang, tìm theo mã câu hỏi và lọc hàng loạt theo danh sách mã/ID."}
          </DialogDescription>
        </DialogHeader>

        {/* Search Bar & Select All Toolbar */}
        <div className="space-y-2 my-1">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isGroupPart
                    ? "Tìm theo mã nhóm, tiêu đề hoặc nội dung đoạn văn..."
                    : "Tìm theo mã câu hỏi (VD: Q-00012) hoặc nội dung..."
                }
                className="pl-10 h-9 rounded-xl text-xs"
              />
            </div>

            <div className="relative flex items-center shrink-0">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <select
                aria-label="Sắp xếp câu hỏi"
                value={effectiveSortMode}
                disabled={isLoadingBank}
                onChange={(e) =>
                  handleSortModeChange(e.target.value as PickerSortMode)
                }
                className="h-9 pl-8 pr-7 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="code_asc">Mã tăng dần (A → Z)</option>
                <option value="code_desc">Mã giảm dần (Z → A)</option>
                <option value="newest">Mới tạo nhất</option>
              </select>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={
                isLoadingBank ||
                (isGroupPart
                  ? selectableGroupIdsOnPage.length === 0
                  : selectableSingleIdsOnPage.length === 0)
              }
              onClick={handleToggleSelectAllOnPage}
              className="h-9 rounded-xl text-xs shrink-0 cursor-pointer"
            >
              {allSelectableOnPageSelected ? (
                <>
                  <Square className="w-3.5 h-3.5 mr-1.5" />
                  Bỏ chọn tất cả
                </>
              ) : (
                <>
                  <CheckSquare className="w-3.5 h-3.5 mr-1.5 text-indigo-600" />
                  Chọn tất cả (
                  {isGroupPart
                    ? selectableGroupIdsOnPage.length
                    : selectableSingleIdsOnPage.length}
                  )
                </>
              )}
            </Button>
          </div>

          {/* Bulk Array ID / Code Filter */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-indigo-600" />
                Lọc nhanh theo mảng mã câu hỏi / ID
                {activeCodesFilter.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[10px]">
                    Đang lọc {activeCodesFilter.length} mã
                  </span>
                )}
              </span>
              {activeCodesFilter.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearBulkCodesFilter}
                  className="text-[11px] text-rose-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  Xóa lọc mảng
                </button>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <Textarea
                value={bulkCodesInput}
                onChange={(e) => setBulkCodesInput(e.target.value)}
                rows={1}
                placeholder='Nhập danh sách mã hoặc ID (VD: Q-00007, Q-00008, Q-00009 hoặc mảng ["id1", "id2"])'
                className="min-h-[36px] text-xs rounded-lg resize-none bg-white dark:bg-slate-950 flex-1 py-2"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!bulkCodesInput.trim() || isLoadingBank}
                onClick={handleApplyBulkCodesFilter}
                className="h-9 rounded-lg text-xs shrink-0 cursor-pointer"
              >
                Lọc theo danh sách
              </Button>
            </div>
          </div>
        </div>

        {/* List Area */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[220px] max-h-[380px]">
          {isLoadingBank ? (
            <div className="py-12 text-center text-xs text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-600 mx-auto mb-2" />
              Đang tải dữ liệu Ngân hàng câu hỏi đã xuất bản...
            </div>
          ) : isGroupPart ? (
            filteredQuestionGroups.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                Không có nhóm câu hỏi nào thuộc Part {section.partNumber} phù
                hợp với điều kiện lọc.
              </div>
            ) : (
              filteredQuestionGroups.map((grp) => {
                const isAlreadyInExam = (grp.questions || []).some((q) =>
                  existingSet.has(q.id)
                );
                const isSelected = selectedGroupIds.includes(grp.id);

                return (
                  <label
                    key={grp.id}
                    className={`flex items-start gap-3 p-3.5 rounded-xl border transition-colors cursor-pointer ${
                      isAlreadyInExam
                        ? "opacity-50 bg-slate-50 dark:bg-slate-800/40 cursor-not-allowed"
                        : isSelected
                        ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40"
                        : "border-slate-200 dark:border-slate-800 hover:bg-slate-50/60"
                    }`}
                  >
                    <input
                      type="checkbox"
                      data-testid={`pick-question-group-${grp.id}`}
                      aria-label={`Chọn nhóm câu hỏi ${grp.title || grp.id}`}
                      disabled={isAlreadyInExam}
                      checked={isSelected}
                      onChange={() => handleToggleGroup(grp.id)}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600"
                    />
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200 shrink-0">
                            {grp.groupCode || grp.id.slice(0, 8)}
                          </span>
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {grp.title || `Nhóm câu hỏi #${grp.id.slice(0, 8)}`}
                          </span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold shrink-0">
                          {grp.questions?.length || 0} câu hỏi con
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                        {grp.context}
                      </p>
                      {isAlreadyInExam && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600">
                          <CheckCircle2 className="w-3 h-3" />
                          Đã có trong đề thi
                        </span>
                      )}
                    </div>
                  </label>
                );
              })
            )
          ) : filteredSingleQuestions.length === 0 ? (
            <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              Không có câu hỏi đơn nào thuộc Part {section.partNumber} phù hợp
              với điều kiện lọc.
            </div>
          ) : (
            filteredSingleQuestions.map((q) => {
              const isAlreadyInExam = existingSet.has(q.id);
              const isSelected = selectedQuestionIds.includes(q.id);

              return (
                <label
                  key={q.id}
                  className={`flex items-start gap-3 p-3 rounded-xl border transition-colors cursor-pointer ${
                    isAlreadyInExam
                      ? "opacity-50 bg-slate-50 dark:bg-slate-800/40 cursor-not-allowed"
                      : isSelected
                      ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40"
                      : "border-slate-200 dark:border-slate-800 hover:bg-slate-50/60"
                  }`}
                >
                  <input
                    type="checkbox"
                    data-testid={`pick-single-question-${q.id}`}
                    aria-label={`Chọn câu hỏi ${q.questionCode || q.id}`}
                    disabled={isAlreadyInExam}
                    checked={isSelected}
                    onChange={() => handleToggleSingle(q.id)}
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-300 shrink-0"
                          title={`ID: ${q.id}`}
                        >
                          {q.questionCode || q.id.slice(0, 8)}
                        </span>
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-2">
                          {q.content ||
                            "(Câu hỏi Audio Part 1/2 không có văn bản hiển thị)"}
                        </p>
                      </div>
                      <QuestionDifficultyBadge difficulty={q.difficulty} />
                    </div>
                    {isAlreadyInExam && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600">
                        <CheckCircle2 className="w-3 h-3" />
                        Đã có trong đề thi
                      </span>
                    )}
                  </div>
                </label>
              );
            })
          )}
        </div>

        {/* Server-side Pagination Bar (Single Questions) */}
        {!isGroupPart && onServerPageChange && serverTotalPages > 1 && (
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
            <span>
              Trang <strong>{serverPage}</strong> / {serverTotalPages}
              {typeof serverTotalItems === "number"
                ? ` (${serverTotalItems} câu hỏi)`
                : ""}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={serverPage <= 1 || isLoadingBank}
                onClick={() => onServerPageChange(serverPage - 1)}
                className="h-7 px-2 rounded-lg text-xs cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5 mr-0.5" />
                Trước
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={serverPage >= serverTotalPages || isLoadingBank}
                onClick={() => onServerPageChange(serverPage + 1)}
                className="h-7 px-2 rounded-lg text-xs cursor-pointer"
              >
                Sau
                <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
              </Button>
            </div>
          </div>
        )}

        <DialogFooter className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <span className="text-xs text-slate-500">
            Đã chọn:{" "}
            <strong className="text-indigo-600 dark:text-indigo-400">
              {selectedCount}
            </strong>{" "}
            {isGroupPart ? "nhóm câu hỏi" : "câu hỏi đơn"}
          </span>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              className="rounded-xl text-xs cursor-pointer"
            >
              Hủy bỏ
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={selectedCount === 0 || isSubmitting}
              onClick={handleConfirm}
              className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs cursor-pointer"
            >
              {isSubmitting ? (
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5 mr-1.5" />
              )}
              Thêm vào đề thi ({selectedCount})
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
