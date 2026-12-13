"use client";

import React from "react";
import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { CompetencyLevel } from "@/types/competency";

const LEVEL_STYLES: Record<
  CompetencyLevel,
  { label: string; className: string }
> = {
  weak: {
    label: "Cần cải thiện",
    className:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
  },
  developing: {
    label: "Đang phát triển",
    className:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  },
  proficient: {
    label: "Khá vững",
    className:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
  },
  mastered: {
    label: "Thành thạo",
    className:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  },
};

export interface CompetencyLevelBadgeProps {
  level: CompetencyLevel;
  className?: string;
}

export function CompetencyLevelBadge({
  level,
  className,
}: CompetencyLevelBadgeProps) {
  const cfg = LEVEL_STYLES[level] ?? LEVEL_STYLES.developing;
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

export interface ScoreDeltaBadgeProps {
  delta: number | null;
  suffix?: string;
  className?: string;
}

export function ScoreDeltaBadge({
  delta,
  suffix = "",
  className,
}: ScoreDeltaBadgeProps) {
  if (delta === null || delta === undefined) {
    return (
      <span className="text-xs font-mono text-muted-foreground">—</span>
    );
  }

  if (delta > 0) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 text-xs font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-300",
          className
        )}
      >
        <TrendingUp className="w-3 h-3 shrink-0" aria-hidden="true" />
        +{delta}
        {suffix}
      </span>
    );
  }

  if (delta < 0) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-2 py-0.5 text-xs font-mono font-semibold tabular-nums text-rose-700 dark:text-rose-300",
          className
        )}
      >
        <TrendingDown className="w-3 h-3 shrink-0" aria-hidden="true" />
        {delta}
        {suffix}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-xs font-mono font-semibold tabular-nums text-slate-600 dark:text-slate-300",
        className
      )}
    >
      <Minus className="w-3 h-3 shrink-0" aria-hidden="true" />
      0{suffix}
    </span>
  );
}
