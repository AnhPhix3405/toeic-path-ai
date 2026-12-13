"use client";

import React from "react";
import { Clock, FileQuestion, Loader2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AvailablePlacementExam } from "@/types/placement-test";

export interface PlacementExamCardProps {
  exam: AvailablePlacementExam;
  isStarting: boolean;
  onStartExam: (examId: string) => void;
}

export function PlacementExamCard({
  exam,
  isStarting,
  onStartExam,
}: PlacementExamCardProps) {
  const isExhausted =
    exam.remainingAttempts !== null && exam.remainingAttempts <= 0;

  return (
    <Card className="rounded-2xl border-border bg-card p-5 shadow-sm flex flex-col justify-between gap-4">
      <div className="space-y-3">
        <div className="space-y-1">
          <h3
            className="text-base font-bold text-foreground line-clamp-2"
            title={exam.title}
          >
            {exam.title}
          </h3>
          {exam.description && (
            <p className="text-xs text-muted-foreground line-clamp-2">
              {exam.description}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1 font-medium">
            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <strong className="font-mono tabular-nums text-foreground">
              {exam.durationMinutes}
            </strong>{" "}
            phút
          </span>
          <span className="inline-flex items-center gap-1 font-medium">
            <FileQuestion className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <strong className="font-mono tabular-nums text-foreground">
              {exam.totalQuestions}
            </strong>{" "}
            câu hỏi
          </span>
          {exam.remainingAttempts !== null && (
            <span className="rounded-full bg-muted px-2.5 py-0.5 font-medium text-foreground">
              Còn{" "}
              <strong className="font-mono tabular-nums">
                {exam.remainingAttempts}
              </strong>{" "}
              lượt
            </span>
          )}
        </div>

        {exam.partsSummary.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {exam.partsSummary.map((part) => (
              <span
                key={part.partNumber}
                className="rounded-md border border-border bg-muted/50 px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
              >
                Part {part.partNumber}:{" "}
                <strong className="font-mono tabular-nums text-foreground">
                  {part.questionCount}
                </strong>
              </span>
            ))}
          </div>
        )}
      </div>

      <Button
        type="button"
        variant={isExhausted ? "outline" : "default"}
        disabled={isExhausted || isStarting}
        onClick={() => onStartExam(exam.id)}
        className="w-full min-h-[44px] cursor-pointer"
      >
        {isExhausted ? (
          "Đã hết lượt làm bài"
        ) : isStarting ? (
          <>
            <Loader2 className="w-4 h-4 mr-1.5 animate-spin" aria-hidden="true" />
            Đang khởi tạo...
          </>
        ) : (
          <>
            <Play className="w-4 h-4 mr-1.5" aria-hidden="true" />
            Làm đề này
          </>
        )}
      </Button>
    </Card>
  );
}
