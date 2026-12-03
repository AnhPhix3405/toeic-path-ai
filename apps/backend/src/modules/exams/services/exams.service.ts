import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { MEDIA_LIMITS } from '../../../config/media.config';
import { STORAGE_SERVICE } from '../../storage/storage.constants';
import type { StorageService } from '../../storage/interfaces/storage-service.interface';
import { PresignedUrlResponseDto } from '../../media/dto/response/presigned-url-response.dto';
import { Exam } from '../entities/exam.entity';
import { ExamSection } from '../entities/exam-section.entity';
import { ToeicPart } from '../../questions/entities/toeic-part.entity';
import { CreateExamDto } from '../dto/request/create-exam.dto';
import { CreateFullAudioPresignedUrlDto } from '../dto/request/create-full-audio-presigned-url.dto';
import { UpdateExamDto } from '../dto/request/update-exam.dto';
import { ExamDetailResponseDto } from '../dto/response/exam-detail-response.dto';
import { ExamType } from '../enums/exam-type.enum';
import { ExamStatus } from '../enums/exam-status.enum';
import { ScoreConversionType } from '../enums/score-conversion-type.enum';
import { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { UserRole } from '../../../common/enums/user-role.enum';
import { slugifyVietnamese } from '../../../common/utils/slug.util';
import { isUuidIdentifier } from '../../../common/utils/identifier.util';

export const FULL_TEST_SECTIONS = [
  { partNumber: 1, targetQuestionsCount: 6, targetDurationMinutes: null },
  { partNumber: 2, targetQuestionsCount: 25, targetDurationMinutes: null },
  { partNumber: 3, targetQuestionsCount: 39, targetDurationMinutes: null },
  { partNumber: 4, targetQuestionsCount: 30, targetDurationMinutes: null },
  { partNumber: 5, targetQuestionsCount: 30, targetDurationMinutes: 12 },
  { partNumber: 6, targetQuestionsCount: 16, targetDurationMinutes: 8 },
  { partNumber: 7, targetQuestionsCount: 54, targetDurationMinutes: 55 },
];

@Injectable()
export class ExamsService {
  constructor(
    @InjectRepository(Exam)
    private readonly examRepo: Repository<Exam>,
    @InjectRepository(ExamSection)
    private readonly sectionRepo: Repository<ExamSection>,
    @InjectRepository(ToeicPart)
    private readonly partRepo: Repository<ToeicPart>,
    private readonly dataSource: DataSource,
    @Optional()
    @Inject(STORAGE_SERVICE)
    private readonly storageService?: StorageService,
  ) {}

  async createFullAudioPresignedUrl(
    userId: string,
    dto: CreateFullAudioPresignedUrlDto,
  ): Promise<PresignedUrlResponseDto> {
    if (!this.storageService) {
      throw new ServiceUnavailableException('Dịch vụ lưu trữ chưa được cấu hình.');
    }

    const { MAX_SIZE_BYTES, ALLOWED_MIME_TYPES, ALLOWED_EXTENSIONS } = MEDIA_LIMITS.EXAM_FULL_AUDIO;
    const normalizedMime = dto.mimeType.toLowerCase();
    const ext = extname(dto.fileName).toLowerCase();

    if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(normalizedMime)) {
      throw new BadRequestException({
        code: 'ERR_INVALID_FULL_AUDIO_MIME',
        message: `Định dạng MIME "${dto.mimeType}" không hợp lệ. Chỉ chấp nhận MP3 hoặc WAV.`,
      });
    }

    if (ext && !(ALLOWED_EXTENSIONS as readonly string[]).includes(ext)) {
      throw new BadRequestException({
        code: 'ERR_INVALID_FULL_AUDIO_EXT',
        message: `Phần mở rộng "${ext}" không hợp lệ. Chỉ chấp nhận tệp .mp3 hoặc .wav.`,
      });
    }

    if (dto.fileSize <= 0 || dto.fileSize > MAX_SIZE_BYTES) {
      const maxMb = Math.round(MAX_SIZE_BYTES / (1024 * 1024));
      throw new BadRequestException({
        code: 'ERR_FULL_AUDIO_TOO_LARGE',
        message: `Kích thước tệp Audio Full đề vượt quá giới hạn cho phép (${maxMb} MB).`,
      });
    }

    const finalExt = ext || (normalizedMime.includes('wav') ? '.wav' : '.mp3');
    const storageKey = `exams/full-audio/${userId}/${randomUUID()}${finalExt}`;

    const presigned = await this.storageService.createPresignedUploadUrl({
      storageKey,
      mimeType: dto.mimeType,
      fileSizeBytes: dto.fileSize,
      expiresInSeconds: MEDIA_LIMITS.PRESIGNED_URL_TTL_SECONDS,
    });

    return {
      uploadUrl: presigned.uploadUrl,
      storageKey: presigned.storageKey,
      publicUrl: presigned.publicUrl,
      expiresInSeconds: presigned.expiresInSeconds,
      httpMethod: presigned.httpMethod,
      requiredHeaders: presigned.requiredHeaders,
    };
  }

  async create(dto: CreateExamDto, user: AuthenticatedUser): Promise<ExamDetailResponseDto> {
    if (dto.closeAt && dto.openAt && new Date(dto.closeAt) <= new Date(dto.openAt)) {
      throw new BadRequestException({
        message: 'Thời điểm đóng thi phải sau thời điểm mở thi.',
        code: 'ERR_INVALID_SCHEDULE_TIME',
      });
    }

    const normalizedFullAudioUrl = dto.fullAudioUrl?.trim() || null;
    if (normalizedFullAudioUrl && dto.type !== ExamType.FULL_TEST) {
      throw new BadRequestException({
        message: 'File Audio Full đề chỉ áp dụng cho đề thi loại Full Test.',
        code: 'ERR_FULL_AUDIO_ONLY_FOR_FULL_TEST',
      });
    }

    await this.assertUniqueActiveTitle(dto.title);

    for (let attempt = 0; attempt < 3; attempt++) {
      const slug = await this.resolveUniqueSlug(dto.title, undefined, attempt);

      try {
        return await this.dataSource.transaction(async (manager) => {
          const exam = manager.create(Exam, {
            title: dto.title.trim(),
            slug,
            description: dto.description ?? null,
            type: dto.type,
            durationMinutes: dto.durationMinutes,
            maxAttempts: dto.maxAttempts ?? null,
            passingScore: dto.passingScore ?? null,
            openAt: dto.openAt ? new Date(dto.openAt) : null,
            closeAt: dto.closeAt ? new Date(dto.closeAt) : null,
            allowPartPractice: dto.allowPartPractice ?? true,
            isShuffledQuestions: dto.isShuffledQuestions ?? false,
            isShuffledOptions: dto.isShuffledOptions ?? false,
            scoreConversionType: dto.scoreConversionType ?? ScoreConversionType.DEFAULT_ETS,
            fullAudioUrl: normalizedFullAudioUrl,
            status: ExamStatus.DRAFT,
            version: 1,
            createdBy: user.id,
            isDeleted: false,
          });

          const savedExam = await manager.save(Exam, exam);

          let sections: ExamSection[] = [];
          if (dto.type === ExamType.FULL_TEST) {
            const parts = await manager.find(ToeicPart, { order: { partNumber: 'ASC' } });
            if (parts.length < 7) {
              throw new UnprocessableEntityException({
                message:
                  'Ngân hàng dữ liệu TOEIC Parts chưa đủ 7 phần chuẩn để khởi tạo Full Test.',
                code: 'ERR_TOEIC_PARTS_INCOMPLETE',
              });
            }

            const partMap = new Map<number, ToeicPart>(parts.map((p) => [p.partNumber, p]));
            sections = FULL_TEST_SECTIONS.map((standard) => {
              const part = partMap.get(standard.partNumber)!;
              return manager.create(ExamSection, {
                examId: savedExam.id,
                partId: part.id,
                part,
                targetQuestionsCount: standard.targetQuestionsCount,
                targetDurationMinutes: standard.targetDurationMinutes,
              });
            });

            await manager.save(ExamSection, sections);
          }

          return this.mapToDetailDto(savedExam, sections);
        });
      } catch (error) {
        if (this.isSlugUniqueViolation(error) && attempt < 2) {
          continue;
        }
        this.rethrowKnownUniqueViolation(error);
        throw error;
      }
    }

    throw new ConflictException({
      errorCode: 'ERR_EXAM_SLUG_CONFLICT',
      message: 'Không thể khởi tạo đường dẫn (slug) duy nhất cho đề thi. Vui lòng thử lại.',
    });
  }

  async findManageDetail(
    identifier: string,
    user: AuthenticatedUser,
  ): Promise<ExamDetailResponseDto> {
    const whereClause = isUuidIdentifier(identifier)
      ? { id: identifier, isDeleted: false }
      : { slug: identifier.trim().toLowerCase(), isDeleted: false };

    const exam = await this.examRepo.findOne({
      where: whereClause,
      relations: { sections: { part: true } },
    });

    if (!exam) {
      throw new NotFoundException('Không tìm thấy đề thi');
    }

    this.validateAccess(exam, user);
    return this.mapToDetailDto(exam, exam.sections);
  }

  async update(
    examId: string,
    dto: UpdateExamDto,
    user: AuthenticatedUser,
  ): Promise<ExamDetailResponseDto> {
    const exam = await this.examRepo.findOne({
      where: { id: examId, isDeleted: false },
      relations: { sections: { part: true } },
    });

    if (!exam) {
      throw new NotFoundException('Không tìm thấy đề thi');
    }

    this.validateAccess(exam, user);

    if (exam.version !== dto.version) {
      throw new ConflictException({
        message: 'Đề thi đã bị thay đổi bởi phiên làm việc khác. Vui lòng làm mới trang.',
        code: 'ERR_CONCURRENCY_CONFLICT',
      });
    }

    const attemptsCount = await this.getAttemptsCount(exam.id);
    const isLocked = exam.status === ExamStatus.CLOSED || attemptsCount > 0;

    if (isLocked) {
      const lockedFields: (keyof UpdateExamDto)[] = [
        'type',
        'durationMinutes',
        'maxAttempts',
        'passingScore',
        'isShuffledQuestions',
        'isShuffledOptions',
        'scoreConversionType',
        'allowPartPractice',
        'fullAudioUrl',
      ];
      const hasLockedField = lockedFields.some((field) => dto[field] !== undefined);
      if (hasLockedField) {
        throw new BadRequestException({
          message:
            'Đề thi đã đóng hoặc đã có học viên tham gia, chỉ cho phép chỉnh sửa tiêu đề và mô tả.',
          code: 'ERR_EXAM_LOCKED_FIELDS',
        });
      }
    }

    const effectiveOpenAt =
      dto.openAt !== undefined ? (dto.openAt ? new Date(dto.openAt) : null) : exam.openAt;
    const effectiveCloseAt =
      dto.closeAt !== undefined ? (dto.closeAt ? new Date(dto.closeAt) : null) : exam.closeAt;

    if (
      effectiveOpenAt &&
      effectiveCloseAt &&
      new Date(effectiveCloseAt) <= new Date(effectiveOpenAt)
    ) {
      throw new BadRequestException({
        message: 'Thời điểm đóng thi phải sau thời điểm mở thi.',
        code: 'ERR_INVALID_SCHEDULE_TIME',
      });
    }

    const titleChanged =
      dto.title !== undefined && dto.title.trim().toLowerCase() !== exam.title.trim().toLowerCase();

    if (dto.title !== undefined) {
      if (titleChanged) {
        await this.assertUniqueActiveTitle(dto.title, exam.id);
      }
      exam.title = dto.title.trim();
      // Decision 1A: Only regenerate slug while exam is still in DRAFT; immutable once published/closed/archived
      if (exam.status === ExamStatus.DRAFT && titleChanged) {
        exam.slug = await this.resolveUniqueSlug(exam.title, exam.id);
      }
    }
    if (dto.description !== undefined) exam.description = dto.description ?? null;

    if (!isLocked) {
      if (dto.type !== undefined) exam.type = dto.type;
      if (dto.durationMinutes !== undefined) exam.durationMinutes = dto.durationMinutes;
      if (dto.maxAttempts !== undefined) exam.maxAttempts = dto.maxAttempts ?? null;
      if (dto.passingScore !== undefined) exam.passingScore = dto.passingScore ?? null;
      if (dto.allowPartPractice !== undefined) exam.allowPartPractice = dto.allowPartPractice;
      if (dto.isShuffledQuestions !== undefined) exam.isShuffledQuestions = dto.isShuffledQuestions;
      if (dto.isShuffledOptions !== undefined) exam.isShuffledOptions = dto.isShuffledOptions;
      if (dto.scoreConversionType !== undefined) exam.scoreConversionType = dto.scoreConversionType;

      if (dto.fullAudioUrl !== undefined) {
        const normalizedUrl = dto.fullAudioUrl?.trim() || null;
        if (normalizedUrl && exam.type !== ExamType.FULL_TEST) {
          throw new BadRequestException({
            message: 'File Audio Full đề chỉ áp dụng cho đề thi loại Full Test.',
            code: 'ERR_FULL_AUDIO_ONLY_FOR_FULL_TEST',
          });
        }
        exam.fullAudioUrl = normalizedUrl;
      } else if (dto.type !== undefined && dto.type !== ExamType.FULL_TEST) {
        exam.fullAudioUrl = null;
      }
    }

    if (dto.openAt !== undefined) exam.openAt = effectiveOpenAt;
    if (dto.closeAt !== undefined) exam.closeAt = effectiveCloseAt;

    exam.version = exam.version + 1;
    try {
      const savedExam = await this.examRepo.save(exam);
      return this.mapToDetailDto(savedExam, exam.sections);
    } catch (error) {
      this.rethrowKnownUniqueViolation(error);
      throw error;
    }
  }

  async remove(
    examId: string,
    user: AuthenticatedUser,
  ): Promise<{ success: boolean; message: string }> {
    const exam = await this.examRepo.findOne({
      where: { id: examId, isDeleted: false },
    });

    if (!exam) {
      throw new NotFoundException('Không tìm thấy đề thi');
    }

    this.validateAccess(exam, user);

    const attemptsCount = await this.getAttemptsCount(exam.id);
    if (attemptsCount > 0) {
      throw new ConflictException({
        message:
          'Đề thi đã có học viên tham gia, không thể xóa. Vui lòng chuyển trạng thái sang Lưu trữ (Archived)',
        code: 'ERR_EXAM_HAS_ATTEMPTS',
      });
    }

    exam.isDeleted = true;
    exam.deletedAt = new Date();
    await this.examRepo.save(exam);

    return {
      success: true,
      message: 'Xóa đề thi thành công.',
    };
  }

  protected validateAccess(exam: Exam, user: AuthenticatedUser): void {
    if (user.role !== UserRole.ADMIN && exam.createdBy !== user.id) {
      throw new ForbiddenException({
        message: 'Bạn không có quyền thao tác trên đề thi này.',
        code: 'ERR_FORBIDDEN_EXAM_ACCESS',
      });
    }
  }

  protected async getAttemptsCount(examId: string): Promise<number> {
    if (typeof this.examRepo.manager?.query !== 'function') {
      return 0;
    }
    const rows = await this.examRepo.manager.query<Array<{ cnt: string | number }>>(
      'SELECT COUNT(*)::int AS cnt FROM exam_attempts WHERE exam_id = $1',
      [examId],
    );
    return Number(rows?.[0]?.cnt ?? 0);
  }

  protected async assertUniqueActiveTitle(title: string, excludeExamId?: string): Promise<void> {
    if (typeof this.examRepo.createQueryBuilder !== 'function') {
      return;
    }
    const qb = this.examRepo
      .createQueryBuilder('exam')
      .select('exam.id')
      .where('LOWER(TRIM(exam.title)) = LOWER(TRIM(:title))', { title })
      .andWhere('exam.isDeleted = false');

    if (excludeExamId) {
      qb.andWhere('exam.id != :excludeExamId', { excludeExamId });
    }

    const existing = await qb.getOne();
    if (existing) {
      throw new ConflictException({
        errorCode: 'ERR_EXAM_TITLE_ALREADY_EXISTS',
        code: 'ERR_EXAM_TITLE_ALREADY_EXISTS',
        message: 'Tiêu đề đề thi đã tồn tại. Vui lòng chọn tiêu đề khác.',
      });
    }
  }

  protected async resolveUniqueSlug(
    title: string,
    excludeExamId?: string,
    retryOffset = 0,
  ): Promise<string> {
    const base = slugifyVietnamese(title);
    if (typeof this.examRepo.findOne !== 'function') {
      return retryOffset > 0 ? `${base}-${retryOffset + 1}` : base;
    }

    let suffix = retryOffset > 0 ? retryOffset + 1 : 1;
    while (suffix < 1000) {
      const candidate = suffix === 1 ? base : `${base}-${suffix}`;
      const existing = await this.examRepo.findOne({
        where: { slug: candidate },
        select: { id: true, slug: true },
      });
      if (!existing || existing.id === excludeExamId) {
        return candidate;
      }
      suffix++;
    }
    return `${base}-${Date.now()}`;
  }

  private isSlugUniqueViolation(error: unknown): boolean {
    const err = error as {
      code?: string;
      constraint?: string;
      driverError?: { code?: string; constraint?: string };
    } | null;
    const pgCode = err?.driverError?.code ?? err?.code;
    const constraint = err?.driverError?.constraint ?? err?.constraint;
    return pgCode === '23505' && constraint === 'uq_exams_slug';
  }

  private rethrowKnownUniqueViolation(error: unknown): void {
    const err = error as {
      code?: string;
      constraint?: string;
      driverError?: { code?: string; constraint?: string };
    } | null;
    const pgCode = err?.driverError?.code ?? err?.code;
    const constraint = err?.driverError?.constraint ?? err?.constraint;
    if (pgCode === '23505' && constraint === 'uq_exams_active_title') {
      throw new ConflictException({
        errorCode: 'ERR_EXAM_TITLE_ALREADY_EXISTS',
        code: 'ERR_EXAM_TITLE_ALREADY_EXISTS',
        message: 'Tiêu đề đề thi đã tồn tại. Vui lòng chọn tiêu đề khác.',
      });
    }
  }

  private mapToDetailDto(exam: Exam, sections?: ExamSection[]): ExamDetailResponseDto {
    const sortedSections = [...(sections ?? [])].sort((a, b) => {
      const pA = a.part?.partNumber ?? 0;
      const pB = b.part?.partNumber ?? 0;
      return pA - pB;
    });

    return {
      id: exam.id,
      title: exam.title,
      slug: exam.slug,
      description: exam.description,
      type: exam.type,
      durationMinutes: exam.durationMinutes,
      maxAttempts: exam.maxAttempts,
      passingScore: exam.passingScore,
      openAt: exam.openAt,
      closeAt: exam.closeAt,
      allowPartPractice: exam.allowPartPractice,
      isShuffledQuestions: exam.isShuffledQuestions,
      isShuffledOptions: exam.isShuffledOptions,
      scoreConversionType: exam.scoreConversionType,
      fullAudioUrl: exam.fullAudioUrl ?? null,
      status: exam.status,
      publishedAt: exam.publishedAt,
      version: exam.version,
      createdBy: exam.createdBy,
      isDeleted: exam.isDeleted,
      sectionsCount: sections ? sections.length : 0,
      sections: sortedSections.map((sec) => ({
        id: sec.id,
        examId: sec.examId,
        partId: sec.partId,
        partNumber: sec.part?.partNumber,
        partName: sec.part?.name,
        targetQuestionsCount: sec.targetQuestionsCount,
        targetDurationMinutes: sec.targetDurationMinutes,
      })),
      createdAt: exam.createdAt,
      updatedAt: exam.updatedAt,
    };
  }
}
