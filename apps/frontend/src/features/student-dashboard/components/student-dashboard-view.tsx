"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Compass,
  Play,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  PracticeModeBadge,
  RoadmapItemStatusBadge,
} from "@/features/adaptive-practice/components/adaptive-badges";
import { StudyStreakCard } from "@/features/student-dashboard/components/study-streak-card";
import { useStudentDashboard } from "@/hooks/use-student-dashboard";
import { formatDateTimeVN } from "@/lib/date-format";
import { cn } from "@/lib/utils";

function formatRemainingMinutes(seconds: number): string {
  const mins = Math.max(1, Math.ceil(seconds / 60));
  return `${mins} phút còn lại`;
}

export function StudentDashboardView() {
  const { data, isLoading, isFetching, isError, refetch } =
    useStudentDashboard();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-24 animate-pulse rounded-2xl bg-muted" />
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="h-64 animate-pulse rounded-2xl bg-muted lg:col-span-7" />
          <div className="h-64 animate-pulse rounded-2xl bg-muted lg:col-span-5" />
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="h-56 animate-pulse rounded-2xl bg-muted" />
          <div className="h-56 animate-pulse rounded-2xl bg-muted" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="rounded-2xl border border-destructive/40 bg-card p-8 text-center shadow-sm">
        <p className="text-sm font-semibold text-destructive">
          Không thể tải bảng điều khiển học tập.
        </p>
        <button
          type="button"
          onClick={() => refetch()}
          className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Thử lại
        </button>
      </div>
    );
  }

  const {
    goalProgress,
    competencySummary,
    studyStreak,
    todayPlan,
    activeSessions,
    recentActivities,
  } = data;

  const isColdStart = !goalProgress.hasGoal && !todayPlan.activeRoadmap;

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Tổng quan học tập
          </h1>
          <p className="text-sm text-muted-foreground">
            Theo dõi mục tiêu điểm TOEIC, chuỗi học tập và kế hoạch hôm nay của
            bạn.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/practice"
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            Luyện tập ngay
          </Link>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-accent disabled:opacity-60"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", isFetching && "animate-spin")}
              aria-hidden="true"
            />
            Làm mới
          </button>
        </div>
      </div>

      {/* Quick Resume Banners */}
      {(activeSessions.inProgressExamAttempt ||
        activeSessions.inProgressAdaptivePractice) && (
        <div className="grid gap-3 md:grid-cols-2">
          {activeSessions.inProgressExamAttempt && (
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-500">
                  Bài thi đang làm dở
                </p>
                <p className="truncate text-sm font-bold text-foreground">
                  {activeSessions.inProgressExamAttempt.examTitle}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatRemainingMinutes(
                    activeSessions.inProgressExamAttempt.remainingSeconds
                  )}
                </p>
              </div>
              <Link
                href={`/exam-attempts/${activeSessions.inProgressExamAttempt.attemptId}`}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
              >
                Tiếp tục thi
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          {activeSessions.inProgressAdaptivePractice && (
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-primary/35 bg-primary/10 p-4">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-primary">
                    Phiên luyện tập đang mở
                  </span>
                  <PracticeModeBadge
                    mode={activeSessions.inProgressAdaptivePractice.mode}
                  />
                </div>
                <p className="font-mono text-xs tabular-nums text-foreground">
                  Đã trả lời{" "}
                  <strong>
                    {activeSessions.inProgressAdaptivePractice.answeredCount} /{" "}
                    {activeSessions.inProgressAdaptivePractice.totalQuestions}
                  </strong>{" "}
                  câu
                </p>
              </div>
              <Link
                href={`/practice/${activeSessions.inProgressAdaptivePractice.sessionId}`}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90"
              >
                Tiếp tục luyện
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Cold Start 3-Step Onboarding Checklist */}
      {isColdStart ? (
        <section
          aria-label="Hướng dẫn bắt đầu học tập"
          className="rounded-2xl border border-primary/30 bg-card p-6 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-primary p-2.5 text-primary-foreground shadow-sm">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground">
                Chào mừng bạn đến với TOEIC Path AI!
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Hoàn thành 3 bước nhanh dưới đây để hệ thống thiết kế lộ trình
                học tập cá nhân hóa cho riêng bạn.
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <div className="flex flex-col justify-between rounded-xl border border-border bg-muted/30 p-4">
              <div>
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-primary/15 font-mono text-xs font-bold text-primary">
                  1
                </span>
                <h3 className="mt-3 text-sm font-bold text-foreground">
                  Thiết lập mục tiêu TOEIC
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Chọn điểm mục tiêu, ngày thi dự kiến và thời gian học mỗi
                  ngày.
                </p>
              </div>
              <Link
                href="/learning-goal"
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
              >
                Thiết lập mục tiêu
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-border bg-muted/30 p-4">
              <div>
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-sky-500/15 font-mono text-xs font-bold text-sky-500">
                  2
                </span>
                <h3 className="mt-3 text-sm font-bold text-foreground">
                  Làm bài đánh giá đầu vào
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Đo lường chính xác trình độ Listening &amp; Reading hiện tại
                  của bạn.
                </p>
              </div>
              <Link
                href="/placement-test"
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-sky-500 hover:underline"
              >
                Làm Placement Test
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-border bg-muted/30 p-4">
              <div>
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500/15 font-mono text-xs font-bold text-emerald-500">
                  3
                </span>
                <h3 className="mt-3 text-sm font-bold text-foreground">
                  Tạo lộ trình học tập AI
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Nhận kế hoạch học từng tuần tập trung vào các Part còn yếu.
                </p>
              </div>
              <Link
                href="/learning-path"
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-500 hover:underline"
              >
                Khởi tạo lộ trình
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>
      ) : (
        /* Active Dashboard Hero Row (7:5 asymmetric) */
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left 7 cols: Today's Plan + Review Reminder */}
          <section className="flex flex-col justify-between space-y-5 rounded-2xl border border-border bg-card p-5 shadow-sm lg:col-span-7">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Compass
                    className="h-5 w-5 text-primary"
                    aria-hidden="true"
                  />
                  <h2 className="text-base font-bold text-foreground">
                    Kế hoạch hôm nay
                  </h2>
                </div>
                <Link
                  href="/learning-path"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Xem toàn bộ lộ trình
                </Link>
              </div>

              {todayPlan.activeRoadmap ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/50 px-3.5 py-2.5">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {todayPlan.activeRoadmap.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Tuần hiện tại: Tuần{" "}
                        {todayPlan.activeRoadmap.currentWeekNumber}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-bold tabular-nums text-primary">
                      {Math.round(todayPlan.activeRoadmap.completionPercentage)}%
                    </span>
                  </div>

                  {todayPlan.activeRoadmap.nextPendingItems.length > 0 ? (
                    <ul className="space-y-2">
                      {todayPlan.activeRoadmap.nextPendingItems
                        .slice(0, 3)
                        .map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center justify-between gap-3 rounded-xl border border-border px-3.5 py-2.5 transition-colors hover:bg-accent/50"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-foreground">
                                {item.title}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Tuần {item.weekNumber} • ~{item.estimatedMinutes}{" "}
                                phút
                              </p>
                            </div>
                            <RoadmapItemStatusBadge status={item.status} />
                          </li>
                        ))}
                    </ul>
                  ) : (
                    <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-3 text-xs font-medium text-emerald-500">
                      Bạn đã hoàn thành toàn bộ nhiệm vụ hiện tại trong lộ trình!
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-border p-4 text-center">
                  <p className="text-sm font-medium text-foreground">
                    Bạn chưa có lộ trình học tập nào đang hoạt động.
                  </p>
                  <Link
                    href="/learning-path"
                    className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                  >
                    Tạo lộ trình học tập ngay
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </div>

            {/* Spaced Repetition Review Reminder */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
              <div className="flex items-center gap-3">
                <CalendarClock
                  className="h-5 w-5 text-amber-500"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-xs font-bold text-foreground">
                    Ôn tập ngắt quãng hôm nay:{" "}
                    <span className="font-mono tabular-nums text-amber-500">
                      {todayPlan.reviewSummary.totalDueCount} câu
                    </span>
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {todayPlan.reviewSummary.overdueCount} quá hạn •{" "}
                    {todayPlan.reviewSummary.dueTodayCount} đến hạn hôm nay
                  </p>
                </div>
              </div>
              <Link
                href="/review-schedule"
                className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                Ôn tập ngay
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </section>

          {/* Right 5 cols: Study Streak Card */}
          <div className="lg:col-span-5">
            <StudyStreakCard streak={studyStreak} />
          </div>
        </div>
      )}

      {/* Goal Progress & Competency Summary Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Goal Progress */}
        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Target className="h-5 w-5 text-primary" aria-hidden="true" />
              <h2 className="text-base font-bold text-foreground">
                Tiến độ mục tiêu TOEIC
              </h2>
            </div>
            <Link
              href="/learning-goal"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Chỉnh sửa
            </Link>
          </div>

          {goalProgress.hasGoal ? (
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-border bg-muted/40 p-3">
                  <p className="text-[11px] text-muted-foreground">
                    Điểm hiện tại
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold tabular-nums text-foreground">
                    {goalProgress.effectiveCurrentScore !== null
                      ? goalProgress.effectiveCurrentScore
                      : "Chưa có"}
                  </p>
                </div>
                <div className="rounded-xl border border-primary/30 bg-primary/10 p-3">
                  <p className="text-[11px] text-primary">Mục tiêu</p>
                  <p className="mt-1 font-mono text-xl font-bold tabular-nums text-primary">
                    {goalProgress.targetScore ?? "—"}
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-muted/40 p-3">
                  <p className="text-[11px] text-muted-foreground">Còn lại</p>
                  <p className="mt-1 font-mono text-xl font-bold tabular-nums text-foreground">
                    {goalProgress.daysRemaining !== null
                      ? `${goalProgress.daysRemaining} ngày`
                      : "—"}
                  </p>
                </div>
              </div>

              {goalProgress.progressPercentage !== null && (
                <div>
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">
                      Mức độ hoàn thành mục tiêu
                    </span>
                    <span className="font-mono font-bold tabular-nums text-foreground">
                      {Math.round(goalProgress.progressPercentage)}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        "h-full rounded-full",
                        goalProgress.isTargetAchieved
                          ? "bg-emerald-500"
                          : "bg-primary"
                      )}
                      style={{
                        width: `${Math.min(100, Math.max(0, goalProgress.progressPercentage))}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {goalProgress.shouldTakePlacementTest && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2.5 text-xs text-foreground">
                  <span>
                    Làm Placement Test để xác định chính xác điểm hiện tại.
                  </span>
                  <Link
                    href="/placement-test"
                    className="shrink-0 font-semibold text-sky-500 underline"
                  >
                    Làm ngay
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-border p-5 text-center">
              <p className="text-sm text-muted-foreground">
                Bạn chưa thiết lập mục tiêu điểm TOEIC.
              </p>
              <Link
                href="/learning-goal"
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
              >
                Thiết lập ngay
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </section>

        {/* Competency Summary (Partial-Null Safe) */}
        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-primary" aria-hidden="true" />
              <h2 className="text-base font-bold text-foreground">
                Hồ sơ năng lực ước tính
              </h2>
            </div>
            <Link
              href="/competency"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Xem chi tiết
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-border bg-muted/40 p-3">
              <p className="text-[11px] text-muted-foreground">
                Tổng điểm ước tính
              </p>
              <p className="mt-1 font-mono text-lg font-bold tabular-nums text-foreground">
                {competencySummary.estimatedTotalScore !== null
                  ? competencySummary.estimatedTotalScore
                  : "Chưa đủ dữ liệu"}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-3">
              <p className="text-[11px] text-muted-foreground">Listening</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-sky-500">
                {competencySummary.estimatedListeningScore !== null
                  ? competencySummary.estimatedListeningScore
                  : "—"}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-3">
              <p className="text-[11px] text-muted-foreground">Reading</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-500">
                {competencySummary.estimatedReadingScore !== null
                  ? competencySummary.estimatedReadingScore
                  : "—"}
              </p>
            </div>
          </div>

          {competencySummary.topWeakParts.length > 0 ? (
            <div className="mt-4 space-y-2">
              <p className="text-xs font-semibold text-muted-foreground">
                Part cần cải thiện ưu tiên:
              </p>
              <div className="flex flex-wrap gap-2">
                {competencySummary.topWeakParts.slice(0, 3).map((part) => (
                  <span
                    key={part.partNumber}
                    className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/35 bg-rose-500/10 px-3 py-1 text-xs font-semibold text-rose-500"
                  >
                    <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                    Part {part.partNumber} •{" "}
                    <span className="font-mono tabular-nums">
                      {Math.round(part.masteryScore * 100)}%
                    </span>
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <p className="mt-4 text-xs text-muted-foreground">
              Hoàn thành thêm các phiên luyện tập để hệ thống phân tích điểm
              mạnh &amp; điểm yếu theo từng Part.
            </p>
          )}
        </section>
      </div>

      {/* Recent Activities */}
      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ClipboardList
              className="h-5 w-5 text-primary"
              aria-hidden="true"
            />
            <h2 className="text-base font-bold text-foreground">
              Hoạt động gần đây
            </h2>
          </div>
          <Link
            href="/practice"
            className="text-xs font-semibold text-primary hover:underline"
          >
            Xem lịch sử luyện tập
          </Link>
        </div>

        {recentActivities.length === 0 ? (
          <div className="mt-4 rounded-xl border border-border bg-muted/30 p-6 text-center">
            <BookOpen className="mx-auto h-7 w-7 text-muted-foreground" />
            <p className="mt-2 text-sm text-muted-foreground">
              Chưa có hoạt động học tập nào gần đây.
            </p>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {recentActivities.map((act) => {
              const href =
                act.activityType === "exam_attempt"
                  ? `/exam-attempts/${act.id}`
                  : `/practice/${act.id}`;
              return (
                <li
                  key={`${act.activityType}-${act.id}`}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={cn(
                        "mt-0.5 rounded-lg p-2",
                        act.activityType === "exam_attempt"
                          ? "bg-sky-500/15 text-sky-500"
                          : "bg-primary/15 text-primary"
                      )}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <Link
                        href={href}
                        className="text-sm font-semibold text-foreground hover:text-primary"
                      >
                        {act.title}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {act.activityType === "exam_attempt"
                          ? "Đề thi TOEIC"
                          : "Luyện tập thích ứng"}{" "}
                        • {act.questionsCount} câu •{" "}
                        <span className="font-mono tabular-nums">
                          {formatDateTimeVN(act.completedAt)}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 pl-11 sm:pl-0">
                    {act.totalScore !== null && (
                      <span className="rounded-full bg-primary/15 px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums text-primary">
                        {act.totalScore} điểm
                      </span>
                    )}
                    {act.accuracyPercentage !== null && (
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums text-emerald-500">
                        {Math.round(act.accuracyPercentage)}% đúng
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
