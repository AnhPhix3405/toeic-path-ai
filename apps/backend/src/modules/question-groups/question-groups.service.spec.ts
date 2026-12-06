import { BadRequestException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { QuestionGroupsService } from './question-groups.service';
import { QuestionGroup } from './entities/question-group.entity';
import { QuestionStatus } from '../questions/enums/question-status.enum';
import { QuestionType } from '../questions/enums/question-type.enum';

describe('QuestionGroupsService', () => {
  let service: QuestionGroupsService;
  let mockQb: any;
  let mockExamQuestionRepo: { count: jest.Mock };
  let repo: jest.Mocked<Repository<QuestionGroup>>;
  let dataSource: jest.Mocked<DataSource>;

  beforeEach(() => {
    mockQb = {
      where: jest.fn().mockReturnThis(),
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
      getOne: jest.fn().mockResolvedValue(null),
    };

    mockExamQuestionRepo = {
      count: jest.fn().mockResolvedValue(0),
    };

    repo = {
      createQueryBuilder: jest.fn().mockReturnValue(mockQb),
      merge: jest.fn((target, dto) => ({ ...target, ...dto })),
      save: jest.fn(async (entity) => entity),
    } as unknown as jest.Mocked<Repository<QuestionGroup>>;

    dataSource = {
      getRepository: jest.fn().mockReturnValue(mockExamQuestionRepo),
      transaction: jest.fn(),
    } as unknown as jest.Mocked<DataSource>;
    service = new QuestionGroupsService(repo, dataSource);
  });

  it('findAll should return child questions with part and filter by partId & status', async () => {
    const part3Id = '11111111-1111-4111-8111-111111111111';
    const part4Id = '22222222-2222-4222-8222-222222222222';
    const now = new Date();

    mockQb.getMany.mockResolvedValueOnce([
      {
        id: 'grp-1',
        groupCode: 'QG-00001',
        title: 'P3_G01',
        context: 'Questions 32-34',
        createdAt: now,
        updatedAt: now,
        questions: [
          {
            id: 'q-1',
            questionCode: 'Q-00032',
            content: 'Why is the woman calling?',
            questionType: QuestionType.SINGLE_CHOICE,
            status: QuestionStatus.PUBLISHED,
            groupOrder: 1,
            explanation: null,
            partId: part3Id,
            part: { id: part3Id, partNumber: 3, name: 'Conversations', description: null },
            difficulty: null,
            topics: [],
            skills: [],
            createdAt: now,
            updatedAt: now,
          },
        ],
      },
      {
        id: 'grp-2',
        groupCode: 'QG-00002',
        title: 'P4_G01',
        context: 'Questions 71-73',
        createdAt: now,
        updatedAt: now,
        questions: [
          {
            id: 'q-2',
            questionCode: 'Q-00071',
            content: 'Who is the speaker?',
            questionType: QuestionType.SINGLE_CHOICE,
            status: QuestionStatus.PUBLISHED,
            groupOrder: 1,
            explanation: null,
            partId: part4Id,
            part: { id: part4Id, partNumber: 4, name: 'Talks', description: null },
            difficulty: null,
            topics: [],
            skills: [],
            createdAt: now,
            updatedAt: now,
          },
        ],
      },
    ]);

    const result = await service.findAll({
      partId: part3Id,
      status: QuestionStatus.PUBLISHED,
    });

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('grp-1');
    expect(result[0].questions).toHaveLength(1);
    expect(result[0].questions[0].part?.partNumber).toBe(3);
  });

  it('update and remove should reject when group contains published or pending_review child questions', async () => {
    const ownerId = '11111111-1111-4111-8111-111111111111';
    const publishedGroup = {
      id: '22222222-2222-4222-8222-222222222222',
      groupCode: 'QG-00010',
      title: 'Part 7 Passage',
      context: 'Original passage content',
      createdBy: ownerId,
      questions: [{ id: 'q-1', status: QuestionStatus.PUBLISHED }],
    };

    mockQb.getOne.mockResolvedValueOnce(publishedGroup);
    await expect(
      service.update(publishedGroup.id, { context: 'Tampered content' }, ownerId),
    ).rejects.toThrow(BadRequestException);

    mockQb.getOne.mockResolvedValueOnce(publishedGroup);
    await expect(service.remove(publishedGroup.id, ownerId)).rejects.toThrow(BadRequestException);

    const pendingGroup = {
      ...publishedGroup,
      questions: [{ id: 'q-2', status: QuestionStatus.PENDING_REVIEW }],
    };
    mockQb.getOne.mockResolvedValueOnce(pendingGroup);
    await expect(
      service.update(pendingGroup.id, { title: 'Edited while pending' }, ownerId),
    ).rejects.toThrow(BadRequestException);

    expect(repo.save).not.toHaveBeenCalled();
  });

  it('update should reject when group is referenced in any exam', async () => {
    const ownerId = '11111111-1111-4111-8111-111111111111';
    const draftGroupInExam = {
      id: '33333333-3333-4333-8333-333333333333',
      groupCode: 'QG-00011',
      title: 'Passage',
      context: 'Context',
      createdBy: ownerId,
      questions: [{ id: 'q-3', status: QuestionStatus.DRAFT }],
    };
    mockQb.getOne.mockResolvedValueOnce(draftGroupInExam);
    mockExamQuestionRepo.count.mockResolvedValueOnce(1);

    await expect(
      service.update(draftGroupInExam.id, { context: 'Updated' }, ownerId),
    ).rejects.toThrow(BadRequestException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('update should succeed when all child questions are draft or revision_requested and not in exams', async () => {
    const ownerId = '11111111-1111-4111-8111-111111111111';
    const now = new Date();
    const draftGroup = {
      id: '44444444-4444-4444-8444-444444444444',
      groupCode: 'QG-00012',
      title: 'Draft Passage',
      context: 'Old context',
      createdBy: ownerId,
      createdAt: now,
      updatedAt: now,
      questions: [],
    };
    mockQb.getOne.mockResolvedValueOnce(draftGroup);
    mockExamQuestionRepo.count.mockResolvedValueOnce(0);

    const updated = await service.update(draftGroup.id, { context: 'New context' }, ownerId);
    expect(updated.context).toBe('New context');
    expect(repo.save).toHaveBeenCalledTimes(1);
  });
});
