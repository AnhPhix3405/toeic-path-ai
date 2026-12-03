import { DataSource, Repository } from 'typeorm';
import { QuestionGroupsService } from './question-groups.service';
import { QuestionGroup } from './entities/question-group.entity';
import { QuestionStatus } from '../questions/enums/question-status.enum';
import { QuestionType } from '../questions/enums/question-type.enum';

describe('QuestionGroupsService', () => {
  let service: QuestionGroupsService;
  let mockQb: any;
  let repo: jest.Mocked<Repository<QuestionGroup>>;
  let dataSource: jest.Mocked<DataSource>;

  beforeEach(() => {
    mockQb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    };

    repo = {
      createQueryBuilder: jest.fn().mockReturnValue(mockQb),
    } as unknown as jest.Mocked<Repository<QuestionGroup>>;

    dataSource = {} as unknown as jest.Mocked<DataSource>;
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
});
