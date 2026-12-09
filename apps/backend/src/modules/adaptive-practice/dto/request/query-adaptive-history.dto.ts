import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { AdaptivePracticeMode } from '../../enums/adaptive-practice-mode.enum';
import { AdaptivePracticeStatus } from '../../enums/adaptive-practice-status.enum';

export class QueryAdaptiveHistoryDto {
  @ApiPropertyOptional({ enum: AdaptivePracticeMode })
  @IsOptional()
  @IsEnum(AdaptivePracticeMode)
  mode?: AdaptivePracticeMode;

  @ApiPropertyOptional({ enum: AdaptivePracticeStatus })
  @IsOptional()
  @IsEnum(AdaptivePracticeStatus)
  status?: AdaptivePracticeStatus;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 10;
}
