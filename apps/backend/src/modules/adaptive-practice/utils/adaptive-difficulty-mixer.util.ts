import { QuestionDifficulty } from '../../questions/enums/question-difficulty.enum';

export interface DifficultyRatios {
  easy: number;
  medium: number;
  hard: number;
}

export interface DifficultyAllocation {
  easy: number;
  medium: number;
  hard: number;
}

export function getDifficultyRatios(mastery: number): DifficultyRatios {
  if (mastery < 0.45) {
    return { easy: 0.6, medium: 0.35, hard: 0.05 };
  }
  if (mastery < 0.75) {
    return { easy: 0.2, medium: 0.6, hard: 0.2 };
  }
  return { easy: 0, medium: 0.4, hard: 0.6 };
}

export function normalizeDifficulty(
  difficulty: QuestionDifficulty | null | undefined,
): QuestionDifficulty {
  return difficulty ?? QuestionDifficulty.MEDIUM;
}

export function allocateDifficultyCounts(
  targetCount: number,
  mastery: number,
): DifficultyAllocation {
  if (targetCount <= 0) {
    return { easy: 0, medium: 0, hard: 0 };
  }
  const ratios = getDifficultyRatios(mastery);
  const easy = Math.round(targetCount * ratios.easy);
  const hard = Math.round(targetCount * ratios.hard);
  const medium = Math.max(0, targetCount - easy - hard);
  const total = easy + medium + hard;
  if (total > targetCount) {
    const excess = total - targetCount;
    return {
      easy: Math.max(0, easy - excess),
      medium,
      hard,
    };
  }
  return { easy, medium, hard };
}

/**
 * Returns YYYY-MM-DD in Asia/Ho_Chi_Minh (UTC+7) timezone (Decision D3).
 */
export function getTodayDateVN(now: Date = new Date()): string {
  const vnTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const year = vnTime.getUTCFullYear();
  const month = String(vnTime.getUTCMonth() + 1).padStart(2, '0');
  const day = String(vnTime.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
