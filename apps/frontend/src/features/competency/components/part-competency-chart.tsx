"use client";

import React from "react";
import { BookOpen, Headphones } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PartCompetencyItem } from "@/types/competency";
import { CompetencyLevelBadge } from "./competency-level-badge";
import { MasteryProgressBar } from "./mastery-progress-bar";

export interface PartCompetencyChartProps {
  parts: PartCompetencyItem[];
}

export function PartCompetencyChart({ parts }: PartCompetencyChartProps) {
  const listeningParts = parts.filter((p) => p.skillType === "listening");
  const readingParts = parts.filter((p) => p.skillType === "reading");

  const renderGroup = (
    title: string,
    icon: React.ReactNode,
    items: PartCompetencyItem[]
  ) => (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm font-bold text-foreground">
        {icon}
        <span>{title}</span>
      </div>
      <div className="space-y-3">
        {items.map((part) => {
          const pct = Math.round(part.masteryScore * 1000) / 10;
          return (
            <div
              key={part.partId}
              className="rounded-xl border border-border bg-muted/20 p-3.5 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">
                    <span className="sm:hidden font-mono">
                      P{part.partNumber}
                    </span>
                    <span className="hidden sm:inline">{part.partName}</span>
                  </p>
                  <p className="text-xs text-muted-foreground sm:hidden truncate">
                    {part.partName}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-sm font-bold tabular-nums text-foreground">
                    {pct.toFixed(1)}%
                  </span>
                  <CompetencyLevelBadge level={part.level} />
                </div>
              </div>

              <MasteryProgressBar
                value={part.masteryScore}
                level={part.level}
                label={`${part.partName}: ${pct.toFixed(1)}% thành thạo`}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                  <span>
                    Đúng:{" "}
                    <strong className="text-emerald-700 dark:text-emerald-400">
                      {part.correctCount}
                    </strong>
                  </span>
                  <span>
                    Sai:{" "}
                    <strong className="text-rose-700 dark:text-rose-400">
                      {part.wrongCount}
                    </strong>
                  </span>
                  <span>
                    Bỏ trống: <strong>{part.skippedCount}</strong>
                  </span>
                </div>
                <span>
                  TB:{" "}
                  <strong className="font-mono tabular-nums text-foreground">
                    {part.avgTimeSeconds.toFixed(1)}s
                  </strong>
                  /câu
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <Card className="rounded-2xl border-border bg-card p-5 sm:p-6 shadow-sm space-y-6">
      <div>
        <h2 className="text-base font-bold text-foreground">
          Bản đồ năng lực 7 Part TOEIC
        </h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Tỷ lệ thành thạo và tốc độ làm bài trên từng phần thi Listening &
          Reading.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {renderGroup(
          "Listening (Part 1 – 4)",
          <Headphones className="w-4 h-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />,
          listeningParts
        )}
        {renderGroup(
          "Reading (Part 5 – 7)",
          <BookOpen className="w-4 h-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />,
          readingParts
        )}
      </div>
    </Card>
  );
}
