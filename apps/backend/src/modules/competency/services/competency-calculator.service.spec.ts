import { CompetencyLevel } from '../enums/competency-level.enum';
import { QuestionDifficulty } from '../../questions/enums/question-difficulty.enum';
import {
  convertRawToEtsListening,
  convertRawToEtsReading,
} from '../../exam-attempts/constants/ets-score-table.constant';
import { CompetencyCalculatorService } from './competency-calculator.service';

describe('CompetencyCalculatorService', () => {
  let calculator: CompetencyCalculatorService;

  beforeEach(() => {
    calculator = new CompetencyCalculatorService();
  });

  it('computes Bayesian prior smoothing without extreme 0/1 values on small samples', () => {
    expect(calculator.calculateBayesianMastery(0, 0)).toBe(0.5);
    expect(calculator.calculateBayesianMastery(0, 1)).toBe(0.4);
    expect(calculator.calculateBayesianMastery(1, 1)).toBe(0.6);
    expect(calculator.calculateBayesianMastery(10, 10)).toBe(0.8571);
    expect(calculator.calculateBayesianMastery(0, 10)).toBe(0.1429);
  });

  it('computes difficulty-weighted EWMA with clamped alpha [0.15, 0.60] and null fallback', () => {
    expect(calculator.getDifficultyWeight(QuestionDifficulty.EASY)).toBe(0.85);
    expect(calculator.getDifficultyWeight(QuestionDifficulty.MEDIUM)).toBe(1);
    expect(calculator.getDifficultyWeight(QuestionDifficulty.HARD)).toBe(1.2);
    expect(calculator.getDifficultyWeight(null)).toBe(1);

    // m=1, N_old=100 -> raw = 1/(1+20+4) = 0.04 -> clamped to 0.15
    expect(calculator.calculateEwmaAlpha(1, 100)).toBe(0.15);
    // m=50, N_old=1 -> raw = 50/55 = 0.909 -> clamped to 0.60
    expect(calculator.calculateEwmaAlpha(50, 1)).toBe(0.6);

    // When oldTotalCount === 0, falls back to Bayesian init
    expect(
      calculator.calculateUpdatedMastery(0.5, 0, [
        { isCorrect: true, difficulty: QuestionDifficulty.HARD },
        { isCorrect: false, difficulty: QuestionDifficulty.EASY },
      ]),
    ).toBe(0.5);

    // When oldTotalCount > 0, hard correct yields higher p_new than easy correct
    const hardWin = calculator.calculateUpdatedMastery(0.5, 10, [
      { isCorrect: true, difficulty: QuestionDifficulty.HARD },
      { isCorrect: false, difficulty: QuestionDifficulty.EASY },
    ]);
    const easyWin = calculator.calculateUpdatedMastery(0.5, 10, [
      { isCorrect: true, difficulty: QuestionDifficulty.EASY },
      { isCorrect: false, difficulty: QuestionDifficulty.HARD },
    ]);
    expect(hardWin).toBeGreaterThan(easyWin);
  });

  it('computes confidence saturation, avg time, and enforces mastered requires confidence >= 0.50', () => {
    expect(calculator.calculateConfidence(0, 15)).toBe(0);
    expect(calculator.calculateConfidence(15, 15)).toBe(0.6321);
    expect(calculator.calculateConfidence(10, 10)).toBe(0.6321);

    expect(calculator.calculateAvgTimeSeconds(0, 0, 0, 0)).toBe(0);
    expect(calculator.calculateAvgTimeSeconds(10, 4, 60, 2)).toBe(16.67);

    expect(calculator.classifyLevel(0.4999, 0.9)).toBe(CompetencyLevel.WEAK);
    expect(calculator.classifyLevel(0.5, 0)).toBe(CompetencyLevel.DEVELOPING);
    expect(calculator.classifyLevel(0.7, 0.1)).toBe(CompetencyLevel.PROFICIENT);
    expect(calculator.classifyLevel(0.9, 0.4999)).toBe(CompetencyLevel.PROFICIENT);
    expect(calculator.classifyLevel(0.85, 0.5)).toBe(CompetencyLevel.MASTERED);
  });

  it('computes 7-part weighted overall and unified ETS scores without Listening drop after Part 5 practice', () => {
    const afterPlacement = calculator.calculateOverallAndEtsScores([
      { partNumber: 1, masteryScore: 0.7, confidenceScore: 0.3, totalQuestions: 4 },
      { partNumber: 2, masteryScore: 0.7, confidenceScore: 0.5, totalQuestions: 10 },
      { partNumber: 3, masteryScore: 0.7, confidenceScore: 0.5, totalQuestions: 10 },
      { partNumber: 4, masteryScore: 0.7, confidenceScore: 0.5, totalQuestions: 10 },
      { partNumber: 5, masteryScore: 0.5, confidenceScore: 0.5, totalQuestions: 10 },
      { partNumber: 6, masteryScore: 0.6, confidenceScore: 0.4, totalQuestions: 8 },
      { partNumber: 7, masteryScore: 0.6, confidenceScore: 0.6, totalQuestions: 15 },
    ]);

    expect(afterPlacement.estimatedListeningScore).toBe(convertRawToEtsListening(70));
    expect(afterPlacement.estimatedTotalScore).toBe(
      (afterPlacement.estimatedListeningScore ?? 0) + (afterPlacement.estimatedReadingScore ?? 0),
    );

    // Practice Part 5 only -> Listening parts untouched -> estimatedListeningScore must stay identical
    const afterPart5 = calculator.calculateOverallAndEtsScores([
      { partNumber: 1, masteryScore: 0.7, confidenceScore: 0.3, totalQuestions: 4 },
      { partNumber: 2, masteryScore: 0.7, confidenceScore: 0.5, totalQuestions: 10 },
      { partNumber: 3, masteryScore: 0.7, confidenceScore: 0.5, totalQuestions: 10 },
      { partNumber: 4, masteryScore: 0.7, confidenceScore: 0.5, totalQuestions: 10 },
      { partNumber: 5, masteryScore: 0.85, confidenceScore: 0.75, totalQuestions: 25 },
      { partNumber: 6, masteryScore: 0.6, confidenceScore: 0.4, totalQuestions: 8 },
      { partNumber: 7, masteryScore: 0.6, confidenceScore: 0.6, totalQuestions: 15 },
    ]);
    expect(afterPart5.estimatedListeningScore).toBe(afterPlacement.estimatedListeningScore);
    expect(afterPart5.estimatedReadingScore!).toBeGreaterThan(
      afterPlacement.estimatedReadingScore!,
    );

    // Reading-only first attempt -> Listening & Total must be null, unpracticed parts use prior 0.50
    const readingOnly = calculator.calculateOverallAndEtsScores([
      { partNumber: 5, masteryScore: 0.8, confidenceScore: 0.5, totalQuestions: 10 },
    ]);
    expect(readingOnly.estimatedListeningScore).toBeNull();
    expect(readingOnly.estimatedTotalScore).toBeNull();
    // Reading weighted = (0.8*30 + 0.5*16 + 0.5*54) / 100 = 0.59 -> scaledRaw 59
    expect(readingOnly.estimatedReadingScore).toBe(convertRawToEtsReading(59));
    // Overall mastery across all 7 parts = (0.5*100 + 0.8*30 + 0.5*16 + 0.5*54) / 200 = 109/200 = 0.545
    expect(readingOnly.overallMastery).toBe(0.545);
    // Overall confidence = (0.5 * 30) / 200 = 0.075
    expect(readingOnly.overallConfidence).toBe(0.075);
  });

  it('selects disjoint weak (<0.65) and strong (>=0.70) lists with deterministic tie-breakers', () => {
    const items = [
      { partNumber: 1, masteryScore: 0.5, confidenceScore: 0.2, totalQuestions: 0 },
      { partNumber: 2, masteryScore: 0.67, confidenceScore: 0.5, totalQuestions: 10 },
      { partNumber: 5, masteryScore: 0.45, confidenceScore: 0.3, totalQuestions: 8 },
      { partNumber: 3, masteryScore: 0.45, confidenceScore: 0.6, totalQuestions: 15 },
      { partNumber: 4, masteryScore: 0.45, confidenceScore: 0.6, totalQuestions: 15 },
      { partNumber: 6, masteryScore: 0.7, confidenceScore: 0.4, totalQuestions: 10 },
      { partNumber: 7, masteryScore: 0.85, confidenceScore: 0.8, totalQuestions: 20 },
    ];
    const { weak, strong } = calculator.selectWeakAndStrong(items, (i) => i.partNumber, 3);
    expect(weak.map((i) => i.partNumber)).toEqual([3, 4, 5]);
    expect(strong.map((i) => i.partNumber)).toEqual([7, 6]);
    expect(calculator.getPartSkillType(4)).toBe('listening');
    expect(calculator.getPartSkillType(5)).toBe('reading');
  });
});
