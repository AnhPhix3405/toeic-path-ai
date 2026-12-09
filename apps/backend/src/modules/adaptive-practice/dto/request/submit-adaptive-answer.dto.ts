import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class SubmitAdaptiveAnswerDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  selectedOptionId!: string;

  @ApiPropertyOptional({ minimum: 0, maximum: 3600, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3600)
  timeSpentSeconds: number = 0;
}
