"use client";

import React from "react";
import Link from "next/link";
import { Clock, Loader2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RoadmapItemStatusBadge } from "@/features/adaptive-practice/components/adaptive-badges";
import {
  RoadmapItem,
  RoadmapItemStatus,
  RoadmapItemType,
} from "@/types/study-roadmap";

const ITEM_TYPE_LABELS: Record<RoadmapItemType, string> = {
  adaptive_practice: "Luyện tập thích ứng",
  review_due: "Ôn tập lỗi sai",
  mini_test: "Đề thi rút gọn",
  full_test: "Đề thi chuẩn TOEIC",
  placement_test: "Kiểm tra đầu vào",
};

export interface RoadmapItemCardProps {
  item: RoadmapItem;
  isUpdatingStatus: boolean;
  isStartingPractice: boolean;
  onStatusChange: (item: RoadmapItem, nextStatus: RoadmapItemStatus) => void;
  onStartRoadmapPractice: (item: RoadmapItem) => void;
}

export function RoadmapItemCard({
  item,
  isUpdatingStatus,
  isStartingPractice,
  onStatusChange,
  onStartRoadmapPractice,
}: RoadmapItemCardProps) {
  return (
    <div className="rounded-xl border border-border bg-muted/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="space-y-1.5 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-background border border-border px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
            {ITEM_TYPE_LABELS[item.itemType] ?? "Nhiệm vụ học tập"}
          </span>
          <RoadmapItemStatusBadge status={item.status} />
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground font-mono tabular-nums">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            {item.estimatedMinutes} phút
          </span>
        </div>

        <p className="text-sm font-bold text-foreground">{item.title}</p>
        {item.description && (
          <p className="text-xs text-muted-foreground line-clamp-2">
            {item.description}
          </p>
        )}
        {item.targetPartNumbers.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {item.targetPartNumbers.map((p) => (
              <span
                key={p}
                className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-mono font-semibold text-primary"
              >
                Part {p}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <Select
          value={item.status}
          disabled={isUpdatingStatus}
          onValueChange={(val) =>
            onStatusChange(item, val as RoadmapItemStatus)
          }
        >
          <SelectTrigger
            aria-label={`Trạng thái nhiệm vụ ${item.title}`}
            className="h-10 w-auto min-w-[130px] rounded-xl text-xs font-semibold"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="pending">Chưa học</SelectItem>
            <SelectItem value="in_progress">Đang học</SelectItem>
            <SelectItem value="completed">Hoàn thành</SelectItem>
            <SelectItem value="skipped">Bỏ qua</SelectItem>
          </SelectContent>
        </Select>

        {item.itemType === "adaptive_practice" &&
          item.status !== "completed" && (
            <Button
              type="button"
              size="sm"
              disabled={isStartingPractice}
              onClick={() => onStartRoadmapPractice(item)}
              className="min-h-[40px] cursor-pointer"
            >
              {isStartingPractice ? (
                <Loader2
                  className="w-3.5 h-3.5 mr-1.5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Play className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
              )}
              Luyện tập ngay
            </Button>
          )}

        {item.itemType === "review_due" && item.status !== "completed" && (
          <Button
            asChild
            size="sm"
            variant="outline"
            className="min-h-[40px] cursor-pointer"
          >
            <Link href="/review-schedule">Ôn tập ngay</Link>
          </Button>
        )}

        {(item.itemType === "mini_test" || item.itemType === "full_test") &&
          item.status !== "completed" && (
            <Button
              asChild
              size="sm"
              variant="outline"
              className="min-h-[40px] cursor-pointer"
            >
              <Link href="/exams">Làm đề thi</Link>
            </Button>
          )}
      </div>
    </div>
  );
}
