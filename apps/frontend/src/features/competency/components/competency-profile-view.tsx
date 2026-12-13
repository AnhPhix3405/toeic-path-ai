"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useMyCompetencyHistory,
  useMyCompetencyProfile,
} from "@/hooks/use-competency-profile";
import { useMyLearningGoal } from "@/hooks/use-learning-goals";
import { formatDateVN } from "@/lib/date-format";
import { cn } from "@/lib/utils";
import { CompetencyHistoryTable } from "./competency-history-table";
import { CompetencyLevelBadge } from "./competency-level-badge";
import { PartCompetencyChart } from "./part-competency-chart";
import { SkillCompetencyList } from "./skill-competency-list";

type CompetencyTab = "overview" | "history";

function parsePage(raw: string | null): number {
  const n = Number.parseInt(raw ?? "1", 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

function parseLimit(raw: string | null): 10 | 20 {
  return raw === "20" ? 20 : 10;
}

function parseTab(raw: string | null): CompetencyTab {
  return raw === "history" ? "history" : "overview";
}

export function CompetencyProfileView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const activeTab = parseTab(searchParams.get("tab"));
  const page = parsePage(searchParams.get("page"));
  const limit = parseLimit(searchParams.get("limit"));

  const profileQuery = useMyCompetencyProfile();
  const goalQuery = useMyLearningGoal();
  const historyQuery = useMyCompetencyHistory({ page, limit });

  const updateUrlParams = (next: {
    tab?: CompetencyTab;
    page?: number;
    limit?: 10 | 20;
  }) => {
    const params = new URLSearchParams(searchParams.toString());
    const t = next.tab ?? activeTab;
    const p = next.page ?? page;
    const l = next.limit ?? limit;
    params.set("tab", t);
    params.set("page", String(p));
    params.set("limit", String(l));
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  if (profileQuery.isLoading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-44 w-full rounded-2xl" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="h-40 rounded-2xl" />
        </div>
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  }

  if (profileQuery.isError || !profileQuery.data) {
    return (
      <Card className="rounded-2xl border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/30 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Không thể tải hồ sơ năng lực
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Vui lòng thử lại sau giây lát.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => profileQuery.refetch()}
          className="min-h-[44px] cursor-pointer"
        >
          <RefreshCw className="w-4 h-4 mr-1.5" aria-hidden="true" />
          Thử lại
        </Button>
      </Card>
    );
  }

  const profile = profileQuery.data;
  const targetScore = goalQuery.data?.goal?.targetScore ?? null;
  const overallMasteryPct = Math.round(profile.overallMastery * 1000) / 10;
  const overallConfidencePct = Math.round(profile.overallConfidence * 100);

  // Cold Start state
  if (!profile.isInitialized) {
    return (
      <div className="space-y-6">
        <div>
          <div className="flex items-center gap-2">
            <Award className="w-6 h-6 text-primary shrink-0" aria-hidden="true" />
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
              Hồ sơ năng lực TOEIC
            </h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Theo dõi mức độ thành thạo từng Part và kỹ năng của bạn theo thời
            gian thực.
          </p>
        </div>

        <Card className="rounded-2xl border-border bg-card p-8 text-center space-y-5 shadow-sm">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
            <ClipboardCheck className="w-7 h-7 text-primary" aria-hidden="true" />
          </div>
          <div className="space-y-2 max-w-lg mx-auto">
            <h2 className="text-lg font-bold text-foreground">
              Hồ sơ năng lực của bạn chưa được khởi tạo
            </h2>
            <p className="text-sm text-muted-foreground">
              Hoàn thành bài kiểm tra trình độ đầu vào hoặc làm ít nhất 1 đề
              luyện tập để hệ thống phân tích điểm mạnh, điểm yếu trên cả 7 Part
              TOEIC.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button
              asChild
              className="min-h-[44px] w-full sm:w-auto px-6 cursor-pointer"
            >
              <Link href="/placement-test">
                Làm bài kiểm tra đầu vào
                <ArrowRight className="w-4 h-4 ml-1.5" aria-hidden="true" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="min-h-[44px] w-full sm:w-auto px-6 cursor-pointer"
            >
              <Link href="/exams">Luyện đề ngay</Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Award className="w-6 h-6 text-primary shrink-0" aria-hidden="true" />
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
              Hồ sơ năng lực TOEIC
            </h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Tổng hợp từ{" "}
            <strong className="font-mono text-foreground">
              {profile.totalAttemptsProcessed}
            </strong>{" "}
            bài đánh giá (
            <strong className="font-mono text-foreground">
              {profile.totalQuestionsEvaluated}
            </strong>{" "}
            câu hỏi) • Cập nhật: {formatDateVN(profile.updatedAt)}
          </p>
        </div>

        <Button
          asChild
          variant="outline"
          size="sm"
          className="min-h-[40px] self-start sm:self-auto cursor-pointer"
        >
          <Link href="/learning-goal">
            <Target className="w-4 h-4 mr-1.5" aria-hidden="true" />
            {targetScore ? `Mục tiêu: ${targetScore} điểm` : "Đặt mục tiêu"}
          </Link>
        </Button>
      </div>

      {/* Hero Score Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border-primary/25 bg-primary/5 p-5 space-y-1">
          <p className="text-xs font-semibold text-muted-foreground">
            Điểm TOEIC ước lượng
          </p>
          {profile.estimatedTotalScore !== null ? (
            <p className="font-mono text-3xl font-extrabold tabular-nums text-primary">
              {profile.estimatedTotalScore}
              <span className="text-xs font-normal text-muted-foreground ml-1">
                / 990
              </span>
            </p>
          ) : (
            <div className="space-y-0.5">
              <p className="font-mono text-2xl font-extrabold tabular-nums text-primary">
                {overallMasteryPct.toFixed(1)}%
              </p>
              <p className="text-[11px] text-muted-foreground">
                Cần làm đủ Nghe & Đọc để ước lượng tổng điểm
              </p>
            </div>
          )}
        </Card>

        <Card className="rounded-2xl border-border bg-card p-5 space-y-1">
          <p className="text-xs font-semibold text-muted-foreground">
            Listening ước lượng
          </p>
          <p className="font-mono text-2xl font-bold tabular-nums text-foreground">
            {profile.estimatedListeningScore !== null
              ? profile.estimatedListeningScore
              : "Chưa đủ dữ liệu"}
          </p>
          <p className="text-[11px] text-muted-foreground">Thang điểm 5 – 495</p>
        </Card>

        <Card className="rounded-2xl border-border bg-card p-5 space-y-1">
          <p className="text-xs font-semibold text-muted-foreground">
            Reading ước lượng
          </p>
          <p className="font-mono text-2xl font-bold tabular-nums text-foreground">
            {profile.estimatedReadingScore !== null
              ? profile.estimatedReadingScore
              : "Chưa đủ dữ liệu"}
          </p>
          <p className="text-[11px] text-muted-foreground">Thang điểm 5 – 495</p>
        </Card>

        <Card className="rounded-2xl border-border bg-card p-5 space-y-1">
          <p className="text-xs font-semibold text-muted-foreground">
            Mức độ thành thạo chung
          </p>
          <p className="font-mono text-2xl font-bold tabular-nums text-foreground">
            {overallMasteryPct.toFixed(1)}%
          </p>
          <p className="text-[11px] text-muted-foreground">
            Độ tin cậy dữ liệu:{" "}
            <strong className="font-mono text-foreground">
              {overallConfidencePct}%
            </strong>
          </p>
        </Card>
      </div>

      {/* Priority 2: Weak vs Strong Highlights */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="rounded-2xl border-amber-200 dark:border-amber-900 bg-amber-50/40 dark:bg-amber-950/20 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-bold">Trọng tâm cần cải thiện</h2>
            </div>
            <Link
              href="/exams"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Luyện đề ngay →
            </Link>
          </div>
          {profile.weakParts.length === 0 && profile.weakSkills.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Tuyệt vời! Bạn chưa có Part hoặc kỹ năng nào ở mức yếu.
            </p>
          ) : (
            <div className="space-y-2">
              {profile.weakParts.map((p) => (
                <div
                  key={p.partId}
                  className="flex items-center justify-between gap-2 rounded-xl bg-card border border-border px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-foreground truncate">
                    {p.partName}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-bold tabular-nums">
                      {(p.masteryScore * 100).toFixed(0)}%
                    </span>
                    <CompetencyLevelBadge level={p.level} />
                  </div>
                </div>
              ))}
              {profile.weakSkills.slice(0, 3).map((s) => (
                <div
                  key={s.skillId}
                  className="flex items-center justify-between gap-2 rounded-xl bg-card/70 border border-border px-3 py-1.5 text-xs"
                >
                  <span className="text-muted-foreground truncate">
                    Kỹ năng: <strong className="text-foreground">{s.skillName}</strong>
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-rose-700 dark:text-rose-400">
                    {(s.masteryScore * 100).toFixed(0)}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="rounded-2xl border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-5 space-y-3">
          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-bold">Điểm mạnh nổi bật</h2>
          </div>
          {profile.strongParts.length === 0 &&
          profile.strongSkills.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Tiếp tục luyện tập để mở khóa các Part và kỹ năng đạt mức thành
              thạo (≥ 70%).
            </p>
          ) : (
            <div className="space-y-2">
              {profile.strongParts.map((p) => (
                <div
                  key={p.partId}
                  className="flex items-center justify-between gap-2 rounded-xl bg-card border border-border px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-foreground truncate">
                    {p.partName}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-bold tabular-nums">
                      {(p.masteryScore * 100).toFixed(0)}%
                    </span>
                    <CompetencyLevelBadge level={p.level} />
                  </div>
                </div>
              ))}
              {profile.strongSkills.slice(0, 3).map((s) => (
                <div
                  key={s.skillId}
                  className="flex items-center justify-between gap-2 rounded-xl bg-card/70 border border-border px-3 py-1.5 text-xs"
                >
                  <span className="text-muted-foreground truncate">
                    Kỹ năng: <strong className="text-foreground">{s.skillName}</strong>
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {(s.masteryScore * 100).toFixed(0)}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Priority 3: 2 Tabs (Overview vs History) */}
      <div
        role="tablist"
        aria-label="Chế độ xem hồ sơ năng lực"
        className="inline-flex items-center gap-1 rounded-xl bg-muted p-1"
      >
        {(
          [
            ["overview", "Phân tích Part & Kỹ năng"],
            ["history", "Lịch sử biến động"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeTab === key}
            onClick={() => updateUrlParams({ tab: key })}
            className={cn(
              "min-h-[40px] rounded-lg px-4 text-sm font-semibold transition-colors cursor-pointer",
              activeTab === key
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === "overview" ? (
        <div className="space-y-6">
          <PartCompetencyChart parts={profile.partCompetencies} />
          <SkillCompetencyList skills={profile.skillCompetencies} />
        </div>
      ) : (
        <CompetencyHistoryTable
          data={historyQuery.data}
          isLoading={historyQuery.isLoading}
          isFetching={historyQuery.isFetching}
          isError={historyQuery.isError}
          page={page}
          limit={limit}
          onPageChange={(nextPage) => updateUrlParams({ page: nextPage })}
          onLimitChange={(nextLimit) =>
            updateUrlParams({ page: 1, limit: nextLimit })
          }
          onRefresh={() => void historyQuery.refetch()}
        />
      )}
    </div>
  );
}
