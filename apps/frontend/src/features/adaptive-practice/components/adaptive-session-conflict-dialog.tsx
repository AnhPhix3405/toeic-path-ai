"use client";

import React from "react";
import { AlertTriangle, Loader2, Play, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AdaptiveSessionConflictData } from "@/types/adaptive-practice";
import { PracticeModeBadge } from "./adaptive-badges";

export interface AdaptiveSessionConflictDialogProps {
  conflict: AdaptiveSessionConflictData | null;
  isAbandoning: boolean;
  onClose: () => void;
  onResumeOldSession: (sessionId: string) => void;
  onAbandonAndStartNew: (sessionId: string) => void;
}

export function AdaptiveSessionConflictDialog({
  conflict,
  isAbandoning,
  onClose,
  onResumeOldSession,
  onAbandonAndStartNew,
}: AdaptiveSessionConflictDialogProps) {
  return (
    <Dialog open={Boolean(conflict)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg rounded-2xl">
        {conflict && (
          <>
            <DialogHeader className="space-y-2">
              <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
                <DialogTitle className="text-base font-bold">
                  Bạn đang có một phiên luyện tập chưa hoàn thành
                </DialogTitle>
              </div>
              <DialogDescription className="text-xs text-muted-foreground">
                Hãy tiếp tục phiên luyện tập đang mở hoặc hủy phiên cũ để bắt
                đầu phiên mới.
              </DialogDescription>
            </DialogHeader>

            <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Chế độ phiên cũ</span>
                <PracticeModeBadge mode={conflict.mode} />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Tiến độ đã làm</span>
                <strong className="font-mono tabular-nums text-foreground">
                  {conflict.answeredCount} / {conflict.totalQuestions} câu
                </strong>
              </div>
            </div>

            <DialogFooter className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={isAbandoning}
                onClick={() => onResumeOldSession(conflict.id)}
                className="min-h-[44px] cursor-pointer"
              >
                <Play className="w-4 h-4 mr-1.5" aria-hidden="true" />
                Tiếp tục phiên cũ
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={isAbandoning}
                onClick={() => onAbandonAndStartNew(conflict.id)}
                className="min-h-[44px] cursor-pointer"
              >
                {isAbandoning ? (
                  <>
                    <Loader2
                      className="w-4 h-4 mr-1.5 animate-spin"
                      aria-hidden="true"
                    />
                    Đang hủy...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4 mr-1.5" aria-hidden="true" />
                    Hủy phiên cũ & mở mới
                  </>
                )}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
