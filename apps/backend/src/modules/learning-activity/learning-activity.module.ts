import { Module } from '@nestjs/common';
import { LearningActivityBusService } from './services/learning-activity-bus.service';

@Module({
  providers: [LearningActivityBusService],
  exports: [LearningActivityBusService],
})
export class LearningActivityModule {}
