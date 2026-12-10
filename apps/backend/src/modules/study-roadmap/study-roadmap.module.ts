import { Module, OnModuleInit } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StudentCompetencyProfile } from '../competency/entities/student-competency-profile.entity';
import { StudentPartCompetency } from '../competency/entities/student-part-competency.entity';
import { StudentSkillCompetency } from '../competency/entities/student-skill-competency.entity';
import { LearningActivityModule } from '../learning-activity/learning-activity.module';
import { LearningActivityBusService } from '../learning-activity/services/learning-activity-bus.service';
import { LearningGoal } from '../learning-goals/entities/learning-goal.entity';
import { StudyRoadmapController } from './controllers/study-roadmap.controller';
import { RoadmapItem } from './entities/roadmap-item.entity';
import { StudyRoadmap } from './entities/study-roadmap.entity';
import { StudyRoadmapService } from './services/study-roadmap.service';

@Module({
  imports: [
    LearningActivityModule,
    TypeOrmModule.forFeature([
      StudyRoadmap,
      RoadmapItem,
      LearningGoal,
      StudentCompetencyProfile,
      StudentPartCompetency,
      StudentSkillCompetency,
    ]),
  ],
  controllers: [StudyRoadmapController],
  providers: [StudyRoadmapService],
  exports: [StudyRoadmapService],
})
export class StudyRoadmapModule implements OnModuleInit {
  constructor(
    private readonly learningActivityBus: LearningActivityBusService,
    private readonly studyRoadmapService: StudyRoadmapService,
  ) {}

  onModuleInit(): void {
    this.learningActivityBus.registerHandler({
      name: 'study-roadmap',
      handle: (event) => this.studyRoadmapService.handlePracticeCompleted(event),
    });
  }
}
