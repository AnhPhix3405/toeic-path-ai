import { describe, expect, it } from "vitest";
import {
  extractAdaptiveSessionConflict,
  generateStudyRoadmapSchema,
  startAdaptivePracticeSchema,
} from "@/lib/validations/sprint9.schema";

describe("sprint9.schema (#1009 BVA & 409 extractor)", () => {
  it("validates startAdaptivePracticeSchema boundaries (5..30 & part_focus partNumbers)", () => {
    expect(
      startAdaptivePracticeSchema.safeParse({
        mode: "daily_recommended",
        targetQuestionCount: 5,
      }).success
    ).toBe(true);
    expect(
      startAdaptivePracticeSchema.safeParse({
        mode: "daily_recommended",
        targetQuestionCount: 30,
      }).success
    ).toBe(true);
    expect(
      startAdaptivePracticeSchema.safeParse({
        mode: "daily_recommended",
        targetQuestionCount: 4,
      }).success
    ).toBe(false);
    expect(
      startAdaptivePracticeSchema.safeParse({
        mode: "daily_recommended",
        targetQuestionCount: 31,
      }).success
    ).toBe(false);
    expect(
      startAdaptivePracticeSchema.safeParse({
        mode: "part_focus",
        targetQuestionCount: 10,
        partNumbers: [],
      }).success
    ).toBe(false);
    expect(
      startAdaptivePracticeSchema.safeParse({
        mode: "part_focus",
        targetQuestionCount: 10,
        partNumbers: [5, 6],
      }).success
    ).toBe(true);
  });

  it("validates generateStudyRoadmapSchema boundaries (1..24 weeks)", () => {
    expect(generateStudyRoadmapSchema.safeParse({ durationWeeks: 0 }).success).toBe(false);
    expect(generateStudyRoadmapSchema.safeParse({ durationWeeks: 1 }).success).toBe(true);
    expect(generateStudyRoadmapSchema.safeParse({ durationWeeks: 24 }).success).toBe(true);
    expect(generateStudyRoadmapSchema.safeParse({ durationWeeks: 25 }).success).toBe(false);
  });

  it("extracts 409 ERR_ADAPTIVE_SESSION_IN_PROGRESS payload safely", () => {
    const conflict = extractAdaptiveSessionConflict({
      response: {
        status: 409,
        data: {
          errorCode: "ERR_ADAPTIVE_SESSION_IN_PROGRESS",
          activeSession: {
            id: "sess-123",
            mode: "roadmap_item",
            answeredCount: 2,
            totalQuestions: 5,
            startedAt: "2026-12-10T10:00:00.000Z",
          },
        },
      },
    });
    expect(conflict).toEqual({
      id: "sess-123",
      mode: "roadmap_item",
      answeredCount: 2,
      totalQuestions: 5,
      startedAt: "2026-12-10T10:00:00.000Z",
    });
    expect(extractAdaptiveSessionConflict(new Error("other"))).toBeNull();
  });
});
