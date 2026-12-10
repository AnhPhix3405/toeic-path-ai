export interface ExamAttemptSubmittedEvent {
  attemptId: string;
  userId: string;
  submittedAt: Date;
}

export interface ExamAttemptSubmittedHandler {
  readonly name: string;
  handle(event: ExamAttemptSubmittedEvent): Promise<void>;
}
