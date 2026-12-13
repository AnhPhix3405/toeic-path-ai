"use client";

import React, { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import {
  useAbandonAdaptivePractice,
  useAdaptivePracticeHistory,
  useStartAdaptivePractice,
} from "@/hooks/use-adaptive-practice";
import { extractApiErrorMeta } from "@/lib/validations/exam-attempt.schema";
import { extractAdaptiveSessionConflict } from "@/lib/validations/sprint9.schema";
import {
  AdaptivePracticeMode,
  AdaptivePracticeStatus,
  AdaptiveSessionConflictData,
  StartAdaptivePracticeDto,
} from "@/types/adaptive-practice";
import { AdaptivePracticeHistoryTable } from "./adaptive-practice-history-table";
import { AdaptivePracticeLauncher } from "./adaptive-practice-launcher";
import { AdaptiveSessionConflictDialog } from "./adaptive-session-conflict-dialog";

const VALID_MODES = new Set<AdaptivePracticeMode>([
  "daily_recommended",
  "part_focus",
  "review_due",
  "roadmap_item",
]);
const VALID_STATUSES = new Set<AdaptivePracticeStatus>([
  "in_progress",
  "completed",
  "abandoned",
]);

function parsePage(raw: string | null): number {
  const n = Number.parseInt(raw ?? "1", 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}
function parseLimit(raw: string | null): 10 | 20 {
  return raw === "20" ? 20 : 10;
}
function parseMode(raw: string | null): AdaptivePracticeMode | "" {
  return raw && VALID_MODES.has(raw as AdaptivePracticeMode)
    ? (raw as AdaptivePracticeMode)
    : "";
}
function parseStatus(raw: string | null): AdaptivePracticeStatus | "" {
  return raw && VALID_STATUSES.has(raw as AdaptivePracticeStatus)
    ? (raw as AdaptivePracticeStatus)
    : "";
}

export function AdaptivePracticeHub() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const page = parsePage(searchParams.get("page"));
  const limit = parseLimit(searchParams.get("limit"));
  const modeFilter = parseMode(searchParams.get("mode"));
  const statusFilter = parseStatus(searchParams.get("status"));

  const historyQuery = useAdaptivePracticeHistory({
    page,
    limit,
    ...(modeFilter ? { mode: modeFilter } : {}),
    ...(statusFilter ? { status: statusFilter } : {}),
  });
  const startMutation = useStartAdaptivePractice();
  const abandonMutation = useAbandonAdaptivePractice();

  const [conflict, setConflict] = useState<AdaptiveSessionConflictData | null>(
    null
  );
  const [pendingDto, setPendingDto] = useState<StartAdaptivePracticeDto | null>(
    null
  );

  const updateUrl = (next: {
    page?: number;
    limit?: 10 | 20;
    mode?: AdaptivePracticeMode | "";
    status?: AdaptivePracticeStatus | "";
  }) => {
    const params = new URLSearchParams(searchParams.toString());
    const p = next.page ?? page;
    const l = next.limit ?? limit;
    const m = next.mode !== undefined ? next.mode : modeFilter;
    const s = next.status !== undefined ? next.status : statusFilter;
    params.set("page", String(p));
    params.set("limit", String(l));
    if (m) params.set("mode", m);
    else params.delete("mode");
    if (s) params.set("status", s);
    else params.delete("status");
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const handleStart = async (dto: StartAdaptivePracticeDto) => {
    setPendingDto(dto);
    try {
      const session = await startMutation.mutateAsync(dto);
      router.push(`/practice/${session.id}`);
    } catch (error) {
      const conflictData = extractAdaptiveSessionConflict(error);
      if (conflictData) {
        setConflict(conflictData);
        return;
      }
      const meta = extractApiErrorMeta(error);
      toast.error(meta.message || "Không thể khởi tạo phiên luyện tập.");
    }
  };

  const handleAbandonAndStart = async (oldSessionId: string) => {
    try {
      await abandonMutation.mutateAsync(oldSessionId);
      setConflict(null);
      if (pendingDto) {
        await handleStart(pendingDto);
      }
    } catch {
      toast.error("Không thể hủy phiên luyện tập cũ. Vui lòng thử lại.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <Sparkles className="w-6 h-6 text-primary shrink-0" aria-hidden="true" />
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Luyện tập thích ứng TOEIC
          </h1>
        </div>
        <p className="text-sm text-muted-foreground mt-1">
          Luyện tập nhanh 5–30 câu nhận giải thích ngay sau từng câu trả lời và
          tự động cập nhật hồ sơ năng lực.
        </p>
      </div>

      <AdaptivePracticeLauncher
        isStarting={startMutation.isPending}
        onStart={handleStart}
      />

      <AdaptivePracticeHistoryTable
        data={historyQuery.data}
        isLoading={historyQuery.isLoading}
        isFetching={historyQuery.isFetching}
        isError={historyQuery.isError}
        modeFilter={modeFilter}
        statusFilter={statusFilter}
        page={page}
        limit={limit}
        onModeChange={(mode) => updateUrl({ mode, page: 1 })}
        onStatusChange={(status) => updateUrl({ status, page: 1 })}
        onPageChange={(nextPage) => updateUrl({ page: nextPage })}
        onLimitChange={(nextLimit) => updateUrl({ limit: nextLimit, page: 1 })}
        onRefresh={() => void historyQuery.refetch()}
      />

      <AdaptiveSessionConflictDialog
        conflict={conflict}
        isAbandoning={abandonMutation.isPending}
        onClose={() => setConflict(null)}
        onResumeOldSession={(id) => {
          setConflict(null);
          router.push(`/practice/${id}`);
        }}
        onAbandonAndStartNew={(id) => void handleAbandonAndStart(id)}
      />
    </div>
  );
}
