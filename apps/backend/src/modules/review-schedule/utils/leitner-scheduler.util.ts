import { ReviewScheduleStatus } from '../enums/review-schedule-status.enum';

export type ReviewOutcomeType = 'correct' | 'wrong' | 'skipped';

export interface LeitnerScheduleState {
  boxLevel: number;
  status: ReviewScheduleStatus;
  dueDate: string | null;
  lapseCount: number;
  reviewCount: number;
  lastReviewedAt: Date | null;
}

export interface LeitnerTransitionResult {
  boxLevel: number;
  status: ReviewScheduleStatus;
  dueDate: string | null;
  lapseCount: number;
  reviewCount: number;
}

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

const LEITNER_NEXT_INTERVAL_DAYS: Record<number, number> = {
  1: 3, // Box 1 -> Box 2 (+3 days)
  2: 7, // Box 2 -> Box 3 (+7 days)
  3: 14, // Box 3 -> Box 4 (+14 days)
  4: 30, // Box 4 -> Box 5 (+30 days)
};

export function getTodayDateVN(now: Date = new Date()): string {
  const vnDate = new Date(now.getTime() + VN_OFFSET_MS);
  const year = vnDate.getUTCFullYear();
  const month = String(vnDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(vnDate.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysDateVN(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utc.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function normalizeDateOnly(value: Date | string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  if (value instanceof Date) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(value).slice(0, 10);
}

export function computeLeitnerTransition(
  existing: LeitnerScheduleState | null,
  outcome: ReviewOutcomeType,
  todayVN: string,
  occurredAt: Date,
): LeitnerTransitionResult | null {
  if (existing?.status === ReviewScheduleStatus.SUSPENDED) {
    return null;
  }

  if (
    existing?.lastReviewedAt &&
    new Date(existing.lastReviewedAt).getTime() === occurredAt.getTime()
  ) {
    return null;
  }

  if (outcome === 'wrong' || outcome === 'skipped') {
    return {
      boxLevel: 1,
      status: ReviewScheduleStatus.ACTIVE,
      dueDate: addDaysDateVN(todayVN, 1),
      lapseCount: (existing?.lapseCount ?? 0) + 1,
      reviewCount: existing?.reviewCount ?? 0,
    };
  }

  // outcome === 'correct': only advance existing ACTIVE items that are due (dueDate <= todayVN)
  if (
    !existing ||
    existing.status !== ReviewScheduleStatus.ACTIVE ||
    existing.dueDate === null ||
    existing.dueDate > todayVN
  ) {
    return null;
  }

  const nextReviewCount = existing.reviewCount + 1;
  if (existing.boxLevel >= 5) {
    return {
      boxLevel: 5,
      status: ReviewScheduleStatus.MASTERED,
      dueDate: null,
      lapseCount: existing.lapseCount,
      reviewCount: nextReviewCount,
    };
  }

  const intervalDays = LEITNER_NEXT_INTERVAL_DAYS[existing.boxLevel] ?? 3;
  return {
    boxLevel: existing.boxLevel + 1,
    status: ReviewScheduleStatus.ACTIVE,
    dueDate: addDaysDateVN(todayVN, intervalDays),
    lapseCount: existing.lapseCount,
    reviewCount: nextReviewCount,
  };
}
