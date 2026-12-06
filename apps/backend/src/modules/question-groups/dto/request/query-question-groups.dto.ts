import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayUnique, IsEnum, IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { QuestionStatus } from '../../../questions/enums/question-status.enum';

function TransformStringArray({ value }: { value: unknown }): string[] | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (Array.isArray(value)) {
    const items = value
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter((s) => s.length > 0);
    return items.length > 0 ? items : undefined;
  }
  if (typeof value === 'string') {
    const items = value
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    return items.length > 0 ? items : undefined;
  }
  return undefined;
}

export class QueryQuestionGroupsDto {
  @ApiPropertyOptional({ description: 'Search by groupCode, title, or context' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Filter groups belonging to a TOEIC Part' })
  @IsOptional()
  @IsUUID()
  partId?: string;

  @ApiPropertyOptional({
    enum: QuestionStatus,
    description: 'Filter groups where all child questions match this status (e.g. published)',
  })
  @IsOptional()
  @IsEnum(QuestionStatus)
  status?: QuestionStatus;

  @ApiPropertyOptional({
    type: [String],
    description:
      'Filter by array of group codes (e.g. QG-00001), titles (e.g. P3_G01), or group UUIDs (comma-separated string or array).',
  })
  @Transform(TransformStringArray)
  @IsOptional()
  @IsString({ each: true })
  @ArrayUnique()
  codes?: string[];

  @ApiPropertyOptional({
    enum: ['createdAt', 'groupCode'],
    default: 'createdAt',
    description: 'Sort field for question groups',
  })
  @IsOptional()
  @IsIn(['createdAt', 'groupCode'])
  sortBy?: 'createdAt' | 'groupCode';

  @ApiPropertyOptional({
    enum: ['ASC', 'DESC'],
    default: 'DESC',
    description: 'Sort direction (ASC or DESC)',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsOptional()
  @IsIn(['ASC', 'DESC'])
  sortOrder?: 'ASC' | 'DESC';
}
