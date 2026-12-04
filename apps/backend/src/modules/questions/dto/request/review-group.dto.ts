import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

export class ApproveQuestionGroupDto {
  @ApiPropertyOptional({
    description: 'Admin emergency bypass to approve own created group',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  emergencyBypass?: boolean;

  @ApiPropertyOptional({ description: 'Optional approval note for the question group' })
  @IsOptional()
  @IsString()
  feedback?: string;
}

export class FeedbackQuestionGroupDto {
  @ApiProperty({ description: 'Mandatory feedback when requesting revision or rejecting a group' })
  @IsString()
  @IsNotEmpty()
  feedback!: string;
}

export class BatchApproveQuestionGroupsDto {
  @ApiProperty({ type: [String], description: 'Array of QuestionGroup UUIDs to approve' })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  groupIds!: string[];

  @ApiPropertyOptional({
    description: 'Admin emergency bypass to approve own created groups',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  emergencyBypass?: boolean;
}
