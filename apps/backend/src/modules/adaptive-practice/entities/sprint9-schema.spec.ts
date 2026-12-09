import { getMetadataArgsStorage } from 'typeorm';
import { DecimalToNumberTransformer } from '../../competency/transformers/decimal-to-number.transformer';
import { CompetencyTriggerType } from '../../competency/enums/competency-trigger-type.enum';
import { AdaptivePracticeMode } from '../enums/adaptive-practice-mode.enum';
import { AdaptivePracticeStatus } from '../enums/adaptive-practice-status.enum';
import { PostProcessingStatus } from '../enums/post-processing-status.enum';
import { AdaptiveSelectionReason } from '../enums/adaptive-selection-reason.enum';
import { ReviewScheduleStatus } from '../../review-schedule/enums/review-schedule-status.enum';
import { ReviewSourceType } from '../../review-schedule/enums/review-source-type.enum';
import { RoadmapStatus } from '../../study-roadmap/enums/roadmap-status.enum';
import { RoadmapItemType } from '../../study-roadmap/enums/roadmap-item-type.enum';
import { RoadmapItemStatus } from '../../study-roadmap/enums/roadmap-item-status.enum';
import { AdaptivePracticeSession } from './adaptive-practice-session.entity';
import { AdaptivePracticeItem } from './adaptive-practice-item.entity';
import { ReviewSchedule } from '../../review-schedule/entities/review-schedule.entity';
import { StudyRoadmap } from '../../study-roadmap/entities/study-roadmap.entity';
import { RoadmapItem } from '../../study-roadmap/entities/roadmap-item.entity';
import { DailyStudyActivity } from '../../student-dashboard/entities/daily-study-activity.entity';

type EntityCtor = new (...args: never[]) => unknown;

