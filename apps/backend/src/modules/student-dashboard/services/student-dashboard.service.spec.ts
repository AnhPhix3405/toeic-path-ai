import { DataSource, Repository } from 'typeorm';
import { AdaptivePracticeSession } from '../../adaptive-practice/entities/adaptive-practice-session.entity';
import { AdaptivePracticeMode } from '../../adaptive-practice/enums/adaptive-practice-mode.enum';
import { CompetencyProfileService } from '../../competency/services/competency-profile.service';
import { ExamAttempt } from '../../exam-attempts/entities/exam-attempt.entity';
import { LearningGoalsService } from '../../learning-goals/services/learning-goals.service';
import { ReviewSchedule } from '../../review-schedule/entities/review-schedule.entity';
import { RoadmapItem } from '../../study-roadmap/entities/roadmap-item.entity';
import { StudyRoadmap } from '../../study-roadmap/entities/study-roadmap.entity';
import { DailyStudyActivity } from '../entities/daily-study-activity.entity';
import { StudentDashboardService } from './student-dashboard.service';

const USER_ID = '11111111-1111-4111-8111-111111111111';

function makeQb(result: unknown) {
  return {
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    leftJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue(Array.isArray(result) ? result : []),
    getRawMany: jest.fn().mockResolvedValue(Array.isArray(result) ? result : []),
    getRawOne: jest.fn().mockResolvedValue(result),
    getOne: jest.fn().mockResolvedValue(result),
  };
}

