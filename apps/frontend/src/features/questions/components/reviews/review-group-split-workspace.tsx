"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Layers,
  Loader2,
  ShieldAlert,
  Sparkles,
  User as UserIcon,
  X,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { QuestionDifficultyBadge } from "@/features/questions/components/question-difficulty-badge";
import { AudioPlayer } from "@/features/media/components/audio-player";
import { ImageLightbox } from "@/features/media/components/image-lightbox";
import { MarkdownContent } from "@/components/common/markdown-content";
import { useQuestionGroupMedia } from "@/hooks/use-media";
import {
  useApproveQuestionGroup,
  useRejectQuestionGroup,
  useRequestRevisionGroup,
} from "@/hooks/use-question-reviews";
import { ReviewGroupQueueItem } from "@/types/question-review";

export interface ReviewGroupSplitWorkspaceProps {
  group: ReviewGroupQueueItem;
  currentUserId?: string;
  currentUserRole?: "student" | "teacher" | "admin";
  onClose: () => void;
  onReviewCompleted: () => void;
}

const OPTION_LABELS = ["A", "B", "C", "D"];

export function ReviewGroupSplitWorkspace({
  group,
  currentUserId,
  currentUserRole = "teacher",
  onClose,
  onReviewCompleted,
}: ReviewGroupSplitWorkspaceProps) {
  const approveMutation = useApproveQuestionGroup();
  const revisionMutation = useRequestRevisionGroup();
  const rejectMutation = useRejectQuestionGroup();

  const { data: groupMedia = [] } = useQuestionGroupMedia(group.id);

  const [emergencyBypass, setEmergencyBypass] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const pendingQuestions = (group.questions || []).filter(
    (q) => q.status === "pending_review"
  );
  const displayQuestions =
    pendingQuestions.length > 0 ? pendingQuestions : group.questions || [];
  const part = displayQuestions[0]?.part;

  const isSelfCreated = Boolean(
    currentUserId &&
      (group.createdBy === currentUserId ||
        pendingQuestions.some((q) => q.createdBy === currentUserId))
  );
  const isAdmin = currentUserRole === "admin";
  const isBlocked = isSelfCreated && !(isAdmin && emergencyBypass);

  const audioItems = groupMedia.filter((m) => m.resourceType === "audio");
  const imageItems = groupMedia.filter((m) => m.resourceType === "image");

  const isSubmitting =
    approveMutation.isPending ||
    revisionMutation.isPending ||
    rejectMutation.isPending;

  const handleApproveGroup = async () => {
    if (isBlocked) return;
    setFeedbackError(null);
    await approveMutation.mutateAsync({
      groupId: group.id,
      dto: {
        emergencyBypass: isAdmin ? emergencyBypass : undefined,
        feedback: feedback.trim() || undefined,
      },
    });
    onReviewCompleted();
  };

  const handleRequestRevisionGroup = async () => {
    if (isBlocked) return;
    if (!feedback.trim()) {
      setFeedbackError(
        "Vui lòng nhập nhận xét chi tiết khi yêu cầu chỉnh sửa cả nhóm."
      );
      return;
    }
    setFeedbackError(null);
    await revisionMutation.mutateAsync({
      groupId: group.id,
      dto: { feedback: feedback.trim() },
    });
    onReviewCompleted();
  };

  const handleRejectGroup = async () => {
    if (isBlocked) return;
    if (!feedback.trim()) {
      setFeedbackError("Vui lòng nhập lý do rõ ràng khi từ chối cả nhóm.");
      return;
    }
    setFeedbackError(null);
    await rejectMutation.mutateAsync({
      groupId: group.id,
      dto: { feedback: feedback.trim() },
    });
    onReviewCompleted();
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-indigo-200 dark:border-indigo-900/70 shadow-md overflow-hidden">
      {/* Top Workspace Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-indigo-50/70 dark:bg-indigo-950/40 border-b border-indigo-100 dark:border-indigo-900/50">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 font-mono text-xs font-bold text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                {group.groupCode || group.id.slice(0, 8)}
              </span>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {group.title || "Thẩm định nhóm câu hỏi"}
              </h2>
              {part && (
                <Badge variant="secondary" className="text-xs">
                  Part {part.partNumber}: {part.name}
                </Badge>
              )}
              <Badge variant="outline" className="text-xs">
                {pendingQuestions.length} câu chờ duyệt
              </Badge>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
              <UserIcon className="w-3 h-3" />
              <span>
                Người tạo:{" "}
                {group.creator?.fullName || group.creator?.email || "Giảng viên"}
              </span>
            </div>
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Đóng khung thẩm định nhóm"
          className="rounded-xl h-8 w-8 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </Button>
      </div>

      {/* Split-Screen Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        {/* Left Pane: Passage, Media & All Child Questions */}
        <div className="lg:col-span-8 p-5 space-y-5 max-h-[70vh] overflow-y-auto">
          {/* Group Audio & Images */}
          {(audioItems.length > 0 || imageItems.length > 0) && (
            <div className="space-y-3">
              {audioItems.map((audio) => (
                <AudioPlayer
                  key={audio.id}
                  src={audio.fileUrl}
                  fileName={audio.fileName}
                  variant="compact"
                />
              ))}
              {imageItems.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {imageItems.map((img) => (
                    <ImageLightbox
                      key={img.id}
                      src={img.fileUrl}
                      alt="Hình ảnh nhóm câu hỏi TOEIC"
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Passage Context */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Nội dung đoạn văn / Hội thoại chung
            </span>
            <MarkdownContent
              content={group.context}
              className="text-sm text-slate-800 dark:text-slate-200"
            />
          </div>

          {/* All Child Questions in Order */}
          <div className="space-y-4">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Danh sách câu hỏi con trong nhóm ({displayQuestions.length} câu)
            </span>

            {displayQuestions.map((q, qIdx) => (
              <div
                key={q.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3 bg-white dark:bg-slate-900/60"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                        {q.questionCode || `Câu #${q.groupOrder || qIdx + 1}`}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        Thứ tự trong nhóm: {q.groupOrder || qIdx + 1}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {q.content || (
                        <span className="italic font-normal text-slate-400">
                          (Điền vào chỗ trống tương ứng trong đoạn văn)
                        </span>
                      )}
                    </p>
                  </div>
                  <QuestionDifficultyBadge difficulty={q.difficulty} />
                </div>

                {/* Options */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(q.options || []).map((opt, oIdx) => {
                    const label =
                      opt.label ||
                      OPTION_LABELS[oIdx] ||
                      String.fromCharCode(65 + oIdx);
                    return (
                      <div
                        key={opt.id}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-xs ${
                          opt.isCorrect
                            ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100 font-semibold"
                            : "bg-slate-50/50 dark:bg-slate-800/30 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded flex items-center justify-center text-[11px] font-bold shrink-0 ${
                            opt.isCorrect
                              ? "bg-emerald-600 text-white"
                              : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                          }`}
                        >
                          {label}
                        </span>
                        <span className="flex-1">{opt.content || `Phương án ${label}`}</span>
                        {opt.isCorrect && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        )}
                      </div>
                    );
                  })}
                </div>

                {q.explanation && (
                  <div className="p-2.5 rounded-lg bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 text-xs text-slate-800 dark:text-slate-200 flex items-start gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <MarkdownContent content={q.explanation} />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Right Pane: Group Decision Controls */}
        <div className="lg:col-span-4 p-5 space-y-4 bg-slate-50/40 dark:bg-slate-900/40">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Quyết định thẩm định cả nhóm
          </h3>

          {isSelfCreated && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-2">
              <div className="flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p>
                  Nhóm câu hỏi này do chính bạn tạo. Người tạo không thể tự phê
                  duyệt nội dung của mình.
                </p>
              </div>
              {isAdmin && (
                <label className="flex items-center gap-2 pt-1 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={emergencyBypass}
                    onChange={(e) => setEmergencyBypass(e.target.checked)}
                    className="h-4 w-4 rounded border-amber-400 text-amber-600"
                  />
                  <span>Bật quyền Quản trị viên để duyệt khẩn cấp</span>
                </label>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="group-review-feedback"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Nhận xét / Lý do (bắt buộc khi Yêu cầu sửa hoặc Từ chối)
            </label>
            <Textarea
              id="group-review-feedback"
              rows={4}
              value={feedback}
              onChange={(e) => {
                setFeedback(e.target.value);
                if (feedbackError) setFeedbackError(null);
              }}
              placeholder="Nhập nhận xét cho giảng viên biên soạn (nếu cần)..."
              className="rounded-xl text-xs bg-white dark:bg-slate-950"
            />
            {feedbackError && (
              <p
                role="alert"
                className="text-xs font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {feedbackError}
              </p>
            )}
          </div>

          <div className="space-y-2.5 pt-2">
            <Button
              type="button"
              disabled={isBlocked || isSubmitting || pendingQuestions.length === 0}
              onClick={handleApproveGroup}
              className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              {approveMutation.isPending ? (
                <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4 mr-1.5" />
              )}
              Phê duyệt nguyên khối cả nhóm ({pendingQuestions.length} câu)
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={isBlocked || isSubmitting || pendingQuestions.length === 0}
              onClick={handleRequestRevisionGroup}
              className="w-full rounded-xl border-amber-300 text-amber-700 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300 text-xs font-semibold cursor-pointer"
            >
              {revisionMutation.isPending ? (
                <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
              ) : (
                <AlertTriangle className="w-4 h-4 mr-1.5" />
              )}
              Yêu cầu chỉnh sửa cả nhóm
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={isBlocked || isSubmitting || pendingQuestions.length === 0}
              onClick={handleRejectGroup}
              className="w-full rounded-xl border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 text-xs font-semibold cursor-pointer"
            >
              {rejectMutation.isPending ? (
                <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
              ) : (
                <XCircle className="w-4 h-4 mr-1.5" />
              )}
              Từ chối cả nhóm
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
