import { ApiProperty } from '@nestjs/swagger';
import { PartPracticeMode } from '../../../exam-attempts/enums/part-practice-mode.enum';
import { ExamType } from '../../../exams/enums/exam-type.enum';
import { CompetencyTriggerType } from '../../enums/competency-trigger-type.enum';

export class CompetencyDeltaItemDto {
  @ApiProperty({ example: 5, description: 'Số thứ tự Part TOEIC bị ảnh hưởng (1–7)' })
  partNumber!: number;

  @ApiProperty({ example: 0.5, description: 'Mastery của Part trước lượt thi' })
  beforeMastery!: number;

  @ApiProperty({ example: 0.62, description: 'Mastery của Part sau lượt thi' })
  afterMastery!: number;

  @ApiProperty({ example: 0.12, description: 'Chênh lệch mastery (after - before)' })
  delta!: number;
}

export class CompetencyUpdateLogDto {
  @ApiProperty({
    example: '66666666-6666-4666-8666-666666666661',
    description: 'ID bản ghi lịch sử cập nhật năng lực',
  })
  id!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '22222222-2222-4222-8222-222222222222',
    description: 'ID lượt thi kích hoạt cập nhật (null nếu nguồn là luyện tập thích ứng)',
  })
  attemptId!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description: 'ID phiên luyện tập thích ứng kích hoạt cập nhật (null nếu nguồn là bài thi)',
  })
  practiceSessionId!: string | null;

  @ApiProperty({
    example: 'att_9xK2mP7qR4',
    description: 'Mã lượt thi hiển thị cho học viên',
  })
  attemptCode!: string;

  @ApiProperty({
    example: 'ETS TOEIC 2026 Placement Test 1',
    description: 'Tiêu đề đề thi (giữ nguyên ngay cả khi đề đã bị xóa mềm)',
  })
  examTitle!: string;

  @ApiProperty({
    enum: ExamType,
    example: ExamType.PLACEMENT_TEST,
    description: 'Loại đề thi',
  })
  examType!: ExamType;

  @ApiProperty({
    enum: PartPracticeMode,
    example: PartPracticeMode.FULL_EXAM,
    description: 'Chế độ làm bài của lượt thi',
  })
  attemptMode!: PartPracticeMode;

  @ApiProperty({
    enum: CompetencyTriggerType,
    example: CompetencyTriggerType.PLACEMENT_INIT,
    description: 'Loại sự kiện kích hoạt cập nhật hồ sơ',
  })
  triggerType!: CompetencyTriggerType;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 650,
    description: 'Tổng điểm TOEIC ước lượng trước khi cập nhật',
  })
  beforeEstimatedTotalScore!: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 680,
    description: 'Tổng điểm TOEIC ước lượng sau khi cập nhật',
  })
  afterEstimatedTotalScore!: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 30,
    description: 'Biến động tổng điểm ước lượng (after - before, null nếu thiếu 1 trong 2 mốc)',
  })
  scoreDelta!: number | null;

  @ApiProperty({
    example: 0.5,
    description: 'Overall mastery trước lượt thi',
  })
  beforeOverallMastery!: number;

  @ApiProperty({
    example: 0.6543,
    description: 'Overall mastery sau lượt thi',
  })
  afterOverallMastery!: number;

  @ApiProperty({
    example: 0.1543,
    description: 'Chênh lệch overall mastery (round_4(after - before))',
  })
  masteryDelta!: number;

  @ApiProperty({
    type: [CompetencyDeltaItemDto],
    description: 'Chi tiết biến động mastery của các Part xuất hiện trong lượt thi',
  })
  deltaSummary!: CompetencyDeltaItemDto[];

  @ApiProperty({
    type: Date,
    example: '2026-12-08T15:30:00.000Z',
    description: 'Thời điểm hoàn tất cập nhật hồ sơ năng lực',
  })
  processedAt!: Date;
}

export class PaginatedCompetencyHistoryResponseDto {
  @ApiProperty({
    type: [CompetencyUpdateLogDto],
    description: 'Danh sách bản ghi lịch sử biến động năng lực theo trang',
  })
  items!: CompetencyUpdateLogDto[];

  @ApiProperty({ example: 12, description: 'Tổng số bản ghi lịch sử của học viên' })
  total!: number;

  @ApiProperty({ example: 1, description: 'Trang hiện tại' })
  page!: number;

  @ApiProperty({ example: 10, description: 'Số lượng bản ghi mỗi trang' })
  limit!: number;

  @ApiProperty({ example: 2, description: 'Tổng số trang' })
  totalPages!: number;
}
