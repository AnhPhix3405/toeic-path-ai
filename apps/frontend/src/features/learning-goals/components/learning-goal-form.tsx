"use client";

import React, { useEffect } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { BookOpen, Headphones, Loader2, Save, Scale } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DateInputVN } from "@/components/ui/date-input-vn";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { addDaysUTC, addYearsUTC, getTodayDateUTC } from "@/lib/date-format";
import {
  UpsertLearningGoalFormValues,
  upsertLearningGoalSchema,
} from "@/lib/validations/learning-goal.schema";
import {
  LearningFocusMode,
  LearningGoalResponse,
  UpsertLearningGoalDto,
} from "@/types/learning-goal";

const SCORE_PRESETS = [500, 650, 750, 850, 900];
const MINUTE_PRESETS = [30, 45, 60, 90];
const DAY_PRESETS = [3, 5, 7];

const FOCUS_OPTIONS: Array<{
  value: LearningFocusMode;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    value: "balanced",
    title: "Cân bằng Nghe & Đọc",
    description: "Phân bổ đồng đều Part 1–4 và Part 5–7",
    icon: Scale,
  },
  {
    value: "listening",
    title: "Tập trung Nghe",
    description: "Ưu tiên cải thiện kỹ năng Listening (Part 1–4)",
    icon: Headphones,
  },
  {
    value: "reading",
    title: "Tập trung Đọc",
    description: "Ưu tiên ngữ pháp, từ vựng và đọc hiểu (Part 5–7)",
    icon: BookOpen,
  },
];

export interface LearningGoalFormProps {
  goalResponse: LearningGoalResponse | undefined;
  isSubmitting: boolean;
  onSubmitGoal: (payload: UpsertLearningGoalDto) => Promise<void>;
  onDraftChange?: (draft: {
    targetScore: number;
    currentScore: number | null;
    targetExamDate: string | null;
    dailyStudyMinutes: number;
    weeklyStudyDays: number;
    focusMode: LearningFocusMode;
  }) => void;
}

