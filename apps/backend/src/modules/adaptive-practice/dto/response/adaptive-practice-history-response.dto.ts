import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AdaptivePracticeMode } from '../../enums/adaptive-practice-mode.enum';
import { AdaptivePracticeStatus } from '../../enums/adaptive-practice-status.enum';
import { PostProcessingStatus } from '../../enums/post-processing-status.enum';

export class AdaptiveHistoryItemDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: AdaptivePracticeMode })
  mode!: AdaptivePracticeMode;

  @ApiProperty({ enum: AdaptivePracticeStatus })
  status!: AdaptivePracticeStatus;

  @ApiProperty()
  totalQuestions!: number;

  @ApiProperty()
  answeredCount!: number;

  @ApiProperty()
  correctCount!: number;

  @ApiProperty()
  wrongCount!: number;

  @ApiProperty()
  skippedCount!: number;

  @ApiPropertyOptional({ nullable: true })
  accuracyPercentage!: number | null;

  @ApiPropertyOptional({ nullable: true })
  durationSpentSeconds!: number | null;

  @ApiProperty({ enum: PostProcessingStatus })
  postProcessingStatus!: PostProcessingStatus;

  @ApiProperty()
  startedAt!: Date;

  @ApiPropertyOptional({ nullable: true })
  completedAt!: Date | null;
}

export class PaginatedAdaptiveHistoryResponseDto {
  @ApiProperty({ type: [AdaptiveHistoryItemDto] })
  items!: AdaptiveHistoryItemDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  limit!: number;

  @ApiProperty()
  totalPages!: number;
}
