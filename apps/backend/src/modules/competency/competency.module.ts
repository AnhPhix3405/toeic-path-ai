import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdaptivePracticeItem } from '../adaptive-practice/entities/adaptive-practice-item.entity';
import { AdaptivePracticeSession } from '../adaptive-practice/entities/adaptive-practice-session.entity';
import { ExamAttemptAnswer } from '../exam-attempts/entities/exam-attempt-answer.entity';
import { ExamAttemptSnapshot } from '../exam-attempts/entities/exam-attempt-snapshot.entity';
import { ExamAttempt } from '../exam-attempts/entities/exam-attempt.entity';
import { Exam } from '../exams/entities/exam.entity';
import { Question } from '../questions/entities/question.entity';
import { Skill } from '../questions/entities/skill.entity';
import { ToeicPart } from '../questions/entities/toeic-part.entity';
import { RoadmapItem } from '../study-roadmap/entities/roadmap-item.entity';
import { StudyRoadmap } from '../study-roadmap/entities/study-roadmap.entity';
import { CompetencyProfileController } from './controllers/competency-profile.controller';
import { CompetencyUpdateLog } from './entities/competency-update-log.entity';
import { StudentCompetencyProfile } from './entities/student-competency-profile.entity';
import { StudentPartCompetency } from './entities/student-part-competency.entity';
import { StudentSkillCompetency } from './entities/student-skill-competency.entity';
import { CompetencyCalculatorService } from './services/competency-calculator.service';
import { CompetencyProfileService } from './services/competency-profile.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      StudentCompetencyProfile,
      StudentPartCompetency,
      StudentSkillCompetency,
      CompetencyUpdateLog,
      AdaptivePracticeSession,
      AdaptivePracticeItem,
      RoadmapItem,
      StudyRoadmap,
      ExamAttempt,
      ExamAttemptSnapshot,
      ExamAttemptAnswer,
      Exam,
      Question,
      ToeicPart,
      Skill,
    ]),
  ],
  controllers: [CompetencyProfileController],
  providers: [CompetencyCalculatorService, CompetencyProfileService],
  exports: [TypeOrmModule, CompetencyProfileService],
})
export class CompetencyModule {}
