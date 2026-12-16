"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Edit2,
  ExternalLink,
  FileDiff,
  History,
  Layers,
  Loader2,
  Paperclip,
  Sparkles,
  XCircle,
} from "lucide-react";
import { CodeBadge } from "@/components/common/code-badge";
import { MarkdownContent } from "@/components/common/markdown-content";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { QuestionStatusBadge } from "@/features/questions/components/question-status-badge";
import { QuestionDifficultyBadge } from "@/features/questions/components/question-difficulty-badge";
import { QuestionHistoryDiffViewer } from "@/features/questions/components/reviews/question-history-diff-viewer";
import { QuestionReviewTimeline } from "@/features/questions/components/reviews/question-review-timeline";
import { AudioPlayer } from "@/features/media/components/audio-player";
import { ImageLightbox } from "@/features/media/components/image-lightbox";
import { useQuestion } from "@/hooks/use-questions";
import { useQuestionMedia } from "@/hooks/use-media";
import {
  useQuestionHistories,
  useQuestionReviewLogs,
} from "@/hooks/use-question-reviews";
import { logCsrApiCall } from "@/lib/csr-logger";

const optionLabels = ["A", "B", "C", "D", "E", "F"];

export default function QuestionDetailPage() {
  const params = useParams<{ id: string }>();
  const questionId =
    typeof params?.id === "string"
      ? params.id
      : Array.isArray(params?.id)
      ? params.id[0]
      : null;

  const questionQuery = useQuestion(questionId);
  const {
    data: question,
    isLoading,
    isPending,
    error,
    refetch,
  } = questionQuery;

  const canonicalQuestionId = question?.id ?? null;
  const mediaQuery = useQuestionMedia(canonicalQuestionId);
  const { data: mediaItems = [], isLoading: isMediaLoading } = mediaQuery;

  const reviewLogsQuery = useQuestionReviewLogs(canonicalQuestionId);
  const { data: reviewLogs, isLoading: isLogsLoading } = reviewLogsQuery;

  const historiesQuery = useQuestionHistories(canonicalQuestionId);
  const { data: histories, isLoading: isHistoriesLoading } = historiesQuery;

  // CSR API call logging for /questions/[id]
  const questionFetchStartRef = React.useRef<number | null>(null);
  const mediaFetchStartRef = React.useRef<number | null>(null);
  const logsFetchStartRef = React.useRef<number | null>(null);
  const historiesFetchStartRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    if (!questionId) return;
    const endpoint = `/questions/${questionId}`;
    if (questionQuery.fetchStatus === "fetching") {
      questionFetchStartRef.current = performance.now();
      logCsrApiCall({
        scope: "QuestionDetailPage",
        method: "GET",
        endpoint,
        phase: "START",
        meta: { questionId },
      });
    } else if (questionQuery.status === "success" && questionQuery.data) {
      const durationMs =
        questionFetchStartRef.current !== null
          ? performance.now() - questionFetchStartRef.current
          : undefined;
      questionFetchStartRef.current = null;
      logCsrApiCall({
        scope: "QuestionDetailPage",
        method: "GET",
        endpoint,
        phase: durationMs !== undefined ? "SUCCESS" : "CACHE",
        durationMs,
        meta: {
          id: questionQuery.data.id,
          questionCode: questionQuery.data.questionCode,
          status: questionQuery.data.status,
          partNumber: questionQuery.data.part?.partNumber ?? null,
          optionsCount: questionQuery.data.options?.length ?? 0,
        },
      });
    } else if (questionQuery.status === "error" && questionQuery.error) {
      const durationMs =
        questionFetchStartRef.current !== null
          ? performance.now() - questionFetchStartRef.current
          : undefined;
      questionFetchStartRef.current = null;
      logCsrApiCall({
        scope: "QuestionDetailPage",
        method: "GET",
        endpoint,
        phase: "ERROR",
        durationMs,
        error: questionQuery.error,
      });
    }
  }, [
    questionId,
    questionQuery.fetchStatus,
    questionQuery.status,
    questionQuery.dataUpdatedAt,
    questionQuery.data,
    questionQuery.error,
  ]);

  React.useEffect(() => {
    if (!canonicalQuestionId) return;
    const endpoint = `/media/question/${canonicalQuestionId}`;
    if (mediaQuery.fetchStatus === "fetching") {
      mediaFetchStartRef.current = performance.now();
      logCsrApiCall({
        scope: "QuestionDetailPage",
        method: "GET",
        endpoint,
        phase: "START",
        meta: { canonicalQuestionId },
      });
    } else if (mediaQuery.status === "success") {
      const durationMs =
        mediaFetchStartRef.current !== null
          ? performance.now() - mediaFetchStartRef.current
          : undefined;
      mediaFetchStartRef.current = null;
      const items = mediaQuery.data ?? [];
      logCsrApiCall({
        scope: "QuestionDetailPage",
        method: "GET",
        endpoint,
        phase: durationMs !== undefined ? "SUCCESS" : "CACHE",
        durationMs,
        meta: {
          count: items.length,
          items: items.map((m) => ({
            id: m.id,
            resourceType: m.resourceType,
            fileName: m.fileName,
            fileUrl: m.fileUrl,
          })),
        },
      });
    } else if (mediaQuery.status === "error" && mediaQuery.error) {
      const durationMs =
        mediaFetchStartRef.current !== null
          ? performance.now() - mediaFetchStartRef.current
          : undefined;
      mediaFetchStartRef.current = null;
      logCsrApiCall({
        scope: "QuestionDetailPage",
        method: "GET",
        endpoint,
        phase: "ERROR",
        durationMs,
        error: mediaQuery.error,
      });
    }
  }, [
    canonicalQuestionId,
    mediaQuery.fetchStatus,
    mediaQuery.status,
    mediaQuery.dataUpdatedAt,
    mediaQuery.data,
    mediaQuery.error,
  ]);

  React.useEffect(() => {
    if (!canonicalQuestionId) return;
    const endpoint = `/question-reviews/${canonicalQuestionId}/logs`;
    if (reviewLogsQuery.fetchStatus === "fetching") {
      logsFetchStartRef.current = performance.now();
      logCsrApiCall({
        scope: "QuestionDetailPage",
        method: "GET",
        endpoint,
        phase: "START",
      });
    } else if (reviewLogsQuery.status === "success") {
      const durationMs =
        logsFetchStartRef.current !== null
          ? performance.now() - logsFetchStartRef.current
          : undefined;
      logsFetchStartRef.current = null;
      logCsrApiCall({
        scope: "QuestionDetailPage",
        method: "GET",
        endpoint,
        phase: durationMs !== undefined ? "SUCCESS" : "CACHE",
        durationMs,
        meta: { count: reviewLogs?.length ?? 0 },
      });
    } else if (reviewLogsQuery.status === "error" && reviewLogsQuery.error) {
      const durationMs =
        logsFetchStartRef.current !== null
          ? performance.now() - logsFetchStartRef.current
          : undefined;
      logsFetchStartRef.current = null;
      logCsrApiCall({
        scope: "QuestionDetailPage",
        method: "GET",
        endpoint,
        phase: "ERROR",
        durationMs,
        error: reviewLogsQuery.error,
      });
    }
  }, [
    canonicalQuestionId,
    reviewLogsQuery.fetchStatus,
    reviewLogsQuery.status,
    reviewLogsQuery.dataUpdatedAt,
    reviewLogs,
    reviewLogsQuery.error,
  ]);

  React.useEffect(() => {
    if (!canonicalQuestionId) return;
    const endpoint = `/question-reviews/${canonicalQuestionId}/histories`;
    if (historiesQuery.fetchStatus === "fetching") {
      historiesFetchStartRef.current = performance.now();
      logCsrApiCall({
        scope: "QuestionDetailPage",
        method: "GET",
        endpoint,
        phase: "START",
      });
    } else if (historiesQuery.status === "success") {
      const durationMs =
        historiesFetchStartRef.current !== null
          ? performance.now() - historiesFetchStartRef.current
          : undefined;
      historiesFetchStartRef.current = null;
      logCsrApiCall({
        scope: "QuestionDetailPage",
        method: "GET",
        endpoint,
        phase: durationMs !== undefined ? "SUCCESS" : "CACHE",
        durationMs,
        meta: { count: histories?.length ?? 0 },
      });
    } else if (historiesQuery.status === "error" && historiesQuery.error) {
      const durationMs =
        historiesFetchStartRef.current !== null
          ? performance.now() - historiesFetchStartRef.current
          : undefined;
      historiesFetchStartRef.current = null;
      logCsrApiCall({
        scope: "QuestionDetailPage",
        method: "GET",
        endpoint,
        phase: "ERROR",
        durationMs,
        error: historiesQuery.error,
      });
    }
  }, [
    canonicalQuestionId,
    historiesQuery.fetchStatus,
    historiesQuery.status,
    historiesQuery.dataUpdatedAt,
    histories,
    historiesQuery.error,
  ]);

  if (!questionId || isLoading || isPending) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mb-2" />
        <p className="text-sm">Đang tải chi tiết câu hỏi...</p>
      </div>
    );
  }

  if (error || !question) {
    return (
      <div className="p-8 text-center bg-rose-50 dark:bg-rose-950/20 rounded-2xl border border-rose-200 dark:border-rose-900/40 max-w-lg mx-auto my-12 space-y-4">
        <p className="font-semibold text-rose-600 dark:text-rose-400">
          Không tìm thấy câu hỏi hoặc câu hỏi đã bị xóa.
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Mã định danh câu hỏi: <code className="font-mono">{questionId}</code>
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            className="rounded-xl"
          >
            Thử tải lại
          </Button>
          <Button
            asChild
            size="sm"
            className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            <Link href="/questions">
              <ArrowLeft className="w-4 h-4 mr-1.5" />
              Quay lại danh sách
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  const audioItems = mediaItems.filter((m) => m.resourceType === "audio");
  const imageItems = mediaItems.filter((m) => m.resourceType === "image");

  const latestFeedbackLog = (reviewLogs || []).find(
    (log) =>
      (log.action === "revision_requested" || log.action === "rejected") &&
      Boolean(log.feedback)
  );

  return (
    <div className="space-y-6 max-w-4xl mx-auto">

      {/* Top Header Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="icon" className="rounded-xl">
            <Link href="/questions">
              <ArrowLeft className="w-5 h-5" />
            </Link>
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                Chi tiết câu hỏi
              </h1>
              <QuestionStatusBadge status={question.status} />
              {question.version && (
                <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                  v{question.version}
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {question.questionCode ? (
                <CodeBadge code={question.questionCode} label="Mã câu hỏi" />
              ) : (
                <p className="text-xs text-slate-400">ID: {question.id}</p>
              )}
              {(question.questionGroup || question.questionGroupId) && (
                <Link
                  href={`/question-groups/${
                    question.questionGroup?.groupCode ||
                    question.questionGroup?.id ||
                    question.questionGroupId
                  }`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors"
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Nhóm{" "}
                    {question.questionGroup?.groupCode ||
                      question.questionGroup?.title ||
                      "câu hỏi"}
                  </span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </Link>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <Button asChild variant="outline" className="rounded-xl">
            <Link
              href={`/questions/${question.questionCode || question.id}/edit`}
            >
              <Edit2 className="w-4 h-4 mr-1.5" />
              Chỉnh sửa
            </Link>
          </Button>
        </div>
      </div>

      {/* Reviewer Feedback Banner when question is revision_requested or rejected (Task 4 & PMR 005 #6) */}
      {(question.status === "revision_requested" ||
        question.status === "rejected") &&
        latestFeedbackLog && (
          <div
            className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              question.status === "revision_requested"
                ? "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200"
                : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200"
            }`}
          >
            <div className="flex items-start gap-3 text-xs">
              {question.status === "revision_requested" ? (
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <p className="font-bold">
                  {question.status === "revision_requested"
                    ? "Yêu cầu chỉnh sửa từ Reviewer"
                    : "Lý do từ chối từ Reviewer"}
                  {latestFeedbackLog.reviewer?.fullName
                    ? ` (${latestFeedbackLog.reviewer.fullName})`
                    : ""}
                  :
                </p>
                <p className="leading-relaxed">{latestFeedbackLog.feedback}</p>
              </div>
            </div>

            <Button
              asChild
              size="sm"
              className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shrink-0 self-end sm:self-center"
            >
              <Link
                href={`/questions/${question.questionCode || question.id}/edit`}
              >
                <Edit2 className="w-3.5 h-3.5 mr-1.5" />
                Chỉnh sửa theo yêu cầu
              </Link>
            </Button>
          </div>
        )}

      {/* Main Content Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-6">
        {/* Metadata Badges */}
        <div className="flex flex-wrap items-center gap-2 pb-4 border-b border-slate-100 dark:border-slate-800 text-xs">
          {question.part && (
            <Badge
              variant="secondary"
              className="font-medium text-xs py-1 px-2.5"
            >
              Part {question.part.partNumber}: {question.part.name}
            </Badge>
          )}
          <QuestionDifficultyBadge difficulty={question.difficulty} />
          <div className="flex items-center text-slate-400 ml-auto">
            <Calendar className="w-3.5 h-3.5 mr-1" />
            {new Date(question.createdAt).toLocaleDateString("vi-VN")}
          </div>
        </div>

        {/* Read-only Media Attachments (Audio & Image) */}
        {(isMediaLoading || audioItems.length > 0 || imageItems.length > 0) && (
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <Paperclip className="w-3.5 h-3.5" />
              <span>Tài liệu đính kèm ({mediaItems.length})</span>
            </div>

            {isMediaLoading ? (
              <div className="flex items-center gap-2 text-xs text-slate-400 py-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Đang tải tài liệu đính kèm...</span>
              </div>
            ) : (
              <div className="space-y-3">
                {audioItems.length > 0 && (
                  <div className="space-y-2">
                    {audioItems.map((audio) => (
                      <AudioPlayer
                        key={audio.id}
                        src={audio.fileUrl}
                        fileName={audio.fileName}
                        variant="compact"
                      />
                    ))}
                  </div>
                )}

                {imageItems.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {imageItems.map((img) => (
                      <ImageLightbox
                        key={img.id}
                        src={img.fileUrl}
                        fileName={img.fileName}
                        fileSize={img.fileSize}
                        showMetadataBadge
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Question Prompt */}
        <div className="space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            Nội dung câu hỏi
          </span>
          <p className="text-lg font-semibold text-slate-900 dark:text-slate-100 leading-relaxed">
            {question.content || (
              <span className="italic text-sm font-normal text-slate-400">
                (Câu hỏi Audio / Đoạn văn nhóm không có văn bản riêng)
              </span>
            )}
          </p>
        </div>

        {/* Options List */}
        <div className="space-y-3 pt-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Phương án lựa chọn ({question.options?.length || 0})
          </span>
          <div className="grid grid-cols-1 gap-2.5">
            {question.options?.map((opt, idx) => {
              const label =
                opt.label ||
                optionLabels[idx] ||
                String.fromCharCode(65 + idx);
              const isCorrect = opt.isCorrect;

              return (
                <div
                  key={opt.id}
                  className={`flex items-center gap-3 p-3.5 rounded-xl border transition-all ${
                    isCorrect
                      ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100 font-medium"
                      : "bg-slate-50/50 dark:bg-slate-800/20 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                      isCorrect
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {label}
                  </span>
                  <span className="flex-1 text-sm">{opt.content}</span>
                  {isCorrect && (
                    <span className="inline-flex items-center text-xs text-emerald-600 dark:text-emerald-400 font-semibold shrink-0">
                      <CheckCircle2 className="w-4 h-4 mr-1" />
                      Đáp án chính xác
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Explanation Card (Markdown Supported) */}
        {question.explanation && (
          <div className="p-4 bg-amber-50/60 dark:bg-amber-950/20 rounded-xl border border-amber-200 dark:border-amber-900/40 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-400">
              <Sparkles className="w-4 h-4" />
              Lời giải chi tiết
            </div>
            <div className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
              <MarkdownContent content={question.explanation} />
            </div>
          </div>
        )}

        {/* Topics & Skills Chips */}
        {((question.topics && question.topics.length > 0) ||
          (question.skills && question.skills.length > 0)) && (
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            {question.topics && question.topics.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-400">
                  Chủ đề:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {question.topics.map((t) => (
                    <Badge key={t.id} variant="outline" className="text-xs">
                      {t.name}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {question.skills && question.skills.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-400">
                  Kỹ năng:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {question.skills.map((s) => (
                    <Badge key={s.id} variant="outline" className="text-xs">
                      {s.name}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Audit Log Timeline & Version History Diff Viewer (Sprint 4 Task 4) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-6 space-y-4">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Nhật ký thẩm định ({reviewLogs?.length || 0})
            </h2>
          </div>
          <QuestionReviewTimeline
            logs={reviewLogs || []}
            isLoading={isLogsLoading}
          />
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FileDiff className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Lịch sử thay đổi phiên bản ({histories?.length || 0})
            </h2>
          </div>
          <QuestionHistoryDiffViewer
            histories={histories || []}
            isLoading={isHistoriesLoading}
          />
        </div>
      </div>
    </div>
  );
}
