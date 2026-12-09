import { PracticeCompletedEvent } from './practice-completed-event.interface';

export interface PracticeCompletedHandler {
  readonly name: string;
  handle(event: PracticeCompletedEvent): Promise<Record<string, unknown> | void>;
}
