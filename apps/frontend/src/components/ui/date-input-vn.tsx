"use client";

import React, { useRef, useState } from "react";
import { Calendar, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { formatDateVN, parseDateVNToISO } from "@/lib/date-format";
import { cn } from "@/lib/utils";

export interface DateInputVNProps {
  id?: string;
  value?: string | null;
  onChange: (isoValue: string | null) => void;
  onBlur?: () => void;
  min?: string;
  max?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function formatTypingDateVN(raw: string, prev: string): string {
  // Allow user to backspace cleanly over a slash
  if (raw.length < prev.length) {
    return raw.replace(/[^\d/]/g, "").slice(0, 10);
  }
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function DateInputVN({
  id,
  value,
  onChange,
  onBlur,
  min,
  max,
  placeholder = "dd/mm/yyyy",
  disabled = false,
  className,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: DateInputVNProps) {
  const nativePickerRef = useRef<HTMLInputElement>(null);
  const [draftText, setDraftText] = useState<string | null>(null);

  const syncedText =
    value && ISO_DATE_RE.test(value) ? formatDateVN(value, "") : value ?? "";
  const displayText = draftText ?? syncedText;

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatTypingDateVN(e.target.value, displayText);

    if (!formatted.trim()) {
      setDraftText(null);
      onChange(null);
      return;
    }

    if (formatted.length === 10) {
      const iso = parseDateVNToISO(formatted);
      setDraftText(null);
      // Pass raw invalid string when 10 chars fail calendar check so Zod shows inline alert
      onChange(iso ?? formatted);
      return;
    }

    setDraftText(formatted);
  };

  const handleTextBlur = () => {
    if (draftText && draftText.trim() && draftText.length < 10) {
      onChange(draftText.trim());
      setDraftText(null);
    }
    onBlur?.();
  };

  const handleNativePickerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const iso = e.target.value;
    setDraftText(null);
    onChange(iso || null);
  };

  const handleOpenPicker = () => {
    const picker = nativePickerRef.current;
    if (!picker || disabled) return;
    if (typeof picker.showPicker === "function") {
      try {
        picker.showPicker();
        return;
      } catch {
        // Fallback below for browsers without showPicker support
      }
    }
    picker.focus();
    picker.click();
  };

  const handleClear = () => {
    setDraftText(null);
    onChange(null);
  };

  const nativeValue = value && ISO_DATE_RE.test(value) ? value : "";

  return (
    <div className="relative">
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={10}
        placeholder={placeholder}
        disabled={disabled}
        value={displayText}
        onChange={handleTextChange}
        onBlur={handleTextBlur}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        className={cn("font-mono tabular-nums pr-16", className)}
      />

      <input
        ref={nativePickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        min={min}
        max={max}
        value={nativeValue}
        onChange={handleNativePickerChange}
        className="sr-only"
      />

      <div className="absolute inset-y-0 right-1.5 flex items-center gap-0.5">
        {displayText && !disabled && (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Xóa ngày đã chọn"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={handleOpenPicker}
          aria-label="Chọn ngày từ lịch"
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Calendar className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
