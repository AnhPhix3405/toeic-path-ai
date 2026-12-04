"use client";

import React from "react";
import { AlertTriangle, Loader2, XCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export interface AbandonAttemptModalProps {
  isOpen: boolean;
  examTitle?: string;
  attemptCode?: string | null;
  mode?: "full_exam" | "part_practice";
  isAbandoning: boolean;
  onClose: () => void;
  onConfirmAbandon: () => void;
}

export function AbandonAttemptModal({
  isOpen,
  examTitle,
  attemptCode,
  mode = "full_exam",
  isAbandoning,
  onClose,
  onConfirmAbandon,
}: AbandonAttemptModalProps) {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isAbandoning) {
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-md rounded-2xl">
        <DialogHeader className="space-y-2">
          <DialogTitle className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
            Xác nhận hủy phiên làm bài
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-600 dark:text-slate-400">
            Phiên làm bài sẽ kết thúc ngay lập tức mà không chấm điểm và không
            thể khôi phục lại.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          {(examTitle || attemptCode) && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
              {examTitle && (
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 line-clamp-2">
                  {examTitle}
                </p>
              )}
              {attemptCode && (
                <p className="text-xs text-slate-500 font-mono">
                  Mã lượt: {attemptCode}
                </p>
              )}
            </div>
          )}

          <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <span>
              {mode === "full_exam"
                ? "Nếu đề thi có giới hạn số lần làm bài, phiên đã hủy vẫn có thể được tính vào số lượt đã sử dụng. Bạn có thể bắt đầu phiên thi mới sau khi hủy."
                : "Tiến độ của phiên luyện tập hiện tại sẽ bị hủy. Bạn có thể bắt đầu một phiên mới bất cứ lúc nào."}
            </span>
          </div>
        </div>

        <DialogFooter className="flex items-center justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isAbandoning}
            onClick={onClose}
            className="rounded-xl text-xs cursor-pointer"
          >
            Quay lại
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isAbandoning}
            onClick={onConfirmAbandon}
            className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs cursor-pointer"
          >
            {isAbandoning ? (
              <>
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                Đang hủy phiên...
              </>
            ) : (
              <>
                <XCircle className="w-3.5 h-3.5 mr-1.5" />
                Xác nhận hủy phiên
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
