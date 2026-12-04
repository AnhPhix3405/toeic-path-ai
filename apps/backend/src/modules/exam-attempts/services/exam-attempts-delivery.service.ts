import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, In, Repository } from 'typeorm';
import { ExamAttempt } from '../entities/exam-attempt.entity';
import { ExamAttemptSnapshot } from '../entities/exam-attempt-snapshot.entity';
import { ExamAttemptAnswer } from '../entities/exam-attempt-answer.entity';
import { MediaResource } from '../../questions/entities/media-resource.entity';
import { MediaResourceType } from '../../questions/enums/media-resource-type.enum';
import { QueryAttemptQuestionsDto } from '../dto/request/query-attempt-questions.dto';
import {
  AttemptQuestionStatusDto,
  ExamAttemptOverviewResponseDto,
} from '../dto/response/exam-attempt-overview-response.dto';
import {
  ExamAttemptQuestionsResponseDto,
  QuestionDeliveryItemDto,
  QuestionGroupDeliveryDto,
} from '../dto/response/exam-attempt-questions-response.dto';
import { PartPracticeMode } from '../enums/part-practice-mode.enum';
import { ExamType } from '../../exams/enums/exam-type.enum';
import { isUuidIdentifier } from '../../../common/utils/identifier.util';

interface SnapshotOption {
  id: string;
  label: string;
  content?: string | null;
}

interface SnapshotQuestionGroup {
  id: string;
  passageText?: string | null;
  context?: string | null;
  audioUrl?: string | null;
  imageUrl?: string | null;
}

interface SnapshotQuestion {
  id: string;
  partNumber: number;
  orderIndex: number;
  originalQuestionNumber?: number;
  questionGroupId?: string | null;
  questionGroup?: SnapshotQuestionGroup | null;
  content?: string | null;
  audioUrl?: string | null;
  imageUrl?: string | null;
  options?: SnapshotOption[];
}

@Injectable()
export class ExamAttemptsDeliveryService {
  constructor(
    @InjectRepository(ExamAttempt)
    private readonly examAttemptRepository: Repository<ExamAttempt>,
    @InjectRepository(ExamAttemptSnapshot)
    private readonly examAttemptSnapshotRepository: Repository<ExamAttemptSnapshot>,
    @InjectRepository(ExamAttemptAnswer)
    private readonly examAttemptAnswerRepository: Repository<ExamAttemptAnswer>,
    @Optional()
    @InjectRepository(MediaResource)
    private readonly mediaResourceRepository?: Repository<MediaResource>,
  ) {}

  async getAttemptOverview(
    userId: string,
    attemptId: string,
    isAdmin: boolean = false,
  ): Promise<ExamAttemptOverviewResponseDto> {
    const now = new Date();

    // 1. Tối ưu hóa hiệu năng & Chống Memory Leak (PMR 018):
    // Chỉ query các trường cần thiết từ exam_attempts, không eager load snapshot
    const attempt = await this.examAttemptRepository.findOne({
      where: isUuidIdentifier(attemptId) ? { id: attemptId } : { attemptCode: attemptId.trim() },
      relations: { exam: true },
    });

    if (!attempt) {
      throw new NotFoundException({
        errorCode: 'ERR_ATTEMPT_NOT_FOUND',
        message: 'Không tìm thấy lượt làm bài thi',
      });
    }

    if (attempt.userId !== userId && !isAdmin) {
      throw new ForbiddenException({
        errorCode: 'ERR_FORBIDDEN_ATTEMPT_ACCESS',
        message: 'Bạn không có quyền truy cập lượt làm bài này',
      });
    }

    // 2. Tính toán thời gian thực & Cờ trạng thái hết giờ (PMR 018)
    const remainingSeconds = Math.max(
      0,
      Math.floor((attempt.expiresAt.getTime() - now.getTime()) / 1000),
    );
    const isExpired = now.getTime() > attempt.expiresAt.getTime() + 30000;

    // 3. Lấy các câu trả lời đã lưu từ exam_attempt_answers (dùng canonical attempt.id)
    const answers = await this.examAttemptAnswerRepository.find({
      where: { attemptId: attempt.id },
    });

    const answerMap = new Map<string, ExamAttemptAnswer>();
    let markedForReviewCount = 0;
    let answeredCount = 0;

    for (const ans of answers) {
      answerMap.set(ans.questionId, ans);
      if (ans.isMarkedForReview) {
        markedForReviewCount++;
      }
      if (ans.selectedOptionId) {
        answeredCount++;
      }
    }

    // 4. PMR 022: Ma trận tiến độ (questionsProgress) đầy đủ 1..N
    // Truy vấn trực tiếp snapshot để lấy danh mục id, partNumber, orderIndex của toàn bộ câu hỏi
    const snapshot = await this.examAttemptSnapshotRepository.findOne({
      where: { attemptId: attempt.id },
      select: { id: true, shuffledQuestions: true },
    });

    const questionsProgress: AttemptQuestionStatusDto[] = [];

    if (snapshot?.shuffledQuestions) {
      const rawList = snapshot.shuffledQuestions as unknown as SnapshotQuestion[];
      for (const q of rawList) {
        const ans = answerMap.get(q.id);
        questionsProgress.push({
          questionId: q.id,
          partNumber: q.partNumber,
          orderIndex: q.orderIndex,
          isAnswered: Boolean(ans?.selectedOptionId),
          isMarkedForReview: Boolean(ans?.isMarkedForReview),
        });
      }
    }

    const overview = new ExamAttemptOverviewResponseDto();
    overview.id = attempt.id;
    overview.attemptCode = attempt.attemptCode;
    overview.examId = attempt.examId;
    overview.examTitle = attempt.exam?.title ?? 'Đề thi';
    overview.examType = attempt.exam?.type;
    overview.fullAudioUrl =
      attempt.exam?.type === ExamType.FULL_TEST ? attempt.exam.fullAudioUrl?.trim() || null : null;
    overview.status = attempt.status;
    overview.mode = attempt.mode;
    overview.selectedParts = attempt.selectedParts ?? null;
    overview.startedAt = attempt.startedAt;
    overview.expiresAt = attempt.expiresAt;
    overview.remainingSeconds = remainingSeconds;
    overview.serverTimeNow = now;
    overview.isExpired = isExpired;
    overview.totalQuestions = attempt.totalQuestions;
    overview.answeredCount = answeredCount;
    overview.markedForReviewCount = markedForReviewCount;
    overview.questionsProgress = questionsProgress;

    return overview;
  }

