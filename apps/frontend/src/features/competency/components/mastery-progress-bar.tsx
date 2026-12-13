"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { CompetencyLevel } from "@/types/competency";

const BAR_COLORS: Record<CompetencyLevel, string> = {
  weak: "bg-rose-500 dark:bg-rose-400",
  developing: "bg-amber-500 dark:bg-amber-400",
  proficient: "bg-blue-600 dark:bg-blue-400",
  mastered: "bg-emerald-500 dark:bg-emerald-400",
};

export interface MasteryProgressBarProps {
  /** Mastery ratio from 0 to 1 */
  value: number;
  level?: CompetencyLevel;
  label: string;
  className?: string;
}

export function MasteryProgressBar({
  value,
  level = "proficient",
  label,
  className,
}: MasteryProgressBarProps) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const percent = Math.round(clamped * 100);

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn(
        "h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800",
        className
      )}
    >
      <div
        className={cn(
          "h-full rounded-full transition-all duration-300 motion-reduce:transition-none",
          BAR_COLORS[level]
        )}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