describe('StudentDashboardService (UC09)', () => {
  let mockDataSource: { query: jest.Mock };
  let mockActivityRepo: { createQueryBuilder: jest.Mock };
  let mockReviewRepo: { createQueryBuilder: jest.Mock };
  let mockRoadmapRepo: { findOne: jest.Mock };
  let mockRoadmapItemRepo: { find: jest.Mock };
  let mockExamAttemptRepo: { findOne: jest.Mock; createQueryBuilder: jest.Mock };
  let mockPracticeRepo: { findOne: jest.Mock; createQueryBuilder: jest.Mock };
  let mockGoalsService: { getMyGoal: jest.Mock };
  let mockCompetencyService: { getMyProfile: jest.Mock };
  let service: StudentDashboardService;

  beforeEach(() => {
    mockDataSource = { query: jest.fn().mockResolvedValue([]) };
    mockActivityRepo = { createQueryBuilder: jest.fn().mockReturnValue(makeQb([])) };
    mockReviewRepo = {
      createQueryBuilder: jest
        .fn()
        .mockReturnValue(makeQb({ overdueCount: '0', dueTodayCount: '0' })),
    };
    mockRoadmapRepo = { findOne: jest.fn().mockResolvedValue(null) };
    mockRoadmapItemRepo = { find: jest.fn().mockResolvedValue([]) };
    mockExamAttemptRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      createQueryBuilder: jest.fn().mockReturnValue(makeQb([])),
    };
    mockPracticeRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      createQueryBuilder: jest.fn().mockReturnValue(makeQb([])),
    };
    mockGoalsService = {
      getMyGoal: jest.fn().mockResolvedValue({
        hasGoal: false,
        goal: null,
        competencySummary: { isInitialized: false, estimatedTotalScore: null },
        derived: {
          effectiveCurrentScore: null,
          scoreGap: null,
          daysRemaining: null,
          isTargetAchieved: false,
          shouldTakePlacementTest: true,
        },
      }),
    };
    mockCompetencyService = {
      getMyProfile: jest.fn().mockResolvedValue({
        isInitialized: false,
        estimatedTotalScore: null,
        estimatedListeningScore: null,
        estimatedReadingScore: null,
        overallMastery: 0,
        overallConfidence: 0,
        totalAttemptsProcessed: 0,
        totalQuestionsEvaluated: 0,
        weakParts: [],
        weakSkills: [],
        strongParts: [],
      }),
    };

    service = new StudentDashboardService(
      mockDataSource as unknown as DataSource,
      mockActivityRepo as unknown as Repository<DailyStudyActivity>,
      mockReviewRepo as unknown as Repository<ReviewSchedule>,
      mockRoadmapRepo as unknown as Repository<StudyRoadmap>,
      mockRoadmapItemRepo as unknown as Repository<RoadmapItem>,
      mockExamAttemptRepo as unknown as Repository<ExamAttempt>,
      mockPracticeRepo as unknown as Repository<AdaptivePracticeSession>,
      mockGoalsService as unknown as LearningGoalsService,
      mockCompetencyService as unknown as CompetencyProfileService,
    );
  });

  it('handlePracticeCompleted skips answeredCount === 0 (BR32.2), upserts VN date, and blocks in-process reconciler retry duplicates', async () => {
    await service.handlePracticeCompleted({
      sessionId: 'sess-zero',
      userId: USER_ID,
      mode: AdaptivePracticeMode.DAILY_RECOMMENDED,
      totalQuestions: 5,
      answeredCount: 0,
      correctCount: 0,
      wrongCount: 0,
      skippedCount: 5,
      accuracyPercentage: 0,
      durationSpentSeconds: 30,
      roadmapItemId: null,
      completedAt: new Date('2026-04-10T17:01:00.000Z'),
      items: [],
    });
    expect(mockDataSource.query).not.toHaveBeenCalled();

    const validEvent = {
      sessionId: 'sess-1',
      userId: USER_ID,
      mode: AdaptivePracticeMode.DAILY_RECOMMENDED,
      totalQuestions: 10,
      answeredCount: 8,
      correctCount: 6,
      wrongCount: 2,
      skippedCount: 2,
      accuracyPercentage: 60,
      durationSpentSeconds: 300,
      roadmapItemId: null,
      completedAt: new Date('2026-04-10T17:01:00.000Z'), // 00:01 VN on 2026-04-11
      items: [],
    };
    await service.handlePracticeCompleted(validEvent);
    await service.handlePracticeCompleted(validEvent); // duplicate retry in same process

    expect(mockDataSource.query).toHaveBeenCalledTimes(1);
    expect(mockDataSource.query).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT ("user_id", "activity_date")'),
      [USER_ID, '2026-04-11', 5, 8, 0, 1],
    );
  });

  it('handleExamSubmitted reads scalar ExamAttempt and atomically upserts daily_study_activities', async () => {
    mockExamAttemptRepo.findOne.mockResolvedValueOnce({
      id: 'att-1',
      answeredCount: 150,
      durationSpentSeconds: 3600,
      submittedAt: new Date('2026-04-10T10:00:00.000Z'),
    });

    await service.handleExamSubmitted({
      attemptId: 'att-1',
      userId: USER_ID,
      submittedAt: new Date('2026-04-10T10:00:00.000Z'),
    });

    expect(mockDataSource.query).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT ("user_id", "activity_date")'),
      [USER_ID, '2026-04-10', 60, 150, 1, 0],
    );
  });

  it('getStudentDashboard handles Cold Start cleanly with 7 last7Days elements and no errors', async () => {
    mockExamAttemptRepo.createQueryBuilder
      .mockReturnValueOnce(makeQb(null)) // active exam
      .mockReturnValueOnce(makeQb([])); // recent exams
    mockPracticeRepo.createQueryBuilder.mockReturnValueOnce(makeQb([])); // recent practices

    const res = await service.getStudentDashboard(USER_ID);

    expect(res.goalProgress.hasGoal).toBe(false);
    expect(res.goalProgress.shouldTakePlacementTest).toBe(true);
    expect(res.goalProgress.progressPercentage).toBeNull();
    expect(res.competencySummary.topWeakParts).toEqual([]);
    expect(res.studyStreak.currentStreakDays).toBe(0);
    expect(res.studyStreak.last7Days).toHaveLength(7);
    expect(res.todayPlan.activeRoadmap).toBeNull();
    expect(res.todayPlan.reviewSummary).toEqual({
      overdueCount: 0,
      dueTodayCount: 0,
      totalDueCount: 0,
    });
    expect(res.recentActivities).toEqual([]);
  });

  it('getStudentDashboard merges top 5 recentActivities sorted DESC, computes progressPercentage, and falls back deleted exam title', async () => {
    mockGoalsService.getMyGoal.mockResolvedValueOnce({
      hasGoal: true,
      goal: { targetScore: 800, dailyStudyMinutes: 60 },
      competencySummary: { isInitialized: true, estimatedTotalScore: 600 },
      derived: {
        effectiveCurrentScore: 600,
        scoreGap: 200,
        daysRemaining: 30,
        isTargetAchieved: false,
        shouldTakePlacementTest: false,
      },
    });
    mockExamAttemptRepo.createQueryBuilder
      .mockReturnValueOnce(makeQb(null)) // active exam
      .mockReturnValueOnce(
        makeQb([
          {
            id: 'att-1',
            examTitle: null, // soft-deleted exam fallback
            accuracyPercentage: '75.50',
            totalScore: 650,
            totalQuestions: 200,
            completedAt: new Date('2026-04-10T12:00:00.000Z'),
          },
        ]),
      );
    mockPracticeRepo.createQueryBuilder.mockReturnValueOnce(
      makeQb([
        {
          id: 'prac-1',
          mode: AdaptivePracticeMode.WEAK_SKILLS,
          accuracyPercentage: '80.00',
          totalQuestions: 10,
          completedAt: new Date('2026-04-10T14:00:00.000Z'),
        },
      ]),
    );

    const res = await service.getStudentDashboard(USER_ID);

    expect(res.goalProgress.progressPercentage).toBe(75);
    expect(res.recentActivities).toHaveLength(2);
    expect(res.recentActivities[0].activityType).toBe('adaptive_practice');
    expect(res.recentActivities[1].activityType).toBe('exam_attempt');
    expect(res.recentActivities[1].title).toBe('TOEIC Practice Test');
  });
});
