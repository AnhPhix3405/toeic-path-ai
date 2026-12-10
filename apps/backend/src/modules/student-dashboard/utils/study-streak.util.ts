import { addDaysDateVN } from '../../review-schedule/utils/leitner-scheduler.util';
import {
  DailyActivityChartPointDto,
  StudyStreakDto,
} from '../dto/response/student-dashboard-response.dto';

export interface DailyActivityRow {
  activityDate: string;
  studyMinutes: number;
  questionsAnswered: number;
  examAttemptsSubmitted: number;
  practiceSessionsCompleted: number;
}

export function isActiveStudyDay(row: DailyActivityRow): boolean {
  return (
    row.questionsAnswered > 0 || row.examAttemptsSubmitted > 0 || row.practiceSessionsCompleted > 0
  );
}

export function computeStudyStreak(
  activities: DailyActivityRow[],
  todayVN: string,
  dailyTargetMinutes: number,
): StudyStreakDto {
  const byDate = new Map<string, DailyActivityRow>();
  const activeDates = new Set<string>();

  for (const row of activities) {
    const dateKey = String(row.activityDate).slice(0, 10);
    byDate.set(dateKey, row);
    if (isActiveStudyDay(row)) {
      activeDates.add(dateKey);
    }
  }

  const todayRow = byDate.get(todayVN);
  const studiedToday = activeDates.has(todayVN);
  const todayStudyMinutes = todayRow?.studyMinutes ?? 0;

  // Current streak: count backward from todayVN (if studied today) or yesterdayVN (if morning before study)
  const yesterdayVN = addDaysDateVN(todayVN, -1);
  let currentStreakDays = 0;
  let cursor = studiedToday ? todayVN : activeDates.has(yesterdayVN) ? yesterdayVN : null;
  while (cursor && activeDates.has(cursor)) {
    currentStreakDays += 1;
    cursor = addDaysDateVN(cursor, -1);
  }

  // Longest streak within the loaded window (up to 365 days — F7)
  const sortedActive = Array.from(activeDates).sort((a, b) => a.localeCompare(b));
  let longestStreakDays = 0;
  let running = 0;
  let prevDate: string | null = null;
  for (const dateStr of sortedActive) {
    if (prevDate && addDaysDateVN(prevDate, 1) === dateStr) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStreakDays) {
      longestStreakDays = running;
    }
    prevDate = dateStr;
  }

  // Always return exactly 7 consecutive days: todayVN - 6d .. todayVN
  const last7Days: DailyActivityChartPointDto[] = [];
  for (let offset = -6; offset <= 0; offset++) {
    const dateStr = addDaysDateVN(todayVN, offset);
    const row = byDate.get(dateStr);
    last7Days.push({
      date: dateStr,
      studyMinutes: row?.studyMinutes ?? 0,
      questionsAnswered: row?.questionsAnswered ?? 0,
      isActive: activeDates.has(dateStr),
    });
  }

  return {
    currentStreakDays,
    longestStreakDays,
    studiedToday,
    todayStudyMinutes,
    dailyTargetMinutes,
    todayGoalCompleted: todayStudyMinutes >= dailyTargetMinutes,
    last7Days,
  };
}
