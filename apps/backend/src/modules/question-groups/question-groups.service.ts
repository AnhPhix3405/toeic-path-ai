import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import type { QuestionResponseDto } from '../questions/dto/response/question-response.dto';
import { Question } from '../questions/entities/question.entity';
import { QuestionStatus } from '../questions/enums/question-status.enum';
import { ExamQuestion } from '../exams/entities/exam-question.entity';
import type { CreateQuestionGroupDto } from './dto/request/create-question-group.dto';
import type { QueryQuestionGroupsDto } from './dto/request/query-question-groups.dto';
import type { QuestionGroupResponseDto } from './dto/response/question-group-response.dto';
import type { UpdateQuestionGroupDto } from './dto/request/update-question-group.dto';
import { QuestionGroup } from './entities/question-group.entity';
import { isUuidIdentifier, normalizeCodeIdentifier } from '../../common/utils/identifier.util';

@Injectable()
export class QuestionGroupsService {
  constructor(
    @InjectRepository(QuestionGroup)
    private readonly questionGroupsRepository: Repository<QuestionGroup>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  async create(dto: CreateQuestionGroupDto, creatorId: string): Promise<QuestionGroupResponseDto> {
    const questionGroup = await this.questionGroupsRepository.save(
      this.questionGroupsRepository.create({
        ...dto,
        context: dto.context ?? '',
        createdBy: creatorId,
      }),
    );
    return this.toResponse(questionGroup, []);
  }

  async findAll(query?: QueryQuestionGroupsDto): Promise<QuestionGroupResponseDto[]> {
    const sortOrder: 'ASC' | 'DESC' = query?.sortOrder === 'ASC' ? 'ASC' : 'DESC';
    const qb = this.questionGroupsRepository
      .createQueryBuilder('questionGroup')
      .leftJoinAndSelect('questionGroup.questions', 'question')
      .leftJoinAndSelect('question.part', 'part');

    if (query?.sortBy === 'groupCode') {
      qb.orderBy('questionGroup.groupCode', sortOrder)
        .addOrderBy('questionGroup.createdAt', sortOrder)
        .addOrderBy('question.groupOrder', 'ASC');
    } else {
      qb.orderBy('questionGroup.createdAt', sortOrder).addOrderBy('question.groupOrder', 'ASC');
    }

    if (query?.search) {
      const sanitized = query.search.replace(/[%_\\]/g, '\\$&');
      qb.andWhere(
        "(COALESCE(questionGroup.groupCode, '') ILIKE :search OR COALESCE(questionGroup.title, '') ILIKE :search OR COALESCE(questionGroup.context, '') ILIKE :search)",
        { search: `%${sanitized}%` },
      );
    }

    if (query?.codes && query.codes.length > 0) {
      const uuidIds = query.codes.filter((item) => isUuidIdentifier(item));
      const textCodes = query.codes
        .filter((item) => !isUuidIdentifier(item))
        .map((item) => item.trim().toUpperCase())
        .filter((item) => item.length > 0);

      if (uuidIds.length > 0 && textCodes.length > 0) {
        qb.andWhere(
          "(questionGroup.id IN (:...uuidIds) OR UPPER(COALESCE(questionGroup.groupCode, '')) IN (:...textCodes) OR UPPER(COALESCE(questionGroup.title, '')) IN (:...textCodes))",
          { uuidIds, textCodes },
        );
      } else if (uuidIds.length > 0) {
        qb.andWhere('questionGroup.id IN (:...uuidIds)', { uuidIds });
      } else if (textCodes.length > 0) {
        qb.andWhere(
          "(UPPER(COALESCE(questionGroup.groupCode, '')) IN (:...textCodes) OR UPPER(COALESCE(questionGroup.title, '')) IN (:...textCodes))",
          { textCodes },
        );
      }
    }

    const questionGroups = await qb.getMany();

    const filtered = questionGroups.filter((grp) => {
      const qs = grp.questions ?? [];
      if (query?.partId || query?.status) {
        if (qs.length === 0) return false;
      }
      if (query?.partId) {
        const allMatchPart = qs.every(
          (q) => q.partId === query.partId || q.part?.id === query.partId,
        );
        if (!allMatchPart) return false;
      }
      if (query?.status) {
        const allMatchStatus = qs.every((q) => q.status === query.status);
        if (!allMatchStatus) return false;
      }
      return true;
    });

    return filtered.map((questionGroup) =>
      this.toResponse(questionGroup, questionGroup.questions ?? []),
    );
  }

  async findOne(id: string): Promise<QuestionGroupResponseDto> {
    const questionGroup = await this.findRequired(id, true);
    return this.toResponse(questionGroup, questionGroup.questions);
  }

  async update(
    id: string,
    dto: UpdateQuestionGroupDto,
    actorId: string,
  ): Promise<QuestionGroupResponseDto> {
    const questionGroup = await this.findRequired(id, true);
    this.assertOwner(questionGroup, actorId);
    await this.assertGroupEditable(questionGroup, 'chỉnh sửa');
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('At least one question group field is required');
    }
    const updated = await this.questionGroupsRepository.save(
      this.questionGroupsRepository.merge(questionGroup, dto),
    );
    return this.toResponse(updated, questionGroup.questions ?? []);
  }

