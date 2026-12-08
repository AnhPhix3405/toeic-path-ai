import { getMetadataArgsStorage } from 'typeorm';
import { LearningFocusMode } from '../enums/learning-focus-mode.enum';
import { LearningGoal } from './learning-goal.entity';
import { LearningGoalsModule } from '../learning-goals.module';

describe('LearningGoal Entity & Module', () => {
  it('defines all 3 LearningFocusMode enum values', () => {
    expect(Object.values(LearningFocusMode)).toEqual(['balanced', 'listening', 'reading']);
  });

  it('initializes defensive defaults matching database schema', () => {
    const goal = new LearningGoal();
    expect(goal.currentScore).toBeNull();
    expect(goal.targetExamDate).toBeNull();
    expect(goal.dailyStudyMinutes).toBe(45);
    expect(goal.weeklyStudyDays).toBe(5);
    expect(goal.focusMode).toBe(LearningFocusMode.BALANCED);
    expect(goal.version).toBe(1);
  });

  it('registers expected columns, date-only type, FK CASCADE, UNIQUE and 6 CHECK constraints', () => {
    const storage = getMetadataArgsStorage();
    const columns = storage.columns.filter((c) => c.target === LearningGoal);
    const targetExamDateCol = columns.find((c) => c.propertyName === 'targetExamDate');
    const focusModeCol = columns.find((c) => c.propertyName === 'focusMode');
    expect(targetExamDateCol?.options.type).toBe('date');
    expect(focusModeCol?.options.enumName).toBe('learning_focus_mode_enum');

    const userRel = storage.relations.find(
      (r) => r.target === LearningGoal && r.propertyName === 'user',
    );
    expect(userRel?.options?.onDelete).toBe('CASCADE');

    const uniques = storage.uniques.filter((u) => u.target === LearningGoal);
    expect(uniques.map((u) => u.name)).toContain('UQ_learning_goals_user_id');

    const checks = storage.checks.filter((c) => c.target === LearningGoal).map((c) => c.name);
    expect(checks).toEqual(
      expect.arrayContaining([
        'chk_learning_goals_target_score',
        'chk_learning_goals_current_score',
        'chk_learning_goals_target_gte_current',
        'chk_learning_goals_daily_minutes',
        'chk_learning_goals_weekly_days',
        'chk_learning_goals_version',
      ]),
    );
  });

  it('exports LearningGoalsModule cleanly', () => {
    expect(LearningGoalsModule).toBeDefined();
  });
});
