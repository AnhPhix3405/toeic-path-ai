"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Eye,
  Layers,
  Loader2,
  ShieldAlert,
  User as UserIcon,
  X,
} from "lucide-react";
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
import { useBatchApproveQuestionGroups } from "@/hooks/use-question-reviews";
import { ReviewGroupQueueItem } from "@/types/question-review";

export interface ReviewGroupQueueTableProps {
  groups: ReviewGroupQueueItem[];
  total: number;
  page: number;
  limit: 10 | 20;
  isLoading?: boolean;
  currentUserId?: string;
  currentUserRole?: "student" | "teacher" | "admin";
  selectedGroupId?: string | null;
  onSelectGroup: (group: ReviewGroupQueueItem) => void;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: 10 | 20) => void;
}

function formatDateVN(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function ReviewGroupQueueTable({
  groups,
  total,
  page,
  limit,
  isLoading = false,
  currentUserId,
  currentUserRole = "teacher",
  selectedGroupId = null,
  onSelectGroup,
  onPageChange,
  onLimitChange,
}: ReviewGroupQueueTableProps) {
  const batchApproveMutation = useBatchApproveQuestionGroups();
  const [rawSelectedIds, setSelectedIds] = useState<string[]>([]);
  const [adminBypass, setAdminBypass] = useState(false);
  const [skippedItems, setSkippedItems] = useState<
    Array<{ groupId: string; reason: string }>
  >([]);

  const isAdmin = currentUserRole === "admin";
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const [pageJumpInput, setPageJumpInput] = useState(String(page));
  const [prevPage, setPrevPage] = useState(page);
  if (page !== prevPage) {
    setPrevPage(page);
    setPageJumpInput(String(page));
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
      if (val !== page) {
        onPageChange(val);
      }
      setPageJumpInput(String(val));
    } else {
      setPageJumpInput(String(page));
    }
  };

  const isGroupSelfCreated = (grp: ReviewGroupQueueItem) => {
    if (!currentUserId) return false;
    if (grp.createdBy === currentUserId) return true;
    return (grp.questions || []).some(
      (q) => q.status === "pending_review" && q.createdBy === currentUserId
    );
  };

  const eligibleGroupIds = useMemo(
    () =>
      groups
        .filter((grp) => {
          const self = isGroupSelfCreated(grp);
          return !self || (isAdmin && adminBypass);
        })
        .map((grp) => grp.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [groups, currentUserId, isAdmin, adminBypass]
  );

  const selectedIds = useMemo(
    () => rawSelectedIds.filter((id) => eligibleGroupIds.includes(id)),
    [rawSelectedIds, eligibleGroupIds]
  );

  const allEligibleSelected =
    eligibleGroupIds.length > 0 &&
    eligibleGroupIds.every((id) => selectedIds.includes(id));

  const handleToggleAll = () => {
    if (eligibleGroupIds.length === 0) return;
    if (allEligibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(eligibleGroupIds);
    }
  };

  const handleToggleRow = (grp: ReviewGroupQueueItem) => {
    const blocked = isGroupSelfCreated(grp) && !(isAdmin && adminBypass);
    if (blocked) return;
    setSelectedIds((prev) =>
      prev.includes(grp.id)
        ? prev.filter((id) => id !== grp.id)
        : [...prev, grp.id]
    );
  };

  const handleBatchApprove = async () => {
    if (selectedIds.length === 0) return;
    setSkippedItems([]);
    const res = await batchApproveMutation.mutateAsync({
      groupIds: selectedIds,
      emergencyBypass: isAdmin ? adminBypass : undefined,
    });
    setSelectedIds([]);
    if (res?.skipped && res.skipped.length > 0) {
      setSkippedItems(res.skipped);
    }
  };

  if (isLoading) {
    return (
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
        {[...Array(5)].map((_, idx) => (
          <div key={idx} className="flex items-center gap-4">
            <Skeleton className="h-5 w-5 rounded" />
            <Skeleton className="h-10 flex-1 rounded-xl" />
            <Skeleton className="h-10 w-24 rounded-xl" />
            <Skeleton className="h-10 w-24 rounded-xl" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Batch Approve Action Bar */}
      {(selectedIds.length > 0 || isAdmin) && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/50">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {selectedIds.length > 0 && (
              <span className="font-semibold text-indigo-900 dark:text-indigo-200">
                Đã chọn{" "}
                <strong className="text-indigo-600 dark:text-indigo-400">
                  {selectedIds.length}
                </strong>{" "}
                nhóm câu hỏi
              </span>
            )}
            {isAdmin && (
              <label className="inline-flex items-center gap-1.5 text-amber-800 dark:text-amber-300 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={adminBypass}
                  onChange={(e) => setAdminBypass(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-amber-400 text-amber-600"
                />
                <span>Quyền Admin duyệt cả nhóm do mình tạo</span>
              </label>
            )}
          </div>

          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSelectedIds([])}
                className="h-8 text-xs rounded-xl cursor-pointer"
              >
                <X className="w-3.5 h-3.5 mr-1" />
                Bỏ chọn
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={batchApproveMutation.isPending}
                onClick={handleBatchApprove}
                className="h-8 text-xs rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
              >
                {batchApproveMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                )}
                Phê duyệt {selectedIds.length} nhóm đã chọn
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Skipped Warning */}
      {skippedItems.length > 0 && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-1.5"
        >
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Có {skippedItems.length} nhóm không thể duyệt hàng loạt:</span>
          </div>
          <ul className="list-disc pl-5 space-y-0.5">
            {skippedItems.map((item) => (
              <li key={item.groupId}>
                Nhóm <code className="font-mono">{item.groupId.slice(0, 8)}</code>:{" "}
                {item.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Table Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        {groups.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
              <Layers className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
              Không có nhóm câu hỏi nào đang chờ duyệt
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tất cả nhóm câu hỏi (Part 3, 4, 6, 7) phù hợp bộ lọc đều đã được xử lý.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50/70 dark:bg-slate-800/50">
                <TableRow>
                  <TableHead className="w-10">
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả nhóm hợp lệ trên trang này"
                      checked={allEligibleSelected}
                      disabled={eligibleGroupIds.length === 0}
                      onChange={handleToggleAll}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                    />
                  </TableHead>
                  <TableHead className="min-w-[280px] text-xs font-semibold">
                    Nhóm câu hỏi & Đoạn văn
                  </TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold">
                    Phần thi
                  </TableHead>
                  <TableHead className="w-[130px] text-xs font-semibold">
                    Số câu chờ duyệt
                  </TableHead>
                  <TableHead className="w-[160px] text-xs font-semibold">
                    Người tạo
                  </TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold">
                    Ngày tạo
                  </TableHead>
                  <TableHead className="w-[140px] text-right text-xs font-semibold">
                    Thao tác
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {groups.map((grp) => {
                  const pendingQs = (grp.questions || []).filter(
                    (q) => q.status === "pending_review"
                  );
                  const firstPart = pendingQs[0]?.part || grp.questions?.[0]?.part;
                  const selfCreated = isGroupSelfCreated(grp);
                  const isRowBlocked = selfCreated && !(isAdmin && adminBypass);
                  const isSelected = selectedIds.includes(grp.id);
                  const isActive = selectedGroupId === grp.id;

                  return (
                    <TableRow
                      key={grp.id}
                      className={`transition-colors ${
                        isActive
                          ? "bg-indigo-50/70 dark:bg-indigo-950/30"
                          : "hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                      }`}
                    >
                      <TableCell>
                        <input
                          type="checkbox"
                          aria-label={`Chọn nhóm ${grp.groupCode || grp.title || grp.id}`}
                          disabled={isRowBlocked}
                          checked={isSelected}
                          onChange={() => handleToggleRow(grp)}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 cursor-pointer disabled:opacity-40"
                        />
                      </TableCell>
                      <TableCell>
                        <div className="max-w-[380px] space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                              {grp.groupCode || grp.id.slice(0, 8)}
                            </span>
                            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                              {grp.title || "Nhóm đoạn văn / Hội thoại"}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                            {grp.context}
                          </p>
                          {selfCreated && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                              <ShieldAlert className="w-3 h-3" />
                              Do bạn tạo
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {firstPart ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            Part {firstPart.partNumber}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800">
                          <CheckSquare className="w-3 h-3" />
                          {pendingQs.length} / {grp.questions?.length || 0} câu
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                          <UserIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate max-w-[130px]">
                            {grp.creator?.fullName ||
                              grp.creator?.email ||
                              "Giảng viên"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatDateVN(grp.createdAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant={isActive ? "default" : "outline"}
                          onClick={() => onSelectGroup(grp)}
                          className="h-8 rounded-xl text-xs cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 mr-1.5" />
                          Thẩm định nhóm
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        {/* Pagination Footer (#1006: 10/20 + Page Jump) */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>Hiển thị</span>
            <select
              aria-label="Số nhóm mỗi trang"
              value={limit}
              onChange={(e) => onLimitChange(Number(e.target.value) as 10 | 20)}
              className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2 text-xs font-medium"
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
            </select>
            <span>nhóm / trang · Tổng {total} nhóm</span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="h-8 px-2 rounded-lg text-xs cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>

            <div className="flex items-center gap-1.5">
              <span>Trang</span>
              <input
                type="number"
                min={1}
                max={totalPages}
                aria-label="Nhập số trang nhóm câu hỏi"
                value={pageJumpInput}
                onChange={(e) => setPageJumpInput(e.target.value)}
                onBlur={() => handlePageJumpCommit(pageJumpInput)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handlePageJumpCommit(pageJumpInput);
                  }
                }}
                className="w-12 h-8 text-center rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs font-semibold"
              />
              <span>/ {totalPages}</span>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              className="h-8 px-2 rounded-lg text-xs cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
