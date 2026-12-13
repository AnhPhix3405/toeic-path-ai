"use client";

import React from "react";
import { BookOpen, Headphones, Scale } from "lucide-react";
import { cn } from "@/lib/utils";
import { LearningFocusMode } from "@/types/learning-goal";

const FOCUS_CONFIG: Record<
  LearningFocusMode,
  { label: string; icon: React.ComponentType<{ className?: string }>; className: string }
> = {
  balanced: {
    label: "Cân bằng Nghe & Đọc",
    icon: Scale,
    className:
      "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800",
  },
  listening: {
    label: "Tập trung Nghe (Listening)",
    icon: Headphones,
    className:
      "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
  },
  reading: {
    label: "Tập trung Đọc (Reading)",
    icon: BookOpen,
    className:
      "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800",
  },
};

export interface FocusModeBadgeProps {
  mode: LearningFocusMode;
  className?: string;
}

export function FocusModeBadge({ mode, className }: FocusModeBadgeProps) {
  const cfg = FOCUS_CONFIG[mode] ?? FOCUS_CONFIG.balanced;
  const Icon = cfg.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        cfg.className,
        className
      )}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      {cfg.label}
    </span>
  );
}
