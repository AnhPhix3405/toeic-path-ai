"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  FileQuestion,
  Layers,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { QuestionDifficultyBadge } from "@/features/questions/components/question-difficulty-badge";
import {
  ExamQuestionItem,
  ExamSectionItem,
  ExamStructure,
  ReorderItemInput,
} from "@/types/exam";
import { QuestionDifficulty } from "@/types/question";
import { buildContiguousReorderPayload } from "@/lib/validations/exam.schema";

type SectionDisplayBlock =
  | {
      kind: "single";
      key: string;
      item: ExamQuestionItem;
    }
  | {
      kind: "group";
      key: string;
      groupId: string;
      groupCode: string | null;
      groupTitle: string | null;
      items: ExamQuestionItem[];
      startOrderIndex: number;
      endOrderIndex: number;
    };

function LinkedCodeBadge({
  code,
  href,
  label,
  tone = "slate",
}: {
  code: string;
  href: string;
  label?: string;
  tone?: "slate" | "indigo";
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success(`Đã sao chép mã ${code}`);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Không thể sao chép vào bộ nhớ tạm.");
    }
  };

  const containerClasses =
    tone === "indigo"
      ? "border-indigo-200 dark:border-indigo-800 bg-indigo-50/90 dark:bg-indigo-950/70"
      : "border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80";

  const linkClasses =
    tone === "indigo"
      ? "text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/50"
      : "text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-indigo-50/80 dark:hover:bg-indigo-950/50";

  return (
    <span
      className={`inline-flex items-center rounded-md border overflow-hidden max-w-full ${containerClasses}`}
    >
      <Link
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        title={`Mở chi tiết ${code}`}
        className={`inline-flex items-center gap-1 px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors hover:underline ${linkClasses}`}
      >
        {label && (
          <span className="font-sans font-medium opacity-75">{label}</span>
        )}
        <span className="truncate">{code}</span>
        <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
      </Link>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={`Sao chép mã ${code}`}
        title={`Sao chép mã ${code}`}
        className="px-1.5 py-0.5 border-l border-inherit text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer shrink-0"
      >
        {copied ? (
          <Check className="w-3 h-3 text-emerald-600" />
        ) : (
          <Copy className="w-3 h-3" />
        )}
      </button>
    </span>
  );
}

export interface ExamStructureWorkspaceProps {
  structure: ExamStructure;
  isMutating?: boolean;
  onOpenQuestionPicker: (section: ExamSectionItem) => void;
  onOpenAutoGenerate: () => void;
  onReorderQuestions: (items: ReorderItemInput[]) => Promise<void> | void;
  onRemoveQuestion: (questionId: string) => Promise<void> | void;
  onBulkRemoveQuestions?: (questionIds: string[]) => Promise<void> | void;
}

