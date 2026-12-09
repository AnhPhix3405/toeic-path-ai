import { QuestionDifficulty } from '../../questions/enums/question-difficulty.enum';

/**
 * Standard TOEIC Full Test (200 questions) part weights:
 * Listening (100): Part 1 (6), Part 2 (25), Part 3 (39), Part 4 (30)
 * Reading (100): Part 5 (30), Part 6 (16), Part 7 (54)
 */
export const TOEIC_PART_WEIGHTS: Readonly<Record<number, number>> = {
  1: 6,
  2: 25,
  3: 39,
  4: 30,
  5: 30,
  6: 16,
  7: 54,
};

export const TOEIC_PART_NUMBERS = [1, 2, 3, 4, 5, 6, 7] as const;
export const LISTENING_PARTS = [1, 2, 3, 4] as const;
export const READING_PARTS = [5, 6, 7] as const;

export const TOEIC_TOTAL_WEIGHT = 200;
export const LISTENING_TOTAL_WEIGHT = 100;
export const READING_TOTAL_WEIGHT = 100;

export const DIFFICULTY_WEIGHTS: Readonly<Record<QuestionDifficulty, number>> = {
  [QuestionDifficulty.EASY]: 0.85,
  [QuestionDifficulty.MEDIUM]: 1.0,
  [QuestionDifficulty.HARD]: 1.2,
};

export const DEFAULT_DIFFICULTY_WEIGHT = 1.0;

/**
 * Bayesian prior smoothing parameters:
 * mastery_init = (correct + BAYESIAN_PRIOR_MEAN * BAYESIAN_PRIOR_STRENGTH) / (total + BAYESIAN_PRIOR_STRENGTH)
 *              = (correct + 2) / (total + 4)
 */
export const BAYESIAN_PRIOR_MEAN = 0.5;
export const BAYESIAN_PRIOR_STRENGTH = 4;

/**
 * Exponential saturation constants for confidence = 1 - exp(-N / tau)
 */
export const PART_CONFIDENCE_TAU = 15;
export const SKILL_CONFIDENCE_TAU = 10;

/**
 * Adaptive EWMA learning rate bounds:
 * alpha = clamp(m / (m + min(N_old, EWMA_HISTORY_CAP) + BAYESIAN_PRIOR_STRENGTH), 0.15, 0.60)
 */
export const EWMA_ALPHA_MIN = 0.15;
export const EWMA_ALPHA_MAX = 0.6;
export const EWMA_HISTORY_CAP = 20;

/**
 * Competency level & disjoint weak/strong classification thresholds (BR30.2)
 */
export const DEVELOPING_MASTERY_THRESHOLD = 0.5;
export const WEAK_PRIORITY_THRESHOLD = 0.65;
export const STRONG_THRESHOLD = 0.7;
export const MASTERED_MASTERY_THRESHOLD = 0.85;
export const MASTERED_CONFIDENCE_THRESHOLD = 0.5;

export const MAX_WEAK_STRONG_PARTS = 3;
export const MAX_WEAK_STRONG_SKILLS = 5;

/**
 * Maximum number of missed graded attempts replayed per GET /me call (ARCH-01)
 */
export const LAZY_BACKFILL_LIMIT = 20;
