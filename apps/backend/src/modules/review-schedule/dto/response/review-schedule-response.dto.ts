import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { QuestionDifficulty } from '../../../questions/enums/question-difficulty.enum';
import { ReviewScheduleStatus } from '../../enums/review-schedule-status.enum';
import { ReviewSourceType } from '../../enums/review-source-type.enum';

export class ReviewScheduleByPartDto {
  @ApiProperty()
  partNumber!: number;

  @ApiProperty()
  dueCount!: number;

  @ApiProperty()
  overdueCount!: number;

  @ApiProperty()
  totalActiveCount!: number;
}

export class ReviewScheduleSummaryDto {
  @ApiProperty()
  overdueCount!: number;

  @ApiProperty()
  dueTodayCount!: number;

  @ApiProperty()
  upcoming7DaysCount!: number;

  @ApiProperty()
  masteredCount!: number;

  @ApiProperty({ type: [ReviewScheduleByPartDto] })
  byPart!: ReviewScheduleByPartDto[];
}

export class ReviewScheduleItemResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  questionId!: string;

  @ApiPropertyOptional({ nullable: true })
  questionCode!: string | null;

  @ApiProperty()
  partNumber!: number;

  @ApiPropertyOptional({ enum: QuestionDifficulty, nullable: true })
  difficulty!: QuestionDifficulty | null;

  @ApiProperty()
  boxLevel!: number;

  @ApiProperty({ enum: ReviewScheduleStatus })
  status!: ReviewScheduleStatus;

  @ApiPropertyOptional({ nullable: true })
  dueDate!: string | null;

  @ApiProperty()
  isOverdue!: boolean;

  @ApiProperty()
  lapseCount!: number;

  @ApiProperty()
  reviewCount!: number;

  @ApiProperty({ enum: ReviewSourceType })
  lastSourceType!: ReviewSourceType;

  @ApiPropertyOptional({ nullable: true })
  lastReviewedAt!: Date | null;
}

export class ReviewScheduleListResponseDto {
  @ApiProperty({ type: ReviewScheduleSummaryDto })
  summary!: ReviewScheduleSummaryDto;

  @ApiProperty({ type: [ReviewScheduleItemResponseDto] })
  items!: ReviewScheduleItemResponseDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  limit!: number;

  @ApiProperty()
  totalPages!: number;
}
