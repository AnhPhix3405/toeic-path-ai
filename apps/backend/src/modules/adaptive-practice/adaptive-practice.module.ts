import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StudentCompetencyProfile } from '../competency/entities/student-competency-profile.entity';
import { StudentPartCompetency } from '../competency/entities/student-part-competency.entity';
import { StudentSkillCompetency } from '../competency/entities/student-skill-competency.entity';
import { ExamAttemptAnswer } from '../exam-attempts/entities/exam-attempt-answer.entity';
import { LearningActivityModule } from '../learning-activity/learning-activity.module';
import { LearningGoal } from '../learning-goals/entities/learning-goal.entity';
import { QuestionGroup } from '../question-groups/entities/question-group.entity';
import { MediaResource } from '../questions/entities/media-resource.entity';
import { Question } from '../questions/entities/question.entity';
import { ReviewSchedule } from '../review-schedule/entities/review-schedule.entity';
import { RoadmapItem } from '../study-roadmap/entities/roadmap-item.entity';
import { StudyRoadmap } from '../study-roadmap/entities/study-roadmap.entity';
import { AdaptivePracticeController } from './controllers/adaptive-practice.controller';
import { AdaptivePracticeItem } from './entities/adaptive-practice-item.entity';
import { AdaptivePracticeSession } from './entities/adaptive-practice-session.entity';
import { AdaptiveGroupAwarePickerService } from './services/adaptive-group-aware-picker.service';
import { AdaptiveModePlannerService } from './services/adaptive-mode-planner.service';
import { AdaptivePostProcessingReconcilerService } from './services/adaptive-post-processing-reconciler.service';
import { AdaptivePracticeService } from './services/adaptive-practice.service';
import { AdaptiveQuestionSelectorService } from './services/adaptive-question-selector.service';

@Module({
  imports: [
    LearningActivityModule,
    TypeOrmModule.forFeature([
      AdaptivePracticeSession,
      AdaptivePracticeItem,
      StudentCompetencyProfile,
      StudentPartCompetency,
      StudentSkillCompetency,
      LearningGoal,
      ReviewSchedule,
      RoadmapItem,
      StudyRoadmap,
      Question,
      QuestionGroup,
      MediaResource,
      ExamAttemptAnswer,
    ]),
  ],
  controllers: [AdaptivePracticeController],
  providers: [
    AdaptiveModePlannerService,
    AdaptiveGroupAwarePickerService,
    AdaptiveQuestionSelectorService,
    AdaptivePracticeService,
    AdaptivePostProcessingReconcilerService,
  ],
  exports: [AdaptivePracticeService],
})
export class AdaptivePracticeModule {}
