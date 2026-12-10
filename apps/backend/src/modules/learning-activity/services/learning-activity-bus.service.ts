import { Injectable, Logger } from '@nestjs/common';
import {
  ExamAttemptSubmittedEvent,
  ExamAttemptSubmittedHandler,
} from '../interfaces/exam-attempt-submitted-event.interface';
import {
  PracticeCompletedEvent,
  PracticePostProcessingDispatchResult,
  PracticePostProcessingHandlerFailure,
} from '../interfaces/practice-completed-event.interface';
import { PracticeCompletedHandler } from '../interfaces/practice-completed-handler.interface';

@Injectable()
export class LearningActivityBusService {
  private readonly logger = new Logger(LearningActivityBusService.name);
  private readonly handlers = new Map<string, PracticeCompletedHandler>();
  private readonly examHandlers = new Map<string, ExamAttemptSubmittedHandler>();

  registerHandler(handler: PracticeCompletedHandler): void {
    this.handlers.set(handler.name, handler);
  }

  registerExamSubmittedHandler(handler: ExamAttemptSubmittedHandler): void {
    this.examHandlers.set(handler.name, handler);
  }

  getRegisteredHandlerNames(): string[] {
    return Array.from(this.handlers.keys()).sort((a, b) => a.localeCompare(b));
  }

  async dispatchExamAttemptSubmitted(
    event: ExamAttemptSubmittedEvent,
  ): Promise<PracticePostProcessingDispatchResult> {
    if (process.env.ADAPTIVE_HANDLERS_ENABLED === 'false') {
      return {
        allSucceeded: true,
        skipped: true,
        results: {},
        failedHandlers: [],
      };
    }

    const sortedHandlers = Array.from(this.examHandlers.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    const failedHandlers: PracticePostProcessingHandlerFailure[] = [];

    for (const handler of sortedHandlers) {
      const startedAt = Date.now();
      try {
        await handler.handle(event);
        this.logger.log({
          event: 'exam.post_processing',
          userId: event.userId,
          attemptId: event.attemptId,
          handler: handler.name,
          status: 'ok',
          durationMs: Date.now() - startedAt,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        failedHandlers.push({ name: handler.name, error: message });
        this.logger.error({
          event: 'exam.post_processing',
          userId: event.userId,
          attemptId: event.attemptId,
          handler: handler.name,
          status: 'failed',
          durationMs: Date.now() - startedAt,
          error: message,
        });
      }
    }

    return {
      allSucceeded: failedHandlers.length === 0,
      skipped: false,
      results: {},
      failedHandlers,
    };
  }

  async dispatchPracticeCompleted(
    event: PracticeCompletedEvent,
  ): Promise<PracticePostProcessingDispatchResult> {
    if (process.env.ADAPTIVE_HANDLERS_ENABLED === 'false') {
      return {
        allSucceeded: true,
        skipped: true,
        results: {},
        failedHandlers: [],
      };
    }

    const sortedHandlers = Array.from(this.handlers.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    const results: Record<string, unknown> = {};
    const failedHandlers: PracticePostProcessingHandlerFailure[] = [];

    for (const handler of sortedHandlers) {
      const startedAt = Date.now();
      try {
        const payload = await handler.handle(event);
        if (payload !== undefined) {
          results[handler.name] = payload;
        }
        this.logger.log({
          event: 'practice.post_processing',
          userId: event.userId,
          sessionId: event.sessionId,
          handler: handler.name,
          status: 'ok',
          durationMs: Date.now() - startedAt,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        failedHandlers.push({ name: handler.name, error: message });
        this.logger.error({
          event: 'practice.post_processing',
          userId: event.userId,
          sessionId: event.sessionId,
          handler: handler.name,
          status: 'failed',
          durationMs: Date.now() - startedAt,
          error: message,
        });
      }
    }

    return {
      allSucceeded: failedHandlers.length === 0,
      skipped: false,
      results,
      failedHandlers,
    };
  }
}
