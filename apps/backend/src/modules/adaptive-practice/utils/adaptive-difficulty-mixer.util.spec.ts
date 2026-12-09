import { QuestionDifficulty } from '../../questions/enums/question-difficulty.enum';
import {
  allocateDifficultyCounts,
  getDifficultyRatios,
  getTodayDateVN,
  normalizeDifficulty,
} from './adaptive-difficulty-mixer.util';

describe('adaptive-difficulty-mixer.util', () => {
  it('computes difficulty ratios across all 3 mastery tiers', () => {
    expect(getDifficultyRatios(0.3)).toEqual({ easy: 0.6, medium: 0.35, hard: 0.05 });
    expect(getDifficultyRatios(0.45)).toEqual({ easy: 0.2, medium: 0.6, hard: 0.2 });
    expect(getDifficultyRatios(0.74)).toEqual({ easy: 0.2, medium: 0.6, hard: 0.2 });
    expect(getDifficultyRatios(0.75)).toEqual({ easy: 0, medium: 0.4, hard: 0.6 });
  });

  it('normalizes null/undefined difficulty to MEDIUM', () => {
    expect(normalizeDifficulty(null)).toBe(QuestionDifficulty.MEDIUM);
    expect(normalizeDifficulty(undefined)).toBe(QuestionDifficulty.MEDIUM);
    expect(normalizeDifficulty(QuestionDifficulty.HARD)).toBe(QuestionDifficulty.HARD);
  });

  it('allocates integer counts summing exactly to targetCount', () => {
    const alloc = allocateDifficultyCounts(10, 0.3);
    expect(alloc.easy + alloc.medium + alloc.hard).toBe(10);
    expect(alloc.easy).toBeGreaterThanOrEqual(alloc.medium);
  });

  it('computes today date in Asia/Ho_Chi_Minh timezone across UTC midnight boundary', () => {
    // 17:01 UTC = 00:01 Asia/Ho_Chi_Minh next day
    expect(getTodayDateVN(new Date('2026-04-10T17:01:00.000Z'))).toBe('2026-04-11');
    // 16:59 UTC = 23:59 Asia/Ho_Chi_Minh same day
    expect(getTodayDateVN(new Date('2026-04-10T16:59:00.000Z'))).toBe('2026-04-10');
  });
});
