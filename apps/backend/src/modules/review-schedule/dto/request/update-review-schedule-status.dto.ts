import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { ReviewScheduleStatus } from '../../enums/review-schedule-status.enum';

export class UpdateReviewScheduleStatusDto {
  @ApiProperty({ enum: [ReviewScheduleStatus.ACTIVE, ReviewScheduleStatus.SUSPENDED] })
  @IsIn([ReviewScheduleStatus.ACTIVE, ReviewScheduleStatus.SUSPENDED])
  status!: ReviewScheduleStatus.ACTIVE | ReviewScheduleStatus.SUSPENDED;
}
