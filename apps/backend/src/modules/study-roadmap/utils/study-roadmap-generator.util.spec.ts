import { LearningFocusMode } from '../../learning-goals/enums/learning-focus-mode.enum';
import { RoadmapItem } from '../entities/roadmap-item.entity';
import { RoadmapItemStatus } from '../enums/roadmap-item-status.enum';
import { RoadmapItemType } from '../enums/roadmap-item-type.enum';
import {
  buildWeekTheme,
  calculateCompletionPercentage,
  computeCurrentWeekNumber,
  generateRoadmapItems,
  rebalancePendingItems,
  resolveDurationWeeks,
} from './study-roadmap-generator.util';

describe('study-roadmap-generator.util (F6 & rule-based generator)', () => {
  it('computes F6 completionPercentage accurately including all-skipped and 0-item edge cases', () => {
    expect(calculateCompletionPercentage(10, 5, 0)).toBe(50);
    expect(calculateCompletionPercentage(10, 4, 2)).toBe(50);
    expect(calculateCompletionPercentage(5, 0, 5)).toBe(100);
    expect(calculateCompletionPercentage(0, 0, 0)).toBe(0);
    expect(calculateCompletionPercentage(3, 1, 0)).toBe(33.33);
  });

  it('resolves durationWeeks from explicit input, clamped targetExamDate [2..16], or default 4', () => {
    expect(resolveDurationWeeks(6, '2026-08-01', '2026-04-10')).toBe(6);
    expect(resolveDurationWeeks(undefined, '2026-04-15', '2026-04-10')).toBe(2);
    expect(resolveDurationWeeks(undefined, '2027-04-10', '2026-04-10')).toBe(16);
    expect(resolveDurationWeeks(undefined, '2026-05-22', '2026-04-10')).toBe(6);
    expect(resolveDurationWeeks(undefined, null, '2026-04-10')).toBe(4);
  });

  it('computes currentWeekNumber clamped to [1, totalWeeks]', () => {
    expect(computeCurrentWeekNumber('2026-04-10', 4, '2026-04-08')).toBe(1);
    expect(computeCurrentWeekNumber('2026-04-10', 4, '2026-04-10')).toBe(1);
    expect(computeCurrentWeekNumber('2026-04-10', 4, '2026-04-17')).toBe(2);
    expect(computeCurrentWeekNumber('2026-04-10', 4, '2026-06-01')).toBe(4);
  });

  it('generates totalWeeks * weeklyStudyDays items honoring focusMode and week item mix', () => {
    const items = generateRoadmapItems({
      totalWeeks: 4,
      weeklyStudyDays: 5,
      dailyStudyMinutes: 45,
      focusMode: LearningFocusMode.LISTENING,
      weakPartNumbers: [2, 3],
      weakSkillIds: ['skill-1'],
    });

    expect(items).toHaveLength(20);
    const week1 = items.filter((i) => i.weekNumber === 1);
    expect(week1).toHaveLength(5);
    expect(week1[0].itemType).toBe(RoadmapItemType.ADAPTIVE_PRACTICE);
    expect(week1[0].targetPartNumbers).toEqual([2]);
    expect(week1[3].itemType).toBe(RoadmapItemType.REVIEW_SESSION);
    expect(week1[4].itemType).toBe(RoadmapItemType.MINI_TEST);

    const week4 = items.filter((i) => i.weekNumber === 4);
    expect(week4[4].itemType).toBe(RoadmapItemType.FULL_TEST);
    expect(buildWeekTheme(4, 4, week4)).toContain('Tuần 4');
  });

  it('rebalancePendingItems updates only adaptive_practice and review_session pending items', () => {
    const pendingPractice = {
      id: 'i1',
      itemType: RoadmapItemType.ADAPTIVE_PRACTICE,
      status: RoadmapItemStatus.PENDING,
      targetPartNumbers: [1],
      targetSkillIds: [],
      title: 'Old title',
      description: 'Old desc',
    } as RoadmapItem;
    const pendingTest = {
      id: 'i2',
      itemType: RoadmapItemType.FULL_TEST,
      status: RoadmapItemStatus.PENDING,
      targetPartNumbers: [1, 2, 3, 4, 5, 6, 7],
      targetSkillIds: [],
      title: 'Full Test',
      description: 'Keep test',
    } as RoadmapItem;

    const updated = rebalancePendingItems(
      [pendingPractice, pendingTest],
      [7, 5],
      ['skill-reading-1'],
    );

    expect(updated).toHaveLength(1);
    expect(updated[0].id).toBe('i1');
    expect(updated[0].targetPartNumbers).toEqual([7]);
    expect(updated[0].targetSkillIds).toEqual(['skill-reading-1']);
    expect(pendingTest.title).toBe('Full Test');
  });
});
