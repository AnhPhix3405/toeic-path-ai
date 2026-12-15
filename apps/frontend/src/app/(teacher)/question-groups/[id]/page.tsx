"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Edit2,
  Eye,
  FileQuestion,
  Loader2,
  Lock,
} from "lucide-react";
import { CodeBadge } from "@/components/common/code-badge";
import { Button } from "@/components/ui/button";
import { PassageViewer } from "@/features/question-groups/components/passage-viewer";
import { ChildQuestionsManager } from "@/features/question-groups/components/child-questions-manager";
import { GroupToeicPreview } from "@/features/question-groups/components/group-toeic-preview";
import { getQuestionGroupLockInfo } from "@/features/question-groups/utils/group-status";
import { AudioPlayer } from "@/features/media/components/audio-player";
import { ImageLightbox } from "@/features/media/components/image-lightbox";
import { QuestionStatusBadge } from "@/features/questions/components/question-status-badge";
import { useQuestionGroupMedia } from "@/hooks/use-media";
import { useQuestionGroup } from "@/hooks/use-question-groups";

export default function QuestionGroupDetailPage() {
  const params = useParams<{ id: string }>();
  const groupId =
    typeof params?.id === "string"
      ? params.id
      : Array.isArray(params?.id)
      ? params.id[0]
      : null;

  const { data: group, isLoading, isPending, error, refetch } = useQuestionGroup(groupId);
  const { data: groupMedia = [] } = useQuestionGroupMedia(group?.id);
  const [activeTab, setActiveTab] = useState<"manage" | "preview">("manage");

  if (!groupId || isLoading || isPending) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mb-2" />
        <p className="text-sm">Đang tải thông tin nhóm câu hỏi...</p>
      </div>
    );
  }

  if (error || !group) {
    return (
      <div className="p-8 text-center bg-rose-50 dark:bg-rose-950/20 rounded-2xl border border-rose-200 dark:border-rose-900/40 max-w-lg mx-auto my-12 space-y-4">
        <p className="font-semibold text-rose-600 dark:text-rose-400">Không tìm thấy nhóm câu hỏi hoặc nhóm đã bị xóa.</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Mã định danh nhóm: <code className="font-mono">{groupId}</code>
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="rounded-xl">
            Thử tải lại
          </Button>
          <Button asChild size="sm" className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white">
            <Link href="/question-groups">Quay lại danh sách</Link>
          </Button>
        </div>
      </div>
    );
  }

  const childQuestions = group.questions || [];
  const lockInfo = getQuestionGroupLockInfo(childQuestions);
  const groupPartNumber =
    childQuestions.find((q) => q.part?.partNumber)?.part?.partNumber ?? null;
  const isListeningGroup = groupPartNumber === 3 || groupPartNumber === 4;
  const audioItems = groupMedia.filter((m) => m.resourceType === "audio");
  const imageItems = groupMedia.filter((m) => m.resourceType === "image");

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="icon" className="rounded-xl">
            <Link href="/question-groups">
              <ArrowLeft className="w-5 h-5" />
            </Link>
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 line-clamp-1">
                {group.title || "Nhóm câu hỏi không tiêu đề"}
              </h1>
              {group.groupCode && (
                <CodeBadge code={group.groupCode} label="Mã nhóm" />
              )}
              {lockInfo.lockStatus && (
                <QuestionStatusBadge status={lockInfo.lockStatus} />
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Gồm {childQuestions.length} câu hỏi con liên kết
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Tab buttons */}
          <div className="p-1 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab("manage")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "manage"
                  ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              }`}
            >
              <FileQuestion className="w-3.5 h-3.5 inline mr-1" />
              Quản lý câu hỏi
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("preview")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "preview"
                  ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              }`}
            >
              <Eye className="w-3.5 h-3.5 inline mr-1" />
              Mô phỏng TOEIC
            </button>
          </div>

          {lockInfo.isLocked ? (
            <Button
              type="button"
              variant="outline"
              disabled
              title={lockInfo.lockReason ?? undefined}
              className="rounded-xl"
            >
              <Lock className="w-4 h-4 mr-1.5" />
              Đã khóa chỉnh sửa
            </Button>
          ) : (
            <Button asChild variant="outline" className="rounded-xl">
              <Link
                href={`/question-groups/${group.groupCode || group.id}/edit`}
              >
                <Edit2 className="w-4 h-4 mr-1.5" />
                Chỉnh sửa nhóm
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Tab 1: Manage View */}
      {activeTab === "manage" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Audio + Passage Viewer + Images */}
          <div className="lg:col-span-5 sticky top-6 space-y-4">
            {audioItems.length > 0 && (
              <div className="space-y-2">
                {audioItems.map((audio) => (
                  <AudioPlayer
                    key={audio.id}
                    src={audio.fileUrl}
                    title={group.title || "Audio nhóm câu hỏi"}
                    fileName={audio.fileName}
                    variant="standard"
                  />
                ))}
              </div>
            )}

            <PassageViewer
              title={
                group.title ||
                (isListeningGroup ? "Ngữ cảnh / Transcript nghe" : "Đoạn văn bài đọc")
              }
              context={group.context}
            />

            {imageItems.length > 0 && (
              <div className="space-y-3">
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

          {/* Right Column: Child Questions Manager */}
          <div className="lg:col-span-7">
            <ChildQuestionsManager
              groupId={group.id}
              questions={childQuestions}
              isGroupLocked={lockInfo.isLocked}
              lockReason={lockInfo.lockReason}
            />
          </div>
        </div>
      )}

      {/* Tab 2: Split-View TOEIC Simulation Preview */}
      {activeTab === "preview" && (
        <GroupToeicPreview
          title={group.title}
          context={group.context}
          questions={childQuestions}
          groupId={group.id}
          mediaItems={groupMedia}
        />
      )}
    </div>
  );
}
