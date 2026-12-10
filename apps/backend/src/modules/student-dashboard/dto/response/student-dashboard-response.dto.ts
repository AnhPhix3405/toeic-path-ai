import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AdaptivePracticeMode } from '../../../adaptive-practice/enums/adaptive-practice-mode.enum';
import {
  PartCompetencyItemDto,
  SkillCompetencyItemDto,
} from '../../../competency/dto/response/competency-profile-response.dto';
import { RoadmapItemStatus } from '../../../study-roadmap/enums/roadmap-item-status.enum';
import { RoadmapItemType } from '../../../study-roadmap/enums/roadmap-item-type.enum';

export class DashboardGoalProgressDto {
  @ApiProperty()
  hasGoal!: boolean;

  @ApiPropertyOptional({ nullable: true })
  targetScore!: number | null;

  @ApiPropertyOptional({ nullable: true })
  effectiveCurrentScore!: number | null;

  @ApiPropertyOptional({ nullable: true })
  scoreGap!: number | null;

  @ApiPropertyOptional({ nullable: true })
  daysRemaining!: number | null;

  @ApiProperty()
  isTargetAchieved!: boolean;

  @ApiProperty()
  shouldTakePlacementTest!: boolean;

  @ApiPropertyOptional({ nullable: true })
  progressPercentage!: number | null;
}

export class DashboardCompetencySummaryDto {
  @ApiProperty()
  isInitialized!: boolean;

  @ApiPropertyOptional({ nullable: true })
  estimatedTotalScore!: number | null;

  @ApiPropertyOptional({ nullable: true })
  estimatedListeningScore!: number | null;

  @ApiPropertyOptional({ nullable: true })
  estimatedReadingScore!: number | null;

  @ApiProperty()
  overallMastery!: number;

  @ApiProperty()
  overallConfidence!: number;

  @ApiProperty()
  totalAttemptsProcessed!: number;

  @ApiProperty()
  totalQuestionsEvaluated!: number;

  @ApiProperty({ type: [PartCompetencyItemDto] })
  topWeakParts!: PartCompetencyItemDto[];

  @ApiProperty({ type: [SkillCompetencyItemDto] })
  topWeakSkills!: SkillCompetencyItemDto[];

  @ApiProperty({ type: [PartCompetencyItemDto] })
  topStrongParts!: PartCompetencyItemDto[];
}

export class DailyActivityChartPointDto {
  @ApiProperty({ example: '2026-04-10' })
  date!: string;

  @ApiProperty()
  studyMinutes!: number;

  @ApiProperty()
  questionsAnswered!: number;

  @ApiProperty()
  isActive!: boolean;
}

export class StudyStreakDto {
  @ApiProperty()
  currentStreakDays!: number;

  @ApiProperty()
  longestStreakDays!: number;

  @ApiProperty()
  studiedToday!: boolean;

  @ApiProperty()
  todayStudyMinutes!: number;

  @ApiProperty()
  dailyTargetMinutes!: number;

  @ApiProperty()
  todayGoalCompleted!: boolean;

  @ApiProperty({ type: [DailyActivityChartPointDto] })
  last7Days!: DailyActivityChartPointDto[];
}

export class DashboardPendingRoadmapItemDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  weekNumber!: number;

  @ApiProperty()
  orderIndex!: number;

  @ApiProperty()
  title!: string;

  @ApiProperty({ enum: RoadmapItemType })
  itemType!: RoadmapItemType;

  @ApiProperty({ enum: RoadmapItemStatus })
  status!: RoadmapItemStatus;

  @ApiProperty()
  estimatedMinutes!: number;
}

export class DashboardActiveRoadmapDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  completionPercentage!: number;

  @ApiProperty()
  currentWeekNumber!: number;

  @ApiProperty({ type: [DashboardPendingRoadmapItemDto] })
  nextPendingItems!: DashboardPendingRoadmapItemDto[];
}

export class DashboardReviewSummaryDto {
  @ApiProperty()
  overdueCount!: number;

  @ApiProperty()
  dueTodayCount!: number;

  @ApiProperty()
  totalDueCount!: number;
}

export class DashboardTodayPlanDto {
  @ApiPropertyOptional({ type: DashboardActiveRoadmapDto, nullable: true })
  activeRoadmap!: DashboardActiveRoadmapDto | null;

  @ApiProperty({ type: DashboardReviewSummaryDto })
  reviewSummary!: DashboardReviewSummaryDto;
}

export class DashboardInProgressExamDto {
  @ApiProperty()
  attemptId!: string;

  @ApiProperty()
  examTitle!: string;

  @ApiProperty()
  remainingSeconds!: number;
}

export class DashboardInProgressPracticeDto {
  @ApiProperty()
  sessionId!: string;

  @ApiProperty({ enum: AdaptivePracticeMode })
  mode!: AdaptivePracticeMode;

  @ApiProperty()
  answeredCount!: number;

  @ApiProperty()
  totalQuestions!: number;
}

export class DashboardActiveSessionsDto {
  @ApiPropertyOptional({ type: DashboardInProgressExamDto, nullable: true })
  inProgressExamAttempt!: DashboardInProgressExamDto | null;

  @ApiPropertyOptional({ type: DashboardInProgressPracticeDto, nullable: true })
  inProgressAdaptivePractice!: DashboardInProgressPracticeDto | null;
}

export class DashboardRecentActivityDto {
  @ApiProperty({ enum: ['exam_attempt', 'adaptive_practice'] })
  activityType!: 'exam_attempt' | 'adaptive_practice';

  @ApiProperty()
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiPropertyOptional({ nullable: true })
  accuracyPercentage!: number | null;

  @ApiPropertyOptional({ nullable: true })
  totalScore!: number | null;

  @ApiProperty()
  questionsCount!: number;

  @ApiProperty()
  completedAt!: Date;
}

export class StudentDashboardResponseDto {
  @ApiProperty({ type: DashboardGoalProgressDto })
  goalProgress!: DashboardGoalProgressDto;

  @ApiProperty({ type: DashboardCompetencySummaryDto })
  competencySummary!: DashboardCompetencySummaryDto;

  @ApiProperty({ type: StudyStreakDto })
  studyStreak!: StudyStreakDto;

  @ApiProperty({ type: DashboardTodayPlanDto })
  todayPlan!: DashboardTodayPlanDto;

  @ApiProperty({ type: DashboardActiveSessionsDto })
  activeSessions!: DashboardActiveSessionsDto;

  @ApiProperty({ type: [DashboardRecentActivityDto] })
  recentActivities!: DashboardRecentActivityDto[];
}
