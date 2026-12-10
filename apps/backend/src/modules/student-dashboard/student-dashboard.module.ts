import { Module, OnModuleInit } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdaptivePracticeSession } from '../adaptive-practice/entities/adaptive-practice-session.entity';
import { CompetencyModule } from '../competency/competency.module';
import { ExamAttempt } from '../exam-attempts/entities/exam-attempt.entity';
import { LearningActivityModule } from '../learning-activity/learning-activity.module';
import { LearningActivityBusService } from '../learning-activity/services/learning-activity-bus.service';
import { LearningGoalsModule } from '../learning-goals/learning-goals.module';
import { ReviewSchedule } from '../review-schedule/entities/review-schedule.entity';
import { RoadmapItem } from '../study-roadmap/entities/roadmap-item.entity';
import { StudyRoadmap } from '../study-roadmap/entities/study-roadmap.entity';
import { StudentDashboardController } from './controllers/student-dashboard.controller';
import { DailyStudyActivity } from './entities/daily-study-activity.entity';
import { StudentDashboardService } from './services/student-dashboard.service';

@Module({
  imports: [
    LearningActivityModule,
    LearningGoalsModule,
    CompetencyModule,
    TypeOrmModule.forFeature([
      DailyStudyActivity,
      ReviewSchedule,
      StudyRoadmap,
      RoadmapItem,
      ExamAttempt,
      AdaptivePracticeSession,
    ]),
  ],
  controllers: [StudentDashboardController],
  providers: [StudentDashboardService],
  exports: [StudentDashboardService],
})
export class StudentDashboardModule implements OnModuleInit {
  constructor(
    private readonly learningActivityBus: LearningActivityBusService,
    private readonly studentDashboardService: StudentDashboardService,
  ) {}

  onModuleInit(): void {
    this.learningActivityBus.registerHandler({
      name: 'student-dashboard',
      handle: (event) => this.studentDashboardService.handlePracticeCompleted(event),
    });
    this.learningActivityBus.registerExamSubmittedHandler({
      name: 'student-dashboard',
      handle: (event) => this.studentDashboardService.handleExamSubmitted(event),
    });
  }
}
