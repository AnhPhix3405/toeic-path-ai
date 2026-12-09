import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AdaptivePracticeMode } from '../../enums/adaptive-practice-mode.enum';
import { AdaptivePracticeStatus } from '../../enums/adaptive-practice-status.enum';
import { PostProcessingStatus } from '../../enums/post-processing-status.enum';

export class AdaptivePartBreakdownItemDto {
  @ApiProperty()
  partNumber!: number;

  @ApiProperty()
  totalQuestions!: number;

  @ApiProperty()
  correctCount!: number;

  @ApiProperty()
  wrongCount!: number;

  @ApiProperty()
  skippedCount!: number;

  @ApiProperty()
  accuracyPercentage!: number;
}

export class AdaptivePracticeSummaryResponseDto {
  @ApiProperty()
  sessionId!: string;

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

  @ApiProperty()
  accuracyPercentage!: number;

  @ApiProperty()
  durationSpentSeconds!: number;

  @ApiProperty()
  completedAt!: Date;

  @ApiProperty({ enum: PostProcessingStatus })
  postProcessingStatus!: PostProcessingStatus;

  @ApiProperty({ type: [AdaptivePartBreakdownItemDto] })
  partBreakdown!: AdaptivePartBreakdownItemDto[];

  @ApiPropertyOptional({ nullable: true })
  competencyDelta!: Record<string, unknown> | null;
}
