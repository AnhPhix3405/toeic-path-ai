"use client";

import React from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Layers, Loader2, Play, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  StartAdaptivePracticeFormValues,
  startAdaptivePracticeSchema,
} from "@/lib/validations/sprint9.schema";
import { StartAdaptivePracticeDto } from "@/types/adaptive-practice";

const COUNT_PRESETS = [5, 10, 15, 20, 30];
const TOEIC_PARTS = [1, 2, 3, 4, 5, 6, 7];

export interface AdaptivePracticeLauncherProps {
  isStarting: boolean;
  onStart: (dto: StartAdaptivePracticeDto) => Promise<void>;
}

export function AdaptivePracticeLauncher({
  isStarting,
  onStart,
}: AdaptivePracticeLauncherProps) {
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors },
  } = useForm<StartAdaptivePracticeFormValues>({
    resolver: zodResolver(startAdaptivePracticeSchema),
    mode: "onChange",
    defaultValues: {
      mode: "daily_recommended",
      targetQuestionCount: 10,
      partNumbers: [],
    },
  });

  const mode = useWatch({ control, name: "mode" });
  const targetQuestionCount = useWatch({
    control,
    name: "targetQuestionCount",
  });
  const selectedParts = useWatch({ control, name: "partNumbers" }) ?? [];

  const togglePart = (part: number) => {
    const next = selectedParts.includes(part)
      ? selectedParts.filter((p) => p !== part)
      : [...selectedParts, part].sort((a, b) => a - b);
    setValue("partNumbers", next, { shouldValidate: true, shouldDirty: true });
  };

  const onValidSubmit = async (values: StartAdaptivePracticeFormValues) => {
    const dto: StartAdaptivePracticeDto = {
      mode: values.mode,
      targetQuestionCount: values.targetQuestionCount,
      ...(values.mode === "part_focus"
        ? { partNumbers: values.partNumbers }
        : {}),
    };
    await onStart(dto);
  };

  return (
    <Card className="rounded-2xl border-border bg-card p-5 sm:p-6 shadow-sm">
      <form
        onSubmit={handleSubmit(onValidSubmit)}
        noValidate
        className="space-y-5"
      >
        <div>
          <h2 className="text-base font-bold text-foreground">
            Bắt đầu phiên luyện tập nhanh
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Chọn chế độ đề xuất thông minh hoặc tập trung vào các Part TOEIC bạn
            muốn cải thiện.
          </p>
        </div>

        {/* Mode selector */}
        <div
          role="radiogroup"
          aria-label="Chế độ luyện tập"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          <button
            type="button"
            role="radio"
            aria-checked={mode === "daily_recommended"}
            onClick={() =>
              setValue("mode", "daily_recommended", { shouldValidate: true })
            }
            className={cn(
              "min-h-[44px] rounded-xl border p-4 text-left transition-all cursor-pointer",
              mode === "daily_recommended"
                ? "border-primary bg-primary/5 ring-1 ring-primary"
                : "border-border bg-background hover:bg-accent/50"
            )}
          >
            <div className="flex items-center gap-2 font-bold text-sm text-foreground">
              <Sparkles className="w-4 h-4 text-primary" aria-hidden="true" />
              Đề xuất hàng ngày
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Tự động chọn câu hỏi bám sát các Part yếu và lỗi sai gần đây của
              bạn.
            </p>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={mode === "part_focus"}
            onClick={() =>
              setValue("mode", "part_focus", { shouldValidate: true })
            }
            className={cn(
              "min-h-[44px] rounded-xl border p-4 text-left transition-all cursor-pointer",
              mode === "part_focus"
                ? "border-primary bg-primary/5 ring-1 ring-primary"
                : "border-border bg-background hover:bg-accent/50"
            )}
          >
            <div className="flex items-center gap-2 font-bold text-sm text-foreground">
              <Layers className="w-4 h-4 text-sky-600" aria-hidden="true" />
              Tập trung theo Part
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Chủ động chọn một hoặc nhiều Part TOEIC (Part 1–7) để luyện chuyên
              sâu.
            </p>
          </button>
        </div>

        {/* Part multi-select when mode === part_focus */}
        {mode === "part_focus" && (
          <div className="space-y-2">
            <span className="block text-sm font-semibold text-foreground">
              Chọn Part TOEIC <span className="text-rose-600">*</span>
            </span>
            <div className="flex flex-wrap gap-2">
              {TOEIC_PARTS.map((p) => {
                const active = selectedParts.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={active}
                    onClick={() => togglePart(p)}
                    className={cn(
                      "min-h-[44px] min-w-[74px] rounded-xl border px-3 text-xs font-bold transition-colors cursor-pointer",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-foreground hover:bg-accent"
                    )}
                  >
                    Part {p}
                  </button>
                );
              })}
            </div>
            {errors.partNumbers && (
              <p
                id="partNumbers-error"
                role="alert"
                className="text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                {errors.partNumbers.message}
              </p>
            )}
          </div>
        )}

        {/* Question count */}
        <div className="space-y-2">
          <label
            htmlFor="targetQuestionCount"
            className="block text-sm font-semibold text-foreground"
          >
            Số lượng câu hỏi (5 – 30 câu)
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {COUNT_PRESETS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() =>
                  setValue("targetQuestionCount", c, {
                    shouldValidate: true,
                    shouldDirty: true,
                  })
                }
                className={cn(
                  "min-h-[44px] min-w-[56px] rounded-xl border px-3 text-xs font-mono font-bold tabular-nums cursor-pointer transition-colors",
                  targetQuestionCount === c
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-background text-foreground hover:bg-accent"
                )}
              >
                {c} câu
              </button>
            ))}
            <Input
              id="targetQuestionCount"
              type="number"
              min={5}
              max={30}
              aria-invalid={Boolean(errors.targetQuestionCount)}
              aria-describedby={
                errors.targetQuestionCount
                  ? "targetQuestionCount-error"
                  : undefined
              }
              className="w-24 min-h-[44px] font-mono tabular-nums"
              {...register("targetQuestionCount", { valueAsNumber: true })}
            />
          </div>
          {errors.targetQuestionCount && (
            <p
              id="targetQuestionCount-error"
              role="alert"
              className="text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {errors.targetQuestionCount.message}
            </p>
          )}
        </div>

        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={isStarting}
            className="min-h-[44px] w-full sm:w-auto px-6 cursor-pointer"
          >
            {isStarting ? (
              <>
                <Loader2
                  className="w-4 h-4 mr-2 animate-spin"
                  aria-hidden="true"
                />
                Đang khởi tạo phiên...
              </>
            ) : (
              <>
                <Play className="w-4 h-4 mr-2" aria-hidden="true" />
                Bắt đầu luyện tập
              </>
            )}
          </Button>
        </div>
      </form>
    </Card>
  );
}
