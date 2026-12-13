"use client";

import React from "react";
import { Flame } from "lucide-react";
import { cn } from "@/lib/utils";
import { AdaptivePracticeMode } from "@/types/adaptive-practice";
import { RoadmapItemStatus } from "@/types/study-roadmap";

const MODE_META: Record<
  AdaptivePracticeMode,
  { label: string; className: string }
> = {
  daily_recommended: {
    label: "Đề xuất hàng ngày",
    className:
      "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800",
  },
  part_focus: {
    label: "Luyện theo Part",
    className:
      "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
  },
  review_due: {
    label: "Ôn tập lỗi sai",
    className:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  },
  roadmap_item: {
    label: "Nhiệm vụ lộ trình",
    className:
      "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800",
  },
};

export function PracticeModeBadge({
  mode,
  className,
}: {
  mode: AdaptivePracticeMode;
  className?: string;
}) {
  const cfg = MODE_META[mode] ?? MODE_META.daily_recommended;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        cfg.className,
        className
      )}
    >
      {cfg.label}
    </span>
  );
}

const BOX_STYLES: Record<number, { label: string; className: string }> = {
  1: {
    label: "Hộp 1 • Hằng ngày",
    className:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
  },
  2: {
    label: "Hộp 2 • 3 ngày",
    className:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  },
  3: {
    label: "Hộp 3 • 7 ngày",
    className:
      "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
  },
  4: {
    label: "Hộp 4 • 14 ngày",
    className:
      "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800",
  },
  5: {
    label: "Hộp 5 • Thành thạo",
    className:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  },
};

export function LeitnerBoxBadge({
  boxLevel,
  className,
}: {
  boxLevel: number;
  className?: string;
}) {
  const cfg = BOX_STYLES[boxLevel] ?? BOX_STYLES[1];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        cfg.className,
        className
      )}
    >
      {cfg.label}
    </span>
  );
}

const ROADMAP_STATUS_META: Record<
  RoadmapItemStatus,
  { label: string; className: string }
> = {
  pending: {
    label: "Chưa học",
    className:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
  in_progress: {
    label: "Đang học",
    className:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
  },
  completed: {
    label: "Hoàn thành",
    className:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  },
  skipped: {
    label: "Bỏ qua",
    className:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  },
};

export function RoadmapItemStatusBadge({
  status,
  className,
}: {
  status: RoadmapItemStatus;
  className?: string;
}) {
  const cfg = ROADMAP_STATUS_META[status] ?? ROADMAP_STATUS_META.pending;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        cfg.className,
        className
      )}
    >
      {cfg.label}
    </span>
  );
}

export function StreakFlameBadge({
  days,
  studiedToday,
  className,
}: {
  days: number;
  studiedToday: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold font-mono tabular-nums",
        studiedToday && days > 0
          ? "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800"
          : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
        className
      )}
    >
      <Flame
        className={cn(
          "w-3.5 h-3.5",
          studiedToday && days > 0
            ? "text-orange-500 fill-orange-500"
            : "text-slate-400"
        )}
        aria-hidden="true"
      />
      {days} ngày liên tục
    </span>
  );
}
