"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircle,
  Headphones,
  Link2,
  Loader2,
  Lock,
  Save,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AudioPlayer } from "@/features/media/components/audio-player";
import {
  EXAM_FULL_AUDIO_MAX_SIZE_BYTES,
  examsService,
} from "@/services/exams.service";
import {
  ExamDetail,
  ExamType,
  ScoreConversionType,
} from "@/types/exam";
import {
  examFormSchema,
  ExamFormValues,
} from "@/lib/validations/exam.schema";

export interface ExamFormProps {
  mode: "create" | "edit";
  initialExam?: ExamDetail | null;
  isSubmitting?: boolean;
  serverTitleError?: string | null;
  onClearServerTitleError?: () => void;
  onSubmit: (values: ExamFormValues) => Promise<void> | void;
  onCancel?: () => void;
}

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 16);
}

export function ExamForm({
  mode,
  initialExam,
  isSubmitting = false,
  serverTitleError = null,
  onClearServerTitleError,
  onSubmit,
  onCancel,
}: ExamFormProps) {
  const isClosedLocked = mode === "edit" && initialExam?.status === "closed";

  const [values, setValues] = useState<ExamFormValues>({
    title: initialExam?.title || "",
    description: initialExam?.description || "",
    type: initialExam?.type || "full_test",
    durationMinutes: initialExam?.durationMinutes ?? 120,
    maxAttempts:
      initialExam?.maxAttempts !== undefined && initialExam?.maxAttempts !== null
        ? initialExam.maxAttempts
        : "",
    passingScore:
      initialExam?.passingScore !== undefined &&
      initialExam?.passingScore !== null
        ? initialExam.passingScore
        : "",
    openAt: toDatetimeLocalValue(initialExam?.openAt),
    closeAt: toDatetimeLocalValue(initialExam?.closeAt),
    allowPartPractice: initialExam?.allowPartPractice ?? true,
    isShuffledQuestions: initialExam?.isShuffledQuestions ?? false,
    isShuffledOptions: initialExam?.isShuffledOptions ?? false,
    scoreConversionType:
      initialExam?.scoreConversionType || "DEFAULT_ETS",
    fullAudioUrl: initialExam?.fullAudioUrl || "",
  });

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [audioInputMode, setAudioInputMode] = useState<"upload" | "url">(
    initialExam?.fullAudioUrl ? "url" : "upload"
  );
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFullAudioFileSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = "." + (file.name.split(".").pop()?.toLowerCase() ?? "");
    if (ext !== ".mp3" && ext !== ".wav") {
      setFieldErrors((prev) => ({
        ...prev,
        fullAudioUrl: "Chỉ hỗ trợ tệp âm thanh định dạng .mp3 hoặc .wav.",
      }));
      e.target.value = "";
      return;
    }

    if (file.size > EXAM_FULL_AUDIO_MAX_SIZE_BYTES) {
      const maxMb = Math.round(EXAM_FULL_AUDIO_MAX_SIZE_BYTES / (1024 * 1024));
      setFieldErrors((prev) => ({
        ...prev,
        fullAudioUrl: `Kích thước tệp vượt quá giới hạn tối đa ${maxMb} MB.`,
      }));
      e.target.value = "";
      return;
    }

    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.fullAudioUrl;
      return next;
    });

    setIsUploadingAudio(true);
    setUploadProgress(0);
    try {
      const publicUrl = await examsService.uploadFullAudio(file, (pct) => {
        setUploadProgress(pct);
      });
      setValues((prev) => ({ ...prev, fullAudioUrl: publicUrl }));
      toast.success("Tải lên tệp Audio Full đề thành công!");
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Không thể tải tệp Audio Full đề lên máy chủ lưu trữ.";
      setFieldErrors((prev) => ({ ...prev, fullAudioUrl: msg }));
      toast.error(msg);
    } finally {
      setIsUploadingAudio(false);
      e.target.value = "";
    }
  };

  const handleTypeChange = (nextType: ExamType) => {
    if (isClosedLocked) return;
    setValues((prev) => ({
      ...prev,
      type: nextType,
      fullAudioUrl: nextType === "full_test" ? prev.fullAudioUrl : "",
      durationMinutes:
        nextType === "full_test"
          ? 120
          : nextType === "placement_test"
          ? 45
          : 30,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});

    const parsed = examFormSchema.safeParse(values);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] || "form");
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    await onSubmit(values);
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-6 space-y-6"
    >
      {/* Review Focus 1: Locked fields warning when status === 'closed' */}
      {isClosedLocked && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-3 text-amber-900 dark:text-amber-200 text-xs"
        >
          <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">
              Đề thi đang ở trạng thái Đã đóng (Closed)
            </p>
            <p>
              Theo quy tắc bảo toàn dữ liệu thi (BR16.7), hệ thống chỉ cho phép
              chỉnh sửa tiêu đề và mô tả hiển thị. Các thông số kỹ thuật cốt lõi
              (loại đề, thời lượng, quy tắc xáo trộn, thang điểm) đã được khóa.
            </p>
          </div>
        </div>
      )}

      {/* Title & Description */}
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="exam-title-input"
            className="block text-xs font-bold text-slate-700 dark:text-slate-300"
          >
            Tiêu đề đề thi *
          </label>
          <Input
            id="exam-title-input"
            value={values.title}
            onChange={(e) => {
              setValues((prev) => ({ ...prev, title: e.target.value }));
              if (serverTitleError) {
                onClearServerTitleError?.();
              }
            }}
            placeholder="Ví dụ: ETS TOEIC 2026 Test 01 - Full Mock Exam"
            className="rounded-xl"
          />
          {(fieldErrors.title || serverTitleError) && (
            <p
              role="alert"
              className="text-xs font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              {fieldErrors.title || serverTitleError}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="exam-description-input"
            className="block text-xs font-bold text-slate-700 dark:text-slate-300"
          >
            Mô tả đề thi (Tùy chọn)
          </label>
          <textarea
            id="exam-description-input"
            rows={3}
            value={values.description || ""}
            onChange={(e) =>
              setValues((prev) => ({ ...prev, description: e.target.value }))
            }
            placeholder="Nhập mô tả cấu trúc, mục tiêu hoặc hướng dẫn cho học viên..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* Exam Type Selector */}
      <div className="space-y-2">
        <span className="block text-xs font-bold text-slate-700 dark:text-slate-300">
          Loại hình đề thi *
        </span>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(
            [
              {
                value: "full_test",
                label: "Full Test (Chuẩn 200 câu)",
                desc: "Tự động tạo sẵn 7 Part chuẩn ETS (100 Listening + 100 Reading), mặc định 120 phút.",
              },
              {
                value: "mini_test",
                label: "Mini Test (Rút gọn)",
                desc: "Tùy chọn các Part và số lượng câu hỏi linh hoạt để luyện tập chuyên sâu.",
              },
              {
                value: "placement_test",
                label: "Placement Test (Đầu vào)",
                desc: "Đề kiểm tra phân loại trình độ từ 20–100 câu (bắt buộc có cả Listening & Reading).",
              },
            ] as const
          ).map((item) => {
            const isSelected = values.type === item.value;
            return (
              <button
                key={item.value}
                type="button"
                disabled={isClosedLocked || mode === "edit"}
                onClick={() => handleTypeChange(item.value)}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  isSelected
                    ? "border-indigo-600 bg-indigo-50/60 dark:bg-indigo-950/40"
                    : "border-slate-200 dark:border-slate-800 hover:border-slate-300"
                }`}
              >
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {item.label}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {item.desc}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Duration, Max Attempts, Passing Score, Score Conversion */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="space-y-1.5">
          <label
            htmlFor="exam-duration-input"
            className="block text-xs font-bold text-slate-700 dark:text-slate-300"
          >
            Thời lượng làm bài (Phút) *
          </label>
          <Input
            id="exam-duration-input"
            type="number"
            disabled={isClosedLocked}
            value={values.durationMinutes}
            onChange={(e) =>
              setValues((prev) => ({
                ...prev,
                durationMinutes: Number(e.target.value),
              }))
            }
            className="rounded-xl"
          />
          {fieldErrors.durationMinutes && (
            <p
              role="alert"
              className="text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {fieldErrors.durationMinutes}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="exam-max-attempts-input"
            className="block text-xs font-bold text-slate-700 dark:text-slate-300"
          >
            Số lượt làm tối đa (Trống = Vô hạn)
          </label>
          <Input
            id="exam-max-attempts-input"
            type="number"
            min={1}
            disabled={isClosedLocked}
            value={values.maxAttempts ?? ""}
            onChange={(e) =>
              setValues((prev) => ({
                ...prev,
                maxAttempts:
                  e.target.value === "" ? "" : Number(e.target.value),
              }))
            }
            placeholder="Không giới hạn"
            className="rounded-xl"
          />
          {fieldErrors.maxAttempts && (
            <p
              role="alert"
              className="text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {fieldErrors.maxAttempts}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="exam-passing-score-input"
            className="block text-xs font-bold text-slate-700 dark:text-slate-300"
          >
            Điểm chuẩn đạt (0 – 990)
          </label>
          <Input
            id="exam-passing-score-input"
            type="number"
            min={0}
            max={990}
            disabled={isClosedLocked}
            value={values.passingScore ?? ""}
            onChange={(e) =>
              setValues((prev) => ({
                ...prev,
                passingScore:
                  e.target.value === "" ? "" : Number(e.target.value),
              }))
            }
            placeholder="Ví dụ: 600"
            className="rounded-xl"
          />
          {fieldErrors.passingScore && (
            <p
              role="alert"
              className="text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {fieldErrors.passingScore}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="exam-conversion-select"
            className="block text-xs font-bold text-slate-700 dark:text-slate-300"
          >
            Thang quy đổi điểm
          </label>
          <select
            id="exam-conversion-select"
            disabled={isClosedLocked}
            value={values.scoreConversionType}
            onChange={(e) =>
              setValues((prev) => ({
                ...prev,
                scoreConversionType: e.target.value as ScoreConversionType,
              }))
            }
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent px-3 text-xs font-medium disabled:opacity-50"
          >
            <option value="DEFAULT_ETS">Chuẩn ETS TOEIC (10 – 990)</option>
            <option value="RAW_PERCENTAGE">Phần trăm số câu đúng (%)</option>
            <option value="CUSTOM">Thang quy đổi tùy chỉnh</option>
          </select>
        </div>
      </div>

      {/* Schedule OpenAt & CloseAt */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label
            htmlFor="exam-open-at-input"
            className="block text-xs font-bold text-slate-700 dark:text-slate-300"
          >
            Thời điểm mở đề (Tùy chọn)
          </label>
          <Input
            id="exam-open-at-input"
            type="datetime-local"
            value={values.openAt || ""}
            onChange={(e) =>
              setValues((prev) => ({ ...prev, openAt: e.target.value }))
            }
            className="rounded-xl"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="exam-close-at-input"
            className="block text-xs font-bold text-slate-700 dark:text-slate-300"
          >
            Thời điểm đóng đề (Tùy chọn)
          </label>
          <Input
            id="exam-close-at-input"
            type="datetime-local"
            value={values.closeAt || ""}
            onChange={(e) =>
              setValues((prev) => ({ ...prev, closeAt: e.target.value }))
            }
            className="rounded-xl"
          />
          {fieldErrors.closeAt && (
            <p
              role="alert"
              className="text-xs font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              {fieldErrors.closeAt}
            </p>
          )}
        </div>
      </div>

      {/* Full Test Audio Upload or Direct URL (Only for full_test) */}
      {values.type === "full_test" && (
        <div className="p-4 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/50 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <Headphones className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  File Audio Full Đề (Chỉ áp dụng cho Full Test)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tải tệp .mp3 / .wav (tối đa 45MB) hoặc gán trực tiếp đường dẫn URL.
                </p>
              </div>
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5 self-start sm:self-auto">
              <button
                type="button"
                disabled={isClosedLocked || isUploadingAudio}
                onClick={() => setAudioInputMode("upload")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  audioInputMode === "upload"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                <UploadCloud className="w-3.5 h-3.5" />
                Tải file lên
              </button>
              <button
                type="button"
                disabled={isClosedLocked || isUploadingAudio}
                onClick={() => setAudioInputMode("url")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  audioInputMode === "url"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                Gán URL
              </button>
            </div>
          </div>

          {audioInputMode === "upload" ? (
            <div className="space-y-2">
              <input
                ref={audioFileInputRef}
                type="file"
                accept=".mp3,.wav,audio/mpeg,audio/wav"
                disabled={isClosedLocked || isUploadingAudio}
                onChange={handleFullAudioFileSelect}
                className="hidden"
              />
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isClosedLocked || isUploadingAudio}
                  onClick={() => audioFileInputRef.current?.click()}
                  className="rounded-xl text-xs cursor-pointer bg-white dark:bg-slate-900"
                >
                  {isUploadingAudio ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      Đang tải lên... {uploadProgress}%
                    </>
                  ) : (
                    <>
                      <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
                      Chọn tệp Audio Full đề (.mp3 / .wav · ≤ 45MB)
                    </>
                  )}
                </Button>
                {isUploadingAudio && (
                  <div className="flex-1 min-w-[140px] h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <label
                htmlFor="exam-full-audio-url-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Đường dẫn URL file Audio Full đề
              </label>
              <Input
                id="exam-full-audio-url-input"
                type="url"
                disabled={isClosedLocked}
                value={values.fullAudioUrl || ""}
                onChange={(e) =>
                  setValues((prev) => ({ ...prev, fullAudioUrl: e.target.value }))
                }
                placeholder="https://.../full-test-listening.mp3"
                className="rounded-xl bg-white dark:bg-slate-900"
              />
            </div>
          )}

          {fieldErrors.fullAudioUrl && (
            <p
              role="alert"
              className="text-xs font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              {fieldErrors.fullAudioUrl}
            </p>
          )}

          {values.fullAudioUrl?.trim() && (
            <div className="space-y-2 pt-2 border-t border-indigo-200/60 dark:border-indigo-900/40">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 truncate">
                  URL hiện tại: {values.fullAudioUrl}
                </span>
                {!isClosedLocked && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setValues((prev) => ({ ...prev, fullAudioUrl: "" }))
                    }
                    className="h-7 px-2 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 mr-1" />
                    Gỡ audio
                  </Button>
                )}
              </div>
              {/^https?:\/\/\S+/i.test(values.fullAudioUrl.trim()) && (
                <AudioPlayer
                  key={values.fullAudioUrl.trim()}
                  src={values.fullAudioUrl.trim()}
                  fileName="Audio Full Test"
                  variant="compact"
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* Toggles: allowPartPractice, isShuffledQuestions, isShuffledOptions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
          <input
            type="checkbox"
            disabled={isClosedLocked}
            checked={values.allowPartPractice}
            onChange={(e) =>
              setValues((prev) => ({
                ...prev,
                allowPartPractice: e.target.checked,
              }))
            }
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
          />
          <div className="text-xs">
            <p className="font-bold text-slate-800 dark:text-slate-200">
              Cho phép luyện tập từng Part
            </p>
            <p className="text-[11px] text-slate-500">
              Học viên có thể bóc tách từng Part để tự luyện tập (allowPartPractice).
            </p>
          </div>
        </label>

        <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
          <input
            type="checkbox"
            disabled={isClosedLocked}
            checked={values.isShuffledQuestions}
            onChange={(e) =>
              setValues((prev) => ({
                ...prev,
                isShuffledQuestions: e.target.checked,
              }))
            }
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
          />
          <div className="text-xs">
            <p className="font-bold text-slate-800 dark:text-slate-200">
              Xáo trộn thứ tự câu hỏi
            </p>
            <p className="text-[11px] text-slate-500">
              Đảo ngẫu nhiên vị trí câu hỏi nhưng giữ nguyên tính liên tục của nhóm đoạn văn.
            </p>
          </div>
        </label>

        <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
          <input
            type="checkbox"
            disabled={isClosedLocked}
            checked={values.isShuffledOptions}
            onChange={(e) =>
              setValues((prev) => ({
                ...prev,
                isShuffledOptions: e.target.checked,
              }))
            }
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
          />
          <div className="text-xs">
            <p className="font-bold text-slate-800 dark:text-slate-200">
              Xáo trộn đáp án A/B/C/D
            </p>
            <p className="text-[11px] text-slate-500">
              Đảo thứ tự các phương án lựa chọn khi phát đề cho học viên.
            </p>
          </div>
        </label>
      </div>

      {/* Form Footer */}
      <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            className="rounded-xl text-xs cursor-pointer"
          >
            Hủy bỏ
          </Button>
        )}

        <Button
          type="submit"
          disabled={isSubmitting}
          className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs cursor-pointer"
        >
          {isSubmitting ? (
            <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
          ) : (
            <Save className="w-4 h-4 mr-1.5" />
          )}
          {mode === "create" ? "Khởi tạo đề thi" : "Lưu thay đổi"}
        </Button>
      </div>
    </form>
  );
}
