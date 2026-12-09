import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CompetencyModule } from '../competency/competency.module';
import { LearningGoalsController } from './controllers/learning-goals.controller';
import { LearningGoal } from './entities/learning-goal.entity';
import { LearningGoalsService } from './services/learning-goals.service';

@Module({
  imports: [TypeOrmModule.forFeature([LearningGoal]), CompetencyModule],
  controllers: [LearningGoalsController],
  providers: [LearningGoalsService],
  exports: [TypeOrmModule, LearningGoalsService],
})
export class LearningGoalsModule {}
