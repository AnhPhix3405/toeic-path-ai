import { AdaptivePracticeMode } from '../../adaptive-practice/enums/adaptive-practice-mode.enum';
import { PracticeCompletedEvent } from '../interfaces/practice-completed-event.interface';
import { PracticeCompletedHandler } from '../interfaces/practice-completed-handler.interface';
import { LearningActivityBusService } from './learning-activity-bus.service';

const makeEvent = (): PracticeCompletedEvent => ({
  sessionId: '11111111-1111-4111-8111-111111111111',
  userId: '22222222-2222-4222-8222-222222222222',
  mode: AdaptivePracticeMode.DAILY_RECOMMENDED,
  totalQuestions: 5,
  answeredCount: 5,
  correctCount: 4,
  wrongCount: 1,
  skippedCount: 0,
  accuracyPercentage: 80,
  durationSpentSeconds: 120,
  roadmapItemId: null,
  completedAt: new Date('2026-04-10T10:00:00.000Z'),
  items: [],
});

describe('LearningActivityBusService', () => {
  const originalEnv = process.env.ADAPTIVE_HANDLERS_ENABLED;

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.ADAPTIVE_HANDLERS_ENABLED;
    } else {
      process.env.ADAPTIVE_HANDLERS_ENABLED = originalEnv;
    }
  });

  it('registers handlers deduplicated by name and returns names sorted ASC', () => {
    const bus = new LearningActivityBusService();
    const h1: PracticeCompletedHandler = { name: 'review-schedule', handle: jest.fn() };
    const h2: PracticeCompletedHandler = { name: 'competency', handle: jest.fn() };
    const h2Replacement: PracticeCompletedHandler = { name: 'competency', handle: jest.fn() };

    bus.registerHandler(h1);
    bus.registerHandler(h2);
    bus.registerHandler(h2Replacement);

    expect(bus.getRegisteredHandlerNames()).toEqual(['competency', 'review-schedule']);
  });

  it('dispatches handlers in deterministic name ASC order and collects non-void results', async () => {
    const bus = new LearningActivityBusService();
    const order: string[] = [];

    bus.registerHandler({
      name: 'z-handler',
      handle: jest.fn(async () => {
        order.push('z-handler');
        return { updated: true };
      }),
    });
    bus.registerHandler({
      name: 'a-handler',
      handle: jest.fn(async () => {
        order.push('a-handler');
      }),
    });

    const result = await bus.dispatchPracticeCompleted(makeEvent());

    expect(order).toEqual(['a-handler', 'z-handler']);
    expect(result).toEqual({
      allSucceeded: true,
      skipped: false,
      results: { 'z-handler': { updated: true } },
      failedHandlers: [],
    });
  });

  it('isolates handler failures so sibling handlers still execute', async () => {
    const bus = new LearningActivityBusService();

    bus.registerHandler({
      name: 'a-failing',
      handle: jest.fn(async () => {
        throw new Error('DB timeout');
      }),
    });
    bus.registerHandler({
      name: 'b-healthy',
      handle: jest.fn(async () => ({ scoreDelta: 15 })),
    });

    const result = await bus.dispatchPracticeCompleted(makeEvent());

    expect(result.allSucceeded).toBe(false);
    expect(result.skipped).toBe(false);
    expect(result.results).toEqual({ 'b-healthy': { scoreDelta: 15 } });
    expect(result.failedHandlers).toEqual([{ name: 'a-failing', error: 'DB timeout' }]);
  });

  it('skips all handlers when ADAPTIVE_HANDLERS_ENABLED=false', async () => {
    process.env.ADAPTIVE_HANDLERS_ENABLED = 'false';
    const bus = new LearningActivityBusService();
    const handle = jest.fn();
    bus.registerHandler({ name: 'competency', handle });

    const result = await bus.dispatchPracticeCompleted(makeEvent());

    expect(handle).not.toHaveBeenCalled();
    expect(result).toEqual({
      allSucceeded: true,
      skipped: true,
      results: {},
      failedHandlers: [],
    });
  });

  it('dispatches ExamAttemptSubmittedEvent in name ASC order, isolates failures, and respects feature flag', async () => {
    const bus = new LearningActivityBusService();
    const order: string[] = [];

    bus.registerExamSubmittedHandler({
      name: 'b-review',
      handle: jest.fn(async () => {
        order.push('b-review');
      }),
    });
    bus.registerExamSubmittedHandler({
      name: 'a-failing',
      handle: jest.fn(async () => {
        order.push('a-failing');
        throw new Error('Exam hook boom');
      }),
    });

    const examEvent = {
      attemptId: '33333333-3333-4333-8333-333333333333',
      userId: '22222222-2222-4222-8222-222222222222',
      submittedAt: new Date('2026-04-10T10:00:00.000Z'),
    };
    const res = await bus.dispatchExamAttemptSubmitted(examEvent);

    expect(order).toEqual(['a-failing', 'b-review']);
    expect(res.allSucceeded).toBe(false);
    expect(res.failedHandlers).toEqual([{ name: 'a-failing', error: 'Exam hook boom' }]);

    process.env.ADAPTIVE_HANDLERS_ENABLED = 'false';
    const skipped = await bus.dispatchExamAttemptSubmitted(examEvent);
    expect(skipped).toEqual({
      allSucceeded: true,
      skipped: true,
      results: {},
      failedHandlers: [],
    });
  });
});
