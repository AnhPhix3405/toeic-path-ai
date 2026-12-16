"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpDown,
  BookOpen,
  Calendar,
  Edit2,
  Eye,
  FileQuestion,
  Filter,
  Loader2,
  Lock,
  MoreHorizontal,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToeicParts } from "@/hooks/use-classification";
import { useDeleteQuestionGroup, useQuestionGroups } from "@/hooks/use-question-groups";
import { CodeBadge } from "@/components/common/code-badge";
import { QuestionStatusBadge } from "@/features/questions/components/question-status-badge";
import { getQuestionGroupLockInfo } from "../utils/group-status";
import { QuestionGroup } from "@/types/question";

export function QuestionGroupTable() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get("search") ?? "";
  const urlPartId = searchParams.get("partId") ?? "";
  const rawUrlSort = searchParams.get("sort");
  const sortMode: "newest" | "code_asc" | "code_desc" =
    rawUrlSort === "code_asc" || rawUrlSort === "code_desc"
      ? rawUrlSort
      : "newest";

  const { data: toeicParts = [] } = useToeicParts();
  const groupParts = useMemo(
    () =>
      toeicParts
        .filter((p) => [3, 4, 6, 7].includes(p.partNumber))
        .sort((a, b) => a.partNumber - b.partNumber),
    [toeicParts]
  );

  const [searchInput, setSearchInput] = useState(urlSearch);
  const groupQueryParams = useMemo(() => {
    const params: {
      partId?: string;
      sortBy?: "groupCode";
      sortOrder?: "ASC" | "DESC";
    } = {};
    if (urlPartId) {
      params.partId = urlPartId;
    }
    if (sortMode !== "newest") {
      params.sortBy = "groupCode";
      params.sortOrder = sortMode === "code_asc" ? "ASC" : "DESC";
    }
    return Object.keys(params).length > 0 ? params : undefined;
  }, [sortMode, urlPartId]);
  const { data: groups, isLoading, isFetching, refetch } =
    useQuestionGroups(groupQueryParams);
  const deleteMutation = useDeleteQuestionGroup();

  const [groupToDelete, setGroupToDelete] = useState<QuestionGroup | null>(null);
  const [prevUrlSearch, setPrevUrlSearch] = useState(urlSearch);

  if (urlSearch !== prevUrlSearch) {
    setPrevUrlSearch(urlSearch);
    setSearchInput(urlSearch);
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchInput.trim();
      if (trimmed === urlSearch) return;
      const params = new URLSearchParams(searchParams.toString());
      if (trimmed) {
        params.set("search", trimmed);
      } else {
        params.delete("search");
      }
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, urlSearch, searchParams, router, pathname]);

  const handlePartChange = (nextPartId: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (nextPartId) {
      params.set("partId", nextPartId);
    } else {
      params.delete("partId");
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const handleSortChange = (nextSort: "newest" | "code_asc" | "code_desc") => {
    const params = new URLSearchParams(searchParams.toString());
    if (nextSort === "newest") {
      params.delete("sort");
    } else {
      params.set("sort", nextSort);
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const handleResetFilters = () => {
    setSearchInput("");
    const params = new URLSearchParams(searchParams.toString());
    params.delete("search");
    params.delete("partId");
    params.delete("sort");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const handleDeleteConfirm = async () => {
    if (!groupToDelete) return;
    await deleteMutation.mutateAsync(groupToDelete.id);
    setGroupToDelete(null);
  };

  const allGroups = useMemo(() => groups || [], [groups]);
  const activeQuery = (searchInput.trim() || urlSearch.trim()).toLowerCase();
  const hasActiveFilters = Boolean(
    activeQuery || urlPartId || sortMode !== "newest"
  );
  const groupList = useMemo(() => {
    const filtered = !activeQuery
      ? allGroups
      : allGroups.filter((g) => {
          const code = (g.groupCode || "").toLowerCase();
          const title = (g.title || "").toLowerCase();
          const ctx = (g.context || "").toLowerCase();
          return (
            code.includes(activeQuery) ||
            title.includes(activeQuery) ||
            ctx.includes(activeQuery)
          );
        });

    if (sortMode === "newest") {
      return filtered;
    }

    return [...filtered].sort((a, b) => {
      const codeA = a.groupCode || a.id;
      const codeB = b.groupCode || b.id;
      const cmp = codeA.localeCompare(codeB, undefined, {
        numeric: true,
        sensitivity: "base",
      });
      return sortMode === "code_desc" ? -cmp : cmp;
    });
  }, [allGroups, activeQuery, sortMode]);

  const toolbar = (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
      <div className="relative flex-1 max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <Input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Tìm theo mã nhóm (QG-...), tiêu đề hoặc đoạn văn..."
          aria-label="Tìm kiếm nhóm câu hỏi"
          className="pl-9 pr-8 h-9 rounded-xl text-sm"
        />
        {searchInput && (
          <button
            type="button"
            onClick={handleResetFilters}
            aria-label="Xóa từ khóa tìm kiếm"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={urlPartId || "all"}
          onValueChange={(val) => handlePartChange(val === "all" ? "" : val)}
        >
          <SelectTrigger
            aria-label="Lọc nhóm câu hỏi theo Part"
            className="h-9 w-[148px] rounded-xl border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <div className="flex items-center gap-1.5 truncate">
              <Filter className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <SelectValue placeholder="Tất cả Part" />
            </div>
          </SelectTrigger>
          <SelectContent className="rounded-xl">
            <SelectItem value="all">Tất cả Part</SelectItem>
            {groupParts.map((part) => (
              <SelectItem key={part.id} value={part.id}>
                Part {part.partNumber}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={sortMode}
          onValueChange={(val) =>
            handleSortChange(val as "newest" | "code_asc" | "code_desc")
          }
        >
          <SelectTrigger
            aria-label="Sắp xếp nhóm câu hỏi theo mã"
            className="h-9 w-[176px] rounded-xl border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <div className="flex items-center gap-1.5 truncate">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <SelectValue placeholder="Mới tạo nhất" />
            </div>
          </SelectTrigger>
          <SelectContent className="rounded-xl">
            <SelectItem value="newest">Mới tạo nhất</SelectItem>
            <SelectItem value="code_asc">Mã tăng dần (A → Z)</SelectItem>
            <SelectItem value="code_desc">Mã giảm dần (Z → A)</SelectItem>
          </SelectContent>
        </Select>

        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleResetFilters}
            className="h-9 rounded-xl text-xs text-slate-600 dark:text-slate-300"
          >
            <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
            Đặt lại bộ lọc
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void refetch()}
          disabled={isFetching}
          aria-label="Làm mới danh sách nhóm câu hỏi"
          className="h-9 rounded-xl text-xs"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 mr-1.5 ${isFetching ? "animate-spin" : ""}`}
          />
          Làm mới
        </Button>
      </div>
    </div>
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        {toolbar}
        <div className="space-y-3 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="flex gap-4 items-center py-2">
              <Skeleton className="h-8 w-48 rounded-lg" />
              <Skeleton className="h-8 flex-1 rounded-lg" />
              <Skeleton className="h-8 w-24 rounded-lg" />
              <Skeleton className="h-8 w-16 rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (groupList.length === 0) {
    return (
      <div className="space-y-4">
        {toolbar}
        <div className="flex flex-col items-center justify-center py-16 px-4 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/50 dark:bg-slate-900/20">
          <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4 ring-8 ring-indigo-50/50 dark:ring-indigo-950/20">
            <BookOpen className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-1">
            {activeQuery
              ? "Không tìm thấy nhóm câu hỏi phù hợp"
              : "Chưa có nhóm câu hỏi nào"}
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mb-6">
            {activeQuery
              ? `Không có nhóm bài đọc nào khớp với từ khóa "${searchInput.trim() || urlSearch}". Thử từ khóa khác hoặc đặt lại bộ lọc.`
              : "Tạo nhóm câu hỏi để quản lý các bài đọc, bài hội thoại và chuỗi câu hỏi con trong Part 3, 4, 6 và 7."}
          </p>
          {activeQuery ? (
            <Button
              type="button"
              variant="outline"
              onClick={handleResetFilters}
              className="rounded-xl"
            >
              <RotateCcw className="w-4 h-4 mr-2" />
              Đặt lại bộ lọc
            </Button>
          ) : (
            <Button asChild className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl">
              <Link href="/question-groups/create">
                <Plus className="w-4 h-4 mr-2" />
                Tạo nhóm câu hỏi mới
              </Link>
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {toolbar}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-slate-50/70 dark:bg-slate-800/50">
            <TableRow>
              <TableHead className="w-[260px] font-semibold text-slate-700 dark:text-slate-300">
                Tiêu đề nhóm bài đọc
              </TableHead>
              <TableHead className="min-w-[320px] font-semibold text-slate-700 dark:text-slate-300">
                Trích đoạn bài đọc (Context)
              </TableHead>
              <TableHead className="w-[140px] font-semibold text-slate-700 dark:text-slate-300">
                Số câu hỏi con
              </TableHead>
              <TableHead className="w-[130px] font-semibold text-slate-700 dark:text-slate-300">
                Ngày tạo
              </TableHead>
              <TableHead className="w-[80px] text-right font-semibold text-slate-700 dark:text-slate-300">
                Thao tác
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groupList.map((group) => {
              const childCount = group.questions?.length || 0;
              const lockInfo = getQuestionGroupLockInfo(group.questions);

              return (
                <TableRow
                  key={group.id}
                  className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors"
                >
                  {/* Title */}
                  <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                    <div className="space-y-1">
                      {group.groupCode && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <CodeBadge code={group.groupCode} label="Mã nhóm" />
                          {lockInfo.lockStatus && (
                            <QuestionStatusBadge status={lockInfo.lockStatus} />
                          )}
                        </div>
                      )}
                      <Link
                        href={`/question-groups/${group.groupCode || group.id}`}
                        className="hover:text-indigo-600 dark:hover:text-indigo-400 line-clamp-1"
                      >
                        {group.title || "Nhóm bài đọc không tiêu đề"}
                      </Link>
                    </div>
                  </TableCell>

                  {/* Context snippet */}
                  <TableCell>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {group.context}
                    </p>
                  </TableCell>

                  {/* Child count */}
                  <TableCell>
                    <span className="inline-flex items-center text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-1 rounded-full">
                      <FileQuestion className="w-3.5 h-3.5 mr-1" />
                      {childCount} câu hỏi
                    </span>
                  </TableCell>

                  {/* Created At */}
                  <TableCell className="text-xs text-slate-400 whitespace-nowrap">
                    <span className="flex items-center">
                      <Calendar className="w-3 h-3 mr-1" />
                      {new Date(group.createdAt).toLocaleDateString("vi-VN")}
                    </span>
                  </TableCell>

                  {/* Actions Dropdown */}
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 rounded-lg"
                          aria-label="Tùy chọn thao tác nhóm"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44">
                        <DropdownMenuItem asChild>
                          <Link
                            href={`/question-groups/${group.groupCode || group.id}`}
                          >
                            <Eye className="w-4 h-4 mr-2" />
                            Xem chi tiết
                          </Link>
                        </DropdownMenuItem>

                        {lockInfo.isLocked ? (
                          <DropdownMenuItem
                            disabled
                            title={lockInfo.lockReason ?? undefined}
                            className="opacity-50 cursor-not-allowed"
                          >
                            <Lock className="w-4 h-4 mr-2" />
                            Chỉnh sửa (đã khóa)
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem asChild>
                            <Link
                              href={`/question-groups/${group.groupCode || group.id}/edit`}
                            >
                              <Edit2 className="w-4 h-4 mr-2" />
                              Chỉnh sửa
                            </Link>
                          </DropdownMenuItem>
                        )}

                        <DropdownMenuItem
                          disabled={lockInfo.isLocked}
                          title={lockInfo.lockReason ?? undefined}
                          onClick={() => {
                            if (!lockInfo.isLocked) setGroupToDelete(group);
                          }}
                          className="text-rose-600 focus:text-rose-600 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Trash2 className="w-4 h-4 mr-2" />
                          Xóa nhóm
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

      {/* Delete Confirmation Modal */}
      <Dialog
        open={Boolean(groupToDelete)}
        onOpenChange={(open) => !open && setGroupToDelete(null)}
      >
        <DialogContent className="max-w-md p-6">
          <DialogHeader className="flex flex-col items-center text-center">
            <div className="w-12 h-12 rounded-full bg-rose-100 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center mb-3">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <DialogTitle className="text-lg font-bold">
              Xác nhận xóa nhóm câu hỏi
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 mt-2">
              Hành động này sẽ xóa nhóm bài đọc này. Các câu hỏi con liên kết sẽ được tách ra thành câu hỏi độc lập và không bị xóa khỏi hệ thống.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="mt-4 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setGroupToDelete(null)}
              disabled={deleteMutation.isPending}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteConfirm}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending && (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              )}
              Xóa nhóm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </div>
    </div>
  );
}
