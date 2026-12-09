import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ExamAttemptSummaryResponseDto } from '../../exam-attempts/dto/response/exam-attempt-summary-response.dto';
import { ExamAttempt } from '../../exam-attempts/entities/exam-attempt.entity';
import { ExamAttemptStatus } from '../../exam-attempts/enums/exam-attempt-status.enum';
import { PartPracticeMode } from '../../exam-attempts/enums/part-practice-mode.enum';
import { GRACE_PERIOD_SECONDS } from '../../exam-attempts/services/exam-attempts-submission.service';
import { ExamAttemptsService } from '../../exam-attempts/services/exam-attempts.service';
import { ExamQuestion } from '../../exams/entities/exam-question.entity';
import { ExamSection } from '../../exams/entities/exam-section.entity';
import { Exam } from '../../exams/entities/exam.entity';
import { ExamStatus } from '../../exams/enums/exam-status.enum';
import { ExamType } from '../../exams/enums/exam-type.enum';
import { StartPlacementTestDto } from '../dto/request/start-placement-test.dto';
import {
  AvailablePlacementExamDto,
  InProgressPlacementAttemptDto,
  LatestPlacementResultDto,
  PlacementPartSummaryDto,
  PlacementTestStatusResponseDto,
} from '../dto/response/placement-test-status-response.dto';

interface PartSummaryRow {
  examId: string;
  partNumber: string | number;
  partName: string;
  questionCount: string | number;
}

interface UsedAttemptCountRow {
  examId: string;
  usedCount: string | number;
}

@Injectable()
export class PlacementTestsService {
  constructor(
    @InjectRepository(Exam)
    private readonly examRepo: Repository<Exam>,
    @InjectRepository(ExamSection)
    private readonly examSectionRepo: Repository<ExamSection>,
    @InjectRepository(ExamAttempt)
    private readonly examAttemptRepo: Repository<ExamAttempt>,
    private readonly examAttemptsService: ExamAttemptsService,
  ) {}

  async getStatus(userId: string): Promise<PlacementTestStatusResponseDto> {
    const now = new Date();

    const [latestPlacementAttempt, activeInProgressAttempt, openPlacementExams] = await Promise.all(
      [
        // BR08.4: Never filter exam.isDeleted = false for placement history
        this.examAttemptRepo
          .createQueryBuilder('attempt')
          .innerJoinAndSelect('attempt.exam', 'exam')
          .where('attempt.userId = :userId', { userId })
          .andWhere('exam.type = :examType', { examType: ExamType.PLACEMENT_TEST })
          .andWhere('attempt.status IN (:...completedStatuses)', {
            completedStatuses: [ExamAttemptStatus.SUBMITTED, ExamAttemptStatus.TIMED_OUT],
          })
          .andWhere('attempt.gradedAt IS NOT NULL')
          .orderBy('attempt.submittedAt', 'DESC', 'NULLS LAST')
          .addOrderBy('attempt.gradedAt', 'DESC')
          .addOrderBy('attempt.id', 'DESC')
          .getOne(),
        this.examAttemptRepo.findOne({
          where: { userId, status: ExamAttemptStatus.IN_PROGRESS },
          relations: { exam: true },
        }),
        this.findOpenPlacementExams(now),
      ],
    );

    const latestPlacementResult: LatestPlacementResultDto | null = latestPlacementAttempt
      ? {
          attemptId: latestPlacementAttempt.id,
          attemptCode: latestPlacementAttempt.attemptCode,
          totalScore: latestPlacementAttempt.totalScore ?? null,
          listeningScore: latestPlacementAttempt.listeningScore ?? null,
          readingScore: latestPlacementAttempt.readingScore ?? null,
          accuracyPercentage: latestPlacementAttempt.accuracyPercentage ?? null,
          submittedAt: latestPlacementAttempt.submittedAt ?? null,
        }
      : null;

    const inProgressAttempt: InProgressPlacementAttemptDto | null = activeInProgressAttempt
      ? {
          attemptId: activeInProgressAttempt.id,
          attemptCode: activeInProgressAttempt.attemptCode,
          examId: activeInProgressAttempt.examId,
          examTitle: activeInProgressAttempt.exam?.title ?? '',
          examType: activeInProgressAttempt.exam?.type ?? ExamType.PLACEMENT_TEST,
          remainingSeconds: Math.max(
            0,
            Math.floor((activeInProgressAttempt.expiresAt.getTime() - now.getTime()) / 1000),
          ),
          isExpired:
            now.getTime() >
            activeInProgressAttempt.expiresAt.getTime() + GRACE_PERIOD_SECONDS * 1000,
        }
      : null;

    let availableExams: AvailablePlacementExamDto[] = [];
    if (openPlacementExams.length > 0) {
      const examIds = openPlacementExams.map((exam) => exam.id);
      const [partRows, usedCountMap] = await Promise.all([
        this.fetchPartsSummaryBatch(examIds),
        this.fetchUsedAttemptsCountMap(userId, examIds),
      ]);

      const partsByExamId = new Map<string, PlacementPartSummaryDto[]>();
      for (const row of partRows) {
        const list = partsByExamId.get(row.examId) ?? [];
        list.push({
          partNumber: Number(row.partNumber),
          partName: row.partName,
          questionCount: Number(row.questionCount),
        });
        partsByExamId.set(row.examId, list);
      }

      availableExams = openPlacementExams.map((exam) => {
        const partsSummary = partsByExamId.get(exam.id) ?? [];
        const totalQuestions = partsSummary.reduce((sum, item) => sum + item.questionCount, 0);
        const usedAttempts = usedCountMap.get(exam.id) ?? 0;
        const remainingAttempts =
          exam.maxAttempts == null || exam.maxAttempts <= 0
            ? null
            : Math.max(0, exam.maxAttempts - usedAttempts);

        return {
          id: exam.id,
          slug: exam.slug,
          title: exam.title,
          description: exam.description ?? null,
          durationMinutes: exam.durationMinutes,
          totalQuestions,
          maxAttempts: exam.maxAttempts ?? null,
          remainingAttempts,
          partsSummary,
        };
      });
    }

    return {
      hasCompletedPlacement: latestPlacementResult !== null,
      latestPlacementResult,
      inProgressAttempt,
      availableExams,
    };
  }

