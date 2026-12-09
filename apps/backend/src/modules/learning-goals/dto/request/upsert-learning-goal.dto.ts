import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { LearningFocusMode } from '../../enums/learning-focus-mode.enum';

export class UpsertLearningGoalDto {
  @ApiProperty({
    type: Number,
    minimum: 10,
    maximum: 990,
    multipleOf: 5,
    example: 750,
    description: 'Điểm TOEIC mục tiêu (10–990, bắt buộc chia hết cho 5)',
  })
  @IsNumber({}, { message: 'targetScore phải là số' })
  targetScore!: number;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 10,
    maximum: 990,
    multipleOf: 5,
    example: 550,
    description:
      'Điểm TOEIC hiện tại tự khai báo của học viên (10–990, chia hết cho 5, bỏ trống/null nếu chưa biết)',
  })
  @IsOptional()
  @IsNumber({}, { message: 'currentScore phải là số' })
  currentScore?: number | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '2027-06-30',
    description:
      'Ngày thi TOEIC dự kiến định dạng YYYY-MM-DD theo UTC date-only (trong khoảng [todayUTC + 7 ngày, todayUTC + 3 năm])',
  })
  @IsOptional()
  @IsString({ message: 'targetExamDate phải là chuỗi định dạng YYYY-MM-DD' })
  targetExamDate?: string | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    default: 45,
    minimum: 15,
    maximum: 360,
    example: 45,
    description: 'Thời lượng học mỗi ngày tính bằng phút (15–360, mặc định 45)',
  })
  @IsOptional()
  @IsInt({ message: 'dailyStudyMinutes phải là số nguyên' })
  @Min(15, { message: 'dailyStudyMinutes tối thiểu là 15 phút' })
  @Max(360, { message: 'dailyStudyMinutes tối đa là 360 phút' })
  dailyStudyMinutes?: number | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    default: 5,
    minimum: 1,
    maximum: 7,
    example: 5,
    description: 'Số ngày học mỗi tuần (1–7, mặc định 5)',
  })
  @IsOptional()
  @IsInt({ message: 'weeklyStudyDays phải là số nguyên' })
  @Min(1, { message: 'weeklyStudyDays tối thiểu là 1 ngày/tuần' })
  @Max(7, { message: 'weeklyStudyDays tối đa là 7 ngày/tuần' })
  weeklyStudyDays?: number | null;

  @ApiPropertyOptional({
    enum: LearningFocusMode,
    nullable: true,
    default: LearningFocusMode.BALANCED,
    example: LearningFocusMode.BALANCED,
    description: 'Trọng tâm ôn luyện (balanced | listening | reading, mặc định balanced)',
  })
  @IsOptional()
  @IsEnum(LearningFocusMode, { message: 'focusMode không hợp lệ' })
  focusMode?: LearningFocusMode | null;
}
