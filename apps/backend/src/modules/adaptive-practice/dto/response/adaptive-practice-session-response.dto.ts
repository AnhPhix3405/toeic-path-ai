import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AdaptivePracticeMode } from '../../enums/adaptive-practice-mode.enum';
import { AdaptivePracticeStatus } from '../../enums/adaptive-practice-status.enum';
import { AdaptiveSelectionReason } from '../../enums/adaptive-selection-reason.enum';
import { PostProcessingStatus } from '../../enums/post-processing-status.enum';

export class AdaptiveMediaResourceDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  fileUrl!: string;

  @ApiProperty()
  resourceType!: string;

  @ApiProperty()
  mimeType!: string;
}

export class AdaptiveQuestionGroupDto {
  @ApiProperty()
  id!: string;

  @ApiPropertyOptional({ nullable: true })
  title!: string | null;

  @ApiPropertyOptional({ nullable: true })
  context!: string | null;

  @ApiProperty({ type: [AdaptiveMediaResourceDto] })
  mediaResources!: AdaptiveMediaResourceDto[];
}

export class AdaptiveOptionResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  label!: string;

  @ApiPropertyOptional({ nullable: true })
  content!: string | null;
}

export class AdaptivePracticeItemResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  questionId!: string;

  @ApiPropertyOptional({ nullable: true })
  questionGroupId!: string | null;

  @ApiProperty()
  partNumber!: number;

  @ApiProperty()
  orderIndex!: number;

  @ApiProperty({ enum: AdaptiveSelectionReason })
  selectionReason!: AdaptiveSelectionReason;

  @ApiPropertyOptional({ nullable: true })
  content!: string | null;

  @ApiProperty({ type: [AdaptiveOptionResponseDto] })
  options!: AdaptiveOptionResponseDto[];

  @ApiProperty({ type: [AdaptiveMediaResourceDto] })
  mediaResources!: AdaptiveMediaResourceDto[];

  @ApiPropertyOptional({ nullable: true })
  selectedOptionId!: string | null;

  @ApiProperty()
  timeSpentSeconds!: number;

  @ApiPropertyOptional({ nullable: true })
  answeredAt!: Date | null;

  // Exposed ONLY when item is answered or session is completed (Zero Answer Leakage)
  @ApiPropertyOptional({ nullable: true })
  isCorrect?: boolean | null;

  @ApiPropertyOptional({ nullable: true })
  correctOptionId?: string;

  @ApiPropertyOptional({ nullable: true })
  explanation?: string | null;

  @ApiPropertyOptional({ nullable: true })
  transcript?: string | null;
}

export class AdaptivePracticeSessionResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: AdaptivePracticeMode })
  mode!: AdaptivePracticeMode;

  @ApiProperty({ enum: AdaptivePracticeStatus })
  status!: AdaptivePracticeStatus;

  @ApiProperty()
  targetQuestionCount!: number;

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

  @ApiPropertyOptional({ nullable: true })
  roadmapItemId!: string | null;

  @ApiProperty({ enum: PostProcessingStatus })
  postProcessingStatus!: PostProcessingStatus;

  @ApiProperty()
  startedAt!: Date;

  @ApiPropertyOptional({ nullable: true })
  completedAt!: Date | null;

  @ApiProperty({ type: [AdaptiveQuestionGroupDto] })
  questionGroups!: AdaptiveQuestionGroupDto[];

  @ApiProperty({ type: [AdaptivePracticeItemResponseDto] })
  items!: AdaptivePracticeItemResponseDto[];
}
