import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';
import { RoadmapItemStatus } from '../../enums/roadmap-item-status.enum';

export class UpdateRoadmapItemStatusDto {
  @ApiProperty({ enum: RoadmapItemStatus })
  @IsEnum(RoadmapItemStatus)
  status!: RoadmapItemStatus;

  @ApiPropertyOptional({ minimum: 1, description: 'Optional optimistic locking version' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version?: number;
}