  async startPlacementTest(
    userId: string,
    dto: StartPlacementTestDto,
    ipAddress?: string,
  ): Promise<ExamAttemptSummaryResponseDto> {
    if (dto.examId) {
      const exam = await this.examRepo.findOne({
        where: { id: dto.examId, isDeleted: false },
      });

      if (!exam) {
        throw new NotFoundException({
          errorCode: 'ERR_EXAM_NOT_AVAILABLE',
          message: 'Đề thi không tồn tại hoặc chưa được xuất bản',
        });
      }

      if (exam.type !== ExamType.PLACEMENT_TEST) {
        throw new BadRequestException({
          errorCode: 'ERR_NOT_A_PLACEMENT_TEST',
          message: 'Đề thi được chọn không phải là bài kiểm tra đầu vào (placement_test)',
        });
      }

      return this.examAttemptsService.startAttempt(
        userId,
        { examId: exam.id, mode: PartPracticeMode.FULL_EXAM },
        ipAddress,
      );
    }

    const now = new Date();

    // Auto-Select Step 1: Resume active non-expired placement_test attempt if present
    const activeAttempt = await this.examAttemptRepo.findOne({
      where: { userId, status: ExamAttemptStatus.IN_PROGRESS },
      relations: { exam: true },
    });

    if (
      activeAttempt &&
      activeAttempt.exam?.type === ExamType.PLACEMENT_TEST &&
      now.getTime() <= activeAttempt.expiresAt.getTime() + GRACE_PERIOD_SECONDS * 1000
    ) {
      return this.examAttemptsService.startAttempt(
        userId,
        { examId: activeAttempt.examId, mode: PartPracticeMode.FULL_EXAM },
        ipAddress,
      );
    }

    // Auto-Select Step 2: Query open published placement tests
    const openPlacementExams = await this.findOpenPlacementExams(now);
    if (openPlacementExams.length === 0) {
      throw new NotFoundException({
        errorCode: 'ERR_NO_PLACEMENT_TEST_AVAILABLE',
        message: 'Hiện chưa có bài kiểm tra đầu vào nào khả dụng',
      });
    }

    // Auto-Select Step 3: Filter exams with remaining attempts (counting abandoned)
    const examIds = openPlacementExams.map((exam) => exam.id);
    const usedCountMap = await this.fetchUsedAttemptsCountMap(userId, examIds);

    const eligibleExams = openPlacementExams.filter((exam) => {
      if (exam.maxAttempts == null || exam.maxAttempts <= 0) {
        return true;
      }
      const used = usedCountMap.get(exam.id) ?? 0;
      return used < exam.maxAttempts;
    });

    if (eligibleExams.length === 0) {
      throw new ForbiddenException({
        errorCode: 'ERR_MAX_ATTEMPTS_EXCEEDED',
        message: 'Bạn đã hết lượt làm bài trên tất cả các đề kiểm tra đầu vào hiện có',
      });
    }

    // Auto-Select Step 4: Sort deterministically (unattempted first -> publishedAt DESC -> createdAt DESC -> id ASC)
    eligibleExams.sort((a, b) => {
      const usedA = usedCountMap.get(a.id) ?? 0;
      const usedB = usedCountMap.get(b.id) ?? 0;
      const unattemptedOrder = (usedA === 0 ? 0 : 1) - (usedB === 0 ? 0 : 1);
      if (unattemptedOrder !== 0) {
        return unattemptedOrder;
      }

      const pubA = a.publishedAt ? a.publishedAt.getTime() : -1;
      const pubB = b.publishedAt ? b.publishedAt.getTime() : -1;
      if (pubA !== pubB) {
        return pubB - pubA;
      }

      const createdA = a.createdAt ? a.createdAt.getTime() : 0;
      const createdB = b.createdAt ? b.createdAt.getTime() : 0;
      if (createdA !== createdB) {
        return createdB - createdA;
      }

      return a.id.localeCompare(b.id);
    });

    const selectedExam = eligibleExams[0];
    return this.examAttemptsService.startAttempt(
      userId,
      { examId: selectedExam.id, mode: PartPracticeMode.FULL_EXAM },
      ipAddress,
    );
  }