  async getAttemptQuestions(
    userId: string,
    attemptId: string,
    query: QueryAttemptQuestionsDto,
    isAdmin: boolean = false,
  ): Promise<ExamAttemptQuestionsResponseDto> {
    const attempt = await this.examAttemptRepository.findOne({
      where: isUuidIdentifier(attemptId) ? { id: attemptId } : { attemptCode: attemptId.trim() },
    });

    if (!attempt) {
      throw new NotFoundException({
        errorCode: 'ERR_ATTEMPT_NOT_FOUND',
        message: 'Không tìm thấy lượt làm bài thi',
      });
    }

    if (attempt.userId !== userId && !isAdmin) {
      throw new ForbiddenException({
        errorCode: 'ERR_FORBIDDEN_ATTEMPT_ACCESS',
        message: 'Bạn không có quyền truy cập lượt làm bài này',
      });
    }

    const requestedPartNumber = query.partNumber ?? query.part;

    // Kiểm tra biên (PMR 018): nếu mode = part_practice mà partNumber không có trong selectedParts
    if (attempt.mode === PartPracticeMode.PART_PRACTICE && requestedPartNumber != null) {
      const selectedParts = attempt.selectedParts || [];
      if (!selectedParts.includes(requestedPartNumber)) {
        throw new BadRequestException({
          errorCode: 'ERR_PART_NOT_IN_ATTEMPT',
          message: `Part ${requestedPartNumber} không nằm trong danh sách các phần được chọn làm bài của lượt thi này`,
        });
      }
    }

    // PMR 022: Truy vấn snapshot trực tiếp qua Repository (dùng canonical attempt.id)
    const snapshot = await this.examAttemptSnapshotRepository.findOne({
      where: { attemptId: attempt.id },
    });

    if (!snapshot) {
      throw new NotFoundException({
        errorCode: 'ERR_SNAPSHOT_NOT_FOUND',
        message: 'Không tìm thấy bản đóng băng đề thi của lượt này',
      });
    }

    // Lọc theo partNumber nếu có
    const rawQuestions = (
      (snapshot.shuffledQuestions || []) as unknown as SnapshotQuestion[]
    ).filter((q) => requestedPartNumber == null || q.partNumber === requestedPartNumber);

    // Nạp lại các câu trả lời của lượt thi (dùng canonical attempt.id)
    const savedAnswers = await this.examAttemptAnswerRepository.find({
      where: { attemptId: attempt.id },
    });
    const answerMap = new Map<string, ExamAttemptAnswer>();
    for (const ans of savedAnswers) {
      answerMap.set(ans.questionId, ans);
    }

    // Fallback nạp media (ảnh/audio) từ bảng media_resources cho các snapshot cũ chưa đóng băng URL
    const { questionMediaMap, groupMediaMap } = await this.loadFallbackMediaMaps(rawQuestions);

    // PMR 022: Thuật toán deduplicate questionGroups dùng Map
    const groupMap = new Map<string, QuestionGroupDeliveryDto>();
    const questions: QuestionDeliveryItemDto[] = [];

    for (const q of rawQuestions) {
      if (q.questionGroup && q.questionGroup.id) {
        if (!groupMap.has(q.questionGroup.id)) {
          const fallbackGroupMedia = groupMediaMap.get(q.questionGroup.id);
          groupMap.set(q.questionGroup.id, {
            id: q.questionGroup.id,
            passageText: q.questionGroup.passageText ?? q.questionGroup.context ?? null,
            audioUrl: q.questionGroup.audioUrl ?? fallbackGroupMedia?.audioUrl ?? null,
            imageUrl: q.questionGroup.imageUrl ?? fallbackGroupMedia?.imageUrl ?? null,
          });
        }
      }

      const ans = answerMap.get(q.id);
      const fallbackQuestionMedia = questionMediaMap.get(q.id);

      questions.push({
        id: q.id,
        partNumber: q.partNumber,
        orderIndex: q.orderIndex,
        originalQuestionNumber: q.originalQuestionNumber,
        questionGroupId: q.questionGroupId ?? null,
        content: q.content ?? null,
        audioUrl: q.audioUrl ?? fallbackQuestionMedia?.audioUrl ?? null,
        imageUrl: q.imageUrl ?? fallbackQuestionMedia?.imageUrl ?? null,
        options: (q.options || []).map((opt) => ({
          id: opt.id,
          label: opt.label,
          content: opt.content ?? null,
        })),
        selectedOptionId: ans?.selectedOptionId ?? null,
        isMarkedForReview: ans?.isMarkedForReview ?? false,
      });
    }

    const response = new ExamAttemptQuestionsResponseDto();
    response.attemptId = attempt.id;
    response.partNumber = requestedPartNumber ?? null;
    response.totalQuestionsInPart = questions.length;
    response.questionGroups = Array.from(groupMap.values());
    response.questions = questions;

    return response;
  }

