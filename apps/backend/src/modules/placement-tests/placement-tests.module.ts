import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ExamAttempt } from '../exam-attempts/entities/exam-attempt.entity';
import { ExamAttemptsModule } from '../exam-attempts/exam-attempts.module';
import { ExamQuestion } from '../exams/entities/exam-question.entity';
import { ExamSection } from '../exams/entities/exam-section.entity';
import { Exam } from '../exams/entities/exam.entity';
import { ToeicPart } from '../questions/entities/toeic-part.entity';
import { PlacementTestsController } from './controllers/placement-tests.controller';
import { PlacementTestsService } from './services/placement-tests.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Exam, ExamSection, ExamQuestion, ExamAttempt, ToeicPart]),
    ExamAttemptsModule,
  ],
  controllers: [PlacementTestsController],
  providers: [PlacementTestsService],
  exports: [PlacementTestsService],
})
export class PlacementTestsModule {}
