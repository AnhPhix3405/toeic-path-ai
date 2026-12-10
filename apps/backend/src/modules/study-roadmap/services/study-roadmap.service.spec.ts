import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AdaptivePracticeMode } from '../../adaptive-practice/enums/adaptive-practice-mode.enum';
import { StudentCompetencyProfile } from '../../competency/entities/student-competency-profile.entity';
import { StudentPartCompetency } from '../../competency/entities/student-part-competency.entity';
import { StudentSkillCompetency } from '../../competency/entities/student-skill-competency.entity';
import { LearningGoal } from '../../learning-goals/entities/learning-goal.entity';
import { LearningFocusMode } from '../../learning-goals/enums/learning-focus-mode.enum';
import { RoadmapItem } from '../entities/roadmap-item.entity';
import { StudyRoadmap } from '../entities/study-roadmap.entity';
import { RoadmapItemStatus } from '../enums/roadmap-item-status.enum';
import { RoadmapItemType } from '../enums/roadmap-item-type.enum';
import { RoadmapStatus } from '../enums/roadmap-status.enum';
import { StudyRoadmapService } from './study-roadmap.service';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const ROADMAP_ID = '22222222-2222-4222-8222-222222222222';
const ITEM_1_ID = '33333333-3333-4333-8333-333333333331';
const ITEM_2_ID = '33333333-3333-4333-8333-333333333332';

