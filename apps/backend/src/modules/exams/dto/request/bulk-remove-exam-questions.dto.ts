import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsUUID,
  Min,
} from 'class-validator';

export class BulkRemoveExamQuestionsDto {
  @ApiProperty({
    description: 'Version hiện tại của đề thi (Optimistic Locking)',
    example: 1,
    minimum: 1,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;

  @ApiProperty({
    description:
      'Danh sách UUID câu hỏi cần gỡ khỏi đề thi. Nếu câu hỏi thuộc một nhóm (Part 3, 4, 6, 7), toàn bộ nhóm sẽ được gỡ nguyên khối.',
    example: ['20000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'],
    type: [String],
    minItems: 1,
    maxItems: 200,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  @ArrayUnique()
  questionIds!: string[];
}
