"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Award, Calendar, CheckCircle2 } from "lucide-react";
import { CodeBadge } from "@/components/common/code-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatDateVN } from "@/lib/date-format";
import { LatestPlacementResult } from "@/types/placement-test";

export interface LatestPlacementResultCardProps {
  result: LatestPlacementResult;
}

export function LatestPlacementResultCard({
  result,
}: LatestPlacementResultCardProps) {
  const hasTotalScore = result.totalScore !== null;

  return (
    <Card className="rounded-2xl border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CheckCircle2
            className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0"
            aria-hidden="true"
          />
          <h2 className="text-base font-bold text-foreground">
            Kết quả đánh giá đầu vào gần nhất
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/exam-attempts/${result.attemptCode}/result`}
            className="inline-flex items-center gap-1 hover:opacity-85 transition-opacity"
            title="Xem chi tiết báo cáo điểm số"
          >
            <CodeBadge code={result.attemptCode} />
          </Link>
          {result.submittedAt && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              {formatDateVN(result.submittedAt)}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {hasTotalScore ? (
          <div className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">Tổng điểm TOEIC</p>
            <p className="font-mono text-2xl font-extrabold tabular-nums text-primary mt-0.5">
              {result.totalScore}
              <span className="text-xs font-normal text-muted-foreground ml-1">
                / 990
              </span>
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">Độ chính xác</p>
            <p className="font-mono text-2xl font-extrabold tabular-nums text-primary mt-0.5">
              {result.accuracyPercentage !== null
                ? `${result.accuracyPercentage}%`
                : "—"}
            </p>
          </div>
        )}

        <div className="rounded-xl border border-border bg-card p-3.5">
          <p className="text-xs text-muted-foreground">Listening</p>
          <p className="font-mono text-xl font-bold tabular-nums text-foreground mt-0.5">
            {result.listeningScore !== null ? result.listeningScore : "—"}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-3.5">
          <p className="text-xs text-muted-foreground">Reading</p>
          <p className="font-mono text-xl font-bold tabular-nums text-foreground mt-0.5">
            {result.readingScore !== null ? result.readingScore : "—"}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-3.5">
          <p className="text-xs text-muted-foreground">Tỷ lệ đúng</p>
          <p className="font-mono text-xl font-bold tabular-nums text-foreground mt-0.5">
            {result.accuracyPercentage !== null
              ? `${result.accuracyPercentage}%`
              : "—"}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
        <Button asChild variant="default" className="min-h-[44px] cursor-pointer">
          <Link href="/competency">
            <Award className="w-4 h-4 mr-1.5" aria-hidden="true" />
            Xem Hồ sơ năng lực
          </Link>
        </Button>
        <Button asChild variant="outline" className="min-h-[44px] cursor-pointer">
          <Link href={`/exam-attempts/${result.attemptCode}/result`}>
            Xem báo cáo chi tiết
            <ArrowRight className="w-4 h-4 ml-1.5" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </Card>
  );
}
