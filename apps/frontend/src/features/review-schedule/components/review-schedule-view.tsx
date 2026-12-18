"use client";

import React, { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  PauseCircle,
  Play,
  PlayCircle,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { CodeBadge } from "@/components/common/code-badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LeitnerBoxBadge } from "@/features/adaptive-practice/components/adaptive-badges";
import { AdaptiveSessionConflictDialog } from "@/features/adaptive-practice/components/adaptive-session-conflict-dialog";
import { useAbandonAdaptivePractice } from "@/hooks/use-adaptive-practice";
import {
  useMyReviewSchedules,
  useStartReviewSession,
  useUpdateReviewScheduleStatus,
} from "@/hooks/use-review-schedule";
import { formatDateVN } from "@/lib/date-format";
import { cn } from "@/lib/utils";
import { extractAdaptiveSessionConflict } from "@/lib/validations/sprint9.schema";
import { AdaptiveSessionConflictData } from "@/types/adaptive-practice";
import {
  ReviewScheduleBucket,
  ReviewScheduleItem,
} from "@/types/review-schedule";

const VALID_BUCKETS: ReviewScheduleBucket[] = [
  "due",
  "upcoming",
  "mastered",
  "all",
];

const BUCKET_LABELS: Record<ReviewScheduleBucket, string> = {
  due: "Cần ôn ngay",
  upcoming: "Sắp tới",
  mastered: "Đã thành thạo",
  all: "Tất cả",
};

const DIFFICULTY_LABELS: Record<string, string> = {
  easy: "Cơ bản",
  medium: "Trung bình",
  hard: "Nâng cao",
};

function parseBucket(raw: string | null): ReviewScheduleBucket {
  if (raw && VALID_BUCKETS.includes(raw as ReviewScheduleBucket)) {
    return raw as ReviewScheduleBucket;
  }
  return "due";
}

function parsePartNumber(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const n = Number(raw);
  if (Number.isInteger(n) && n >= 1 && n <= 7) return n;
  return undefined;
}

function parsePage(raw: string | null): number {
  const n = Number(raw);
  if (Number.isInteger(n) && n >= 1) return n;
  return 1;
}

function parseLimit(raw: string | null): number {
  const n = Number(raw);
  if (n === 10 || n === 20) return n;
  return 10;
}

function isNoDueReviewsError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const response = (
    error as { response?: { status?: number; data?: Record<string, unknown> } }
  ).response;
  if (response?.data?.errorCode === "ERR_NO_DUE_REVIEWS") return true;
  if (response?.status === 404) return true;
  return false;
}

