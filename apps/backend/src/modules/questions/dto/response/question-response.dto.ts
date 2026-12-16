import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { QuestionStatus } from '../../enums/question-status.enum';
import { QuestionType } from '../../enums/question-type.enum';
import { QuestionOptionResponseDto } from './question-option-response.dto';
import { QuestionDifficulty } from '../../enums/question-difficulty.enum';
import { TaxonomyItemResponseDto, ToeicPartResponseDto } from './classification-response.dto';

export class QuestionGroupSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiPropertyOptional({ example: 'QG-00001' })
  groupCode?: string;

  @ApiProperty({ nullable: true, example: 'Part 3 Conversation 1' })
  title!: string | null;
}

export class QuestionResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiPropertyOptional({ example: 'Q-00001' })
  questionCode?: string;

  @ApiProperty({ example: 'Where is the meeting being held?', nullable: true })
  content!: string | null;

  @ApiProperty({ enum: QuestionType })
  questionType!: QuestionType;

  @ApiProperty({ enum: QuestionStatus })
  status!: QuestionStatus;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  questionGroupId?: string | null;

  @ApiPropertyOptional({ type: () => QuestionGroupSummaryDto, nullable: true })
  questionGroup?: QuestionGroupSummaryDto | null;

  @ApiProperty({ example: 1, nullable: true })
  groupOrder!: number | null;

  @ApiProperty({ nullable: true, example: 'Yesterday indicates the simple past tense.' })
  explanation!: string | null;

  @ApiProperty({ type: () => QuestionOptionResponseDto, isArray: true })
  options!: QuestionOptionResponseDto[];

  @ApiProperty({ type: () => ToeicPartResponseDto, nullable: true })
  part!: ToeicPartResponseDto | null;

  @ApiProperty({ enum: QuestionDifficulty, nullable: true })
  difficulty!: QuestionDifficulty | null;

  @ApiProperty({ type: () => TaxonomyItemResponseDto, isArray: true })
  topics!: TaxonomyItemResponseDto[];

  @ApiProperty({ type: () => TaxonomyItemResponseDto, isArray: true })
  skills!: TaxonomyItemResponseDto[];

  @ApiProperty({ format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: Date;
}
