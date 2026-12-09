import { ApiProperty } from '@nestjs/swagger';
import { CompetencyLevel } from '../../enums/competency-level.enum';

export class PartCompetencyItemDto {
  @ApiProperty({
    example: '55555555-5555-4555-8555-555555555505',
    description: 'ID của TOEIC Part',
  })
  partId!: string;

  @ApiProperty({
    example: 5,
    minimum: 1,
    maximum: 7,
    description: 'Số thứ tự Part TOEIC (1–7)',
  })
  partNumber!: number;

  @ApiProperty({
    example: 'Part 5 - Incomplete Sentences',
    description: 'Tên hiển thị của TOEIC Part',
  })
  partName!: string;

  @ApiProperty({
    enum: ['listening', 'reading'],
    example: 'reading',
    description: 'Nhóm kỹ năng TOEIC (Part 1–4: listening, Part 5–7: reading)',
  })
  skillType!: 'listening' | 'reading';

  @ApiProperty({
    example: 0.725,
    description: 'Mức độ thành thạo [0.0000 – 1.0000]',
  })
  masteryScore!: number;

  @ApiProperty({
    example: 0.6321,
    description: 'Độ tin cậy thống kê [0.0000 – 1.0000]',
  })
  confidenceScore!: number;

  @ApiProperty({
    enum: CompetencyLevel,
    example: CompetencyLevel.PROFICIENT,
    description: 'Mức độ năng lực phân loại theo BR30.2',
  })
  level!: CompetencyLevel;

  @ApiProperty({ example: 15, description: 'Tổng số câu đã đánh giá (đúng + sai + bỏ trống)' })
  totalQuestions!: number;

  @ApiProperty({ example: 11, description: 'Số câu trả lời đúng' })
  correctCount!: number;

  @ApiProperty({ example: 3, description: 'Số câu trả lời sai' })
  wrongCount!: number;

  @ApiProperty({ example: 1, description: 'Số câu bỏ trống / chưa chọn đáp án' })
  skippedCount!: number;

  @ApiProperty({ example: 22.5, description: 'Thời gian trung bình mỗi câu (giây)' })
  avgTimeSeconds!: number;

  @ApiProperty({
    type: Date,
    nullable: true,
    example: '2026-12-08T10:00:00.000Z',
    description: 'Thời điểm luyện tập gần nhất của Part (null nếu chưa từng làm)',
  })
  lastPracticedAt!: Date | null;
}

export class SkillCompetencyItemDto {
  @ApiProperty({
    example: '44444444-4444-4444-8444-444444444441',
    description: 'ID của kỹ năng chi tiết',
  })
  skillId!: string;

  @ApiProperty({
    example: 'GRAMMAR_TENSE',
    description: 'Mã định danh kỹ năng',
  })
  skillCode!: string;

  @ApiProperty({
    example: 'Verb Tenses',
    description: 'Tên hiển thị của kỹ năng',
  })
  skillName!: string;

  @ApiProperty({
    example: 0.5833,
    description: 'Mức độ thành thạo [0.0000 – 1.0000]',
  })
  masteryScore!: number;

  @ApiProperty({
    example: 0.5507,
    description: 'Độ tin cậy thống kê [0.0000 – 1.0000]',
  })
  confidenceScore!: number;

  @ApiProperty({
    enum: CompetencyLevel,
    example: CompetencyLevel.DEVELOPING,
    description: 'Mức độ năng lực phân loại theo BR30.2',
  })
  level!: CompetencyLevel;

  @ApiProperty({ example: 8, description: 'Tổng số câu đã đánh giá' })
  totalQuestions!: number;

  @ApiProperty({ example: 5, description: 'Số câu trả lời đúng' })
  correctCount!: number;

  @ApiProperty({ example: 2, description: 'Số câu trả lời sai' })
  wrongCount!: number;

  @ApiProperty({ example: 1, description: 'Số câu bỏ trống' })
  skippedCount!: number;

  @ApiProperty({ example: 19.25, description: 'Thời gian trung bình mỗi câu (giây)' })
  avgTimeSeconds!: number;

