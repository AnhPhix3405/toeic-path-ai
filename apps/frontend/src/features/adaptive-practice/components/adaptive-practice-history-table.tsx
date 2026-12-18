"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTimeVN } from "@/lib/date-format";
import {
  AdaptivePracticeMode,
  AdaptivePracticeStatus,
  PaginatedAdaptiveHistoryResponse,
} from "@/types/adaptive-practice";
import { PracticeModeBadge } from "./adaptive-badges";

const STATUS_LABELS: Record<
  AdaptivePracticeStatus,
  { label: string; className: string }
> = {
  in_progress: {
    label: "Đang làm",
    className: "text-blue-700 dark:text-blue-300 font-semibold",
  },
  completed: {
    label: "Hoàn thành",
    className: "text-emerald-700 dark:text-emerald-300 font-semibold",
  },
  abandoned: {
    label: "Đã hủy",
    className: "text-muted-foreground font-medium",
  },
};

export interface AdaptivePracticeHistoryTableProps {
  data: PaginatedAdaptiveHistoryResponse | undefined;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  modeFilter: AdaptivePracticeMode | "";
  statusFilter: AdaptivePracticeStatus | "";
  page: number;
  limit: 10 | 20;
  onModeChange: (mode: AdaptivePracticeMode | "") => void;
  onStatusChange: (status: AdaptivePracticeStatus | "") => void;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: 10 | 20) => void;
  onRefresh: () => void;
}

