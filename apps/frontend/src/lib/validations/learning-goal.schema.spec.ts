import { describe, expect, it } from "vitest";
import {
  addDaysUTC,
  addYearsUTC,
  formatDateTimeVN,
  formatDateVN,
  getTodayDateUTC,
} from "@/lib/date-format";
import { createLearningGoalSchema } from "@/lib/validations/learning-goal.schema";

describe("date-format helpers (#1011 & UTC bounds)", () => {
  it("formats ISO date-only and ISO timestamp as DD/MM/YYYY", () => {
    expect(formatDateVN("2027-06-30")).toBe("30/06/2027");
    expect(formatDateVN("2026-12-08T10:00:00.000Z")).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    expect(formatDateVN(null)).toBe("—");
    expect(formatDateTimeVN("2026-12-08T10:30:00.000Z")).toMatch(
      /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/
    );
  });

  it("computes UTC date-only bounds independent of local timezone (Review Focus #1)", () => {
    // 2026-12-09T18:30:00.000Z is 2026-12-10 01:30 in Asia/Ho_Chi_Minh (UTC+7)
    const vnEarlyMorning = new Date("2026-12-09T18:30:00.000Z");
    expect(getTodayDateUTC(vnEarlyMorning)).toBe("2026-12-09");
    expect(addDaysUTC("2026-12-09", 7)).toBe("2026-12-16");
    expect(addYearsUTC("2026-12-09", 3)).toBe("2029-12-09");
  });
});

describe("upsertLearningGoalSchema (#1009 BVA)", () => {
  const fixedNow = new Date("2026-12-09T18:30:00.000Z"); // todayUTC = 2026-12-09
  const schema = createLearningGoalSchema(() => fixedNow);

  const validBase = {
    targetScore: 750,
    currentScore: 550,
    targetExamDate: "2026-12-16", // exactly +7d UTC
    dailyStudyMinutes: 45,
    weeklyStudyDays: 5,
    focusMode: "balanced" as const,
  };

  it("accepts valid boundary values", () => {
    expect(schema.safeParse(validBase).success).toBe(true);
    expect(
      schema.safeParse({
        targetScore: 10,
        currentScore: null,
        targetExamDate: null,
        dailyStudyMinutes: 15,
        weeklyStudyDays: 1,
        focusMode: "listening",
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        targetScore: 990,
        currentScore: 990,
        targetExamDate: "2029-12-09", // exactly +3y UTC
        dailyStudyMinutes: 360,
        weeklyStudyDays: 7,
        focusMode: "reading",
      }).success
    ).toBe(true);
  });

  it("rejects targetScore outside 10..990 or not divisible by 5", () => {
    for (const bad of [5, 753, 995]) {
      const res = schema.safeParse({ ...validBase, targetScore: bad });
      expect(res.success).toBe(false);
    }
  });

  it("rejects currentScore not divisible by 5 or outside 10..990", () => {
    for (const bad of [5, 552, 995]) {
      const res = schema.safeParse({ ...validBase, currentScore: bad });
      expect(res.success).toBe(false);
    }
  });

  it("rejects targetExamDate below todayUTC+7d or above todayUTC+3y", () => {
    expect(
      schema.safeParse({ ...validBase, targetExamDate: "2026-12-15" }).success
    ).toBe(false);
    expect(
      schema.safeParse({ ...validBase, targetExamDate: "2029-12-10" }).success
    ).toBe(false);
  });

  it("rejects dailyStudyMinutes outside 15..360 and weeklyStudyDays outside 1..7", () => {
    expect(
      schema.safeParse({ ...validBase, dailyStudyMinutes: 14 }).success
    ).toBe(false);
    expect(
      schema.safeParse({ ...validBase, dailyStudyMinutes: 361 }).success
    ).toBe(false);
    expect(
      schema.safeParse({ ...validBase, weeklyStudyDays: 0 }).success
    ).toBe(false);
    expect(
      schema.safeParse({ ...validBase, weeklyStudyDays: 8 }).success
    ).toBe(false);
  });
});
