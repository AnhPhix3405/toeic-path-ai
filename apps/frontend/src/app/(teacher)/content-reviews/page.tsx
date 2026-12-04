"use client";

import React, { Suspense, useMemo, useState } from "react";
import { CheckSquare, FileQuestion, Layers, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { ReviewQueueFilters } from "@/features/questions/components/reviews/review-queue-filters";
import { ReviewQueueTable } from "@/features/questions/components/reviews/review-queue-table";
import { ReviewSplitWorkspace } from "@/features/questions/components/reviews/review-split-workspace";
import { ReviewGroupQueueTable } from "@/features/questions/components/reviews/review-group-queue-table";
import { ReviewGroupSplitWorkspace } from "@/features/questions/components/reviews/review-group-split-workspace";
import {
  useGroupReviewQueue,
  useReviewQueue,
} from "@/hooks/use-question-reviews";
import { useSyncReviewQueueUrl } from "@/hooks/use-sync-review-queue-url";
import { useAuthStore } from "@/stores/auth.store";
import { Question } from "@/types/question";
import { ReviewGroupQueueItem } from "@/types/question-review";

function ContentReviewsContent() {
  const filter = useSyncReviewQueueUrl();
  const currentUser = useAuthStore((s) => s.user);
  const isGroupTab = filter.tab === "group";

  // Tab 1: Standalone questions (Part 1, 2, 5)
  const {
    data: singleData,
    isLoading: isSingleLoading,
    isFetching: isSingleFetching,
    refetch: refetchSingle,
  } = useReviewQueue({
    page: isGroupTab ? 1 : filter.page,
    limit: isGroupTab ? 10 : filter.limit,
    search: !isGroupTab && filter.search ? filter.search : undefined,
    partId: !isGroupTab && filter.partId !== "all" ? filter.partId : undefined,
    topicIds:
      !isGroupTab && filter.topicId !== "all" ? [filter.topicId] : undefined,
    creatorId: !isGroupTab && filter.creatorId ? filter.creatorId : undefined,
    scope: "standalone",
  });

  // Tab 2: Question Groups (Part 3, 4, 6, 7)
  const {
    data: groupData,
    isLoading: isGroupLoading,
    isFetching: isGroupFetching,
    refetch: refetchGroups,
  } = useGroupReviewQueue({
    page: isGroupTab ? filter.page : 1,
    limit: isGroupTab ? filter.limit : 10,
    search: isGroupTab && filter.search ? filter.search : undefined,
    partId: isGroupTab && filter.partId !== "all" ? filter.partId : undefined,
    creatorId: isGroupTab && filter.creatorId ? filter.creatorId : undefined,
  });

  // PMR 005 #1: Only store selected ID in state and derive live item from queue data
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(
    null
  );
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);

  const queueItems = useMemo(() => singleData?.items || [], [singleData?.items]);
  const singleTotal = singleData?.total || 0;

  const groupItems = useMemo(() => groupData?.items || [], [groupData?.items]);
  const groupTotal = groupData?.total || 0;

  const selectedQuestion = useMemo(
    () =>
      selectedQuestionId
        ? queueItems.find((q) => q.id === selectedQuestionId) ?? null
        : null,
    [queueItems, selectedQuestionId]
  );

  const selectedGroup = useMemo(
    () =>
      selectedGroupId
        ? groupItems.find((g) => g.id === selectedGroupId) ?? null
        : null,
    [groupItems, selectedGroupId]
  );

  const handleSelectQuestion = (question: Question) => {
    setSelectedQuestionId(question.id);
  };

  const handleSelectGroup = (group: ReviewGroupQueueItem) => {
    setSelectedGroupId(group.id);
  };

  const handleReloadQuestion = async () => {
    const res = await refetchSingle();
    const updatedItems = res.data?.items || [];
    if (
      selectedQuestionId &&
      !updatedItems.some((q) => q.id === selectedQuestionId)
    ) {
      toast.info(
        "Câu hỏi này đã được xử lý bởi người duyệt khác và không còn trong hàng đợi."
      );
      setSelectedQuestionId(null);
    }
  };

  const handleTabSwitch = (nextTab: "single" | "group") => {
    if (nextTab === filter.tab) return;
    setSelectedQuestionId(null);
    setSelectedGroupId(null);
    filter.setTab(nextTab);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-slate-200/80 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <CheckSquare className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Hàng đợi kiểm duyệt câu hỏi TOEIC
            </h1>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Thẩm định chất lượng câu hỏi đơn (Part 1, 2, 5) và nhóm câu hỏi đoạn
            văn/hội thoại (Part 3, 4, 6, 7) trước khi xuất bản
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-800 text-xs text-indigo-700 dark:text-indigo-300 self-start md:self-auto">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            Đang chờ duyệt:{" "}
            <strong className="font-bold">
              {isGroupTab ? groupTotal : singleTotal}
            </strong>{" "}
            {isGroupTab ? "nhóm câu hỏi" : "câu hỏi đơn"}
          </span>
        </div>
      </div>

      {/* 2 Dedicated Tabs: Standalone Questions vs Question Groups */}
      <div
        role="tablist"
        aria-label="Phân loại hàng đợi kiểm duyệt"
        className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={!isGroupTab}
          onClick={() => handleTabSwitch("single")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            !isGroupTab
              ? "bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
          }`}
        >
          <FileQuestion className="w-4 h-4" />
          <span>Duyệt câu đơn (Part 1, 2, 5)</span>
          <span className="px-2 py-0.5 rounded-full text-[11px] bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
            {singleTotal}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={isGroupTab}
          onClick={() => handleTabSwitch("group")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            isGroupTab
              ? "bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Duyệt nhóm câu hỏi (Part 3, 4, 6, 7)</span>
          <span className="px-2 py-0.5 rounded-full text-[11px] bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
            {groupTotal}
          </span>
        </button>
      </div>

      {/* Split-Screen Review Workspace (Single vs Group) */}
      {!isGroupTab && selectedQuestion && (
        <ReviewSplitWorkspace
          key={`${selectedQuestion.id}-${selectedQuestion.version ?? 1}`}
          question={selectedQuestion}
          currentUserId={currentUser?.id}
          currentUserRole={
            (currentUser?.role as "student" | "teacher" | "admin") || "teacher"
          }
          onClose={() => setSelectedQuestionId(null)}
          onReviewCompleted={() => {
            setSelectedQuestionId(null);
            void refetchSingle();
          }}
          onReloadQuestion={handleReloadQuestion}
        />
      )}

      {isGroupTab && selectedGroup && (
        <ReviewGroupSplitWorkspace
          key={selectedGroup.id}
          group={selectedGroup}
          currentUserId={currentUser?.id}
          currentUserRole={
            (currentUser?.role as "student" | "teacher" | "admin") || "teacher"
          }
          onClose={() => setSelectedGroupId(null)}
          onReviewCompleted={() => {
            setSelectedGroupId(null);
            void refetchGroups();
          }}
        />
      )}

      {/* Queue Filters Bar (#1007, #1008) */}
      <ReviewQueueFilters
        filter={filter}
        isFetching={isGroupTab ? isGroupFetching : isSingleFetching}
        onRefresh={() =>
          void (isGroupTab ? refetchGroups() : refetchSingle())
        }
      />

      {/* Queue Data Table (Single vs Group) */}
      {!isGroupTab ? (
        <ReviewQueueTable
          questions={queueItems}
          total={singleTotal}
          page={filter.page}
          limit={filter.limit}
          isLoading={isSingleLoading}
          currentUserId={currentUser?.id}
          currentUserRole={
            (currentUser?.role as "student" | "teacher" | "admin") || "teacher"
          }
          selectedQuestionId={selectedQuestionId}
          onSelectQuestion={handleSelectQuestion}
          onPageChange={filter.setPage}
          onLimitChange={filter.setLimit}
          onResetFilters={filter.resetFilters}
        />
      ) : (
        <ReviewGroupQueueTable
          groups={groupItems}
          total={groupTotal}
          page={filter.page}
          limit={filter.limit}
          isLoading={isGroupLoading}
          currentUserId={currentUser?.id}
          currentUserRole={
            (currentUser?.role as "student" | "teacher" | "admin") || "teacher"
          }
          selectedGroupId={selectedGroupId}
          onSelectGroup={handleSelectGroup}
          onPageChange={filter.setPage}
          onLimitChange={filter.setLimit}
        />
      )}
    </div>
  );
}

export default function ContentReviewsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-slate-500">
          Đang tải hàng đợi kiểm duyệt câu hỏi...
        </div>
      }
    >
      <ContentReviewsContent />
    </Suspense>
  );
}