export function AdaptivePracticeHistoryTable({
  data,
  isLoading,
  isFetching,
  isError,
  modeFilter,
  statusFilter,
  page,
  limit,
  onModeChange,
  onStatusChange,
  onPageChange,
  onLimitChange,
  onRefresh,
}: AdaptivePracticeHistoryTableProps) {
  const [jumpInput, setJumpInput] = useState("");
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, data?.totalPages ?? 1);

  const handleJump = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(jumpInput, 10);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= totalPages) {
      onPageChange(parsed);
      setJumpInput("");
    }
  };

  return (
    <Card className="rounded-2xl border-border bg-card p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-foreground">
            Lịch sử phiên luyện tập ({total})
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Xem lại độ chính xác hoặc tiếp tục các phiên luyện tập đang dở dang.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={modeFilter || "all"}
            onValueChange={(val) =>
              onModeChange(val === "all" ? "" : (val as AdaptivePracticeMode))
            }
          >
            <SelectTrigger
              aria-label="Lọc theo chế độ luyện tập"
              className="h-9 w-auto min-w-[155px] rounded-xl text-xs font-medium"
            >
              <SelectValue placeholder="Tất cả chế độ" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả chế độ</SelectItem>
              <SelectItem value="daily_recommended">Đề xuất hàng ngày</SelectItem>
              <SelectItem value="part_focus">Luyện theo Part</SelectItem>
              <SelectItem value="review_due">Ôn tập lỗi sai</SelectItem>
              <SelectItem value="roadmap_item">Nhiệm vụ lộ trình</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={statusFilter || "all"}
            onValueChange={(val) =>
              onStatusChange(
                val === "all" ? "" : (val as AdaptivePracticeStatus)
              )
            }
          >
            <SelectTrigger
              aria-label="Lọc theo trạng thái phiên"
              className="h-9 w-auto min-w-[155px] rounded-xl text-xs font-medium"
            >
              <SelectValue placeholder="Tất cả trạng thái" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả trạng thái</SelectItem>
              <SelectItem value="completed">Hoàn thành</SelectItem>
              <SelectItem value="in_progress">Đang làm</SelectItem>
              <SelectItem value="abandoned">Đã hủy</SelectItem>
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isFetching}
            onClick={onRefresh}
            className="h-9 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 mr-1.5 ${isFetching ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Làm mới
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/30 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Không thể tải lịch sử luyện tập.</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            className="cursor-pointer"
          >
            Thử lại
          </Button>
        </div>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-8">
          Chưa có phiên luyện tập nào. Hãy bắt đầu phiên đầu tiên ở phía trên!
        </p>
      ) : (
        <>
          <div className="hidden md:block overflow-x-auto rounded-xl border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Thời điểm</TableHead>
                  <TableHead>Chế độ</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead className="text-right">Tiến độ</TableHead>
                  <TableHead className="text-right">Độ chính xác</TableHead>
                  <TableHead className="text-right">Hành động</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => {
                  const st = STATUS_LABELS[item.status] ?? STATUS_LABELS.completed;
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="font-mono text-xs tabular-nums text-muted-foreground whitespace-nowrap">
                        {formatDateTimeVN(item.completedAt ?? item.startedAt)}
                      </TableCell>
                      <TableCell>
                        <PracticeModeBadge mode={item.mode} />
                      </TableCell>
                      <TableCell className={`text-xs ${st.className}`}>
                        {st.label}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {item.answeredCount}/{item.totalQuestions} câu
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-bold tabular-nums">
                        {item.accuracyPercentage !== null
                          ? `${item.accuracyPercentage}%`
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          asChild
                          variant="ghost"
                          size="sm"
                          className="h-8 text-xs cursor-pointer"
                        >
                          <Link href={`/practice/${item.id}`}>
                            {item.status === "in_progress"
                              ? "Tiếp tục"
                              : "Xem lại"}
                            <ArrowRight
                              className="w-3.5 h-3.5 ml-1"
                              aria-hidden="true"
                            />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="md:hidden space-y-3">
            {items.map((item) => {
              const st = STATUS_LABELS[item.status] ?? STATUS_LABELS.completed;
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-border bg-muted/20 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <PracticeModeBadge mode={item.mode} />
                    <span className={`text-xs ${st.className}`}>{st.label}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-mono tabular-nums">
                      {formatDateTimeVN(item.completedAt ?? item.startedAt)}
                    </span>
                    <span className="font-mono font-bold text-foreground tabular-nums">
                      {item.answeredCount}/{item.totalQuestions} câu
                      {item.accuracyPercentage !== null
                        ? ` • ${item.accuracyPercentage}%`
                        : ""}
                    </span>
                  </div>
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="w-full min-h-[40px] cursor-pointer"
                  >
                    <Link href={`/practice/${item.id}`}>
                      {item.status === "in_progress"
                        ? "Tiếp tục phiên"
                        : "Xem chi tiết"}
                      <ArrowRight className="w-3.5 h-3.5 ml-1" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              );
            })}
          </div>

          {/* Pagination (#1006: 10/20 + page jump) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-border">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <label htmlFor="practice-history-limit">Hiển thị</label>
              <Select
                value={String(limit)}
                onValueChange={(val) =>
                  onLimitChange(Number(val) === 20 ? 20 : 10)
                }
              >
                <SelectTrigger
                  id="practice-history-limit"
                  aria-label="Số dòng lịch sử luyện tập mỗi trang"
                  className="h-9 w-auto min-w-[100px] rounded-xl text-xs font-semibold"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10 dòng</SelectItem>
                  <SelectItem value="20">20 dòng</SelectItem>
                </SelectContent>
              </Select>
              <span>
                Trang{" "}
                <strong className="font-mono text-foreground">{page}</strong> /{" "}
                <strong className="font-mono text-foreground">
                  {totalPages}
                </strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => onPageChange(page - 1)}
                  aria-label="Trang trước"
                  className="min-h-[36px] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => onPageChange(page + 1)}
                  aria-label="Trang sau"
                  className="min-h-[36px] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </Button>
              </div>
              <form onSubmit={handleJump} className="flex items-center gap-1.5">
                <Input
                  type="number"
                  min={1}
                  max={totalPages}
                  value={jumpInput}
                  onChange={(e) => setJumpInput(e.target.value)}
                  placeholder="Trang..."
                  aria-label="Nhập số trang lịch sử luyện tập"
                  className="w-20 h-9 text-xs font-mono tabular-nums"
                />
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  className="h-9 text-xs cursor-pointer"
                >
                  Đi tới
                </Button>
              </form>
            </div>
          </div>
        </>
      )}
    </Card>
  );
}