describe('StudyRoadmapService (UC34 & UC35)', () => {
  let mockManager: {
    query: jest.Mock;
    findOne: jest.Mock;
    find: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };
  let mockDataSource: { transaction: jest.Mock };
  let mockRoadmapRepo: { findOne: jest.Mock };
  let mockItemRepo: { find: jest.Mock };
  let mockGoalRepo: { findOne: jest.Mock };
  let mockProfileRepo: { findOne: jest.Mock };
  let mockPartCompRepo: { find: jest.Mock };
  let mockSkillCompRepo: { find: jest.Mock };
  let service: StudyRoadmapService;

  beforeEach(() => {
    mockManager = {
      query: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn((_entity: unknown, plain: Record<string, unknown>) => ({ ...plain })),
      save: jest.fn((_entity: unknown, data: unknown) => {
        if (Array.isArray(data)) {
          return Promise.resolve(
            data.map((d, idx) => ({
              id: `item-${idx + 1}`,
              version: 1,
              ...(d as Record<string, unknown>),
            })),
          );
        }
        return Promise.resolve({
          id: ROADMAP_ID,
          version: 1,
          ...(data as Record<string, unknown>),
        });
      }),
    };
    mockDataSource = {
      transaction: jest.fn((cb: (m: EntityManager) => Promise<unknown>) =>
        cb(mockManager as unknown as EntityManager),
      ),
    };
    mockRoadmapRepo = { findOne: jest.fn() };
    mockItemRepo = { find: jest.fn().mockResolvedValue([]) };
    mockGoalRepo = { findOne: jest.fn().mockResolvedValue(null) };
    mockProfileRepo = { findOne: jest.fn().mockResolvedValue(null) };
    mockPartCompRepo = { find: jest.fn().mockResolvedValue([]) };
    mockSkillCompRepo = { find: jest.fn().mockResolvedValue([]) };

    service = new StudyRoadmapService(
      mockDataSource as unknown as DataSource,
      mockRoadmapRepo as unknown as Repository<StudyRoadmap>,
      mockItemRepo as unknown as Repository<RoadmapItem>,
      mockGoalRepo as unknown as Repository<LearningGoal>,
      mockProfileRepo as unknown as Repository<StudentCompetencyProfile>,
      mockPartCompRepo as unknown as Repository<StudentPartCompetency>,
      mockSkillCompRepo as unknown as Repository<StudentSkillCompetency>,
    );
  });

  it('getMyRoadmap returns clean empty schema when no active roadmap exists and detects isOutdated >= 50 pts', async () => {
    mockRoadmapRepo.findOne.mockResolvedValueOnce(null);
    const empty = await service.getMyRoadmap(USER_ID);
    expect(empty).toEqual({
      hasRoadmap: false,
      canGenerate: false,
      isOutdated: false,
      recommendedAction: 'SET_GOAL_OR_GENERATE',
      roadmap: null,
    });

    mockRoadmapRepo.findOne.mockResolvedValueOnce({
      id: ROADMAP_ID,
      userId: USER_ID,
      title: 'Roadmap 700',
      status: RoadmapStatus.ACTIVE,
      startDate: '2026-04-01',
      endDate: '2026-04-28',
      totalWeeks: 4,
      targetScoreSnapshot: 700,
      startingScoreSnapshot: 500,
      dailyStudyMinutesSnapshot: 45,
      weeklyStudyDaysSnapshot: 5,
      completionPercentage: 50,
      completedItemsCount: 1,
      totalItemsCount: 2,
      version: 1,
      generatedAt: new Date(),
    });
    mockGoalRepo.findOne.mockResolvedValueOnce({ targetScore: 760 });
    mockItemRepo.find.mockResolvedValueOnce([
      {
        id: ITEM_1_ID,
        weekNumber: 1,
        orderIndex: 1,
        title: 'Part 5',
        description: null,
        itemType: RoadmapItemType.ADAPTIVE_PRACTICE,
        targetPartNumbers: [5],
        targetSkillIds: [],
        estimatedMinutes: 45,
        status: RoadmapItemStatus.COMPLETED,
        linkedSessionId: null,
        completedAt: new Date(),
        version: 2,
      } as RoadmapItem,
    ]);

    const active = await service.getMyRoadmap(USER_ID);
    expect(active.hasRoadmap).toBe(true);
    expect(active.isOutdated).toBe(true);
    expect(active.roadmap?.currentWeekNumber).toBeGreaterThanOrEqual(1);
    expect(active.roadmap?.weeks).toHaveLength(1);
  });

  it('generateRoadmap acquires pg_advisory_xact_lock, archives previous active roadmap, and maps PG 23505 to 409', async () => {
    mockGoalRepo.findOne.mockResolvedValue({
      targetScore: 750,
      dailyStudyMinutes: 60,
      weeklyStudyDays: 3,
      focusMode: LearningFocusMode.READING,
      targetExamDate: null,
    });

    const res = await service.generateRoadmap(USER_ID, { durationWeeks: 2 });

    expect(mockManager.query).toHaveBeenNthCalledWith(
      1,
      'SELECT pg_advisory_xact_lock(hashtext($1))',
      [USER_ID],
    );
    expect(mockManager.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining(`SET "status" = $1`),
      [RoadmapStatus.ARCHIVED, USER_ID, RoadmapStatus.ACTIVE],
    );
    expect(res.hasRoadmap).toBe(true);
    expect(res.roadmap?.totalWeeks).toBe(2);
    expect(res.roadmap?.totalItemsCount).toBe(6);

    mockDataSource.transaction.mockRejectedValueOnce({
      driverError: { code: '23505', constraint: 'uq_user_single_active_roadmap' },
    });
    await expect(service.generateRoadmap(USER_ID, {})).rejects.toThrow(ConflictException);
  });

  it('updateItemStatus checks optimistic lock without manual version increment and auto-completes roadmap when all items done', async () => {
    const roadmap = {
      id: ROADMAP_ID,
      userId: USER_ID,
      status: RoadmapStatus.ACTIVE,
      startDate: '2026-04-01',
      endDate: '2026-04-14',
      totalWeeks: 2,
      targetScoreSnapshot: 650,
      startingScoreSnapshot: null,
      dailyStudyMinutesSnapshot: 45,
      weeklyStudyDaysSnapshot: 2,
      completionPercentage: 0,
      completedItemsCount: 0,
      totalItemsCount: 2,
      version: 1,
      generatedAt: new Date(),
    } as StudyRoadmap;
    const item1 = {
      id: ITEM_1_ID,
      roadmapId: ROADMAP_ID,
      weekNumber: 1,
      orderIndex: 1,
      title: 'Practice',
      description: null,
      itemType: RoadmapItemType.ADAPTIVE_PRACTICE,
      targetPartNumbers: [5],
      targetSkillIds: [],
      estimatedMinutes: 30,
      status: RoadmapItemStatus.PENDING,
      version: 2,
    } as RoadmapItem;
    const item2 = {
      id: ITEM_2_ID,
      roadmapId: ROADMAP_ID,
      weekNumber: 1,
      orderIndex: 2,
      title: 'Review',
      description: null,
      itemType: RoadmapItemType.REVIEW_SESSION,
      targetPartNumbers: [5],
      targetSkillIds: [],
      estimatedMinutes: 30,
      status: RoadmapItemStatus.SKIPPED,
      version: 1,
    } as RoadmapItem;

    // Version conflict -> 409
    mockManager.findOne.mockResolvedValueOnce(item1).mockResolvedValueOnce(roadmap);
    await expect(
      service.updateItemStatus(USER_ID, ITEM_1_ID, {
        status: RoadmapItemStatus.COMPLETED,
        version: 1,
      }),
    ).rejects.toThrow(ConflictException);

    // Archived roadmap -> 400
    mockManager.findOne
      .mockResolvedValueOnce(item1)
      .mockResolvedValueOnce({ ...roadmap, status: RoadmapStatus.ARCHIVED });
    await expect(
      service.updateItemStatus(USER_ID, ITEM_1_ID, { status: RoadmapItemStatus.COMPLETED }),
    ).rejects.toThrow(BadRequestException);

    // Valid completion -> auto-completes roadmap (1 completed, 1 skipped => 100%)
    mockManager.findOne.mockResolvedValueOnce(item1).mockResolvedValueOnce(roadmap);
    mockManager.find.mockResolvedValueOnce([item1, item2]);

    const updated = await service.updateItemStatus(USER_ID, ITEM_1_ID, {
      status: RoadmapItemStatus.COMPLETED,
      version: 2,
    });

    expect(item1.version).toBe(2); // Not manually mutated; @VersionColumn handles increment in DB
    expect(roadmap.status).toBe(RoadmapStatus.COMPLETED);
    expect(roadmap.completionPercentage).toBe(100);
    expect(updated.roadmap?.status).toBe(RoadmapStatus.COMPLETED);
  });

  it('rebalanceRoadmap throws 404 when no active roadmap and succeeds cleanly when 0 pending items remain', async () => {
    mockManager.findOne.mockResolvedValueOnce(null);
    await expect(service.rebalanceRoadmap(USER_ID)).rejects.toThrow(NotFoundException);

    const roadmap = {
      id: ROADMAP_ID,
      userId: USER_ID,
      status: RoadmapStatus.ACTIVE,
      startDate: '2026-04-01',
      endDate: '2026-04-14',
      totalWeeks: 2,
      targetScoreSnapshot: 650,
      startingScoreSnapshot: 500,
      dailyStudyMinutesSnapshot: 45,
      weeklyStudyDaysSnapshot: 2,
      completionPercentage: 100,
      completedItemsCount: 1,
      totalItemsCount: 1,
      version: 1,
      generatedAt: new Date(),
    } as StudyRoadmap;
    mockManager.findOne.mockResolvedValueOnce(roadmap);
    mockManager.find.mockResolvedValueOnce([
      {
        id: ITEM_1_ID,
        weekNumber: 1,
        orderIndex: 1,
        title: 'Done',
        itemType: RoadmapItemType.ADAPTIVE_PRACTICE,
        targetPartNumbers: [5],
        targetSkillIds: [],
        estimatedMinutes: 30,
        status: RoadmapItemStatus.COMPLETED,
        version: 2,
      } as RoadmapItem,
    ]);

    const res = await service.rebalanceRoadmap(USER_ID);
    expect(res.hasRoadmap).toBe(true);
    const savedItemsCalls = mockManager.save.mock.calls.filter(([e]) => e === RoadmapItem);
    expect(savedItemsCalls).toHaveLength(0);
  });

  it('handlePracticeCompleted skips when < 50% answered and auto-completes item when >= 50% answered', async () => {
    const lowCompletion = await service.handlePracticeCompleted({
      sessionId: 'sess-low',
      userId: USER_ID,
      mode: AdaptivePracticeMode.ROADMAP_ITEM,
      totalQuestions: 10,
      answeredCount: 4, // < ceil(5) = 5
      correctCount: 4,
      wrongCount: 0,
      skippedCount: 6,
      accuracyPercentage: 40,
      durationSpentSeconds: 60,
      roadmapItemId: ITEM_1_ID,
      completedAt: new Date(),
      items: [],
    });
    expect(lowCompletion).toBeUndefined();
    expect(mockDataSource.transaction).not.toHaveBeenCalled();

    const item = {
      id: ITEM_1_ID,
      roadmapId: ROADMAP_ID,
      status: RoadmapItemStatus.IN_PROGRESS,
      linkedSessionId: null,
      completedAt: null,
    } as RoadmapItem;
    const roadmap = {
      id: ROADMAP_ID,
      userId: USER_ID,
      status: RoadmapStatus.ACTIVE,
      totalItemsCount: 1,
      completedItemsCount: 0,
      completionPercentage: 0,
    } as StudyRoadmap;
    mockManager.findOne.mockResolvedValueOnce(item).mockResolvedValueOnce(roadmap);
    mockManager.find.mockResolvedValueOnce([item]);

    const res = await service.handlePracticeCompleted({
      sessionId: 'sess-ok',
      userId: USER_ID,
      mode: AdaptivePracticeMode.ROADMAP_ITEM,
      totalQuestions: 10,
      answeredCount: 5, // === ceil(5) = 5
      correctCount: 4,
      wrongCount: 1,
      skippedCount: 5,
      accuracyPercentage: 40,
      durationSpentSeconds: 120,
      roadmapItemId: ITEM_1_ID,
      completedAt: new Date('2026-04-10T10:00:00.000Z'),
      items: [],
    });

    expect(item.status).toBe(RoadmapItemStatus.COMPLETED);
    expect(item.linkedSessionId).toBe('sess-ok');
    expect(roadmap.status).toBe(RoadmapStatus.COMPLETED);
    expect(res).toEqual({ completedItemId: ITEM_1_ID, roadmapCompleted: true });
  });
});
