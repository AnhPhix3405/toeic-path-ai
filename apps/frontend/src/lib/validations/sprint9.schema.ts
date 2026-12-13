import { z } from "zod";
import {
  AdaptivePracticeMode,
  AdaptiveSessionConflictData,
} from "@/types/adaptive-practice";

export const startAdaptivePracticeSchema = z
  .object({
    mode: z.enum(["daily_recommended", "part_focus"]),
    targetQuestionCount: z
      .number({ error: "Vui lòng nhập số lượng câu hỏi" })
      .int("Số câu hỏi phải là số nguyên")
      .min(5, "Số câu hỏi tối thiểu là 5")
      .max(30, "Số câu hỏi tối đa là 30"),
    partNumbers: z
      .array(z.number().int().min(1).max(7))
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.mode === "part_focus" &&
      (!data.partNumbers || data.partNumbers.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["partNumbers"],
        message: "Vui lòng chọn ít nhất 1 Part TOEIC (Part 1–7)",
      });
    }
  });

export type StartAdaptivePracticeFormValues = z.infer<
  typeof startAdaptivePracticeSchema
>;

export const generateStudyRoadmapSchema = z.object({
  durationWeeks: z
    .number({ error: "Vui lòng nhập số tuần học" })
    .int("Số tuần học phải là số nguyên")
    .min(1, "Thời lượng lộ trình tối thiểu là 1 tuần")
    .max(24, "Thời lượng lộ trình tối đa là 24 tuần"),
});

export type GenerateStudyRoadmapFormValues = z.infer<
  typeof generateStudyRoadmapSchema
>;

export function extractAdaptiveSessionConflict(
  error: unknown
): AdaptiveSessionConflictData | null {
  if (!error || typeof error !== "object") return null;
  const response = (
    error as { response?: { status?: number; data?: Record<string, unknown> } }
  ).response;
  const raw =
    response?.data && typeof response.data === "object"
      ? response.data
      : (error as Record<string, unknown>);

  const payload =
    raw.errorCode === "ERR_ADAPTIVE_SESSION_IN_PROGRESS"
      ? raw
      : raw.data &&
          typeof raw.data === "object" &&
          (raw.data as Record<string, unknown>).errorCode ===
            "ERR_ADAPTIVE_SESSION_IN_PROGRESS"
        ? (raw.data as Record<string, unknown>)
        : null;

  if (!payload) return null;
  const active =
    (payload.activeSession as Record<string, unknown> | undefined) ?? payload;

  if (typeof active.id !== "string") return null;

  return {
    id: active.id,
    mode: (active.mode as AdaptivePracticeMode) ?? "daily_recommended",
    answeredCount: Number(active.answeredCount ?? 0),
    totalQuestions: Number(active.totalQuestions ?? 0),
    startedAt: String(active.startedAt ?? ""),
  };
}
