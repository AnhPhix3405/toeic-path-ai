import { Injectable } from '@nestjs/common';
import {
  convertRawToEtsListening,
  convertRawToEtsReading,
} from '../../exam-attempts/constants/ets-score-table.constant';
import { QuestionDifficulty } from '../../questions/enums/question-difficulty.enum';
import {
  BAYESIAN_PRIOR_MEAN,
  BAYESIAN_PRIOR_STRENGTH,
  DEFAULT_DIFFICULTY_WEIGHT,
  DEVELOPING_MASTERY_THRESHOLD,
  DIFFICULTY_WEIGHTS,
  EWMA_ALPHA_MAX,
  EWMA_ALPHA_MIN,
  EWMA_HISTORY_CAP,
  LISTENING_PARTS,
  LISTENING_TOTAL_WEIGHT,
  MASTERED_CONFIDENCE_THRESHOLD,
  MASTERED_MASTERY_THRESHOLD,
  READING_PARTS,
  READING_TOTAL_WEIGHT,
  STRONG_THRESHOLD,
  TOEIC_PART_NUMBERS,
  TOEIC_PART_WEIGHTS,
  TOEIC_TOTAL_WEIGHT,
  WEAK_PRIORITY_THRESHOLD,
} from '../constants/competency-weights.constant';
import { CompetencyLevel } from '../enums/competency-level.enum';

export interface WeightedQuestionOutcome {
  isCorrect: boolean;
  difficulty?: QuestionDifficulty | null;
}

export interface PartMasteryInput {
  partNumber: number;
  masteryScore: number;
  confidenceScore: number;
  totalQuestions: number;
}

export interface OverallCompetencyResult {
  overallMastery: number;
  overallConfidence: number;
  estimatedListeningScore: number | null;
  estimatedReadingScore: number | null;
  estimatedTotalScore: number | null;
}

@Injectable()
export class CompetencyCalculatorService {
  round4(value: number): number {
    return Math.round(value * 10000) / 10000;
  }