  @ApiProperty({
    type: Date,
    nullable: true,
    example: '2026-12-08T10:00:00.000Z',
    description: 'Thời điểm luyện tập gần nhất của kỹ năng',
  })
  lastPracticedAt!: Date | null;
}

export class CompetencyProfileResponseDto {
  @ApiProperty({
    example: true,
    description: 'Cờ xác nhận hồ sơ năng lực đã được khởi tạo hay chưa',
  })
  isInitialized!: boolean;

  @ApiProperty({
    type: Date,
    nullable: true,
    example: '2026-12-08T10:00:00.000Z',
    description: 'Thời điểm khởi tạo hồ sơ năng lực',
  })
  initializedAt!: Date | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '22222222-2222-4222-8222-222222222221',
    description: 'ID lượt thi đã khởi tạo hồ sơ năng lực',
  })
  initializedFromAttemptId!: string | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 345,
    description: 'Điểm Listening ước lượng theo thang ETS (5–495) hoặc null nếu chưa làm Part 1–4',
  })
  estimatedListeningScore!: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 315,
    description: 'Điểm Reading ước lượng theo thang ETS (5–495) hoặc null nếu chưa làm Part 5–7',
  })
  estimatedReadingScore!: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 660,
    description: 'Tổng điểm TOEIC ước lượng (10–990) hoặc null nếu thiếu Listening hoặc Reading',
  })
  estimatedTotalScore!: number | null;

  @ApiProperty({
    example: 0.6425,
    description: 'Điểm thành thạo tổng hợp có trọng số 7 Part [0.0000 – 1.0000]',
  })
  overallMastery!: number;

  @ApiProperty({
    example: 0.512,
    description: 'Độ tin cậy tổng hợp có trọng số 7 Part [0.0000 – 1.0000]',
  })
  overallConfidence!: number;

  @ApiProperty({ example: 3, description: 'Tổng số lượt thi đã được xử lý vào hồ sơ' })
  totalAttemptsProcessed!: number;

  @ApiProperty({
    example: 140,
    description: 'Tổng số câu hỏi đã được đánh giá (bao gồm đúng, sai và bỏ trống)',
  })
  totalQuestionsEvaluated!: number;

  @ApiProperty({
    type: Date,
    nullable: true,
    example: '2026-12-08T12:00:00.000Z',
    description: 'Thời điểm hồ sơ được cập nhật gần nhất',
  })
  updatedAt!: Date | null;

  @ApiProperty({
    type: [PartCompetencyItemDto],
    description: 'Danh sách năng lực chi tiết của 7 Part TOEIC (sắp xếp partNumber ASC)',
  })
  partCompetencies!: PartCompetencyItemDto[];

  @ApiProperty({
    type: [SkillCompetencyItemDto],
    description:
      'Danh sách năng lực theo kỹ năng chi tiết (sắp xếp masteryScore ASC, confidenceScore DESC, skillCode ASC)',
  })
  skillCompetencies!: SkillCompetencyItemDto[];

  @ApiProperty({
    type: [PartCompetencyItemDto],
    description: 'Tối đa 3 Part yếu nhất cần ưu tiên cải thiện (masteryScore < 0.65, đã làm bài)',
  })
  weakParts!: PartCompetencyItemDto[];

  @ApiProperty({
    type: [PartCompetencyItemDto],
    description: 'Tối đa 3 Part mạnh nhất (masteryScore >= 0.70, đã làm bài)',
  })
  strongParts!: PartCompetencyItemDto[];

  @ApiProperty({
    type: [SkillCompetencyItemDto],
    description:
      'Tối đa 5 kỹ năng yếu nhất cần ưu tiên cải thiện (masteryScore < 0.65, đã làm bài)',
  })
  weakSkills!: SkillCompetencyItemDto[];

  @ApiProperty({
    type: [SkillCompetencyItemDto],
    description: 'Tối đa 5 kỹ năng mạnh nhất (masteryScore >= 0.70, đã làm bài)',
  })
  strongSkills!: SkillCompetencyItemDto[];
}
