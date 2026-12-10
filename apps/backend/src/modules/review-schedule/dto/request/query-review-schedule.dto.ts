import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export type ReviewScheduleBucket = 'due' | 'upcoming' | 'mastered' | 'all';

export class QueryReviewScheduleDto {
  @ApiPropertyOptional({ enum: ['due', 'upcoming', 'mastered', 'all'], default: 'due' })
  @IsOptional()
  @IsIn(['due', 'upcoming', 'mastered', 'all'])
  bucket: ReviewScheduleBucket = 'due';

  @ApiPropertyOptional({ minimum: 1, maximum: 7 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(7)
  partNumber?: number;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  skillId?: string;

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
