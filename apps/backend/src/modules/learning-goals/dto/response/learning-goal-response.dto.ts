import { ApiProperty } from '@nestjs/swagger';
import { LearningFocusMode } from '../../enums/learning-focus-mode.enum';

export class LearningGoalItemDto {
  @ApiProperty({
    example: '22222222-2222-4222-8222-222222222222',
    description: 'ID bản ghi mục tiêu học tập',
  })
  id!: string;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 550,
    description: 'Điểm TOEIC hiện tại tự khai báo của học viên (không bị UC30 ghi đè)',
  })
  currentScore!: number | null;

  @ApiProperty({
    example: 750,
    description: 'Điểm TOEIC mục tiêu (10–990, bội số của 5)',
  })
  targetScore!: number;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '2027-06-30',
    description: 'Ngày thi TOEIC dự kiến định dạng YYYY-MM-DD (UTC date-only)',
  })
  targetExamDate!: string | null;

  @ApiProperty({ example: 45, description: 'Thời lượng học mỗi ngày (phút)' })
  dailyStudyMinutes!: number;

  @ApiProperty({ example: 5, description: 'Số ngày học mỗi tuần (1–7)' })
  weeklyStudyDays!: number;

  @ApiProperty({
    enum: LearningFocusMode,
    example: LearningFocusMode.BALANCED,
    description: 'Trọng tâm ôn luyện',
  })
  focusMode!: LearningFocusMode;

  @ApiProperty({ example: 1, description: 'Bộ đếm phiên bản cập nhật (audit counter >= 1)' })
  version!: number;

  @ApiProperty({
    type: Date,
    example: '2026-12-09T09:00:00.000Z',
    description: 'Thời điểm cập nhật mục tiêu gần nhất',
  })
  updatedAt!: Date;
}

export class LearningGoalCompetencySummaryDto {
  @ApiProperty({
    example: true,
    description: 'Cờ xác nhận hồ sơ năng lực của học viên đã được khởi tạo hay chưa',
  })
  isInitialized!: boolean;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 650,
    description: 'Tổng điểm TOEIC ước lượng hiện tại từ hồ sơ năng lực (10–990 hoặc null)',
  })
  estimatedTotalScore!: number | null;
}

export class LearningGoalDerivedDto {
  @ApiProperty({
    type: Number,
    nullable: true,
    example: 650,
    description:
      'Điểm hiện tại thực tế dùng để đo tiến độ (ưu tiên competencySummary.estimatedTotalScore ?? goal.currentScore ?? null)',
  })
  effectiveCurrentScore!: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 100,
    description:
      'Khoảng cách điểm cần cải thiện (Math.max(0, targetScore - effectiveCurrentScore), null nếu chưa có goal hoặc chưa có điểm)',
  })
  scoreGap!: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 120,
    description: 'Số ngày còn lại tới targetExamDate tính theo UTC date-only (sàn 0)',
  })
  daysRemaining!: number | null;

  @ApiProperty({
    example: false,
    description: 'Đã đạt hoặc vượt điểm mục tiêu hay chưa (effectiveCurrentScore >= targetScore)',
  })
  isTargetAchieved!: boolean;

  @ApiProperty({
    example: false,
    description: 'Gợi ý học viên nên làm bài kiểm tra đầu vào (!competencySummary.isInitialized)',
  })
  shouldTakePlacementTest!: boolean;
}

export class LearningGoalResponseDto {
  @ApiProperty({
    example: true,
    description: 'Cờ xác nhận học viên đã thiết lập mục tiêu học tập hay chưa',
  })
  hasGoal!: boolean;

  @ApiProperty({
    type: LearningGoalItemDto,
    nullable: true,
    description: 'Chi tiết mục tiêu học tập hiện hành (null nếu hasGoal = false)',
  })
  goal!: LearningGoalItemDto | null;

  @ApiProperty({
    type: LearningGoalCompetencySummaryDto,
    description: 'Tóm tắt trạng thái hồ sơ năng lực hiện tại (read-only)',
  })
  competencySummary!: LearningGoalCompetencySummaryDto;

  @ApiProperty({
    type: LearningGoalDerivedDto,
    description: 'Các chỉ số dẫn xuất tính động theo BR07.2–BR07.5',
  })
  derived!: LearningGoalDerivedDto;
}
