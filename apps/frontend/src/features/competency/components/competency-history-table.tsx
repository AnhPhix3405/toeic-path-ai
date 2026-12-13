"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import { CodeBadge } from "@/components/common/code-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
  CompetencyTriggerType,
  CompetencyUpdateLog,
  PaginatedCompetencyHistoryResponse,
} from "@/types/competency";
import { ScoreDeltaBadge } from "./competency-level-badge";

const TRIGGER_LABELS: Record<CompetencyTriggerType, string> = {
  placement_init: "Kiểm tra đầu vào",
  implicit_init: "Khởi tạo từ bài thi",
  attempt_update: "Cập nhật từ bài thi",
  adaptive_practice_update: "Luyện tập thích ứng",
  recalculation: "Cập nhật tổng hợp",
};

export interface CompetencyHistoryTableProps {
  data: PaginatedCompetencyHistoryResponse | undefined;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  page: number;
  limit: 10 | 20;
  onPageChange: (nextPage: number) => void;
  onLimitChange: (nextLimit: 10 | 20) => void;
  onRefresh: () => void;
}

function renderAttemptCode(log: CompetencyUpdateLog) {
  if (!log.attemptCode) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  if (log.attemptId) {
    return (
      <Link
        href={`/exam-attempts/${log.attemptCode}/result`}
        className="inline-flex items-center hover:opacity-80 transition-opacity"
        title={`Xem kết quả lượt thi ${log.attemptCode}`}
      >
        <CodeBadge code={log.attemptCode} />
      </Link>
    );
  }
  return <CodeBadge code={log.attemptCode} />;
}

export function CompetencyHistoryTable({
  data,
  isLoading,
  isFetching,
  isError,
  page,
  limit,
  onPageChange,
  onLimitChange,
  onRefresh,
}: CompetencyHistoryTableProps) {
  const [jumpInput, setJumpInput] = useState("");
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, data?.totalPages ?? 1);

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(jumpInput, 10);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= totalPages) {
      onPageChange(parsed);
      setJumpInput("");
    }
  };

  return (
    <Card className="rounded-2xl border-border bg-card p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-foreground">
            Lịch sử biến động năng lực ({total})
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Theo dõi sự thay đổi điểm ước lượng sau mỗi bài thi hoặc phiên luyện
            tập.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isFetching}
          onClick={onRefresh}
          className="min-h-[40px] self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw
            className={`w-4 h-4 mr-1.5 ${isFetching ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Làm mới
        </Button>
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
            <span>Không thể tải lịch sử cập nhật năng lực.</span>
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
          Chưa có lịch sử cập nhật năng lực nào.
        </p>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Thời điểm</TableHead>
                  <TableHead>Nguồn cập nhật</TableHead>
                  <TableHead>Bài thi / Mã lượt</TableHead>
                  <TableHead className="text-right">Điểm ước lượng</TableHead>
                  <TableHead className="text-center">Biến động</TableHead>
                  <TableHead>Part thay đổi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="whitespace-nowrap font-mono text-xs tabular-nums text-muted-foreground">
                      {formatDateTimeVN(log.processedAt)}
                    </TableCell>
                    <TableCell className="text-xs font-semibold text-foreground whitespace-nowrap">
                      {TRIGGER_LABELS[log.triggerType] ?? "Cập nhật năng lực"}
                    </TableCell>
                    <TableCell className="space-y-1 max-w-[260px]">
                      <p
                        className="text-xs font-medium text-foreground truncate"
                        title={log.examTitle}
                      >
                        {log.examTitle}
                      </p>
                      <div>{renderAttemptCode(log)}</div>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <span className="text-muted-foreground">
                        {log.beforeEstimatedTotalScore ?? "—"}
                      </span>{" "}
                      →{" "}
                      <strong className="text-foreground">
                        {log.afterEstimatedTotalScore ?? "—"}
                      </strong>
                    </TableCell>
                    <TableCell className="text-center">
                      <ScoreDeltaBadge delta={log.scoreDelta} />
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {log.deltaSummary.slice(0, 4).map((d) => {
                          const pctDelta = Math.round(d.delta * 100);
                          return (
                            <span
                              key={d.partNumber}
                              className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-foreground"
                            >
                              P{d.partNumber}:{" "}
                              {pctDelta >= 0 ? `+${pctDelta}%` : `${pctDelta}%`}
                            </span>
                          );
                        })}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="md:hidden space-y-3">
            {items.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-border bg-muted/20 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-foreground">
                    {TRIGGER_LABELS[log.triggerType] ?? "Cập nhật năng lực"}
                  </span>
                  <ScoreDeltaBadge delta={log.scoreDelta} />
                </div>
                <p className="text-xs font-medium text-foreground line-clamp-2">
                  {log.examTitle}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  {renderAttemptCode(log)}
                  <span className="font-mono text-muted-foreground tabular-nums">
                    {formatDateTimeVN(log.processedAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs pt-1 border-t border-border">
                  <span className="text-muted-foreground">Điểm ước lượng</span>
                  <span className="font-mono tabular-nums">
                    {log.beforeEstimatedTotalScore ?? "—"} →{" "}
                    <strong className="text-foreground">
                      {log.afterEstimatedTotalScore ?? "—"}
                    </strong>
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination (#1006: 10/20 + Page Jump Input) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-border">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <label htmlFor="competency-history-limit">Hiển thị</label>
              <select
                id="competency-history-limit"
                aria-label="Số dòng mỗi trang"
                value={limit}
                onChange={(e) =>
                  onLimitChange(Number(e.target.value) === 20 ? 20 : 10)
                }
                className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs font-semibold text-foreground cursor-pointer"
              >
                <option value={10}>10 dòng</option>
                <option value={20}>20 dòng</option>
              </select>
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

              <form
                onSubmit={handleJumpSubmit}
                className="flex items-center gap-1.5"
              >
                <Input
                  type="number"
                  min={1}
                  max={totalPages}
                  value={jumpInput}
                  onChange={(e) => setJumpInput(e.target.value)}
                  placeholder="Trang..."
                  aria-label="Nhập số trang cần xem"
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
