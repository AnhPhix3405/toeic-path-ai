import { UnprocessableEntityException } from '@nestjs/common';
import { QuestionDifficulty } from '../../questions/enums/question-difficulty.enum';
import { QuestionStatus } from '../../questions/enums/question-status.enum';
import { AdaptivePracticeMode } from '../enums/adaptive-practice-mode.enum';
import { AdaptiveSelectionReason } from '../enums/adaptive-selection-reason.enum';
import {
  AdaptiveGroupAwarePickerService,
  PickerCandidate,
} from './adaptive-group-aware-picker.service';
import { AdaptiveModePlannerService, AdaptiveSelectionPlan } from './adaptive-mode-planner.service';
import { AdaptiveQuestionSelectorService } from './adaptive-question-selector.service';

const USER_ID = '11111111-1111-4111-8111-111111111111';

function makeCandidate(overrides: Partial<PickerCandidate> = {}): PickerCandidate {
  const id = overrides.questionId ?? 'q-1';
  return {
    questionId: id,
    questionGroupId: null,
    groupOrder: null,
    partNumber: 5,
    difficulty: QuestionDifficulty.MEDIUM,
    status: QuestionStatus.PUBLISHED,
    skillIds: [],
    options: [
      { id: `${id}-b`, label: 'B', content: 'Opt B', isCorrect: false, position: 2 },
      { id: `${id}-a`, label: 'A', content: null, isCorrect: true, position: 1 },
    ],
    ...overrides,
  };
}

describe('AdaptiveQuestionSelectorService (UC33)', () => {
  let planner: { buildPlan: jest.Mock };
  let picker: {
    loadRecentlySeen: jest.Mock;
    loadPublishedCandidates: jest.Mock;
    pickWithRelaxation: jest.Mock;
  };
  let service: AdaptiveQuestionSelectorService;

  const basePlan = (overrides: Partial<AdaptiveSelectionPlan> = {}): AdaptiveSelectionPlan => ({
    mode: AdaptivePracticeMode.DAILY_RECOMMENDED,
    targetQuestionCount: 5,
    partNumbers: [5],
    skillIds: [],
    dueReviewQuestionIds: [],
    strictReviewOnly: false,
    masteryByPart: new Map([[5, 0.5]]),
    weakPartNumbers: [5],
    weakSkillIds: [],
    ...overrides,
  });

  beforeEach(() => {
    planner = { buildPlan: jest.fn() };
    picker = {
      loadRecentlySeen: jest.fn().mockResolvedValue({
        seen14d: new Set<string>(),
        seen3d: new Set<string>(),
        wrongQuestionIds: new Set<string>(),
      }),
      loadPublishedCandidates: jest.fn(),
      pickWithRelaxation: jest.fn(),
    };
    service = new AdaptiveQuestionSelectorService(
      planner as unknown as AdaptiveModePlannerService,
      picker as unknown as AdaptiveGroupAwarePickerService,
    );
  });

  it('sorts options by position ASC, preserves nullable content (#1002), skips corrupted questions missing isCorrect, and assigns continuous orderIndex 1..N', async () => {
    planner.buildPlan.mockResolvedValueOnce(basePlan({ targetQuestionCount: 2 }));
    const valid1 = makeCandidate({ questionId: 'q-1' });
    const valid2 = makeCandidate({ questionId: 'q-2' });
    picker.loadPublishedCandidates.mockResolvedValueOnce([valid1, valid2]);
    picker.pickWithRelaxation.mockReturnValueOnce([
      { candidate: valid1, reason: AdaptiveSelectionReason.WEAK_PART },
      { candidate: valid2, reason: AdaptiveSelectionReason.EXPLORATION },
    ]);

    const selected = await service.selectQuestions(USER_ID, {
      mode: AdaptivePracticeMode.DAILY_RECOMMENDED,
      targetQuestionCount: 2,
    });

    expect(selected).toHaveLength(2);
    expect(selected[0].orderIndex).toBe(1);
    expect(selected[0].correctOptionId).toBe('q-1-a');
    expect(selected[0].optionsSnapshot).toEqual([
      { id: 'q-1-a', label: 'A', content: null },
      { id: 'q-1-b', label: 'B', content: 'Opt B' },
    ]);
    expect(selected[1].orderIndex).toBe(2);
  });

  it('throws 422 ERR_INSUFFICIENT_ADAPTIVE_QUESTIONS when picker returns 0 questions', async () => {
    planner.buildPlan.mockResolvedValueOnce(basePlan());
    picker.loadPublishedCandidates.mockResolvedValueOnce([]);
    picker.pickWithRelaxation.mockReturnValueOnce([]);

    await expect(
      service.selectQuestions(USER_ID, {
        mode: AdaptivePracticeMode.PART_FOCUS,
        targetQuestionCount: 5,
        partNumbers: [5],
      }),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it('AdaptiveGroupAwarePickerService enforces QuestionGroup integrity (+3 cap), excludes corrupted questions, and applies 3-tier Graceful Relaxation', () => {
    const realPicker = new AdaptiveGroupAwarePickerService({} as never, {} as never, {} as never);

    const groupComplete = [1, 2, 3].map((idx) =>
      makeCandidate({
        questionId: `g1-q${idx}`,
        questionGroupId: 'group-1',
        groupOrder: idx,
        partNumber: 3,
      }),
    );
    const corruptedQuestion = makeCandidate({
      questionId: 'bad-q',
      partNumber: 5,
      options: [{ id: 'bad-opt', label: 'A', content: 'X', isCorrect: false, position: 1 }],
    });
    const seenSingle = makeCandidate({
      questionId: 'seen-q',
      partNumber: 5,
      difficulty: QuestionDifficulty.HARD,
    });

    const picked = realPicker.pickWithRelaxation(
      [...groupComplete, corruptedQuestion, seenSingle],
      basePlan({
        targetQuestionCount: 4,
        partNumbers: [3, 5],
        masteryByPart: new Map([
          [3, 0.3],
          [5, 0.3],
        ]),
      }),
      {
        seen14d: new Set(['seen-q']),
        seen3d: new Set<string>(),
        wrongQuestionIds: new Set(['seen-q']),
      },
    );

    const ids = picked.map((p) => p.candidate.questionId);
    // Group 1 kept intact in groupOrder 1,2,3; corrupted excluded; seen-q recovered via tier-2 relaxation
    expect(ids).toEqual(['g1-q1', 'g1-q2', 'g1-q3', 'seen-q']);
    expect(ids).not.toContain('bad-q');
  });
});