export function ReviewScheduleView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const bucket = parseBucket(searchParams.get("bucket"));
  const partNumber = parsePartNumber(searchParams.get("partNumber"));
  const page = parsePage(searchParams.get("page"));
  const limit = parseLimit(searchParams.get("limit"));

  const [jumpPageInput, setJumpPageInput] = useState(String(page));
  const [targetCount, setTargetCount] = useState<number>(10);
  const [conflictSession, setConflictSession] =
    useState<AdaptiveSessionConflictData | null>(null);
  const [noDueBanner, setNoDueBanner] = useState(false);

  const queryParams = useMemo(
    () => ({
      bucket,
      partNumber,
      page,
      limit,
    }),
    [bucket, partNumber, page, limit]
  );

  const { data, isLoading, isFetching, isError, refetch } =
    useMyReviewSchedules(queryParams);
  const startReviewMutation = useStartReviewSession();
  const updateStatusMutation = useUpdateReviewScheduleStatus();
  const abandonMutation = useAbandonAdaptivePractice();

  const updateUrlParams = (updates: {
    bucket?: ReviewScheduleBucket;
    partNumber?: number | undefined;
    page?: number;
    limit?: number;
  }) => {
    const next = new URLSearchParams(searchParams.toString());
    const nextBucket = updates.bucket ?? bucket;
    const nextPart =
      "partNumber" in updates ? updates.partNumber : partNumber;
    const nextPage = updates.page ?? page;
    const nextLimit = updates.limit ?? limit;

    next.set("bucket", nextBucket);
    if (nextPart) {
      next.set("partNumber", String(nextPart));
    } else {
      next.delete("partNumber");
    }
    next.set("page", String(Math.max(1, nextPage)));
    next.set("limit", String(nextLimit === 20 ? 20 : 10));
    setJumpPageInput(String(Math.max(1, nextPage)));
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  const handleStartReview = async () => {
    setNoDueBanner(false);
    try {
      const session = await startReviewMutation.mutateAsync({
        targetQuestionCount: targetCount,
      });
      router.push(`/practice/${session.id}`);
    } catch (error) {
      const conflict = extractAdaptiveSessionConflict(error);
      if (conflict) {
        setConflictSession(conflict);
        return;
      }
      if (isNoDueReviewsError(error)) {
        setNoDueBanner(true);
        toast.info("Bạn đã hoàn thành hết tất cả câu hỏi cần ôn hôm nay!");
        return;
      }
      toast.error("Không thể bắt đầu phiên ôn tập. Vui lòng thử lại.");
    }
  };

  const handleAbandonAndStartReview = async (oldSessionId: string) => {
    try {
      await abandonMutation.mutateAsync(oldSessionId);
      const session = await startReviewMutation.mutateAsync({
        targetQuestionCount: targetCount,
      });
      setConflictSession(null);
      router.push(`/practice/${session.id}`);
    } catch {
      toast.error("Không thể hủy phiên cũ và bắt đầu phiên ôn tập mới.");
    }
  };

  const handleToggleStatus = async (item: ReviewScheduleItem) => {
    if (item.status === "mastered") return;
    const nextStatus = item.status === "active" ? "suspended" : "active";
    try {
      await updateStatusMutation.mutateAsync({
        scheduleId: item.id,
        dto: { status: nextStatus },
      });
      toast.success(
        nextStatus === "suspended"
          ? "Đã tạm dừng ôn tập câu hỏi này."
          : "Đã kích hoạt lại lịch ôn tập câu hỏi."
      );
    } catch {
      toast.error("Không thể cập nhật trạng thái ôn tập.");
    }
  };

  const handleJumpPage = (e: React.FormEvent) => {
    e.preventDefault();
    const totalPages = Math.max(1, data?.totalPages ?? 1);
    const parsed = Number(jumpPageInput);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > totalPages) {
      toast.error(`Vui lòng nhập số trang từ 1 đến ${totalPages}.`);
      setJumpPageInput(String(page));
      return;
    }
    updateUrlParams({ page: parsed });
  };

  const summary = data?.summary;
  const items = data?.items ?? [];
  const totalPages = Math.max(1, data?.totalPages ?? 1);
  const totalDue = (summary?.overdueCount ?? 0) + (summary?.dueTodayCount ?? 0);

  return (
    <div className="space-y-6 pb-10">
      {/* Header & Primary CTA */}
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
            Ôn tập ngắt quãng Leitner
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Lịch ôn tập lỗi sai
          </h1>
          <p className="text-sm text-muted-foreground">
            Hệ thống tự động lên lịch ôn lại những câu hỏi bạn từng làm sai theo
            chu kỳ 1 – 3 – 7 – 14 ngày để ghi nhớ lâu dài.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>Số câu:</span>
            <Select
              value={String(targetCount)}
              onValueChange={(val) => setTargetCount(Number(val))}
            >
              <SelectTrigger
                aria-label="Số câu hỏi ôn tập"
                className="h-10 w-auto min-w-[105px] rounded-xl text-sm font-medium"
              >
                <SelectValue placeholder="10 câu" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="5">5 câu</SelectItem>
                <SelectItem value="10">10 câu</SelectItem>
                <SelectItem value="15">15 câu</SelectItem>
                <SelectItem value="20">20 câu</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <button
            type="button"
            onClick={handleStartReview}
            disabled={startReviewMutation.isPending}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            {startReviewMutation.isPending
              ? "Đang khởi tạo..."
              : totalDue > 0
                ? `Bắt đầu ôn tập ngay (${totalDue})`
                : "Bắt đầu ôn tập ngay"}
          </button>
        </div>
      </div>

      {/* Positive Empty Feedback Banner on 404 ERR_NO_DUE_REVIEWS */}
      {noDueBanner && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-foreground"
        >
          <Sparkles className="h-5 w-5 shrink-0 text-emerald-500" />
          <span>
            Tuyệt vời! Hiện tại bạn không còn câu hỏi nào đến hạn ôn tập hôm
            nay. Hãy tiếp tục luyện tập thích ứng hoặc kiểm tra lộ trình học.
          </span>
        </div>
      )}

      {/* 4 Summary Stat Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-rose-500/30 bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-rose-500">
            <span>Quá hạn ôn</span>
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground">
            {summary?.overdueCount ?? 0}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Nên ưu tiên ôn trước
          </p>
        </div>

        <div className="rounded-2xl border border-amber-500/30 bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-500">
            <span>Đến hạn hôm nay</span>
            <Clock className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground">
            {summary?.dueTodayCount ?? 0}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Hoàn thành trong ngày
          </p>
        </div>

        <div className="rounded-2xl border border-sky-500/30 bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-sky-500">
            <span>Sắp tới (7 ngày)</span>
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground">
            {summary?.upcoming7DaysCount ?? 0}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Lịch dự kiến tuần tới
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-500/30 bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-500">
            <span>Đã thành thạo</span>
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground">
            {summary?.masteredCount ?? 0}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Đạt Hộp 5 Leitner
          </p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm md:flex-row md:items-center md:justify-between">
        {/* Bucket Tabs */}
        <div
          role="tablist"
          aria-label="Phân loại lịch ôn tập"
          className="flex flex-wrap items-center gap-1.5"
        >
          {VALID_BUCKETS.map((b) => {
            const active = bucket === b;
            return (
              <button
                key={b}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => updateUrlParams({ bucket: b, page: 1 })}
                className={cn(
                  "cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors",
                  active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "bg-muted text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                {BUCKET_LABELS[b]}
              </button>
            );
          })}
        </div>

        {/* Part Filter & Refresh (#1007) */}
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={partNumber ? String(partNumber) : "all"}
            onValueChange={(val) => {
              updateUrlParams({
                partNumber: val === "all" ? undefined : Number(val),
                page: 1,
              });
            }}
          >
            <SelectTrigger
              aria-label="Lọc theo Part TOEIC"
              className="h-9 w-auto min-w-[155px] rounded-xl text-xs font-medium"
            >
              <SelectValue placeholder="Tất cả Part (1–7)" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả Part (1–7)</SelectItem>
              {[1, 2, 3, 4, 5, 6, 7].map((p) => (
                <SelectItem key={p} value={String(p)}>
                  Part {p}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-accent disabled:opacity-60"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", isFetching && "animate-spin")}
              aria-hidden="true"
            />
            Làm mới
          </button>
        </div>
      </div>

      {/* Content List */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        {isLoading ? (
          <div className="space-y-3 p-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-14 animate-pulse rounded-xl bg-muted"
              />
            ))}
          </div>
        ) : isError ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-destructive">
              Không thể tải danh sách lịch ôn tập.
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90"
            >
              Thử lại
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
            <h2 className="mt-3 text-base font-semibold text-foreground">
              Không có câu hỏi nào trong mục &ldquo;{BUCKET_LABELS[bucket]}&rdquo;
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Khi bạn làm bài thi thử hoặc luyện tập có câu sai, hệ thống sẽ tự
              động thêm vào danh sách ôn tập tại đây.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Mã câu hỏi</th>
                    <th className="px-4 py-3">Part / Độ khó</th>
                    <th className="px-4 py-3">Mức Leitner</th>
                    <th className="px-4 py-3">Ngày đến hạn</th>
                    <th className="px-4 py-3 text-right">Đã ôn / Quên</th>
                    <th className="px-4 py-3 text-right">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((item) => (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-muted/40"
                    >
                      <td className="px-4 py-3">
                        {item.questionCode ? (
                          <CodeBadge code={item.questionCode} />
                        ) : (
                          <span className="text-xs font-medium text-foreground">
                            Câu hỏi Part {item.partNumber}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-semibold text-foreground">
                            Part {item.partNumber}
                          </span>
                          {item.difficulty && (
                            <span className="text-xs text-muted-foreground">
                              {DIFFICULTY_LABELS[item.difficulty] ??
                                item.difficulty}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <LeitnerBoxBadge boxLevel={item.boxLevel} />
                      </td>
                      <td className="px-4 py-3">
                        {item.dueDate === null ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-500">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Đã thành thạo
                          </span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs tabular-nums text-foreground">
                              {formatDateVN(item.dueDate)}
                            </span>
                            {item.isOverdue && (
                              <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-500">
                                Quá hạn
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-muted-foreground">
                        {item.reviewCount} / {item.lapseCount}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {item.status === "mastered" ? (
                          <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-500">
                            Đã thành thạo
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(item)}
                            disabled={updateStatusMutation.isPending}
                            className={cn(
                              "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50",
                              item.status === "active"
                                ? "border-amber-500/35 bg-amber-500/10 text-amber-500 hover:bg-amber-500/20"
                                : "border-primary/35 bg-primary/10 text-primary hover:bg-primary/20"
                            )}
                          >
                            {item.status === "active" ? (
                              <>
                                <PauseCircle className="h-3.5 w-3.5" />
                                Tạm dừng
                              </>
                            ) : (
                              <>
                                <PlayCircle className="h-3.5 w-3.5" />
                                Kích hoạt lại
                              </>
                            )}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="divide-y divide-border md:hidden">
              {items.map((item) => (
                <div key={item.id} className="space-y-3 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {item.questionCode ? (
                        <CodeBadge code={item.questionCode} />
                      ) : (
                        <span className="text-xs font-semibold text-foreground">
                          Câu hỏi Part {item.partNumber}
                        </span>
                      )}
                      <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-semibold text-foreground">
                        Part {item.partNumber}
                      </span>
                    </div>
                    <LeitnerBoxBadge boxLevel={item.boxLevel} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <div>
                      Hạn ôn:{" "}
                      {item.dueDate === null ? (
                        <span className="font-semibold text-emerald-500">
                          Đã thành thạo
                        </span>
                      ) : (
                        <span className="font-mono font-semibold tabular-nums text-foreground">
                          {formatDateVN(item.dueDate)}
                        </span>
                      )}
                      {item.isOverdue && (
                        <span className="ml-1.5 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-500">
                          Quá hạn
                        </span>
                      )}
                    </div>
                    <span className="font-mono tabular-nums">
                      Ôn {item.reviewCount} • Quên {item.lapseCount}
                    </span>
                  </div>

                  <div className="flex justify-end">
                    {item.status === "mastered" ? (
                      <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-500">
                        Đã thành thạo
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(item)}
                        disabled={updateStatusMutation.isPending}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent"
                      >
                        {item.status === "active" ? "Tạm dừng" : "Kích hoạt lại"}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination Footer (#1006: 10/20 + direct page jump) */}
            <div className="flex flex-col gap-3 border-t border-border px-4 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <span>Hiển thị</span>
                <Select
                  value={String(limit)}
                  onValueChange={(val) =>
                    updateUrlParams({ limit: Number(val), page: 1 })
                  }
                >
                  <SelectTrigger
                    aria-label="Số dòng mỗi trang"
                    className="h-8 w-auto min-w-[70px] rounded-lg text-xs font-semibold"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10</SelectItem>
                    <SelectItem value="20">20</SelectItem>
                  </SelectContent>
                </Select>
                <span>
                  / trang • Tổng{" "}
                  <strong className="font-mono tabular-nums text-foreground">
                    {data?.total ?? 0}
                  </strong>{" "}
                  câu hỏi
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => updateUrlParams({ page: page - 1 })}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border px-2.5 py-1 font-semibold text-foreground hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Trước
                </button>
                <span className="font-mono tabular-nums text-foreground">
                  Trang {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => updateUrlParams({ page: page + 1 })}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border px-2.5 py-1 font-semibold text-foreground hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Sau
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>

                <form onSubmit={handleJumpPage} className="flex items-center gap-1">
                  <label htmlFor="review-jump-page" className="sr-only">
                    Đi tới trang
                  </label>
                  <input
                    id="review-jump-page"
                    type="number"
                    min={1}
                    max={totalPages}
                    value={jumpPageInput}
                    onChange={(e) => setJumpPageInput(e.target.value)}
                    className="w-14 rounded-lg border border-border bg-background px-2 py-1 text-center font-mono text-xs tabular-nums text-foreground"
                  />
                  <button
                    type="submit"
                    className="cursor-pointer rounded-lg bg-muted px-2.5 py-1 font-semibold text-foreground hover:bg-accent"
                  >
                    Đi
                  </button>
                </form>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Shared 409 Conflict Dialog */}
      <AdaptiveSessionConflictDialog
        conflict={conflictSession}
        isAbandoning={abandonMutation.isPending || startReviewMutation.isPending}
        onClose={() => setConflictSession(null)}
        onResumeOldSession={(sessionId) => {
          setConflictSession(null);
          router.push(`/practice/${sessionId}`);
        }}
        onAbandonAndStartNew={handleAbandonAndStartReview}
      />
    </div>
  );
}
