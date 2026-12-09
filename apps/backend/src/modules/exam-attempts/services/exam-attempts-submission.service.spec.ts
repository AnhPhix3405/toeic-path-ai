import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { CompetencyProfileService } from '../../competency/services/competency-profile.service';
import { ExamAttempt } from '../entities/exam-attempt.entity';
import { ExamAttemptStatus } from '../enums/exam-attempt-status.enum';
import { ExamAttemptsSubmissionService } from './exam-attempts-submission.service';

describe('ExamAttemptsSubmissionService (UC23 & UC24)', () => {
  let service: ExamAttemptsSubmissionService;
  let attemptRepoMock: {
    findOne: jest.Mock;
    createQueryBuilder: jest.Mock;
  };
  let gradingServiceMock: {
    gradeAttemptInTransaction: jest.Mock;
  };
  let dataSourceMock: {
    transaction: jest.Mock;
  };

  beforeEach(() => {
    attemptRepoMock = {
      findOne: jest.fn(),
      createQueryBuilder: jest.fn(),
    };

    gradingServiceMock = {
      gradeAttemptInTransaction: jest.fn(async (_manager, attempt: ExamAttempt) => {
        attempt.totalScore = 750;
        attempt.listeningScore = 400;
        attempt.readingScore = 350;
        attempt.correctCount = 150;
        attempt.wrongCount = 40;
        attempt.skippedCount = 10;
        attempt.totalQuestions = 200;
        attempt.accuracyPercentage = 75;
        attempt.isPassed = true;
        return attempt;
      }),
    };

    dataSourceMock = {
      transaction: jest.fn(),
    };

    service = new ExamAttemptsSubmissionService(
      attemptRepoMock as unknown as Repository<ExamAttempt>,
      gradingServiceMock,
      dataSourceMock as unknown as DataSource,
    );
  });

  describe('submitAttempt (UC23)', () => {
    it('should throw NotFoundException (ERR_ATTEMPT_NOT_FOUND) when attempt does not exist', async () => {
      attemptRepoMock.findOne.mockResolvedValue(null);

      await expect(service.submitAttempt('user-1', 'att-missing')).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.submitAttempt('user-1', 'att-missing')).rejects.toMatchObject({
        response: expect.objectContaining({
          errorCode: 'ERR_ATTEMPT_NOT_FOUND',
        }),
      });
    });

    it('should throw ForbiddenException (ERR_FORBIDDEN_ATTEMPT_ACCESS) when attempt belongs to another user', async () => {
      const attempt = new ExamAttempt();
      attempt.id = 'att-1';
      attempt.userId = 'owner-user';
      attempt.status = ExamAttemptStatus.IN_PROGRESS;
      attemptRepoMock.findOne.mockResolvedValue(attempt);

      await expect(service.submitAttempt('other-user', 'att-1')).rejects.toThrow(
        ForbiddenException,
      );
      await expect(service.submitAttempt('other-user', 'att-1')).rejects.toMatchObject({
        response: expect.objectContaining({
          errorCode: 'ERR_FORBIDDEN_ATTEMPT_ACCESS',
        }),
      });
    });

    it('should throw ConflictException (ERR_ATTEMPT_ALREADY_SUBMITTED) with status and submittedAt when attempt is already submitted or timed_out', async () => {
      const submittedAt = new Date('2026-11-15T08:30:00.000Z');
      const attempt = new ExamAttempt();
      attempt.id = 'att-1';
      attempt.userId = 'user-1';
      attempt.status = ExamAttemptStatus.SUBMITTED;
      attempt.submittedAt = submittedAt;
      attemptRepoMock.findOne.mockResolvedValue(attempt);

      await expect(service.submitAttempt('user-1', 'att-1')).rejects.toThrow(ConflictException);
      await expect(service.submitAttempt('user-1', 'att-1')).rejects.toMatchObject({
        response: {
          errorCode: 'ERR_ATTEMPT_ALREADY_SUBMITTED',
          message: expect.any(String),
          status: ExamAttemptStatus.SUBMITTED,
          submittedAt,
        },
      });
    });

    it('should throw BadRequestException (ERR_ATTEMPT_NOT_IN_PROGRESS) when attempt is abandoned', async () => {
      const attempt = new ExamAttempt();
      attempt.id = 'att-1';
      attempt.userId = 'user-1';
      attempt.status = ExamAttemptStatus.ABANDONED;
      attemptRepoMock.findOne.mockResolvedValue(attempt);

      await expect(service.submitAttempt('user-1', 'att-1')).rejects.toThrow(BadRequestException);
      await expect(service.submitAttempt('user-1', 'att-1')).rejects.toMatchObject({
        response: expect.objectContaining({
          errorCode: 'ERR_ATTEMPT_NOT_IN_PROGRESS',
        }),
      });
    });

    it('should throw ConflictException inside transaction if concurrent request or Cronjob already transitioned status after pessimistic_write lock (E1/E2 - PMR 026 & PMR 029)', async () => {
      const initialAttempt = new ExamAttempt();
      initialAttempt.id = 'att-race';
      initialAttempt.userId = 'user-1';
      initialAttempt.status = ExamAttemptStatus.IN_PROGRESS;
      attemptRepoMock.findOne.mockResolvedValue(initialAttempt);

      const lockedAttempt = new ExamAttempt();
      lockedAttempt.id = 'att-race';
      lockedAttempt.userId = 'user-1';
      lockedAttempt.status = ExamAttemptStatus.TIMED_OUT;
      lockedAttempt.submittedAt = new Date('2026-11-15T08:40:00.000Z');

      const managerMock = {
        findOne: jest.fn().mockResolvedValue(lockedAttempt),
      };
      dataSourceMock.transaction.mockImplementation(async (cb) => cb(managerMock));

      await expect(service.submitAttempt('user-1', 'att-race')).rejects.toMatchObject({
        response: {
          errorCode: 'ERR_ATTEMPT_ALREADY_SUBMITTED',
          message: expect.any(String),
          status: ExamAttemptStatus.TIMED_OUT,
          submittedAt: lockedAttempt.submittedAt,
        },
      });

      // Verify lock isolation: findOne called without relations (PMR 029)
      expect(managerMock.findOne).toHaveBeenCalledWith(ExamAttempt, {
        where: { id: 'att-race' },
        lock: { mode: 'pessimistic_write' },
      });
      expect(gradingServiceMock.gradeAttemptInTransaction).not.toHaveBeenCalled();
    });

    it('should mark status = SUBMITTED when within 30s Grace Period and pass single timestamp now to gradingService (PMR 026 & PMR 029)', async () => {
      const nowMs = Date.now();
      const startedAt = new Date(nowMs - 3610 * 1000); // started 3610s ago
      const expiresAt = new Date(nowMs - 10 * 1000); // expired 10s ago (within 30s grace period; allocated = 3600s)

      const attempt = new ExamAttempt();
      attempt.id = 'att-grace';
      attempt.userId = 'user-1';
      attempt.status = ExamAttemptStatus.IN_PROGRESS;
      attempt.startedAt = startedAt;
      attempt.expiresAt = expiresAt;
      attemptRepoMock.findOne.mockResolvedValue(attempt);

      const managerMock = {
        findOne: jest.fn().mockResolvedValue(attempt),
      };
      dataSourceMock.transaction.mockImplementation(async (cb) => cb(managerMock));

      const result = await service.submitAttempt('user-1', 'att-grace');

      expect(result.status).toBe(ExamAttemptStatus.SUBMITTED);
      // Capped at allocatedSeconds = 3600 even though 3610s elapsed
      expect(result.durationSpentSeconds).toBe(3600);
      expect(result.totalScore).toBe(750);
      expect(gradingServiceMock.gradeAttemptInTransaction).toHaveBeenCalledWith(
        managerMock,
        attempt,
        result.submittedAt,
      );
    });

    it('should mark status = TIMED_OUT when submitted after expiresAt + 30s Grace Period and cap durationSpentSeconds at allocatedSeconds', async () => {
      const nowMs = Date.now();
      const startedAt = new Date(nowMs - 3700 * 1000); // started 3700s ago
      const expiresAt = new Date(nowMs - 100 * 1000); // expired 100s ago (> 30s grace; allocated = 3600s)

      const attempt = new ExamAttempt();
      attempt.id = 'att-late';
      attempt.userId = 'user-1';
      attempt.status = ExamAttemptStatus.IN_PROGRESS;
      attempt.startedAt = startedAt;
      attempt.expiresAt = expiresAt;
      attemptRepoMock.findOne.mockResolvedValue(attempt);

      const managerMock = {
        findOne: jest.fn().mockResolvedValue(attempt),
      };
      dataSourceMock.transaction.mockImplementation(async (cb) => cb(managerMock));

      const result = await service.submitAttempt('user-1', 'att-late');

      expect(result.status).toBe(ExamAttemptStatus.TIMED_OUT);
      expect(result.durationSpentSeconds).toBe(3600);
    });
  });

  describe('handleAutoSubmitExpiredAttempts (UC24)', () => {
    it('should drain expired attempts in batches using SKIP LOCKED, isolate per-attempt errors, and update status to TIMED_OUT', async () => {
      const batchQbMock = {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        getMany: jest
          .fn()
          .mockResolvedValueOnce([{ id: 'att-exp-1' }, { id: 'att-exp-2' }])
          .mockResolvedValueOnce([]),
      };
      attemptRepoMock.createQueryBuilder.mockReturnValue(batchQbMock);

      const startedAt = new Date('2026-11-15T07:00:00.000Z');
      const expiresAt = new Date('2026-11-15T08:00:00.000Z'); // 3600s allocated

      const exp1 = new ExamAttempt();
      exp1.id = 'att-exp-1';
      exp1.status = ExamAttemptStatus.IN_PROGRESS;
      exp1.startedAt = startedAt;
      exp1.expiresAt = expiresAt;

      const exp2 = new ExamAttempt();
      exp2.id = 'att-exp-2';
      exp2.status = ExamAttemptStatus.IN_PROGRESS;
      exp2.startedAt = startedAt;
      exp2.expiresAt = expiresAt;

      let callIndex = 0;
      dataSourceMock.transaction.mockImplementation(async (cb) => {
        callIndex++;
        const currentAttempt = callIndex === 1 ? exp1 : exp2;
        const lockQb = {
          setLock: jest.fn().mockReturnThis(),
          setOnLocked: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          getOne: jest.fn().mockResolvedValue(currentAttempt),
        };
        const manager = {
          getRepository: jest.fn().mockReturnValue({
            createQueryBuilder: jest.fn().mockReturnValue(lockQb),
          }),
        };
        if (callIndex === 1) {
          gradingServiceMock.gradeAttemptInTransaction.mockRejectedValueOnce(
            new Error('Simulated DB error on att-exp-1'),
          );
        }
        return cb(manager);
      });

      const summary = await service.handleAutoSubmitExpiredAttempts();

      expect(summary).toEqual({
        processed: 2,
        succeeded: 1,
        failed: 1,
      });
      expect(exp2.status).toBe(ExamAttemptStatus.TIMED_OUT);
      expect(exp2.submittedAt).toEqual(expiresAt);
      expect(exp2.durationSpentSeconds).toBe(3600);
    });
  });

  describe('Post-commit competency hook (UC30/UC31 — ARCH-01)', () => {
    let competencyProfileServiceMock: {
      processGradedAttempt: jest.Mock;
    };
    let serviceWithHook: ExamAttemptsSubmissionService;

    beforeEach(() => {
      competencyProfileServiceMock = {
        processGradedAttempt: jest.fn().mockResolvedValue(true),
      };

      serviceWithHook = new ExamAttemptsSubmissionService(
        attemptRepoMock as unknown as Repository<ExamAttempt>,
        gradingServiceMock,
        dataSourceMock as unknown as DataSource,
        competencyProfileServiceMock as unknown as CompetencyProfileService,
      );
    });

    it('submitAttempt calls processGradedAttempt AFTER dataSource.transaction resolves', async () => {
      const nowMs = Date.now();
      const attempt = new ExamAttempt();
      attempt.id = 'att-hook-1';
      attempt.userId = 'user-1';
      attempt.status = ExamAttemptStatus.IN_PROGRESS;
      attempt.startedAt = new Date(nowMs - 600 * 1000);
      attempt.expiresAt = new Date(nowMs + 600 * 1000);
      attemptRepoMock.findOne.mockResolvedValue(attempt);

      const callOrder: string[] = [];
      const managerMock = {
        findOne: jest.fn().mockResolvedValue(attempt),
      };
      dataSourceMock.transaction.mockImplementation(async (cb) => {
        const res = await cb(managerMock);
        callOrder.push('tx_complete');
        return res;
      });
      competencyProfileServiceMock.processGradedAttempt.mockImplementation(async () => {
        callOrder.push('competency_called');
        return true;
      });

      const result = await serviceWithHook.submitAttempt('user-1', 'att-hook-1');

      expect(result.attemptId).toBe('att-hook-1');
      expect(callOrder).toEqual(['tx_complete', 'competency_called']);
      expect(competencyProfileServiceMock.processGradedAttempt).toHaveBeenCalledTimes(1);
      expect(competencyProfileServiceMock.processGradedAttempt).toHaveBeenCalledWith('att-hook-1');
    });

    it('submitAttempt isolates processGradedAttempt error and still returns valid SubmitExamAttemptResponseDto', async () => {
      const nowMs = Date.now();
      const attempt = new ExamAttempt();
      attempt.id = 'att-hook-err';
      attempt.userId = 'user-1';
      attempt.status = ExamAttemptStatus.IN_PROGRESS;
      attempt.startedAt = new Date(nowMs - 600 * 1000);
      attempt.expiresAt = new Date(nowMs + 600 * 1000);
      attemptRepoMock.findOne.mockResolvedValue(attempt);

      const managerMock = {
        findOne: jest.fn().mockResolvedValue(attempt),
      };
      dataSourceMock.transaction.mockImplementation(async (cb) => cb(managerMock));
      competencyProfileServiceMock.processGradedAttempt.mockRejectedValueOnce(
        new Error('Transient competency DB timeout'),
      );

      const result = await serviceWithHook.submitAttempt('user-1', 'att-hook-err');

      expect(result.attemptId).toBe('att-hook-err');
      expect(result.status).toBe(ExamAttemptStatus.SUBMITTED);
      expect(result.totalScore).toBe(750);
      expect(competencyProfileServiceMock.processGradedAttempt).toHaveBeenCalledWith(
        'att-hook-err',
      );
    });

    it('handleAutoSubmitExpiredAttempts calls processGradedAttempt AFTER TX when didSubmit=true, skips when didSubmit=false, and isolates hook errors', async () => {
      const batchQbMock = {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        getMany: jest
          .fn()
          .mockResolvedValueOnce([{ id: 'att-cron-1' }, { id: 'att-cron-2' }])
          .mockResolvedValueOnce([]),
      };
      attemptRepoMock.createQueryBuilder.mockReturnValue(batchQbMock);

      const startedAt = new Date('2026-11-15T07:00:00.000Z');
      const expiresAt = new Date('2026-11-15T08:00:00.000Z');
      const exp1 = new ExamAttempt();
      exp1.id = 'att-cron-1';
      exp1.status = ExamAttemptStatus.IN_PROGRESS;
      exp1.startedAt = startedAt;
      exp1.expiresAt = expiresAt;

      const callOrder: string[] = [];
      let txCount = 0;
      dataSourceMock.transaction.mockImplementation(async (cb) => {
        txCount++;
        const currentAttempt = txCount === 1 ? exp1 : null; // 2nd candidate skipped -> didSubmit=false
        const lockQb = {
          setLock: jest.fn().mockReturnThis(),
          setOnLocked: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          getOne: jest.fn().mockResolvedValue(currentAttempt),
        };
        const manager = {
          getRepository: jest.fn().mockReturnValue({
            createQueryBuilder: jest.fn().mockReturnValue(lockQb),
          }),
        };
        const res = await cb(manager);
        callOrder.push(`tx_complete:${txCount}`);
        return res;
      });

      competencyProfileServiceMock.processGradedAttempt.mockImplementation(
        async (attemptId: string) => {
          callOrder.push(`competency_called:${attemptId}`);
          throw new Error('Transient cron competency failure');
        },
      );

      const summary = await serviceWithHook.handleAutoSubmitExpiredAttempts();

      expect(summary).toEqual({
        processed: 2,
        succeeded: 1,
        failed: 0,
      });
      expect(callOrder).toEqual(['tx_complete:1', 'competency_called:att-cron-1', 'tx_complete:2']);
      expect(competencyProfileServiceMock.processGradedAttempt).toHaveBeenCalledTimes(1);
      expect(competencyProfileServiceMock.processGradedAttempt).toHaveBeenCalledWith('att-cron-1');
    });
  });
});
