import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { QuestionDifficulty } from '../../enums/question-difficulty.enum';

export class QueryReviewQueueDto {
  @ApiPropertyOptional({ description: 'Filter by TOEIC Part UUID' })
  @IsOptional()
  @IsUUID('4')
  partId?: string;

  @ApiPropertyOptional({ enum: QuestionDifficulty, description: 'Filter by question difficulty' })
  @IsOptional()
  @IsEnum(QuestionDifficulty)
  difficulty?: QuestionDifficulty;

  @ApiPropertyOptional({ description: 'Filter by Topic UUIDs', type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  topicIds?: string[];

  @ApiPropertyOptional({ description: 'Filter by Creator User UUID' })
  @IsOptional()
  @IsUUID('4')
  creatorId?: string;

  @ApiPropertyOptional({ description: 'Search keywords in question content or explanation' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    enum: ['all', 'standalone'],
    description: 'Filter review queue scope: standalone (only non-grouped questions) or all',
    default: 'all',
  })
  @IsOptional()
  @IsIn(['all', 'standalone'])
  scope?: 'all' | 'standalone';

  @ApiPropertyOptional({ description: 'Page number', default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ description: 'Items per page', default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;
}