  private async loadFallbackMediaMaps(rawQuestions: SnapshotQuestion[]): Promise<{
    questionMediaMap: Map<string, { imageUrl?: string; audioUrl?: string }>;
    groupMediaMap: Map<string, { imageUrl?: string; audioUrl?: string }>;
  }> {
    const questionMediaMap = new Map<string, { imageUrl?: string; audioUrl?: string }>();
    const groupMediaMap = new Map<string, { imageUrl?: string; audioUrl?: string }>();

    if (!this.mediaResourceRepository || rawQuestions.length === 0) {
      return { questionMediaMap, groupMediaMap };
    }

    const questionIds = Array.from(
      new Set(rawQuestions.filter((q) => !q.imageUrl || !q.audioUrl).map((q) => q.id)),
    );
    const groupIds = Array.from(
      new Set(
        rawQuestions
          .filter(
            (q) => q.questionGroup?.id && (!q.questionGroup.imageUrl || !q.questionGroup.audioUrl),
          )
          .map((q) => q.questionGroup!.id),
      ),
    );

    const whereConditions: FindOptionsWhere<MediaResource>[] = [];
    if (questionIds.length > 0) {
      whereConditions.push({ questionId: In(questionIds), isDeleted: false });
    }
    if (groupIds.length > 0) {
      whereConditions.push({ questionGroupId: In(groupIds), isDeleted: false });
    }

    if (whereConditions.length === 0) {
      return { questionMediaMap, groupMediaMap };
    }

    const mediaRows = await this.mediaResourceRepository.find({
      where: whereConditions,
    });

    for (const m of mediaRows) {
      const url = m.fileUrl?.trim();
      if (!url || m.isDeleted) continue;

      if (m.questionId) {
        const current = questionMediaMap.get(m.questionId) ?? {};
        if (m.resourceType === MediaResourceType.IMAGE && !current.imageUrl) {
          current.imageUrl = url;
        } else if (m.resourceType === MediaResourceType.AUDIO && !current.audioUrl) {
          current.audioUrl = url;
        }
        questionMediaMap.set(m.questionId, current);
      }

      if (m.questionGroupId) {
        const current = groupMediaMap.get(m.questionGroupId) ?? {};
        if (m.resourceType === MediaResourceType.IMAGE && !current.imageUrl) {
          current.imageUrl = url;
        } else if (m.resourceType === MediaResourceType.AUDIO && !current.audioUrl) {
          current.audioUrl = url;
        }
        groupMediaMap.set(m.questionGroupId, current);
      }
    }

    return { questionMediaMap, groupMediaMap };
  }
}
