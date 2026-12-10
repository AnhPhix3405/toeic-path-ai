import { ReviewScheduleStatus } from '../enums/review-schedule-status.enum';
import {
  addDaysDateVN,
  computeLeitnerTransition,
  getTodayDateVN,
  LeitnerScheduleState,
} from './leitner-scheduler.util';

describe('leitner-scheduler.util (D3 Asia/Ho_Chi_Minh & Leitner 5-box)', () => {
  const occurredAt = new Date('2026-04-10T10:00:00.000Z');

  it('handles 23:59 and 00:01 Asia/Ho_Chi_Minh date boundary accurately', () => {
    // 16:59 UTC = 23:59 VN
    expect(getTodayDateVN(new Date('2026-04-10T16:59:00.000Z'))).toBe('2026-04-10');
    // 17:01 UTC = 00:01 VN (next calendar day)
    expect(getTodayDateVN(new Date('2026-04-10T17:01:00.000Z'))).toBe('2026-04-11');
    // Month rollover
    expect(addDaysDateVN('2026-04-30', 1)).toBe('2026-05-01');
    expect(addDaysDateVN('2026-04-10', 30)).toBe('2026-05-10');
  });

  it('inserts Box 1 (+1d) on wrong/skipped when no existing schedule, and resets ACTIVE or MASTERED to Box 1', () => {
    expect(computeLeitnerTransition(null, 'wrong', '2026-04-10', occurredAt)).toEqual({
      boxLevel: 1,
      status: ReviewScheduleStatus.ACTIVE,
      dueDate: '2026-04-11',
      lapseCount: 1,
      reviewCount: 0,
    });

    expect(computeLeitnerTransition(null, 'skipped', '2026-04-10', occurredAt)).toEqual({
      boxLevel: 1,
      status: ReviewScheduleStatus.ACTIVE,
      dueDate: '2026-04-11',
      lapseCount: 1,
      reviewCount: 0,
    });

    const mastered: LeitnerScheduleState = {
      boxLevel: 5,
      status: ReviewScheduleStatus.MASTERED,
      dueDate: null,
      lapseCount: 2,
      reviewCount: 6,
      lastReviewedAt: new Date('2026-03-01T00:00:00.000Z'),
    };
    expect(computeLeitnerTransition(mastered, 'wrong', '2026-04-10', occurredAt)).toEqual({
      boxLevel: 1,
      status: ReviewScheduleStatus.ACTIVE,
      dueDate: '2026-04-11',
      lapseCount: 3,
      reviewCount: 6,
    });
  });

  it('progresses due ACTIVE items through Box 1->2 (+3d), 2->3 (+7d), 3->4 (+14d), 4->5 (+30d), 5->mastered', () => {
    const cases: Array<[number, number, ReviewScheduleStatus, string | null]> = [
      [1, 2, ReviewScheduleStatus.ACTIVE, '2026-04-13'],
      [2, 3, ReviewScheduleStatus.ACTIVE, '2026-04-17'],
      [3, 4, ReviewScheduleStatus.ACTIVE, '2026-04-24'],
      [4, 5, ReviewScheduleStatus.ACTIVE, '2026-05-10'],
      [5, 5, ReviewScheduleStatus.MASTERED, null],
    ];

    for (const [boxLevel, nextBox, nextStatus, nextDue] of cases) {
      const existing: LeitnerScheduleState = {
        boxLevel,
        status: ReviewScheduleStatus.ACTIVE,
        dueDate: '2026-04-10',
        lapseCount: 1,
        reviewCount: 2,
        lastReviewedAt: new Date('2026-04-01T00:00:00.000Z'),
      };
      expect(computeLeitnerTransition(existing, 'correct', '2026-04-10', occurredAt)).toEqual({
        boxLevel: nextBox,
        status: nextStatus,
        dueDate: nextDue,
        lapseCount: 1,
        reviewCount: 3,
      });
    }
  });

  it('returns null (no-op) for suspended, idempotent duplicate occurredAt, or correct when not due / not tracked', () => {
    const suspended: LeitnerScheduleState = {
      boxLevel: 2,
      status: ReviewScheduleStatus.SUSPENDED,
      dueDate: '2026-04-10',
      lapseCount: 1,
      reviewCount: 1,
      lastReviewedAt: new Date('2026-04-01T00:00:00.000Z'),
    };
    expect(computeLeitnerTransition(suspended, 'wrong', '2026-04-10', occurredAt)).toBeNull();
    expect(computeLeitnerTransition(suspended, 'correct', '2026-04-10', occurredAt)).toBeNull();

    const sameTimestamp: LeitnerScheduleState = {
      boxLevel: 1,
      status: ReviewScheduleStatus.ACTIVE,
      dueDate: '2026-04-11',
      lapseCount: 1,
      reviewCount: 0,
      lastReviewedAt: new Date(occurredAt.getTime()),
    };
    expect(computeLeitnerTransition(sameTimestamp, 'wrong', '2026-04-10', occurredAt)).toBeNull();

    const notDueYet: LeitnerScheduleState = {
      boxLevel: 2,
      status: ReviewScheduleStatus.ACTIVE,
      dueDate: '2026-04-12',
      lapseCount: 1,
      reviewCount: 1,
      lastReviewedAt: new Date('2026-04-09T00:00:00.000Z'),
    };
    expect(computeLeitnerTransition(notDueYet, 'correct', '2026-04-10', occurredAt)).toBeNull();
    expect(computeLeitnerTransition(null, 'correct', '2026-04-10', occurredAt)).toBeNull();
  });
});
