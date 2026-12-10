import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';

export class StartReviewSessionDto {
  @ApiPropertyOptional({ minimum: 5, maximum: 30, default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(30)
  targetQuestionCount: number = 10;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  resumeIfActive?: boolean;
}
