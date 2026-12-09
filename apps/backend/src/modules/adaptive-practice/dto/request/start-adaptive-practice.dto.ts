import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { AdaptivePracticeMode } from '../../enums/adaptive-practice-mode.enum';

export class StartAdaptivePracticeDto {
  @ApiPropertyOptional({
    enum: AdaptivePracticeMode,
    default: AdaptivePracticeMode.DAILY_RECOMMENDED,
  })
  @IsOptional()
  @IsEnum(AdaptivePracticeMode)
  mode: AdaptivePracticeMode = AdaptivePracticeMode.DAILY_RECOMMENDED;

  @ApiPropertyOptional({ minimum: 5, maximum: 30, default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(30)
  targetQuestionCount: number = 10;

  @ApiPropertyOptional({ type: [Number], description: 'Required when mode = part_focus (1..7)' })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @ArrayUnique()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  partNumbers?: number[];

  @ApiPropertyOptional({ type: [String], description: 'Optional skill UUIDs (max 10)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  skillIds?: string[];

  @ApiPropertyOptional({ description: 'Required when mode = roadmap_item' })
  @IsOptional()
  @IsUUID('4')
  roadmapItemId?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  strictReviewOnly?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  resumeIfActive?: boolean;
}
