"use client";

import React from "react";
import { Award, CheckCircle2, Clock } from "lucide-react";
import { StreakFlameBadge } from "@/features/adaptive-practice/components/adaptive-badges";
import { cn } from "@/lib/utils";
import { StudyStreak } from "@/types/student-dashboard";

function formatShortDay(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

export function StudyStreakCard({ streak }: { streak: StudyStreak }) {
  const dailyTarget = Math.max(1, streak.dailyTargetMinutes || 30);
  const progressPct = Math.min(
    100,
    Math.round((streak.todayStudyMinutes / dailyTarget) * 100)
  );
  const maxMinutes = Math.max(
    dailyTarget,
    ...streak.last7Days.map((d) => d.studyMinutes),
    10
  );

  return (
    <section
      aria-label="Chuỗi ngày học tập"
      className="flex h-full flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-sm"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-foreground">
            Chuỗi học tập 7 ngày
          </h2>
          <StreakFlameBadge
            days={streak.currentStreakDays}
            studiedToday={streak.studiedToday}
          />
        </div>

        {/* Today progress bar */}
        <div className="rounded-xl border border-border bg-muted/40 p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-muted-foreground">
              <Clock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Mục tiêu hôm nay
            </span>
            <span className="font-mono font-bold tabular-nums text-foreground">
              {streak.todayStudyMinutes} / {dailyTarget} phút
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="Tiến độ thời gian học hôm nay"
            aria-valuenow={streak.todayStudyMinutes}
            aria-valuemin={0}
            aria-valuemax={dailyTarget}
            className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted"
          >
            <div
              className={cn(
                "h-full rounded-full transition-all duration-300",
                streak.todayGoalCompleted ? "bg-emerald-500" : "bg-primary"
              )}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              {streak.todayGoalCompleted ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  Đã đạt mục tiêu ngày!
                </>
              ) : (
                `Còn ${Math.max(0, dailyTarget - streak.todayStudyMinutes)} phút để đạt mục tiêu`
              )}
            </span>
            <span className="inline-flex items-center gap-1 font-medium">
              <Award className="h-3.5 w-3.5 text-amber-500" />
              Kỷ lục:{" "}
              <strong className="font-mono tabular-nums text-foreground">
                {streak.longestStreakDays} ngày
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* 7-day bar chart */}
      <div className="mt-5">
        <div
          className="grid grid-cols-7 items-end gap-2"
          style={{ height: "112px" }}
        >
          {streak.last7Days.map((day, idx) => {
            const heightPct = Math.max(
              day.studyMinutes > 0 ? 14 : 6,
              Math.round((day.studyMinutes / maxMinutes) * 100)
            );
            const shortLabel = formatShortDay(day.date);
            const isToday = idx === streak.last7Days.length - 1;
            return (
              <div
                key={day.date}
                className="flex h-full flex-col items-center justify-end gap-1.5"
              >
                <div className="flex w-full flex-1 items-end justify-center">
                  <div
                    role="img"
                    aria-label={`${shortLabel}: ${day.studyMinutes} phút, ${day.questionsAnswered} câu`}
                    title={`${shortLabel}: ${day.studyMinutes} phút (${day.questionsAnswered} câu)`}
                    className={cn(
                      "w-full max-w-[26px] rounded-t-md transition-all",
                      day.isActive ? "bg-primary" : "bg-muted",
                      isToday &&
                        "ring-2 ring-primary/50 ring-offset-1 ring-offset-card"
                    )}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
                <span
                  className={cn(
                    "font-mono text-[10px] tabular-nums",
                    isToday
                      ? "font-bold text-primary"
                      : "text-muted-foreground"
                  )}
                >
                  {shortLabel}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
