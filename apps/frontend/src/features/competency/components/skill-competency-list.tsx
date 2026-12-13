"use client";

import React, { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { formatDateVN } from "@/lib/date-format";
import { cn } from "@/lib/utils";
import { SkillCompetencyItem } from "@/types/competency";
import { CompetencyLevelBadge } from "./competency-level-badge";
import { MasteryProgressBar } from "./mastery-progress-bar";

type SkillFilter = "all" | "weak" | "strong";

export interface SkillCompetencyListProps {
  skills: SkillCompetencyItem[];
}

export function SkillCompetencyList({ skills }: SkillCompetencyListProps) {
  const [filter, setFilter] = useState<SkillFilter>("all");

  const filtered = useMemo(() => {
    if (filter === "weak") {
      return skills.filter((s) => s.level === "weak" || s.level === "developing");
    }
    if (filter === "strong") {
      return skills.filter(
        (s) => s.level === "proficient" || s.level === "mastered"
      );
    }
    return skills;
  }, [skills, filter]);

  return (
    <Card className="rounded-2xl border-border bg-card p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-foreground">
            Năng lực theo kỹ năng chi tiết ({skills.length})
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Sắp xếp ưu tiên từ kỹ năng cần cải thiện nhất đến thành thạo nhất.
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-xl bg-muted p-1 self-start sm:self-auto">
          {(
            [
              ["all", "Tất cả"],
              ["weak", "Cần cải thiện"],
              ["strong", "Khá / Thành thạo"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={cn(
                "min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer",
                filter === key
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-8">
          Chưa có kỹ năng nào thuộc nhóm lọc này.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((skill) => {
            const pct = Math.round(skill.masteryScore * 1000) / 10;
            return (
              <div
                key={skill.skillId}
                className="rounded-xl border border-border bg-muted/20 p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-foreground truncate">
                      {skill.skillName}
                    </p>
                    <p className="text-[11px] font-mono text-muted-foreground">
                      {skill.skillCode}
                    </p>
                  </div>
                  <CompetencyLevelBadge level={skill.level} />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">
                      Đúng{" "}
                      <strong className="font-mono tabular-nums text-foreground">
                        {skill.correctCount}/{skill.totalQuestions}
                      </strong>{" "}
                      câu
                    </span>
                    <span className="font-mono font-bold tabular-nums text-foreground">
                      {pct.toFixed(1)}%
                    </span>
                  </div>
                  <MasteryProgressBar
                    value={skill.masteryScore}
                    level={skill.level}
                    label={`${skill.skillName}: ${pct.toFixed(1)}% thành thạo`}
                  />
                </div>

                <p className="text-[11px] text-muted-foreground">
                  Luyện gần nhất: {formatDateVN(skill.lastPracticedAt)}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
