import { z } from "zod";
import {
  addDaysUTC,
  addYearsUTC,
  formatDateVN,
  getTodayDateUTC,
} from "@/lib/date-format";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidCalendarDate(dateStr: string): boolean {
  if (!ISO_DATE_REGEX.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function createLearningGoalSchema(getNow: () => Date = () => new Date()) {
  return z
    .object({
      targetScore: z
        .number({ error: "Vui lòng nhập điểm TOEIC mục tiêu" })
        .int("Điểm mục tiêu phải là số nguyên")
        .min(10, "Điểm mục tiêu tối thiểu là 10")
        .max(990, "Điểm mục tiêu tối đa là 990")
        .refine((v) => v % 5 === 0, {
          message: "Điểm mục tiêu phải là bội số của 5 (VD: 650, 750, 800)",
        }),
      currentScore: z
        .number({ error: "Điểm hiện tại phải là số" })
        .int("Điểm hiện tại phải là số nguyên")
        .min(10, "Điểm hiện tại tối thiểu là 10")
        .max(990, "Điểm hiện tại tối đa là 990")
        .refine((v) => v % 5 === 0, {
          message: "Điểm hiện tại phải là bội số của 5",
        })
        .nullable()
        .optional(),
      targetExamDate: z.string().trim().nullable().optional(),
      dailyStudyMinutes: z
        .number({ error: "Vui lòng nhập thời lượng học mỗi ngày" })
        .int("Thời lượng học phải là số nguyên")
        .min(15, "Thời lượng học tối thiểu là 15 phút/ngày")
        .max(360, "Thời lượng học tối đa là 360 phút/ngày")
        .nullable()
        .optional(),
      weeklyStudyDays: z
        .number({ error: "Vui lòng nhập số ngày học mỗi tuần" })
        .int("Số ngày học phải là số nguyên")
        .min(1, "Tối thiểu 1 ngày/tuần")
        .max(7, "Tối đa 7 ngày/tuần")
        .nullable()
        .optional(),
      focusMode: z
        .enum(["balanced", "listening", "reading"], {
          error: "Vui lòng chọn trọng tâm ôn luyện hợp lệ",
        })
        .nullable()
        .optional(),
    })
    .superRefine((data, ctx) => {
      const rawDate = data.targetExamDate;
      if (!rawDate) return;

      if (!isValidCalendarDate(rawDate)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["targetExamDate"],
          message: "Ngày thi dự kiến không hợp lệ",
        });
        return;
      }

      const todayUTC = getTodayDateUTC(getNow());
      const minDate = addDaysUTC(todayUTC, 7);
      const maxDate = addYearsUTC(todayUTC, 3);

      if (rawDate < minDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["targetExamDate"],
          message: `Ngày thi dự kiến phải từ ${formatDateVN(minDate)} trở đi (cách ít nhất 7 ngày)`,
        });
      } else if (rawDate > maxDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["targetExamDate"],
          message: `Ngày thi dự kiến không được vượt quá ${formatDateVN(maxDate)}`,
        });
      }
    });
}

export const upsertLearningGoalSchema = createLearningGoalSchema();

export type UpsertLearningGoalFormValues = z.infer<
  typeof upsertLearningGoalSchema
>;
