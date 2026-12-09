import { ApiProperty } from '@nestjs/swagger';
import { ExamType } from '../../../exams/enums/exam-type.enum';

export class PlacementPartSummaryDto {
  @ApiProperty({ example: 1, minimum: 1, maximum: 7, description: 'Số thứ tự Part TOEIC (1–7)' })
  partNumber!: number;

  @ApiProperty({ example: 'Part 1 - Photographs', description: 'Tên hiển thị của Part' })
  partName!: string;

  @ApiProperty({ example: 6, description: 'Số lượng câu hỏi thực tế trong Part của đề thi' })
  questionCount!: number;
}

export class AvailablePlacementExamDto {
  @ApiProperty({
    example: '33333333-3333-4333-8333-333333333331',
    description: 'ID đề kiểm tra đầu vào',
  })
  id!: string;

  @ApiProperty({ example: 'placement-test-standard-01', description: 'Slug đề thi' })
  slug!: string;

  @ApiProperty({ example: 'Bài kiểm tra đầu vào TOEIC chuẩn #1', description: 'Tiêu đề đề thi' })
  title!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Đánh giá nhanh 4 kỹ năng Nghe & Đọc trong 45 phút.',
    description: 'Mô tả ngắn về đề kiểm tra đầu vào',
  })
  description!: string | null;

  @ApiProperty({ example: 45, description: 'Thời lượng làm bài (phút)' })
  durationMinutes!: number;

  @ApiProperty({ example: 60, description: 'Tổng số câu hỏi trong đề' })
  totalQuestions!: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 2,
    description: 'Giới hạn số lượt làm bài (null hoặc 0 là không giới hạn)',
  })
  maxAttempts!: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 1,
    description: 'Số lượt còn lại của học viên (null nếu không giới hạn)',
  })
  remainingAttempts!: number | null;

  @ApiProperty({
    type: [PlacementPartSummaryDto],
    description: 'Phân bổ số câu hỏi theo từng Part TOEIC (sắp xếp partNumber ASC)',
  })
  partsSummary!: PlacementPartSummaryDto[];
}

export class LatestPlacementResultDto {
  @ApiProperty({
    example: '55555555-5555-4555-8555-555555555551',
    description: 'ID lượt làm bài kiểm tra đầu vào gần nhất',
  })
  attemptId!: string;

  @ApiProperty({ example: 'att_9xK2mP7qR4', description: 'Mã lượt thi' })
  attemptCode!: string;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 615,
    description: 'Tổng điểm TOEIC (10–990 hoặc null nếu đề dùng RAW_PERCENTAGE)',
  })
  totalScore!: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 320,
    description: 'Điểm Listening (5–495 hoặc null)',
  })
  listeningScore!: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 295,
    description: 'Điểm Reading (5–495 hoặc null)',
  })
  readingScore!: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 68.5,
    description: 'Tỷ lệ chính xác (%)',
  })
  accuracyPercentage!: number | null;

  @ApiProperty({
    type: Date,
    nullable: true,
    example: '2026-12-08T10:00:00.000Z',
    description: 'Thời điểm nộp bài kiểm tra đầu vào gần nhất',
  })
  submittedAt!: Date | null;
}

export class InProgressPlacementAttemptDto {
  @ApiProperty({
    example: '55555555-5555-4555-8555-555555555552',
    description: 'ID lượt thi đang làm dở',
  })
  attemptId!: string;

  @ApiProperty({ example: 'att_8mN4pL2xK1', description: 'Mã lượt thi đang làm dở' })
  attemptCode!: string;

  @ApiProperty({
    example: '33333333-3333-4333-8333-333333333331',
    description: 'ID đề thi đang làm dở',
  })
  examId!: string;

  @ApiProperty({ example: 'Bài kiểm tra đầu vào TOEIC chuẩn #1', description: 'Tiêu đề đề thi' })
  examTitle!: string;

  @ApiProperty({
    enum: ExamType,
    example: ExamType.PLACEMENT_TEST,
    description: 'Loại đề thi của lượt đang làm dở',
  })
  examType!: ExamType;

  @ApiProperty({
    example: 1420,
    description: 'Số giây còn lại tính từ server (chặn sàn 0)',
  })
  remainingSeconds!: number;

  @ApiProperty({
    example: false,
    description: 'True nếu đã quá expiresAt + 30s grace period (đang chờ cronjob thu bài)',
  })
  isExpired!: boolean;
}

export class PlacementTestStatusResponseDto {
  @ApiProperty({
    example: false,
    description:
      'Học viên đã hoàn thành ít nhất 1 bài kiểm tra đầu vào hay chưa (bảo toàn cả khi đề cũ bị xóa mềm)',
  })
  hasCompletedPlacement!: boolean;

  @ApiProperty({
    type: LatestPlacementResultDto,
    nullable: true,
    description: 'Tóm tắt kết quả bài kiểm tra đầu vào gần nhất (null nếu chưa hoàn thành)',
  })
  latestPlacementResult!: LatestPlacementResultDto | null;

  @ApiProperty({
    type: InProgressPlacementAttemptDto,
    nullable: true,
    description: 'Lượt thi đang in_progress của học viên nếu có (đầu vào hoặc đề khác)',
  })
  inProgressAttempt!: InProgressPlacementAttemptDto | null;

  @ApiProperty({
    type: [AvailablePlacementExamDto],
    description: 'Danh sách đề kiểm tra đầu vào đã xuất bản và đang trong khung giờ mở',
  })
  availableExams!: AvailablePlacementExamDto[];
}
