import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class GenerateStudyRoadmapDto {
  @ApiPropertyOptional({
    minimum: 1,
    maximum: 24,
    description: 'Optional duration in weeks (1..24)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24)
  durationWeeks?: number;
}
