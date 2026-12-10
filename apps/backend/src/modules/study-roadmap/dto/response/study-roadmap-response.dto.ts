import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RoadmapItemStatus } from '../../enums/roadmap-item-status.enum';
import { RoadmapItemType } from '../../enums/roadmap-item-type.enum';
import { RoadmapStatus } from '../../enums/roadmap-status.enum';

export class RoadmapItemResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  weekNumber!: number;

  @ApiProperty()
  orderIndex!: number;

  @ApiProperty()
  title!: string;

  @ApiPropertyOptional({ nullable: true })
  description!: string | null;

  @ApiProperty({ enum: RoadmapItemType })
  itemType!: RoadmapItemType;

  @ApiProperty({ type: [Number] })
  targetPartNumbers!: number[];

  @ApiProperty({ type: [String] })
  targetSkillIds!: string[];

  @ApiProperty()
  estimatedMinutes!: number;

  @ApiProperty({ enum: RoadmapItemStatus })
  status!: RoadmapItemStatus;

  @ApiPropertyOptional({ nullable: true })
  linkedSessionId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  completedAt!: Date | null;

  @ApiProperty()
  version!: number;
}

export class StudyRoadmapWeekDto {
  @ApiProperty()
  weekNumber!: number;

  @ApiProperty()
  theme!: string;

  @ApiProperty()
  completionPercentage!: number;

  @ApiProperty({ type: [RoadmapItemResponseDto] })
  items!: RoadmapItemResponseDto[];
}

export class StudyRoadmapDetailDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ enum: RoadmapStatus })
  status!: RoadmapStatus;

  @ApiProperty()
  startDate!: string;

  @ApiProperty()
  endDate!: string;

  @ApiProperty()
  totalWeeks!: number;

  @ApiProperty()
  currentWeekNumber!: number;

  @ApiProperty()
  targetScoreSnapshot!: number;

  @ApiPropertyOptional({ nullable: true })
  startingScoreSnapshot!: number | null;

  @ApiProperty()
  dailyStudyMinutesSnapshot!: number;

  @ApiProperty()
  weeklyStudyDaysSnapshot!: number;

  @ApiProperty()
  completionPercentage!: number;

  @ApiProperty()
  completedItemsCount!: number;

  @ApiProperty()
  totalItemsCount!: number;

  @ApiProperty()
  version!: number;

  @ApiProperty()
  generatedAt!: Date;

  @ApiProperty({ type: [StudyRoadmapWeekDto] })
  weeks!: StudyRoadmapWeekDto[];
}

export class StudyRoadmapResponseDto {
  @ApiProperty()
  hasRoadmap!: boolean;

  @ApiProperty()
  canGenerate!: boolean;

  @ApiProperty()
  isOutdated!: boolean;

  @ApiPropertyOptional({ nullable: true })
  recommendedAction!: string | null;

  @ApiPropertyOptional({ type: StudyRoadmapDetailDto, nullable: true })
  roadmap!: StudyRoadmapDetailDto | null;
}
