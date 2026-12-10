import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ExamAttemptAnswer } from '../../exam-attempts/entities/exam-attempt-answer.entity';
import { ExamAttemptSnapshot } from '../../exam-attempts/entities/exam-attempt-snapshot.entity';
import { ExamAttemptSubmittedEvent } from '../../learning-activity/interfaces/exam-attempt-submitted-event.interface';
import { PracticeCompletedEvent } from '../../learning-activity/interfaces/practice-completed-event.interface';
import { ReviewSourceType } from '../enums/review-source-type.enum';
import { ReviewOutcomeInput, ReviewScheduleService } from '../services/review-schedule.service';

@Injectable()
export class ReviewScheduleEventHandler {
  readonly name = 'review-schedule';

  constructor(
    private readonly reviewScheduleService: ReviewScheduleService,
    @InjectRepository(ExamAttemptSnapshot)
    private readonly snapshotRepo: Repository<ExamAttemptSnapshot>,
    @InjectRepository(ExamAttemptAnswer)
    private readonly answerRepo: Repository<ExamAttemptAnswer>,
  ) {}

  async handlePracticeCompleted(event: PracticeCompletedEvent): Promise<Record<string, unknown>> {
    const outcomes: ReviewOutcomeInput[] = event.items.map((item) => ({
      questionId: item.questionId,
      partNumber: item.partNumber,
      outcome:
        item.selectedOptionId == null ? 'skipped' : item.isCorrect === true ? 'correct' : 'wrong',
    }));

    const updatedCount = await this.reviewScheduleService.recordQuestionOutcomes(
      event.userId,
      ReviewSourceType.ADAPTIVE_PRACTICE,
      outcomes,
      event.completedAt,
    );

    return { updatedCount };
  }

  async handleExamSubmitted(event: ExamAttemptSubmittedEvent): Promise<void> {
    const [snapshot, answers] = await Promise.all([
      this.snapshotRepo.findOne({ where: { attemptId: event.attemptId } }),
      this.answerRepo.find({ where: { attemptId: event.attemptId } }),
    ]);

    if (!snapshot || !Array.isArray(snapshot.shuffledQuestions)) {
      return;
    }

    const answerByQuestionId = new Map<string, ExamAttemptAnswer>();
    for (const answer of answers) {
      answerByQuestionId.set(answer.questionId, answer);
    }

    const outcomes: ReviewOutcomeInput[] = [];
    for (const rawQ of snapshot.shuffledQuestions) {
      const questionId = String(rawQ.id ?? '');
      const partNumber = Number(rawQ.partNumber ?? 0);
      if (!questionId || partNumber < 1 || partNumber > 7) {
        continue;
      }

      const answer = answerByQuestionId.get(questionId);
      const outcome =
        !answer || answer.selectedOptionId == null
          ? 'skipped'
          : answer.isCorrect === true
            ? 'correct'
            : 'wrong';

      outcomes.push({ questionId, partNumber, outcome });
    }

    await this.reviewScheduleService.recordQuestionOutcomes(
      event.userId,
      ReviewSourceType.EXAM_ATTEMPT,
      outcomes,
      event.submittedAt,
    );
  }
}
