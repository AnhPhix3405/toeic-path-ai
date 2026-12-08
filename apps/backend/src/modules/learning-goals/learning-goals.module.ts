import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LearningGoal } from './entities/learning-goal.entity';

@Module({
  imports: [TypeOrmModule.forFeature([LearningGoal])],
  exports: [TypeOrmModule],
})
export class LearningGoalsModule {}
