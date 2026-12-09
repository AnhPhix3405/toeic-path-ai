import { Injectable } from '@nestjs/common';
import { PracticeCompletedEvent } from '../../learning-activity/interfaces/practice-completed-event.interface';
import { PracticeCompletedHandler } from '../../learning-activity/interfaces/practice-completed-handler.interface';
import { CompetencyProfileService } from '../services/competency-profile.service';

@Injectable()
export class CompetencyPracticeCompletedHandler implements PracticeCompletedHandler {
  readonly name = 'competency';

  constructor(private readonly competencyProfileService: CompetencyProfileService) {}

  async handle(event: PracticeCompletedEvent): Promise<Record<string, unknown> | void> {
    const delta = await this.competencyProfileService.processCompletedPracticeSession(
      event.sessionId,
    );
    if (!delta) {
      return undefined;
    }
    return { ...delta };
  }
}
