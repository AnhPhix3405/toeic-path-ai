"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Sparkles,
  Target,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatDateVN, getTodayDateUTC } from "@/lib/date-format";
import {
  LearningFocusMode,
  LearningGoalResponse,
} from "@/types/learning-goal";
import { FocusModeBadge } from "./focus-mode-badge";

export interface LearningGoalSummaryCardProps {
  goalResponse: LearningGoalResponse | undefined;
  draftTargetScore: number;
  draftCurrentScore: number | null;
  draftTargetExamDate: string | null;
  draftDailyMinutes: number;
  draftWeeklyDays: number;
  draftFocusMode: LearningFocusMode;
}

function computeDraftDaysRemaining(dateStr: string | null): number | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const todayStr = getTodayDateUTC();
  const [ty, tm, td] = todayStr.split("-").map(Number);
  const [ey, em, ed] = dateStr.split("-").map(Number);
  const diffMs =
    Date.UTC(ey, em - 1, ed) - Date.UTC(ty, tm - 1, td);
  return Math.max(0, Math.round(diffMs / 86_400_000));
}

export function LearningGoalSummaryCard({
  goalResponse,
  draftTargetScore,
  draftCurrentScore,
  draftTargetExamDate,
  draftDailyMinutes,
  draftWeeklyDays,
  draftFocusMode,
}: LearningGoalSummaryCardProps) {
  const estimatedScore =
    goalResponse?.competencySummary.estimatedTotalScore ?? null;
  const effectiveCurrent = estimatedScore ?? draftCurrentScore ?? null;
  const scoreGap =
    effectiveCurrent !== null
      ? Math.max(0, draftTargetScore - effectiveCurrent)
      : null;
  const isAchieved =
    effectiveCurrent !== null && effectiveCurrent >= draftTargetScore;
  const daysRemaining = computeDraftDaysRemaining(draftTargetExamDate);
  const weeklyHours = ((draftDailyMinutes * draftWeeklyDays) / 60).toFixed(1);
  const progressPercent =
    effectiveCurrent !== null && draftTargetScore > 0
      ? Math.min(100, Math.round((effectiveCurrent / draftTargetScore) * 100))
      : 0;
  const shouldTakePlacement =
    goalResponse?.derived.shouldTakePlacementTest ?? true;

  return (
    <div className="space-y-4 lg:sticky lg:top-6">
      <Card className="rounded-2xl border-border bg-card p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Tóm tắt mục tiêu
            </p>
            <h2 className="text-lg font-bold text-foreground mt-0.5">
              Lộ trình dự kiến của bạn
            </h2>
          </div>
          <FocusModeBadge mode={draftFocusMode} />
        </div>

        {/* Score highlight */}
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-medium text-muted-foreground">
              Mục tiêu TOEIC
            </span>
            <span className="font-mono text-3xl font-extrabold tabular-nums text-primary">
              {Number.isFinite(draftTargetScore) ? draftTargetScore : "—"}
              <span className="text-sm font-medium text-muted-foreground ml-1">
                / 990
              </span>
            </span>
          </div>

          {effectiveCurrent !== null ? (
            <>
              <div
                role="progressbar"
                aria-label={`Tiến độ hiện tại ${effectiveCurrent} trên ${draftTargetScore} điểm`}
                aria-valuenow={progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2.5 w-full overflow-hidden rounded-full bg-background/80"
              >
                <div
                  className="h-full rounded-full bg-primary transition-all duration-300 motion-reduce:transition-none"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">
                  {estimatedScore !== null
                    ? "Điểm năng lực hiện tại"
                    : "Điểm hiện tại tự ước lượng"}
                  :{" "}
                  <strong className="font-mono tabular-nums text-foreground">
                    {effectiveCurrent}
                  </strong>
                </span>
                {isAchieved ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Đã đạt mục tiêu
                  </span>
                ) : (
                  <span className="font-semibold text-amber-700 dark:text-amber-400 font-mono tabular-nums">
                    Cần tăng +{scoreGap} điểm
                  </span>
                )}
              </div>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">
              Chưa có điểm hiện tại. Hãy nhập điểm ước lượng hoặc làm bài kiểm
              tra đầu vào để đo khoảng cách mục tiêu chính xác.
            </p>
          )}
        </div>

        {/* Weekly commitment & target date */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-border bg-muted/40 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Nhịp độ học</span>
            </div>
            <p className="font-mono text-lg font-bold tabular-nums text-foreground">
              {weeklyHours} giờ/tuần
            </p>
            <p className="text-xs text-muted-foreground">
              {draftDailyMinutes} phút × {draftWeeklyDays} ngày
            </p>
          </div>

          <div className="rounded-xl border border-border bg-muted/40 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Ngày thi dự kiến</span>
            </div>
            <p className="font-mono text-base font-bold tabular-nums text-foreground">
              {draftTargetExamDate ? formatDateVN(draftTargetExamDate) : "Chưa đặt"}
            </p>
            <p className="text-xs text-muted-foreground">
              {daysRemaining !== null
                ? `Còn ${daysRemaining} ngày ôn luyện`
                : "Linh hoạt theo tiến độ"}
            </p>
          </div>
        </div>

        {goalResponse?.hasGoal && goalResponse.goal?.updatedAt && (
          <p className="text-xs text-muted-foreground flex items-center gap-1.5 pt-1 border-t border-border">
            <Target className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              Cập nhật lần cuối: {formatDateVN(goalResponse.goal.updatedAt)}
            </span>
          </p>
        )}
      </Card>

      {shouldTakePlacement && (
        <Card className="rounded-2xl border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/30 p-5 space-y-3">
          <div className="flex items-start gap-2.5">
            <Sparkles
              className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-foreground">
                Xác định trình độ thực tế của bạn
              </h3>
              <p className="text-xs text-muted-foreground">
                Làm bài kiểm tra đầu vào nhanh giúp xác định chính xác điểm mạnh,
                điểm yếu từng Part và đo tiến độ tới mục tiêu{" "}
                <strong className="font-mono">{draftTargetScore}</strong> điểm.
              </p>
            </div>
          </div>
          <Button asChild variant="default" className="w-full min-h-[44px] cursor-pointer">
            <Link href="/placement-test">
              Làm bài đánh giá đầu vào
              <ArrowRight className="w-4 h-4 ml-1.5" aria-hidden="true" />
            </Link>
          </Button>
        </Card>
      )}
    </div>
  );
}