  private async findOpenPlacementExams(now: Date): Promise<Exam[]> {
    return this.examRepo
      .createQueryBuilder('exam')
      .where('exam.type = :examType', { examType: ExamType.PLACEMENT_TEST })
      .andWhere('exam.status = :status', { status: ExamStatus.PUBLISHED })
      .andWhere('exam.isDeleted = false')
      .andWhere('(exam.openAt IS NULL OR exam.openAt <= :now)', { now })
      .andWhere('(exam.closeAt IS NULL OR exam.closeAt > :now)', { now })
      .orderBy('exam.publishedAt', 'DESC', 'NULLS LAST')
      .addOrderBy('exam.createdAt', 'DESC')
      .getMany();
  }

  private async fetchPartsSummaryBatch(examIds: string[]): Promise<PartSummaryRow[]> {
    return this.examSectionRepo
      .createQueryBuilder('section')
      .innerJoin('section.part', 'part')
      .leftJoin(ExamQuestion, 'eq', 'eq.exam_section_id = section.id')
      .select('section.exam_id', 'examId')
      .addSelect('part.part_number', 'partNumber')
      .addSelect('part.name', 'partName')
      .addSelect('COUNT(eq.id)', 'questionCount')
      .where('section.exam_id IN (:...examIds)', { examIds })
      .groupBy('section.exam_id')
      .addGroupBy('part.part_number')
      .addGroupBy('part.name')
      .orderBy('part.part_number', 'ASC')
      .getRawMany<PartSummaryRow>();
  }

  private async fetchUsedAttemptsCountMap(
    userId: string,
    examIds: string[],
  ): Promise<Map<string, number>> {
    const rows = await this.examAttemptRepo
      .createQueryBuilder('attempt')
      .select('attempt.exam_id', 'examId')
      .addSelect('COUNT(attempt.id)', 'usedCount')
      .where('attempt.user_id = :userId', { userId })
      .andWhere('attempt.exam_id IN (:...examIds)', { examIds })
      .andWhere('attempt.mode = :mode', { mode: PartPracticeMode.FULL_EXAM })
      .andWhere('attempt.status IN (:...countedStatuses)', {
        countedStatuses: [
          ExamAttemptStatus.SUBMITTED,
          ExamAttemptStatus.TIMED_OUT,
          ExamAttemptStatus.ABANDONED,
        ],
      })
      .groupBy('attempt.exam_id')
      .getRawMany<UsedAttemptCountRow>();

    const map = new Map<string, number>();
    for (const row of rows) {
      map.set(row.examId, Number(row.usedCount ?? 0));
    }
    return map;
  }
}