describe('Sprint 9 Schema Foundations — Enums & Entities', () => {
  it('defines all 9 new Sprint 9 enums and extended CompetencyTriggerType', () => {
    expect(Object.values(AdaptivePracticeMode)).toEqual([
      'daily_recommended',
      'weak_skills',
      'part_focus',
      'review_due',
      'roadmap_item',
    ]);
    expect(Object.values(AdaptivePracticeStatus)).toEqual([
      'in_progress',
      'completed',
      'abandoned',
    ]);
    expect(Object.values(PostProcessingStatus)).toEqual(['pending', 'done', 'failed']);
    expect(Object.values(AdaptiveSelectionReason)).toEqual([
      'weak_part',
      'weak_skill',
      'review_due',
      'difficulty_progression',
      'exploration',
    ]);
    expect(Object.values(ReviewScheduleStatus)).toEqual(['active', 'mastered', 'suspended']);
    expect(Object.values(ReviewSourceType)).toEqual(['exam_attempt', 'adaptive_practice']);
    expect(Object.values(RoadmapStatus)).toEqual(['active', 'completed', 'archived']);
    expect(Object.values(RoadmapItemType)).toEqual([
      'adaptive_practice',
      'review_session',
      'mini_test',
      'full_test',
    ]);
    expect(Object.values(RoadmapItemStatus)).toEqual([
      'pending',
      'in_progress',
      'completed',
      'skipped',
    ]);
    expect(Object.values(CompetencyTriggerType)).toEqual([
      'placement_init',
      'implicit_init',
      'attempt_update',
      'recalculation',
      'adaptive_practice_update',
    ]);
  });

  it('initializes defensive defaults across all 6 new entities', () => {
    const session = new AdaptivePracticeSession();
    expect(session.status).toBe(AdaptivePracticeStatus.IN_PROGRESS);
    expect(session.postProcessingStatus).toBe(PostProcessingStatus.PENDING);
    expect(session.answeredCount).toBe(0);
    expect(session.correctCount).toBe(0);
    expect(session.wrongCount).toBe(0);
    expect(session.skippedCount).toBe(0);
    expect(session.accuracyPercentage).toBeNull();
    expect(session.configSnapshot).toEqual({});

    const item = new AdaptivePracticeItem();
    expect(item.selectedOptionId).toBeNull();
    expect(item.isCorrect).toBeNull();
    expect(item.timeSpentSeconds).toBe(0);

    const review = new ReviewSchedule();
    expect(review.boxLevel).toBe(1);
    expect(review.status).toBe(ReviewScheduleStatus.ACTIVE);
    expect(review.lapseCount).toBe(0);
    expect(review.reviewCount).toBe(0);

    const roadmap = new StudyRoadmap();
    expect(roadmap.status).toBe(RoadmapStatus.ACTIVE);
    expect(roadmap.completionPercentage).toBe(0);
    expect(roadmap.version).toBe(1);

    const roadmapItem = new RoadmapItem();
    expect(roadmapItem.status).toBe(RoadmapItemStatus.PENDING);
    expect(roadmapItem.targetPartNumbers).toEqual([]);
    expect(roadmapItem.targetSkillIds).toEqual([]);
    expect(roadmapItem.version).toBe(1);

    const daily = new DailyStudyActivity();
    expect(daily.studyMinutes).toBe(0);
    expect(daily.questionsAnswered).toBe(0);
    expect(daily.examAttemptsSubmitted).toBe(0);
    expect(daily.practiceSessionsCompleted).toBe(0);
  });

  it('attaches DecimalToNumberTransformer to numeric columns', () => {
    const storage = getMetadataArgsStorage();
    const numericCols: Array<[EntityCtor, string]> = [
      [AdaptivePracticeSession, 'accuracyPercentage'],
      [StudyRoadmap, 'completionPercentage'],
    ];

    for (const [target, propertyName] of numericCols) {
      const col = storage.columns.find(
        (c) => c.target === target && c.propertyName === propertyName,
      );
      expect(col?.options.type).toBe('numeric');
      expect(col?.options.transformer).toBe(DecimalToNumberTransformer);
    }
  });

  it('declares Partial Unique Indexes, UNIQUE, CHECK, FK onDelete, and avoids circular FK on RoadmapItem.linkedSessionId', () => {
    const storage = getMetadataArgsStorage();

    const activeSessionIdx = storage.indices.find(
      (i) =>
        i.target === AdaptivePracticeSession && i.name === 'uq_user_single_active_adaptive_session',
    );
    expect(activeSessionIdx?.unique).toBe(true);
    expect(activeSessionIdx?.where).toBe("status = 'in_progress'");

    const activeRoadmapIdx = storage.indices.find(
      (i) => i.target === StudyRoadmap && i.name === 'uq_user_single_active_roadmap',
    );
    expect(activeRoadmapIdx?.unique).toBe(true);
    expect(activeRoadmapIdx?.where).toBe("status = 'active'");

    const uniques = (target: EntityCtor) =>
      storage.uniques.filter((u) => u.target === target).map((u) => u.name);
    expect(uniques(AdaptivePracticeItem)).toEqual(
      expect.arrayContaining([
        'uq_adaptive_items_session_question',
        'uq_adaptive_items_session_order',
      ]),
    );
    expect(uniques(ReviewSchedule)).toContain('uq_review_schedules_user_question');
    expect(uniques(RoadmapItem)).toContain('uq_roadmap_items_week_order');
    expect(uniques(DailyStudyActivity)).toContain('uq_daily_study_activities_user_date');

    const checks = (target: EntityCtor) =>
      storage.checks.filter((c) => c.target === target).map((c) => c.name);
    expect(checks(AdaptivePracticeSession)).toEqual(
      expect.arrayContaining([
        'chk_adaptive_sessions_counts',
        'chk_adaptive_sessions_accuracy',
        'chk_adaptive_sessions_duration',
      ]),
    );
    expect(checks(AdaptivePracticeItem)).toContain('chk_adaptive_items_bounds');
    expect(checks(ReviewSchedule)).toContain('chk_review_schedules_bounds');
    expect(checks(StudyRoadmap)).toContain('chk_study_roadmaps_bounds');
    expect(checks(RoadmapItem)).toContain('chk_roadmap_items_bounds');
    expect(checks(DailyStudyActivity)).toContain('chk_daily_study_activities_non_negative');

    const findRel = (target: EntityCtor, prop: string) =>
      storage.relations.find((r) => r.target === target && r.propertyName === prop);
    expect(findRel(AdaptivePracticeSession, 'roadmapItem')?.options?.onDelete).toBe('SET NULL');
    expect(findRel(AdaptivePracticeItem, 'question')?.options?.onDelete).toBe('RESTRICT');
    expect(findRel(ReviewSchedule, 'question')?.options?.onDelete).toBe('CASCADE');
    // RoadmapItem.linkedSessionId intentionally has NO DB FK relation (zero circular FK)
    expect(findRel(RoadmapItem, 'linkedSession')).toBeUndefined();
  });
});