  async remove(id: string, actorId: string): Promise<void> {
    const questionGroup = await this.findRequired(id, true);
    this.assertOwner(questionGroup, actorId);
    await this.assertGroupEditable(questionGroup, 'xóa');
    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        Question,
        { questionGroupId: questionGroup.id },
        { questionGroupId: null, groupOrder: null },
      );
      await manager.delete(QuestionGroup, questionGroup.id);
    });
  }

  async ensureExists(id: string): Promise<void> {
    await this.findRequired(id);
  }

  async ensureEditable(id: string, actionLabel = 'chỉnh sửa'): Promise<void> {
    const questionGroup = await this.findRequired(id, true);
    await this.assertGroupEditable(questionGroup, actionLabel);
  }

  private async assertGroupEditable(
    questionGroup: QuestionGroup,
    actionLabel: string,
  ): Promise<void> {
    const lockedQuestion = (questionGroup.questions ?? []).find(
      (q) => q.status === QuestionStatus.PUBLISHED || q.status === QuestionStatus.PENDING_REVIEW,
    );
    if (lockedQuestion) {
      throw new BadRequestException(
        lockedQuestion.status === QuestionStatus.PUBLISHED
          ? `Không thể ${actionLabel} nhóm câu hỏi có chứa câu hỏi đã xuất bản (published).`
          : `Không thể ${actionLabel} nhóm câu hỏi có chứa câu hỏi đang chờ kiểm duyệt (pending_review).`,
      );
    }

    if (typeof this.dataSource?.getRepository === 'function') {
      const usedInExamsCount = await this.dataSource
        .getRepository(ExamQuestion)
        .count({ where: { questionGroupId: questionGroup.id } });
      if (usedInExamsCount > 0) {
        throw new BadRequestException(
          `Không thể ${actionLabel} nhóm câu hỏi đang được sử dụng trong đề thi.`,
        );
      }
    }
  }

  private async findRequired(identifier: string, withQuestions = false): Promise<QuestionGroup> {
    const queryBuilder = this.questionGroupsRepository.createQueryBuilder('questionGroup');
    if (isUuidIdentifier(identifier)) {
      queryBuilder.where('questionGroup.id = :id', { id: identifier });
    } else {
      queryBuilder.where('questionGroup.groupCode = :groupCode', {
        groupCode: normalizeCodeIdentifier(identifier),
      });
    }
    if (withQuestions) {
      queryBuilder
        .leftJoinAndSelect('questionGroup.questions', 'question')
        .leftJoinAndSelect('question.part', 'part')
        .leftJoinAndSelect('question.topics', 'topic')
        .leftJoinAndSelect('question.skills', 'skill')
        .orderBy('question.groupOrder', 'ASC');
    }
    const questionGroup = await queryBuilder.getOne();
    if (!questionGroup) throw new NotFoundException('Question group not found');
    return questionGroup;
  }

  private assertOwner(questionGroup: QuestionGroup, actorId: string): void {
    if (questionGroup.createdBy !== actorId) {
      throw new ForbiddenException('You can only modify question groups created by yourself');
    }
  }

  private toResponse(
    questionGroup: QuestionGroup,
    questions: Question[],
  ): QuestionGroupResponseDto {
    return {
      id: questionGroup.id,
      groupCode: questionGroup.groupCode,
      title: questionGroup.title,
      context: questionGroup.context,
      createdAt: questionGroup.createdAt,
      updatedAt: questionGroup.updatedAt,
      questions: questions.map((question) => this.toQuestionResponse(question)),
    };
  }

  private toQuestionResponse(question: Question): QuestionResponseDto {
    return {
      id: question.id,
      questionCode: question.questionCode,
      content: question.content,
      questionType: question.questionType,
      status: question.status,
      groupOrder: question.groupOrder,
      explanation: question.explanation,
      options: [],
      part: question.part
        ? {
            id: question.part.id,
            partNumber: question.part.partNumber,
            name: question.part.name,
            description: question.part.description,
          }
        : null,
      difficulty: question.difficulty ?? null,
      topics: (question.topics ?? [])
        .sort((first, second) => first.name.localeCompare(second.name))
        .map(({ id, name, description }) => ({ id, name, description })),
      skills: (question.skills ?? [])
        .sort((first, second) => first.name.localeCompare(second.name))
        .map(({ id, name, description }) => ({ id, name, description })),
      createdAt: question.createdAt,
      updatedAt: question.updatedAt,
    };
  }
}
