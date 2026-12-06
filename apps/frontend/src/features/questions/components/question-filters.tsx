"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import {
  FileSpreadsheet,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useQuestionFilterStore } from "@/stores/question-filter.store";
import { useToeicParts } from "@/hooks/use-classification";
import { QuestionDifficulty, QuestionStatus } from "@/types/question";

export function QuestionFilters() {
  const store = useQuestionFilterStore();
  const queryClient = useQueryClient();
  const { data: parts } = useToeicParts();

  // Local state for debounced search input
  const [localSearch, setLocalSearch] = useState(store.search);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    const handler = setTimeout(() => {
      if (localSearch !== store.search) {
        store.setSearch(localSearch);
      }
    }, 300);

    return () => clearTimeout(handler);
  }, [localSearch, store]);

  const hasActiveFilters = Boolean(
    store.search ||
      store.partId ||
      store.difficulty ||
      store.status ||
      store.topicIds.length > 0 ||
      store.skillIds.length > 0 ||
      store.sortBy !== "createdAt" ||
      store.sortOrder !== "DESC"
  );

  const sortSelectValue =
    store.sortBy === "questionCode"
      ? store.sortOrder === "ASC"
        ? "code_asc"
        : "code_desc"
      : "newest";

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await queryClient.invalidateQueries({ queryKey: ["questions"] });
    } finally {
      setTimeout(() => setIsRefreshing(false), 250);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        {/* Search Bar with Debounce */}
        <div className="relative flex-1 min-w-[260px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Tìm kiếm nội dung câu hỏi..."
            className="pl-10 pr-9 h-10 rounded-xl"
          />
          {localSearch && (
            <button
              type="button"
              onClick={() => {
                setLocalSearch("");
                store.setSearch("");
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full cursor-pointer"
              aria-label="Xóa từ khóa"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap items-center gap-2 self-end lg:self-auto">
          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setLocalSearch("");
                store.resetFilters();
              }}
              className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
              Đặt lại bộ lọc
            </Button>
          )}

          {/* Rule #1007: Refresh Button */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            className="rounded-xl cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 mr-1.5 ${
                isRefreshing ? "animate-spin text-indigo-600" : ""
              }`}
            />
            Làm mới
          </Button>

          {/* UC14: Import Excel / ZIP link */}
          <Button
            asChild
            variant="outline"
            className="rounded-xl border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50"
          >
            <Link href="/questions/import">
              <FileSpreadsheet className="w-4 h-4 mr-1.5" />
              Import Excel / ZIP
            </Link>
          </Button>

          <Button
            asChild
            className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl"
          >
            <Link href="/questions/create">
              <Plus className="w-4 h-4 mr-1.5" />
              Tạo câu hỏi
            </Link>
          </Button>
        </div>
      </div>

      {/* Dropdown Filters Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/80">
        {/* TOEIC Part Filter */}
        <div>
          <Select
            value={store.partId || "all"}
            onValueChange={(val) =>
              store.setPartId(val === "all" ? null : val)
            }
          >
            <SelectTrigger className="h-9 rounded-xl text-xs">
              <SelectValue placeholder="Phần thi (Part)" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả Part (1–7)</SelectItem>
              {parts?.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  Part {p.partNumber}: {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Difficulty Filter */}
        <div>
          <Select
            value={store.difficulty || "all"}
            onValueChange={(val) =>
              store.setDifficulty(
                val === "all" ? null : (val as QuestionDifficulty)
              )
            }
          >
            <SelectTrigger className="h-9 rounded-xl text-xs">
              <SelectValue placeholder="Độ khó" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả độ khó</SelectItem>
              <SelectItem value="easy">Dễ (Easy)</SelectItem>
              <SelectItem value="medium">Trung bình (Medium)</SelectItem>
              <SelectItem value="hard">Khó (Hard)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Status Filter */}
        <div>
          <Select
            value={store.status || "all"}
            onValueChange={(val) =>
              store.setStatus(val === "all" ? null : (val as QuestionStatus))
            }
          >
            <SelectTrigger className="h-9 rounded-xl text-xs">
              <SelectValue placeholder="Trạng thái kiểm duyệt" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả trạng thái</SelectItem>
              <SelectItem value="draft">Bản nháp</SelectItem>
              <SelectItem value="pending_review">Chờ duyệt</SelectItem>
              <SelectItem value="published">Đã xuất bản</SelectItem>
              <SelectItem value="revision_requested">Yêu cầu sửa</SelectItem>
              <SelectItem value="rejected">Từ chối</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Sort by Code / Created Date */}
        <div>
          <Select
            value={sortSelectValue}
            onValueChange={(val) => {
              if (val === "code_asc") {
                store.setSort("questionCode", "ASC");
              } else if (val === "code_desc") {
                store.setSort("questionCode", "DESC");
              } else {
                store.setSort("createdAt", "DESC");
              }
            }}
          >
            <SelectTrigger
              aria-label="Sắp xếp câu hỏi theo mã"
              className="h-9 rounded-xl text-xs"
            >
              <SelectValue placeholder="Sắp xếp theo mã" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Mới tạo nhất</SelectItem>
              <SelectItem value="code_asc">Mã tăng dần (A → Z)</SelectItem>
              <SelectItem value="code_desc">Mã giảm dần (Z → A)</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}