export function ExamStructureWorkspace({
  structure,
  isMutating = false,
  onOpenQuestionPicker,
  onOpenAutoGenerate,
  onReorderQuestions,
  onRemoveQuestion,
  onBulkRemoveQuestions,
}: ExamStructureWorkspaceProps) {
  const isDraft = structure.status === "draft";
  const canBulkRemove = isDraft && Boolean(onBulkRemoveQuestions);
  const sections = useMemo(
    () =>
      [...(structure.sections || [])].sort(
        (a, b) => (a.partNumber ?? 0) - (b.partNumber ?? 0)
      ),
    [structure.sections]
  );

  const [activeSectionId, setActiveSectionId] = useState<string | null>(
    sections[0]?.id || null
  );
  const [selectedRepIds, setSelectedRepIds] = useState<string[]>([]);
  const [isBulkConfirmOpen, setIsBulkConfirmOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<10 | 20>(10);
  const [pageJumpInput, setPageJumpInput] = useState("1");

  const effectiveSection = useMemo(
    () =>
      sections.find((s) => s.id === activeSectionId) || sections[0] || null,
    [sections, activeSectionId]
  );

  const sortedAllQuestions = useMemo(
    () =>
      [...(structure.questions || [])].sort(
        (a, b) => a.orderIndex - b.orderIndex
      ),
    [structure.questions]
  );

  const sectionQuestions = useMemo(() => {
    if (!effectiveSection) return [];
    return sortedAllQuestions.filter(
      (q) => q.examSectionId === effectiveSection.id
    );
  }, [sortedAllQuestions, effectiveSection]);

  // Group contiguous questions sharing a questionGroupId into group cards (Part 3, 4, 6, 7)
  const displayBlocks = useMemo<SectionDisplayBlock[]>(() => {
    const blocks: SectionDisplayBlock[] = [];
    for (const item of sectionQuestions) {
      if (item.questionGroupId) {
        const prev = blocks[blocks.length - 1];
        if (prev && prev.kind === "group" && prev.groupId === item.questionGroupId) {
          prev.items.push(item);
          prev.endOrderIndex = item.orderIndex;
          if (!prev.groupCode && item.groupCode) {
            prev.groupCode = item.groupCode;
          }
          if (!prev.groupTitle && item.groupTitle) {
            prev.groupTitle = item.groupTitle;
          }
        } else {
          blocks.push({
            kind: "group",
            key: `group-${item.questionGroupId}-${item.orderIndex}`,
            groupId: item.questionGroupId,
            groupCode: item.groupCode ?? null,
            groupTitle: item.groupTitle ?? null,
            items: [item],
            startOrderIndex: item.orderIndex,
            endOrderIndex: item.orderIndex,
          });
        }
      } else {
        blocks.push({
          kind: "single",
          key: item.id,
          item,
        });
      }
    }
    return blocks;
  }, [sectionQuestions]);

  const groupBlockCount = useMemo(
    () => displayBlocks.filter((b) => b.kind === "group").length,
    [displayBlocks]
  );

  const totalBlocks = displayBlocks.length;
  const totalPages = Math.max(1, Math.ceil(totalBlocks / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const pageStartIdx = (safePage - 1) * pageSize;
  const paginatedBlocks = useMemo(
    () => displayBlocks.slice(pageStartIdx, pageStartIdx + pageSize),
    [displayBlocks, pageStartIdx, pageSize]
  );

  const goToPage = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    setCurrentPage(clamped);
    setPageJumpInput(String(clamped));
  };

  const commitPageJump = (rawValue: string) => {
    const parsed = Number(rawValue);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= totalPages) {
      goToPage(parsed);
    } else {
      setPageJumpInput(String(safePage));
    }
  };

  const getBlockRepId = (block: SectionDisplayBlock): string =>
    block.kind === "group" ? block.items[0].questionId : block.item.questionId;

  const selectedRepIdSet = useMemo(
    () => new Set(selectedRepIds),
    [selectedRepIds]
  );

  const activeSelectedBlocks = useMemo(
    () =>
      displayBlocks.filter((block) =>
        selectedRepIdSet.has(
          block.kind === "group"
            ? block.items[0].questionId
            : block.item.questionId
        )
      ),
    [displayBlocks, selectedRepIdSet]
  );

  const selectedQuestionCount = useMemo(
    () =>
      activeSelectedBlocks.reduce(
        (sum, block) => sum + (block.kind === "group" ? block.items.length : 1),
        0
      ),
    [activeSelectedBlocks]
  );

  const selectedGroupCount = useMemo(
    () => activeSelectedBlocks.filter((block) => block.kind === "group").length,
    [activeSelectedBlocks]
  );

  const allInSectionSelected =
    displayBlocks.length > 0 &&
    activeSelectedBlocks.length === displayBlocks.length;

  const handleToggleBlockSelection = (repId: string) => {
    setSelectedRepIds((prev) =>
      prev.includes(repId)
        ? prev.filter((id) => id !== repId)
        : [...prev, repId]
    );
  };

  const handleToggleSelectAllInSection = () => {
    if (allInSectionSelected) {
      setSelectedRepIds([]);
    } else {
      setSelectedRepIds(displayBlocks.map(getBlockRepId));
    }
  };

  const handleConfirmBulkRemove = async () => {
    if (!onBulkRemoveQuestions || activeSelectedBlocks.length === 0) return;
    const questionIds = activeSelectedBlocks.map(getBlockRepId);
    await onBulkRemoveQuestions(questionIds);
    setSelectedRepIds([]);
    setIsBulkConfirmOpen(false);
  };

  const handleMove = async (
    item: ExamQuestionItem,
    direction: "up" | "down"
  ) => {
    if (!isDraft || isMutating) return;
    const globalIdx = sortedAllQuestions.findIndex(
      (q) => q.questionId === item.questionId
    );
    if (globalIdx < 0) return;

    const reorderedItems = buildContiguousReorderPayload(
      sortedAllQuestions,
      globalIdx,
      direction
    );
    await onReorderQuestions(reorderedItems);
  };

  if (sections.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
        <Layers className="w-8 h-8 text-slate-400 mx-auto" />
        <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
          Đề thi chưa có cấu hình các phần thi (Sections)
        </p>
        <p className="text-xs text-slate-500">
          Vui lòng chọn các Part TOEIC và lưu cấu hình ở khung phía trên trước
          khi nạp câu hỏi vào đề thi.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
      {/* Top Toolbar & Section Tabs */}
      <div className="p-5 border-b border-slate-100 dark:border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Cấu trúc câu hỏi theo từng Phần thi (Part 1 – Part 7)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tổng số câu hỏi hiện có:{" "}
              <strong className="text-indigo-600 dark:text-indigo-400">
                {structure.totalQuestions}
              </strong>{" "}
              /{" "}
              <strong>
                {sections.reduce((s, sec) => s + sec.targetQuestionsCount, 0)}
              </strong>{" "}
              câu hỏi mục tiêu
            </p>
          </div>

          {isDraft && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isMutating}
              onClick={onOpenAutoGenerate}
              className="rounded-xl border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs cursor-pointer"
            >
              <Sparkles className="w-4 h-4 mr-1.5" />
              Sinh đề tự động (Auto-Generate)
            </Button>
          )}
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-2">
          {sections.map((sec) => {
            const actual = sec.actualQuestionsCount ?? 0;
            const target = sec.targetQuestionsCount;
            const isComplete = actual === target;
            const isActive = effectiveSection?.id === sec.id;

            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  setActiveSectionId(sec.id);
                  setSelectedRepIds([]);
                  setCurrentPage(1);
                  setPageJumpInput("1");
                }}
                className={`px-3.5 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                  isActive
                    ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                    : "bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300"
                }`}
              >
                <span className="text-xs font-bold">
                  Part {sec.partNumber ?? "—"}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                    isActive
                      ? "bg-white/20 text-white"
                      : isComplete
                      ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                      : "bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300"
                  }`}
                >
                  {actual}/{target}
                </span>
                {isComplete && (
                  <CheckCircle2
                    className={`w-3.5 h-3.5 ${
                      isActive ? "text-white" : "text-emerald-600"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Section Detail & Questions List */}
      {effectiveSection && (
        <div className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Part {effectiveSection.partNumber}: {effectiveSection.partName}
              </h3>
              <p className="text-xs text-slate-500">
                Đã nạp:{" "}
                <strong>{effectiveSection.actualQuestionsCount ?? 0}</strong> /{" "}
                <strong>{effectiveSection.targetQuestionsCount}</strong> câu hỏi
                {groupBlockCount > 0 ? ` • ${groupBlockCount} nhóm câu hỏi` : ""}
                {effectiveSection.targetDurationMinutes
                  ? ` • Thời lượng gợi ý luyện Part: ${effectiveSection.targetDurationMinutes} phút`
                  : ""}
              </p>
            </div>

            {isDraft && (
              <Button
                type="button"
                size="sm"
                disabled={isMutating}
                onClick={() => onOpenQuestionPicker(effectiveSection)}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs cursor-pointer"
              >
                <Plus className="w-4 h-4 mr-1.5" />
                Tuyển chọn câu hỏi từ Ngân hàng
              </Button>
            )}
          </div>

          {displayBlocks.length === 0 ? (
            <div className="p-10 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 space-y-2">
              <FileQuestion className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Chưa có câu hỏi nào trong Part {effectiveSection.partNumber}
              </p>
              <p className="text-[11px] text-slate-500">
                Nhấn nút &ldquo;Tuyển chọn câu hỏi từ Ngân hàng&rdquo; hoặc dùng
                công cụ &ldquo;Sinh đề tự động&rdquo; để nạp câu hỏi đã xuất bản.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Bulk Selection Toolbar (Draft only) */}
              {canBulkRemove && (
                <div
                  data-testid="exam-bulk-remove-toolbar"
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-3"
                >
                  <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={allInSectionSelected}
                      disabled={isMutating}
                      onChange={handleToggleSelectAllInSection}
                      aria-label={`Chọn tất cả Part ${effectiveSection.partNumber}`}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                    <span>
                      Chọn tất cả Part {effectiveSection.partNumber} (
                      {groupBlockCount > 0
                        ? `${displayBlocks.length} nhóm • ${sectionQuestions.length} câu`
                        : `${displayBlocks.length} câu`}
                      )
                    </span>
                  </label>

                  {activeSelectedBlocks.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 px-2.5 py-1 rounded-lg">
                        Đã chọn{" "}
                        {selectedGroupCount > 0
                          ? `${selectedGroupCount} nhóm (${selectedQuestionCount} câu)`
                          : `${selectedQuestionCount} câu`}
                      </span>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isMutating}
                        onClick={() => setSelectedRepIds([])}
                        className="h-8 px-2.5 rounded-lg text-xs cursor-pointer"
                      >
                        Bỏ chọn
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        disabled={isMutating}
                        onClick={() => setIsBulkConfirmOpen(true)}
                        className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                        Gỡ đã chọn ({selectedQuestionCount} câu)
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {paginatedBlocks.map((block, localIdx) => {
                const blockIdx = pageStartIdx + localIdx;
                if (block.kind === "group") {
                  const firstItem = block.items[0];
                  const isBlockSelected = selectedRepIdSet.has(
                    firstItem.questionId
                  );
                  const groupCodeDisplay =
                    block.groupCode || block.groupId.slice(0, 8);
                  const groupHref = `/question-groups/${
                    block.groupCode || block.groupId
                  }`;
                  const orderRangeLabel =
                    block.startOrderIndex === block.endOrderIndex
                      ? `#${block.startOrderIndex}`
                      : `#${block.startOrderIndex}–#${block.endOrderIndex}`;

                  return (
                    <div
                      key={block.key}
                      data-testid={`exam-group-block-${block.groupId}`}
                      className={`rounded-xl border bg-white dark:bg-slate-900 overflow-hidden shadow-2xs transition-colors ${
                        isBlockSelected
                          ? "border-rose-400 dark:border-rose-700 ring-2 ring-rose-200/70 dark:ring-rose-900/40"
                          : "border-indigo-200/80 dark:border-indigo-900/60"
                      }`}
                    >
                      {/* Group Header */}
                      <div className="px-4 py-3 bg-indigo-50/60 dark:bg-indigo-950/30 border-b border-indigo-100 dark:border-indigo-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          {canBulkRemove && (
                            <input
                              type="checkbox"
                              checked={isBlockSelected}
                              disabled={isMutating}
                              onChange={() =>
                                handleToggleBlockSelection(firstItem.questionId)
                              }
                              aria-label={`Chọn nhóm ${groupCodeDisplay}`}
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                            />
                          )}
                          <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-mono text-xs font-bold shrink-0">
                            {orderRangeLabel}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                            <Layers className="w-3.5 h-3.5 shrink-0" />
                            Nhóm
                          </span>
                          <LinkedCodeBadge
                            code={groupCodeDisplay}
                            href={groupHref}
                            tone="indigo"
                          />
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            {block.items.length} câu
                          </span>
                          {block.groupTitle && (
                            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                              {block.groupTitle}
                            </span>
                          )}
                        </div>

                        {isDraft && (
                          <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              disabled={isMutating || blockIdx === 0}
                              aria-label={`Di chuyển nhóm ${groupCodeDisplay} lên`}
                              onClick={() => handleMove(firstItem, "up")}
                              className="h-8 w-8 rounded-lg cursor-pointer bg-white dark:bg-slate-900"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </Button>

                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              disabled={
                                isMutating ||
                                blockIdx === displayBlocks.length - 1
                              }
                              aria-label={`Di chuyển nhóm ${groupCodeDisplay} xuống`}
                              onClick={() => handleMove(firstItem, "down")}
                              className="h-8 w-8 rounded-lg cursor-pointer bg-white dark:bg-slate-900"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </Button>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isMutating}
                              onClick={() =>
                                onRemoveQuestion(firstItem.questionId)
                              }
                              className="h-8 px-2.5 rounded-lg bg-white dark:bg-slate-900 text-rose-600 hover:text-rose-700 border-rose-200 dark:border-rose-900 text-xs cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 mr-1" />
                              Gỡ nhóm
                            </Button>
                          </div>
                        )}
                      </div>

                      {/* Child Questions inside Group */}
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {block.items.map((item, childIdx) => {
                          const qCodeDisplay =
                            item.questionCode || item.questionId.slice(0, 8);
                          const qHref = `/questions/${
                            item.questionCode || item.questionId
                          }`;

                          return (
                            <div
                              key={item.id}
                              className="px-4 py-2.5 flex items-start gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                            >
                              <span className="w-7 h-7 rounded-md bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 font-mono text-[11px] font-bold flex items-center justify-center shrink-0 border border-slate-200 dark:border-slate-700">
                                #{item.orderIndex}
                              </span>

                              <div className="space-y-1 min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                    Câu {item.groupOrder ?? childIdx + 1}
                                  </span>
                                  <LinkedCodeBadge
                                    code={qCodeDisplay}
                                    href={qHref}
                                  />
                                  {item.difficulty && (
                                    <QuestionDifficultyBadge
                                      difficulty={
                                        item.difficulty as QuestionDifficulty
                                      }
                                    />
                                  )}
                                </div>

                                <p className="text-xs font-medium text-slate-800 dark:text-slate-200 line-clamp-2">
                                  {item.content ||
                                    "(Câu hỏi Audio / Đoạn văn nhóm không có văn bản riêng)"}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                }

                // Single Question Card (Part 1, 2, 5)
                const item = block.item;
                const isBlockSelected = selectedRepIdSet.has(item.questionId);
                const qCodeDisplay =
                  item.questionCode || item.questionId.slice(0, 8);
                const qHref = `/questions/${
                  item.questionCode || item.questionId
                }`;

                return (
                  <div
                    key={block.key}
                    data-testid={`exam-single-question-${item.questionId}`}
                    className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                      isBlockSelected
                        ? "border-rose-400 dark:border-rose-700 bg-rose-50/40 dark:bg-rose-950/20 ring-2 ring-rose-200/70 dark:ring-rose-900/40"
                        : "border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/20"
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {canBulkRemove && (
                        <input
                          type="checkbox"
                          checked={isBlockSelected}
                          disabled={isMutating}
                          onChange={() =>
                            handleToggleBlockSelection(item.questionId)
                          }
                          aria-label={`Chọn câu hỏi ${qCodeDisplay}`}
                          className="mt-2 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                        />
                      )}
                      <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                        #{item.orderIndex}
                      </span>

                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <LinkedCodeBadge code={qCodeDisplay} href={qHref} />
                          {item.difficulty && (
                            <QuestionDifficultyBadge
                              difficulty={item.difficulty as QuestionDifficulty}
                            />
                          )}
                        </div>

                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-2">
                          {item.content ||
                            "(Câu hỏi Audio / Đoạn văn nhóm không có văn bản riêng)"}
                        </p>
                      </div>
                    </div>

                    {isDraft && (
                      <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          disabled={isMutating || blockIdx === 0}
                          aria-label={`Di chuyển câu hỏi #${item.orderIndex} lên`}
                          onClick={() => handleMove(item, "up")}
                          className="h-8 w-8 rounded-lg cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          disabled={
                            isMutating || blockIdx === displayBlocks.length - 1
                          }
                          aria-label={`Di chuyển câu hỏi #${item.orderIndex} xuống`}
                          onClick={() => handleMove(item, "down")}
                          className="h-8 w-8 rounded-lg cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isMutating}
                          onClick={() => onRemoveQuestion(item.questionId)}
                          className="h-8 px-2.5 rounded-lg text-rose-600 hover:text-rose-700 border-rose-200 dark:border-rose-900 text-xs cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 mr-1" />
                          Gỡ câu
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Pagination Footer (#1006: 10 / 20 per page + page jump) */}
              <div
                data-testid="exam-builder-pagination"
                className="pt-3 mt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <span>
                    Hiển thị{" "}
                    <strong className="text-slate-900 dark:text-slate-100">
                      {pageStartIdx + 1}–
                      {Math.min(pageStartIdx + pageSize, totalBlocks)}
                    </strong>{" "}
                    /{" "}
                    <strong className="text-slate-900 dark:text-slate-100">
                      {totalBlocks}
                    </strong>{" "}
                    {groupBlockCount > 0 ? "nhóm" : "câu"}
                  </span>

                  <select
                    aria-label="Số mục mỗi trang trong Exam Builder"
                    value={pageSize}
                    onChange={(e) => {
                      const nextSize = Number(e.target.value) === 20 ? 20 : 10;
                      setPageSize(nextSize);
                      setCurrentPage(1);
                      setPageJumpInput("1");
                    }}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <option value={10}>10 dòng / trang</option>
                    <option value={20}>20 dòng / trang</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safePage <= 1}
                    onClick={() => goToPage(safePage - 1)}
                    className="h-8 px-2.5 rounded-lg text-xs cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 mr-0.5" />
                    Trước
                  </Button>

                  <span className="font-semibold text-slate-700 dark:text-slate-200 px-1">
                    Trang {safePage} / {totalPages}
                  </span>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safePage >= totalPages}
                    onClick={() => goToPage(safePage + 1)}
                    className="h-8 px-2.5 rounded-lg text-xs cursor-pointer"
                  >
                    Sau
                    <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                  </Button>

                  <div className="flex items-center gap-1.5 pl-1">
                    <label
                      htmlFor="builder-page-jump"
                      className="text-xs text-slate-600 dark:text-slate-300 shrink-0"
                    >
                      Đi tới trang:
                    </label>
                    <input
                      id="builder-page-jump"
                      type="number"
                      min={1}
                      max={totalPages}
                      value={pageJumpInput}
                      aria-label="Đi tới trang trong Exam Builder"
                      onChange={(e) => setPageJumpInput(e.target.value)}
                      onBlur={(e) => commitPageJump(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          commitPageJump(pageJumpInput);
                        }
                      }}
                      className="w-14 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-center text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bulk Remove Confirmation Dialog */}
      <Dialog
        open={isBulkConfirmOpen}
        onOpenChange={(open) => {
          if (!isMutating) setIsBulkConfirmOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <DialogTitle className="text-base font-bold">
                Xác nhận gỡ hàng loạt câu hỏi
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-slate-600 dark:text-slate-400 pt-1">
              Bạn có chắc chắn muốn gỡ{" "}
              <strong className="text-slate-900 dark:text-slate-100">
                {selectedGroupCount > 0
                  ? `${selectedGroupCount} nhóm (${selectedQuestionCount} câu hỏi)`
                  : `${selectedQuestionCount} câu hỏi`}
              </strong>{" "}
              khỏi{" "}
              <strong className="text-slate-900 dark:text-slate-100">
                Part {effectiveSection?.partNumber}
              </strong>
              ? Thứ tự câu hỏi còn lại trong đề sẽ tự động được dồn lại liên tục
              từ #1. Các câu hỏi vẫn được giữ nguyên trong Ngân hàng câu hỏi.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="flex flex-wrap items-center justify-end gap-2 pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isMutating}
              onClick={() => setIsBulkConfirmOpen(false)}
              className="rounded-xl text-xs cursor-pointer"
            >
              Hủy bỏ
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={isMutating}
              onClick={handleConfirmBulkRemove}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs cursor-pointer"
            >
              {isMutating ? (
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5 mr-1.5" />
              )}
              Xác nhận gỡ ({selectedQuestionCount} câu)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