export function LearningGoalForm({
  goalResponse,
  isSubmitting,
  onSubmitGoal,
  onDraftChange,
}: LearningGoalFormProps) {
  const todayUTC = getTodayDateUTC();
  const minExamDate = addDaysUTC(todayUTC, 7);
  const maxExamDate = addYearsUTC(todayUTC, 3);

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    control,
    formState: { errors },
  } = useForm<UpsertLearningGoalFormValues>({
    resolver: zodResolver(upsertLearningGoalSchema),
    mode: "onChange",
    defaultValues: {
      targetScore: goalResponse?.goal?.targetScore ?? 650,
      currentScore: goalResponse?.goal?.currentScore ?? null,
      targetExamDate: goalResponse?.goal?.targetExamDate ?? null,
      dailyStudyMinutes: goalResponse?.goal?.dailyStudyMinutes ?? 45,
      weeklyStudyDays: goalResponse?.goal?.weeklyStudyDays ?? 5,
      focusMode: goalResponse?.goal?.focusMode ?? "balanced",
    },
  });

  useEffect(() => {
    if (!goalResponse) return;
    reset({
      targetScore: goalResponse.goal?.targetScore ?? 650,
      currentScore: goalResponse.goal?.currentScore ?? null,
      targetExamDate: goalResponse.goal?.targetExamDate ?? null,
      dailyStudyMinutes: goalResponse.goal?.dailyStudyMinutes ?? 45,
      weeklyStudyDays: goalResponse.goal?.weeklyStudyDays ?? 5,
      focusMode: goalResponse.goal?.focusMode ?? "balanced",
    });
  }, [goalResponse, reset]);

  const watchedTarget = useWatch({ control, name: "targetScore" });
  const watchedCurrent = useWatch({ control, name: "currentScore" });
  const watchedDate = useWatch({ control, name: "targetExamDate" });
  const watchedMinutes = useWatch({ control, name: "dailyStudyMinutes" });
  const watchedDays = useWatch({ control, name: "weeklyStudyDays" });
  const watchedFocus = useWatch({ control, name: "focusMode" });

  useEffect(() => {
    onDraftChange?.({
      targetScore: Number.isFinite(watchedTarget) ? watchedTarget : 650,
      currentScore:
        typeof watchedCurrent === "number" && Number.isFinite(watchedCurrent)
          ? watchedCurrent
          : null,
      targetExamDate: watchedDate || null,
      dailyStudyMinutes:
        typeof watchedMinutes === "number" && Number.isFinite(watchedMinutes)
          ? watchedMinutes
          : 45,
      weeklyStudyDays:
        typeof watchedDays === "number" && Number.isFinite(watchedDays)
          ? watchedDays
          : 5,
      focusMode: watchedFocus ?? "balanced",
    });
  }, [
    watchedTarget,
    watchedCurrent,
    watchedDate,
    watchedMinutes,
    watchedDays,
    watchedFocus,
    onDraftChange,
  ]);

  const onValidSubmit = async (values: UpsertLearningGoalFormValues) => {
    const payload: UpsertLearningGoalDto = {
      targetScore: values.targetScore,
      currentScore:
        values.currentScore === undefined ? null : values.currentScore,
      targetExamDate: values.targetExamDate?.trim()
        ? values.targetExamDate.trim()
        : null,
      dailyStudyMinutes: values.dailyStudyMinutes ?? 45,
      weeklyStudyDays: values.weeklyStudyDays ?? 5,
      focusMode: values.focusMode ?? "balanced",
    };

    try {
      await onSubmitGoal(payload);
      toast.success("Đã lưu mục tiêu học tập thành công!");
    } catch {
      toast.error("Không thể lưu mục tiêu học tập. Vui lòng thử lại.");
    }
  };

  return (
    <Card className="rounded-2xl border-border bg-card p-5 sm:p-6 shadow-sm">
      <form
        onSubmit={handleSubmit(onValidSubmit)}
        noValidate
        className="space-y-6"
      >
        {/* Group 1: Target & Current Score */}
        <div className="space-y-4">
          <div>
            <h2 className="text-base font-bold text-foreground">
              1. Điểm số & Ngày thi dự kiến
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Chọn mốc điểm TOEIC bạn hướng tới (từ 10 đến 990, bội số của 5).
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="targetScore"
              className="block text-sm font-semibold text-foreground"
            >
              Điểm TOEIC mục tiêu <span className="text-rose-600">*</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {SCORE_PRESETS.map((preset) => {
                const active = watchedTarget === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      setValue("targetScore", preset, {
                        shouldValidate: true,
                        shouldDirty: true,
                      })
                    }
                    className={cn(
                      "min-h-[44px] min-w-[64px] rounded-xl border px-3.5 text-sm font-mono font-bold tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-foreground hover:bg-accent"
                    )}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
            <Input
              id="targetScore"
              type="number"
              step={5}
              min={10}
              max={990}
              aria-invalid={Boolean(errors.targetScore)}
              aria-describedby={
                errors.targetScore ? "targetScore-error" : undefined
              }
              className="font-mono tabular-nums min-h-[44px]"
              {...register("targetScore", { valueAsNumber: true })}
            />
            {errors.targetScore && (
              <p
                id="targetScore-error"
                role="alert"
                className="text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                {errors.targetScore.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="currentScore"
                className="block text-sm font-semibold text-foreground"
              >
                Điểm hiện tại tự ước lượng{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  (tùy chọn)
                </span>
              </label>
              <Input
                id="currentScore"
                type="number"
                step={5}
                min={10}
                max={990}
                placeholder="VD: 550 (để trống nếu chưa biết)"
                aria-invalid={Boolean(errors.currentScore)}
                aria-describedby={
                  errors.currentScore ? "currentScore-error" : undefined
                }
                className="font-mono tabular-nums min-h-[44px]"
                {...register("currentScore", {
                  setValueAs: (v) =>
                    v === "" || v === null || v === undefined
                      ? null
                      : Number(v),
                })}
              />
              {errors.currentScore && (
                <p
                  id="currentScore-error"
                  role="alert"
                  className="text-xs font-medium text-rose-600 dark:text-rose-400"
                >
                  {errors.currentScore.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="targetExamDate"
                className="block text-sm font-semibold text-foreground"
              >
                Ngày thi dự kiến{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  (tùy chọn)
                </span>
              </label>
              <Controller
                control={control}
                name="targetExamDate"
                render={({ field }) => (
                  <DateInputVN
                    id="targetExamDate"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    min={minExamDate}
                    max={maxExamDate}
                    aria-invalid={Boolean(errors.targetExamDate)}
                    aria-describedby={
                      errors.targetExamDate ? "targetExamDate-error" : undefined
                    }
                    className="min-h-[44px]"
                  />
                )}
              />
              {errors.targetExamDate && (
                <p
                  id="targetExamDate-error"
                  role="alert"
                  className="text-xs font-medium text-rose-600 dark:text-rose-400"
                >
                  {errors.targetExamDate.message}
                </p>
              )}
            </div>
          </div>
        </div>

        <hr className="border-border" />

        {/* Group 2: Study Rhythm & Focus Mode */}
        <div className="space-y-4">
          <div>
            <h2 className="text-base font-bold text-foreground">
              2. Thời gian biểu & Trọng tâm ôn luyện
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Thiết lập nhịp độ phù hợp để hệ thống gợi ý bài tập vừa sức mỗi ngày.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label
                htmlFor="dailyStudyMinutes"
                className="block text-sm font-semibold text-foreground"
              >
                Thời lượng học mỗi ngày (phút)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {MINUTE_PRESETS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() =>
                      setValue("dailyStudyMinutes", m, {
                        shouldValidate: true,
                        shouldDirty: true,
                      })
                    }
                    className={cn(
                      "min-h-[44px] min-w-[52px] rounded-lg border px-2.5 text-xs font-mono font-semibold cursor-pointer transition-colors",
                      watchedMinutes === m
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-background text-foreground hover:bg-accent"
                    )}
                  >
                    {m}p
                  </button>
                ))}
              </div>
              <Input
                id="dailyStudyMinutes"
                type="number"
                min={15}
                max={360}
                aria-invalid={Boolean(errors.dailyStudyMinutes)}
                aria-describedby={
                  errors.dailyStudyMinutes
                    ? "dailyStudyMinutes-error"
                    : undefined
                }
                className="font-mono tabular-nums min-h-[44px]"
                {...register("dailyStudyMinutes", { valueAsNumber: true })}
              />
              {errors.dailyStudyMinutes && (
                <p
                  id="dailyStudyMinutes-error"
                  role="alert"
                  className="text-xs font-medium text-rose-600 dark:text-rose-400"
                >
                  {errors.dailyStudyMinutes.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label
                htmlFor="weeklyStudyDays"
                className="block text-sm font-semibold text-foreground"
              >
                Số ngày học mỗi tuần
              </label>
              <div className="flex flex-wrap gap-1.5">
                {DAY_PRESETS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() =>
                      setValue("weeklyStudyDays", d, {
                        shouldValidate: true,
                        shouldDirty: true,
                      })
                    }
                    className={cn(
                      "min-h-[44px] min-w-[64px] rounded-lg border px-3 text-xs font-semibold cursor-pointer transition-colors",
                      watchedDays === d
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-background text-foreground hover:bg-accent"
                    )}
                  >
                    {d} ngày
                  </button>
                ))}
              </div>
              <Input
                id="weeklyStudyDays"
                type="number"
                min={1}
                max={7}
                aria-invalid={Boolean(errors.weeklyStudyDays)}
                aria-describedby={
                  errors.weeklyStudyDays ? "weeklyStudyDays-error" : undefined
                }
                className="font-mono tabular-nums min-h-[44px]"
                {...register("weeklyStudyDays", { valueAsNumber: true })}
              />
              {errors.weeklyStudyDays && (
                <p
                  id="weeklyStudyDays-error"
                  role="alert"
                  className="text-xs font-medium text-rose-600 dark:text-rose-400"
                >
                  {errors.weeklyStudyDays.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <span
              id="focusMode-label"
              className="block text-sm font-semibold text-foreground"
            >
              Trọng tâm ôn luyện
            </span>
            <div
              role="radiogroup"
              aria-labelledby="focusMode-label"
              className="grid grid-cols-1 sm:grid-cols-3 gap-3"
            >
              {FOCUS_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const selected = (watchedFocus ?? "balanced") === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() =>
                      setValue("focusMode", opt.value, {
                        shouldValidate: true,
                        shouldDirty: true,
                      })
                    }
                    className={cn(
                      "min-h-[44px] rounded-xl border p-3.5 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                      selected
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-border bg-background hover:bg-accent/50"
                    )}
                  >
                    <Icon
                      className={cn(
                        "w-4 h-4 mb-1.5",
                        selected ? "text-primary" : "text-muted-foreground"
                      )}
                      aria-hidden="true"
                    />
                    <p className="text-sm font-bold text-foreground">
                      {opt.title}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
          <Button
            type="submit"
            disabled={isSubmitting}
            className="min-h-[44px] px-6 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" aria-hidden="true" />
                Đang lưu mục tiêu...
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" aria-hidden="true" />
                Lưu mục tiêu học tập
              </>
            )}
          </Button>
        </div>
      </form>
    </Card>
  );
}
