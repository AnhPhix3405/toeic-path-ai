import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AdaptiveSessionProgressDto {
  @ApiProperty()
  answeredCount!: number;

  @ApiProperty()
  totalQuestions!: number;

  @ApiProperty()
  correctCount!: number;

  @ApiProperty()
  wrongCount!: number;

  @ApiProperty()
  accuracyPercentage!: number;
}

export class AdaptiveAnswerFeedbackResponseDto {
  @ApiProperty()
  itemId!: string;

  @ApiProperty()
  questionId!: string;

  @ApiProperty()
  selectedOptionId!: string;

  @ApiProperty()
  isCorrect!: boolean;

  @ApiProperty()
  correctOptionId!: string;

  @ApiPropertyOptional({ nullable: true })
  explanation!: string | null;

  @ApiPropertyOptional({ nullable: true })
  transcript!: string | null;

  @ApiProperty({ type: AdaptiveSessionProgressDto })
  sessionProgress!: AdaptiveSessionProgressDto;
}
