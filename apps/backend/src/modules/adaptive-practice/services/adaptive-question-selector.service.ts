import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { AdaptiveSelectionReason } from '../enums/adaptive-selection-reason.enum';
import { AdaptiveOptionSnapshot } from '../interfaces/adaptive-option-snapshot.interface';
import { AdaptiveGroupAwarePickerService } from './adaptive-group-aware-picker.service';
import {
  AdaptiveModePlannerService,
  AdaptiveSelectionConfig,
} from './adaptive-mode-planner.service';

export interface SelectedAdaptiveQuestion {
  questionId: string;
  questionGroupId: string | null;
  partNumber: number;
  orderIndex: number;
  selectionReason: AdaptiveSelectionReason;
  correctOptionId: string;
  optionsSnapshot: AdaptiveOptionSnapshot[];
}

@Injectable()
export class AdaptiveQuestionSelectorService {
  constructor(
    private readonly planner: AdaptiveModePlannerService,
    private readonly picker: AdaptiveGroupAwarePickerService,
  ) {}

  async selectQuestions(
    userId: string,
    config: AdaptiveSelectionConfig,
  ): Promise<SelectedAdaptiveQuestion[]> {
    const plan = await this.planner.buildPlan(userId, config);
    const [recent, candidates] = await Promise.all([
      this.picker.loadRecentlySeen(userId),
      this.picker.loadPublishedCandidates(plan),
    ]);

    const picked = this.picker.pickWithRelaxation(candidates, plan, recent);
    if (picked.length === 0) {
      throw new UnprocessableEntityException({
        errorCode: 'ERR_INSUFFICIENT_ADAPTIVE_QUESTIONS',
        message:
          'No eligible published questions available for the selected practice configuration',
      });
    }

    return picked.map((entry, idx) => {
      const sortedOptions = [...entry.candidate.options].sort((a, b) => a.position - b.position);
      const correctOption = sortedOptions.find((o) => o.isCorrect)!;
      return {
        questionId: entry.candidate.questionId,
        questionGroupId: entry.candidate.questionGroupId,
        partNumber: entry.candidate.partNumber,
        orderIndex: idx + 1,
        selectionReason: entry.reason,
        correctOptionId: correctOption.id,
        optionsSnapshot: sortedOptions.map((o) => ({
          id: o.id,
          label: o.label,
          content: o.content ?? null,
        })),
      };
    });
  }
}
