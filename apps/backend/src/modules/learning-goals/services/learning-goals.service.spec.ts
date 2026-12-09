import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { Repository } from 'typeorm';
import {
  CompetencyProfileService,
  ProfileSummaryForGoals,
} from '../../competency/services/competency-profile.service';
import { LearningGoal } from '../entities/learning-goal.entity';
import { LearningFocusMode } from '../enums/learning-focus-mode.enum';
import { LearningGoalsService } from './learning-goals.service';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const GOAL_ID = '22222222-2222-4222-8222-222222222222';

describe('LearningGoalsService (UC07)', () => {
  let service: LearningGoalsService;
  let mockLearningGoalRepo: {
    findOne: jest.Mock;
    query: jest.Mock;
  };
  let mockCompetencyProfileService: {
    getProfileSummaryForGoals: jest.Mock<Promise<ProfileSummaryForGoals>, [string]>;
  };

  beforeEach(() => {
    mockLearningGoalRepo = {
      findOne: jest.fn(),
      query: jest.fn(),
    };
    mockCompetencyProfileService = {
      getProfileSummaryForGoals: jest.fn().mockResolvedValue({
        isInitialized: false,
        estimatedTotalScore: null,
      }),
    };

    service = new LearningGoalsService(
      mockLearningGoalRepo as unknown as Repository<LearningGoal>,
      mockCompetencyProfileService as unknown as CompetencyProfileService,
    );
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('getMyGoal returns flat uninitialized response when hasGoal=false for both uninitialized and initialized competency profiles', async () => {
    mockLearningGoalRepo.findOne.mockResolvedValueOnce(null);
    mockCompetencyProfileService.getProfileSummaryForGoals.mockResolvedValueOnce({
      isInitialized: false,
      estimatedTotalScore: null,
    });

    const resUninit = await service.getMyGoal(USER_ID);
    expect(resUninit).toEqual({
      hasGoal: false,
      goal: null,
      competencySummary: {
        isInitialized: false,
        estimatedTotalScore: null,
      },
      derived: {
        effectiveCurrentScore: null,
        scoreGap: null,
        daysRemaining: null,
        isTargetAchieved: false,
        shouldTakePlacementTest: true,
      },
    });

    mockLearningGoalRepo.findOne.mockResolvedValueOnce(null);
    mockCompetencyProfileService.getProfileSummaryForGoals.mockResolvedValueOnce({
      isInitialized: true,
      estimatedTotalScore: 620,
    });

    const resInit = await service.getMyGoal(USER_ID);
    expect(resInit).toEqual({
      hasGoal: false,
      goal: null,
      competencySummary: {
        isInitialized: true,
        estimatedTotalScore: 620,
      },
      derived: {
        effectiveCurrentScore: 620,
        scoreGap: null,
        daysRemaining: null,
        isTargetAchieved: false,
        shouldTakePlacementTest: false,
      },
    });
  });

  it('getMyGoal prioritizes estimatedTotalScore over goal.currentScore, handles A1/A2, and floors past targetExamDate daysRemaining at 0', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-09T10:00:00.000Z'));
    const updatedAt = new Date('2026-12-08T08:00:00.000Z');

    // Case 1: estimatedTotalScore overrides self-reported currentScore
    mockLearningGoalRepo.findOne.mockResolvedValueOnce({
      id: GOAL_ID,
      userId: USER_ID,
      currentScore: 500,
      targetScore: 750,
      targetExamDate: '2026-12-29',
      dailyStudyMinutes: 60,
      weeklyStudyDays: 5,
      focusMode: LearningFocusMode.BALANCED,
      version: 2,
      updatedAt,
    });
    mockCompetencyProfileService.getProfileSummaryForGoals.mockResolvedValueOnce({
      isInitialized: true,
      estimatedTotalScore: 650,
    });

    const res1 = await service.getMyGoal(USER_ID);
    expect(res1.hasGoal).toBe(true);
    expect(res1.goal?.currentScore).toBe(500);
    expect(res1.goal?.targetExamDate).toBe('2026-12-29');
    expect(res1.derived).toEqual({
      effectiveCurrentScore: 650,
      scoreGap: 100,
      daysRemaining: 20,
      isTargetAchieved: false,
      shouldTakePlacementTest: false,
    });

    // Case 2 (A1): currentScore = null & competency uninitialized
    mockLearningGoalRepo.findOne.mockResolvedValueOnce({
      id: GOAL_ID,
      userId: USER_ID,
      currentScore: null,
      targetScore: 700,
      targetExamDate: null,
      dailyStudyMinutes: 45,
      weeklyStudyDays: 5,
      focusMode: LearningFocusMode.LISTENING,
      version: 1,
      updatedAt,
    });
    mockCompetencyProfileService.getProfileSummaryForGoals.mockResolvedValueOnce({
      isInitialized: false,
      estimatedTotalScore: null,
    });

    const resA1 = await service.getMyGoal(USER_ID);
    expect(resA1.derived).toEqual({
      effectiveCurrentScore: null,
      scoreGap: null,
      daysRemaining: null,
      isTargetAchieved: false,
      shouldTakePlacementTest: true,
    });

    // Case 3 (A2 + past targetExamDate): estimatedTotalScore >= targetScore -> scoreGap=0, isTargetAchieved=true, daysRemaining=0
    mockLearningGoalRepo.findOne.mockResolvedValueOnce({
      id: GOAL_ID,
      userId: USER_ID,
      currentScore: 550,
      targetScore: 650,
      targetExamDate: '2026-12-01', // past date
      dailyStudyMinutes: 45,
      weeklyStudyDays: 5,
      focusMode: LearningFocusMode.READING,
      version: 3,
      updatedAt,
    });
    mockCompetencyProfileService.getProfileSummaryForGoals.mockResolvedValueOnce({
      isInitialized: true,
      estimatedTotalScore: 710,
    });

    const resA2 = await service.getMyGoal(USER_ID);
    expect(resA2.derived).toEqual({
      effectiveCurrentScore: 710,
      scoreGap: 0,
      daysRemaining: 0,
      isTargetAchieved: true,
      shouldTakePlacementTest: false,
    });
  });

  it('upsertMyGoal runs atomic ON CONFLICT DO UPDATE with Full Replace defaults and unwraps both Row[] and [Row[], number] RETURNING shapes (R1)', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-09T10:00:00.000Z'));
    const updatedAt = new Date('2026-12-09T10:00:00.000Z');

    // Shape 1: plain Row[]
    mockLearningGoalRepo.query.mockResolvedValueOnce([
      {
        id: GOAL_ID,
        currentScore: null,
        targetScore: 700,
        targetExamDate: null,
        dailyStudyMinutes: 45,
        weeklyStudyDays: 5,
        focusMode: LearningFocusMode.BALANCED,
        version: 1,
        updatedAt,
      },
    ]);

    const res1 = await service.upsertMyGoal(USER_ID, { targetScore: 700 });
    expect(mockLearningGoalRepo.query).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT ("user_id")'),
      [USER_ID, null, 700, null, 45, 5, LearningFocusMode.BALANCED],
    );
    expect(res1.hasGoal).toBe(true);
    expect(res1.goal?.version).toBe(1);
    expect(res1.goal?.dailyStudyMinutes).toBe(45);
    expect(res1.goal?.weeklyStudyDays).toBe(5);
    expect(res1.goal?.focusMode).toBe(LearningFocusMode.BALANCED);

    // Shape 2: TypeORM tuple [Row[], 1] with explicit null resets
    mockLearningGoalRepo.query.mockResolvedValueOnce([
      [
        {
          id: GOAL_ID,
          currentScore: null,
          targetScore: 750,
          targetExamDate: null,
          dailyStudyMinutes: 45,
          weeklyStudyDays: 5,
          focusMode: LearningFocusMode.BALANCED,
          version: 2,
          updatedAt,
        },
      ],
      1,
    ]);

    const res2 = await service.upsertMyGoal(USER_ID, {
      targetScore: 750,
      currentScore: null,
      targetExamDate: null,
      dailyStudyMinutes: null,
      weeklyStudyDays: null,
      focusMode: null,
    });
    expect(res2.goal?.version).toBe(2);
    expect(res2.goal?.targetScore).toBe(750);
  });

  it('upsertMyGoal throws InternalServerErrorException when RETURNING returns empty rows (R1)', async () => {
    mockLearningGoalRepo.query.mockResolvedValueOnce([]);

    await expect(service.upsertMyGoal(USER_ID, { targetScore: 700 })).rejects.toThrow(
      InternalServerErrorException,
    );
  });

  it('upsertMyGoal allows updating study minutes when estimatedTotalScore >= targetScore and currentScore is null (A2)', async () => {
    const updatedAt = new Date('2026-12-09T10:00:00.000Z');
    mockLearningGoalRepo.query.mockResolvedValueOnce([
      {
        id: GOAL_ID,
        currentScore: null,
        targetScore: 650,
        targetExamDate: null,
        dailyStudyMinutes: 60,
        weeklyStudyDays: 6,
        focusMode: LearningFocusMode.BALANCED,
        version: 2,
        updatedAt,
      },
    ]);
    mockCompetencyProfileService.getProfileSummaryForGoals.mockResolvedValueOnce({
      isInitialized: true,
      estimatedTotalScore: 700,
    });

    const res = await service.upsertMyGoal(USER_ID, {
      targetScore: 650,
      currentScore: null,
      dailyStudyMinutes: 60,
      weeklyStudyDays: 6,
    });
    expect(res.derived.isTargetAchieved).toBe(true);
    expect(res.derived.scoreGap).toBe(0);
    expect(res.goal?.dailyStudyMinutes).toBe(60);
  });

  it('upsertMyGoal rejects invalid TOEIC scores with 400 ERR_INVALID_TOEIC_SCORE (E1)', async () => {
    const invalidPayloads = [
      { targetScore: 5 },
      { targetScore: 995 },
      { targetScore: 653 },
      { targetScore: 650.5 },
      { targetScore: 700, currentScore: 5 },
      { targetScore: 700, currentScore: 652 },
      { targetScore: 700, currentScore: 995 },
    ];

    for (const payload of invalidPayloads) {
      await expect(service.upsertMyGoal(USER_ID, payload)).rejects.toThrow(BadRequestException);
      await expect(service.upsertMyGoal(USER_ID, payload)).rejects.toMatchObject({
        response: expect.objectContaining({
          errorCode: 'ERR_INVALID_TOEIC_SCORE',
        }),
      });
    }
    expect(mockLearningGoalRepo.query).not.toHaveBeenCalled();
  });

  it('upsertMyGoal rejects targetScore < currentScore with 400 ERR_TARGET_SCORE_BELOW_CURRENT and accepts equal scores (E2)', async () => {
    await expect(
      service.upsertMyGoal(USER_ID, { targetScore: 650, currentScore: 700 }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        errorCode: 'ERR_TARGET_SCORE_BELOW_CURRENT',
      }),
    });

    mockLearningGoalRepo.query.mockResolvedValueOnce([
      {
        id: GOAL_ID,
        currentScore: 700,
        targetScore: 700,
        targetExamDate: null,
        dailyStudyMinutes: 45,
        weeklyStudyDays: 5,
        focusMode: LearningFocusMode.BALANCED,
        version: 1,
        updatedAt: new Date(),
      },
    ]);
    const resEqual = await service.upsertMyGoal(USER_ID, { targetScore: 700, currentScore: 700 });
    expect(resEqual.goal?.targetScore).toBe(700);
    expect(resEqual.derived.scoreGap).toBe(0);
    expect(resEqual.derived.isTargetAchieved).toBe(true);
  });

  it('upsertMyGoal validates targetExamDate strictly in UTC date-only: rejects imaginary dates and out-of-range dates, accepts +7d, +3y, and leap-day clamp (E3)', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-09T23:30:00.000Z'));

    const invalidDates = [
      '',
      '01-01-2027',
      '2026-02-30', // imaginary Feb 30
      '2025-02-29', // non-leap year Feb 29
      '2026-04-31', // imaginary Apr 31
      '2026-12-15', // todayUTC + 6 days (below +7d min)
      '2029-12-10', // todayUTC + 3 years + 1 day (above +3y max)
    ];

    for (const badDate of invalidDates) {
      await expect(
        service.upsertMyGoal(USER_ID, { targetScore: 700, targetExamDate: badDate }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          errorCode: 'ERR_INVALID_TARGET_EXAM_DATE',
        }),
      });
    }

    // Exact lower bound (+7d: 2026-12-16) and upper bound (+3y: 2029-12-09) succeed
    for (const validDate of ['2026-12-16', '2029-12-09']) {
      mockLearningGoalRepo.query.mockResolvedValueOnce([
        {
          id: GOAL_ID,
          currentScore: null,
          targetScore: 700,
          targetExamDate: validDate,
          dailyStudyMinutes: 45,
          weeklyStudyDays: 5,
          focusMode: LearningFocusMode.BALANCED,
          version: 1,
          updatedAt: new Date(),
        },
      ]);
      const res = await service.upsertMyGoal(USER_ID, {
        targetScore: 700,
        targetExamDate: validDate,
      });
      expect(res.goal?.targetExamDate).toBe(validDate);
    }

    // Leap day 2028-02-29 + 3 years clamps to 2031-02-28 (2031-03-01 rejected)
    jest.useFakeTimers().setSystemTime(new Date('2028-02-29T12:00:00.000Z'));
    await expect(
      service.upsertMyGoal(USER_ID, { targetScore: 700, targetExamDate: '2031-03-01' }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        errorCode: 'ERR_INVALID_TARGET_EXAM_DATE',
      }),
    });

    mockLearningGoalRepo.query.mockResolvedValueOnce([
      {
        id: GOAL_ID,
        currentScore: null,
        targetScore: 700,
        targetExamDate: '2031-02-28',
        dailyStudyMinutes: 45,
        weeklyStudyDays: 5,
        focusMode: LearningFocusMode.BALANCED,
        version: 1,
        updatedAt: new Date(),
      },
    ]);
    const leapRes = await service.upsertMyGoal(USER_ID, {
      targetScore: 700,
      targetExamDate: '2031-02-28',
    });
    expect(leapRes.goal?.targetExamDate).toBe('2031-02-28');
  });
});
