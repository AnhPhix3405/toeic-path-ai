import type { Question, QuestionStatus } from "@/types/question";

export interface QuestionGroupLockInfo {
  isLocked: boolean;
  lockStatus: Extract<QuestionStatus, "published" | "pending_review"> | null;
  lockReason: string | null;
}

export function getQuestionGroupLockInfo(
  questions?: Pick<Question, "status">[] | null
): QuestionGroupLockInfo {
  const items = questions ?? [];
  const hasPublished = items.some((q) => q.status === "published");
  if (hasPublished) {
    return {
      isLocked: true,
      lockStatus: "published",
      lockReason:
        "Nhóm câu hỏi có chứa câu hỏi đã xuất bản (published), không thể chỉnh sửa nội dung, tài nguyên hoặc thay đổi câu hỏi con để đảm bảo toàn vẹn đề thi.",
    };
  }

  const hasPendingReview = items.some((q) => q.status === "pending_review");
  if (hasPendingReview) {
    return {
      isLocked: true,
      lockStatus: "pending_review",
      lockReason:
        "Nhóm câu hỏi có chứa câu hỏi đang chờ kiểm duyệt (pending_review), không thể chỉnh sửa trực tiếp cho tới khi hoàn tất kiểm duyệt.",
    };
  }

  return {
    isLocked: false,
    lockStatus: null,
    lockReason: null,
  };
}