  round2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
  }

  getDifficultyWeight(difficulty?: QuestionDifficulty | null): number {
    if (!difficulty) {
      return DEFAULT_DIFFICULTY_WEIGHT;
    }
    return DIFFICULTY_WEIGHTS[difficulty] ?? DEFAULT_DIFFICULTY_WEIGHT;
  }

  getPartSkillType(partNumber: number): 'listening' | 'reading' {
    return partNumber <= 4 ? 'listening' : 'reading';
  }

  calculateBayesianMastery(correctCount: number, totalCount: number): number {
    if (totalCount <= 0) {
      return BAYESIAN_PRIOR_MEAN;
    }
    const priorCorrect = BAYESIAN_PRIOR_MEAN * BAYESIAN_PRIOR_STRENGTH;
    const raw = (correctCount + priorCorrect) / (totalCount + BAYESIAN_PRIOR_STRENGTH);
    return this.round4(this.clamp(raw, 0, 1));
  }

  calculateConfidence(totalQuestions: number, tau: number): number {
    if (totalQuestions <= 0 || tau <= 0) {
      return 0;
    }
    const raw = 1 - Math.exp(-totalQuestions / tau);
    return this.round4(this.clamp(raw, 0, 1));
  }

  calculateEwmaAlpha(newCount: number, oldTotalCount: number): number {
    if (newCount <= 0) {
      return 0;
    }
    const cappedHistory = Math.min(Math.max(0, oldTotalCount), EWMA_HISTORY_CAP);
    const raw = newCount / (newCount + cappedHistory + BAYESIAN_PRIOR_STRENGTH);
    return this.round4(this.clamp(raw, EWMA_ALPHA_MIN, EWMA_ALPHA_MAX));
  }

  calculateUpdatedMastery(
    oldMastery: number,
    oldTotalCount: number,
    outcomes: WeightedQuestionOutcome[],
  ): number {
    if (outcomes.length === 0) {
      return this.round4(this.clamp(oldMastery, 0, 1));
    }

    if (oldTotalCount <= 0) {
      const correctCount = outcomes.reduce((acc, item) => acc + (item.isCorrect ? 1 : 0), 0);
      return this.calculateBayesianMastery(correctCount, outcomes.length);
    }

    let weightedCorrect = 0;
    let totalWeight = 0;
    for (const outcome of outcomes) {
      const weight = this.getDifficultyWeight(outcome.difficulty);
      totalWeight += weight;
      if (outcome.isCorrect) {
        weightedCorrect += weight;
      }
    }

    const pNew = totalWeight > 0 ? weightedCorrect / totalWeight : BAYESIAN_PRIOR_MEAN;
    const alpha = this.calculateEwmaAlpha(outcomes.length, oldTotalCount);
    const updated = (1 - alpha) * oldMastery + alpha * pNew;
    return this.round4(this.clamp(updated, 0, 1));
  }

  calculateAvgTimeSeconds(
    oldAvg: number,
    oldTotalCount: number,
    addedTimeSeconds: number,
    addedCount: number,
  ): number {
    const newTotal = oldTotalCount + addedCount;
    if (newTotal <= 0) {
      return 0;
    }
    const safeOldAvg = Math.max(0, oldAvg);
    const safeOldTotal = Math.max(0, oldTotalCount);
    const safeAddedTime = Math.max(0, addedTimeSeconds);
    return this.round2((safeOldAvg * safeOldTotal + safeAddedTime) / newTotal);
  }

  classifyLevel(masteryScore: number, confidenceScore: number): CompetencyLevel {
    if (masteryScore < DEVELOPING_MASTERY_THRESHOLD) {
      return CompetencyLevel.WEAK;
    }
    if (masteryScore < STRONG_THRESHOLD) {
      return CompetencyLevel.DEVELOPING;
    }
    if (
      masteryScore >= MASTERED_MASTERY_THRESHOLD &&
      confidenceScore >= MASTERED_CONFIDENCE_THRESHOLD
    ) {
      return CompetencyLevel.MASTERED;
    }
    return CompetencyLevel.PROFICIENT;
  }

  calculateOverallAndEtsScores(parts: PartMasteryInput[]): OverallCompetencyResult {
    const partMap = new Map<number, PartMasteryInput>();
    for (const part of parts) {
      partMap.set(part.partNumber, part);
    }

    const getPartOrDefault = (partNumber: number): PartMasteryInput => {
      return (
        partMap.get(partNumber) ?? {
          partNumber,
          masteryScore: BAYESIAN_PRIOR_MEAN,
          confidenceScore: 0,
          totalQuestions: 0,
        }
      );
    };

    let weightedMasterySum = 0;
    let weightedConfidenceSum = 0;
    for (const partNumber of TOEIC_PART_NUMBERS) {
      const part = getPartOrDefault(partNumber);
      const weight = TOEIC_PART_WEIGHTS[partNumber];
      weightedMasterySum += weight * part.masteryScore;
      weightedConfidenceSum += weight * part.confidenceScore;
    }

    const overallMastery = this.round4(this.clamp(weightedMasterySum / TOEIC_TOTAL_WEIGHT, 0, 1));
    const overallConfidence = this.round4(
      this.clamp(weightedConfidenceSum / TOEIC_TOTAL_WEIGHT, 0, 1),
    );

    const hasListening = LISTENING_PARTS.some((p) => getPartOrDefault(p).totalQuestions > 0);
    let estimatedListeningScore: number | null = null;
    if (hasListening) {
      let listeningWeighted = 0;
      for (const p of LISTENING_PARTS) {
        listeningWeighted += TOEIC_PART_WEIGHTS[p] * getPartOrDefault(p).masteryScore;
      }
      const scaledRawListening = Math.round((listeningWeighted / LISTENING_TOTAL_WEIGHT) * 100);
      estimatedListeningScore = convertRawToEtsListening(scaledRawListening);
    }

    const hasReading = READING_PARTS.some((p) => getPartOrDefault(p).totalQuestions > 0);
    let estimatedReadingScore: number | null = null;
    if (hasReading) {
      let readingWeighted = 0;
      for (const p of READING_PARTS) {
        readingWeighted += TOEIC_PART_WEIGHTS[p] * getPartOrDefault(p).masteryScore;
      }
      const scaledRawReading = Math.round((readingWeighted / READING_TOTAL_WEIGHT) * 100);
      estimatedReadingScore = convertRawToEtsReading(scaledRawReading);
    }

    const estimatedTotalScore =
      estimatedListeningScore !== null && estimatedReadingScore !== null
        ? estimatedListeningScore + estimatedReadingScore
        : null;

    return {
      overallMastery,
      overallConfidence,
      estimatedListeningScore,
      estimatedReadingScore,
      estimatedTotalScore,
    };
  }

  selectWeakAndStrong<
    T extends { masteryScore: number; confidenceScore: number; totalQuestions: number },
  >(
    items: T[],
    getTieBreaker: (item: T) => number | string,
    limit: number,
  ): { weak: T[]; strong: T[] } {
    const practiced = items.filter((item) => item.totalQuestions > 0);

    const compareTieBreaker = (a: T, b: T): number => {
      const ta = getTieBreaker(a);
      const tb = getTieBreaker(b);
      if (typeof ta === 'number' && typeof tb === 'number') {
        return ta - tb;
      }
      return String(ta).localeCompare(String(tb));
    };

    const weak = practiced
      .filter((item) => item.masteryScore < WEAK_PRIORITY_THRESHOLD)
      .sort((a, b) => {
        if (a.masteryScore !== b.masteryScore) {
          return a.masteryScore - b.masteryScore;
        }
        if (a.confidenceScore !== b.confidenceScore) {
          return b.confidenceScore - a.confidenceScore;
        }
        return compareTieBreaker(a, b);
      })
      .slice(0, limit);

    const strong = practiced
      .filter((item) => item.masteryScore >= STRONG_THRESHOLD)
      .sort((a, b) => {
        if (a.masteryScore !== b.masteryScore) {
          return b.masteryScore - a.masteryScore;
        }
        if (a.confidenceScore !== b.confidenceScore) {
          return b.confidenceScore - a.confidenceScore;
        }
        return compareTieBreaker(a, b);
      })
      .slice(0, limit);

    return { weak, strong };
  }
}
