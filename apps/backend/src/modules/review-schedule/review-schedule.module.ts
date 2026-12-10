import { Module, OnModuleInit } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdaptivePracticeModule } from '../adaptive-practice/adaptive-practice.module';
import { ExamAttemptAnswer } from '../exam-attempts/entities/exam-attempt-answer.entity';
import { ExamAttemptSnapshot } from '../exam-attempts/entities/exam-attempt-snapshot.entity';
import { LearningActivityModule } from '../learning-activity/learning-activity.module';
import { LearningActivityBusService } from '../learning-activity/services/learning-activity-bus.service';
import { Question } from '../questions/entities/question.entity';
import { ReviewScheduleController } from './controllers/review-schedule.controller';
import { ReviewSchedule } from './entities/review-schedule.entity';
import { ReviewScheduleEventHandler } from './handlers/review-schedule-event.handler';
import { ReviewScheduleMaintenanceService } from './services/review-schedule-maintenance.service';
import { ReviewScheduleService } from './services/review-schedule.service';

@Module({
  imports: [
    LearningActivityModule,
    AdaptivePracticeModule,
    TypeOrmModule.forFeature([ReviewSchedule, Question, ExamAttemptSnapshot, ExamAttemptAnswer]),
  ],
  controllers: [ReviewScheduleController],
  providers: [ReviewScheduleService, ReviewScheduleEventHandler, ReviewScheduleMaintenanceService],
  exports: [ReviewScheduleService],
})
export class ReviewScheduleModule implements OnModuleInit {
  constructor(
    private readonly learningActivityBus: LearningActivityBusService,
    private readonly eventHandler: ReviewScheduleEventHandler,
  ) {}

  onModuleInit(): void {
    this.learningActivityBus.registerHandler({
      name: this.eventHandler.name,
      handle: (event) => this.eventHandler.handlePracticeCompleted(event),
    });
    this.learningActivityBus.registerExamSubmittedHandler({
      name: this.eventHandler.name,
      handle: (event) => this.eventHandler.handleExamSubmitted(event),
    });
  }
}
