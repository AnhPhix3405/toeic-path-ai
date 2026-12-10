import { computeStudyStreak, DailyActivityRow, isActiveStudyDay } from './study-streak.util';

describe('study-streak.util (D3 Asia/Ho_Chi_Minh & F7 365-day window)', () => {
  it('returns clean Cold Start streak and exactly 7 zero-filled last7Days when no activities exist', () => {
    const res = computeStudyStreak([], '2026-04-10', 45);

    expect(res.currentStreakDays).toBe(0);
    expect(res.longestStreakDays).toBe(0);
    expect(res.studiedToday).toBe(false);
    expect(res.todayStudyMinutes).toBe(0);
    expect(res.dailyTargetMinutes).toBe(45);
    expect(res.todayGoalCompleted).toBe(false);
    expect(res.last7Days).toHaveLength(7);
    expect(res.last7Days[0]).toEqual({
      date: '2026-04-04',
      studyMinutes: 0,
      questionsAnswered: 0,
      isActive: false,
    });
    expect(res.last7Days[6]).toEqual({
      date: '2026-04-10',
      studyMinutes: 0,
      questionsAnswered: 0,
      isActive: false,
    });
  });

  it('preserves currentStreakDays in the morning when yesterday was active and today is not yet active', () => {
    const rows: DailyActivityRow[] = [
      {
        activityDate: '2026-04-09',
        studyMinutes: 30,
        questionsAnswered: 10,
        examAttemptsSubmitted: 0,
        practiceSessionsCompleted: 1,
      },
      {
        activityDate: '2026-04-08',
        studyMinutes: 25,
        questionsAnswered: 15,
        examAttemptsSubmitted: 0,
        practiceSessionsCompleted: 1,
      },
    ];

    const res = computeStudyStreak(rows, '2026-04-10', 45);
    expect(res.studiedToday).toBe(false);
    expect(res.currentStreakDays).toBe(2);
    expect(res.longestStreakDays).toBe(2);
    expect(res.last7Days).toHaveLength(7);
  });

  it('resets currentStreakDays to 0 after a 2-day gap while preserving longestStreakDays and evaluates todayGoalCompleted', () => {
    const rows: DailyActivityRow[] = [
      {
        activityDate: '2026-04-05',
        studyMinutes: 40,
        questionsAnswered: 20,
        examAttemptsSubmitted: 1,
        practiceSessionsCompleted: 0,
      },
      {
        activityDate: '2026-04-04',
        studyMinutes: 40,
        questionsAnswered: 20,
        examAttemptsSubmitted: 0,
        practiceSessionsCompleted: 2,
      },
      {
        activityDate: '2026-04-03',
        studyMinutes: 20,
        questionsAnswered: 10,
        examAttemptsSubmitted: 0,
        practiceSessionsCompleted: 1,
      },
    ];

    const res = computeStudyStreak(rows, '2026-04-10', 45);
    expect(res.currentStreakDays).toBe(0);
    expect(res.longestStreakDays).toBe(3);

    const activeToday = computeStudyStreak(
      [
        {
          activityDate: '2026-04-10',
          studyMinutes: 50,
          questionsAnswered: 20,
          examAttemptsSubmitted: 0,
          practiceSessionsCompleted: 1,
        },
      ],
      '2026-04-10',
      45,
    );
    expect(activeToday.studiedToday).toBe(true);
    expect(activeToday.todayGoalCompleted).toBe(true);
    expect(activeToday.currentStreakDays).toBe(1);
    expect(
      isActiveStudyDay({
        activityDate: '2026-04-10',
        studyMinutes: 10,
        questionsAnswered: 0,
        examAttemptsSubmitted: 0,
        practiceSessionsCompleted: 0,
      }),
    ).toBe(false);
  });
});
