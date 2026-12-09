import { HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { ROLES_KEY } from '../../../common/decorators/roles.decorator';
import { UserRole } from '../../../common/enums/user-role.enum';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { THROTTLE_POLICY } from '../../../common/rate-limit/rate-limit.constants';
import { AdaptivePracticeMode } from '../enums/adaptive-practice-mode.enum';
import { AdaptivePracticeStatus } from '../enums/adaptive-practice-status.enum';
import { AdaptivePracticeService } from '../services/adaptive-practice.service';
import { AdaptivePracticeController } from './adaptive-practice.controller';

describe('AdaptivePracticeController', () => {
  const user: AuthenticatedUser = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'student@toeic.test',
    role: UserRole.STUDENT,
    sessionId: 'sess-auth-1',
  };

  let mockService: {
    getHistory: jest.Mock;
    startSession: jest.Mock;
    getSession: jest.Mock;
    submitAnswer: jest.Mock;
    completeSession: jest.Mock;
    abandonSession: jest.Mock;
  };
  let controller: AdaptivePracticeController;

  beforeEach(() => {
    mockService = {
      getHistory: jest
        .fn()
        .mockResolvedValue({ items: [], total: 0, page: 1, limit: 10, totalPages: 0 }),
      startSession: jest.fn(),
      getSession: jest.fn().mockResolvedValue({ id: 's1' }),
      submitAnswer: jest.fn().mockResolvedValue({ isCorrect: true }),
      completeSession: jest
        .fn()
        .mockResolvedValue({ sessionId: 's1', status: AdaptivePracticeStatus.COMPLETED }),
      abandonSession: jest
        .fn()
        .mockResolvedValue({ sessionId: 's1', status: AdaptivePracticeStatus.ABANDONED }),
    };
    controller = new AdaptivePracticeController(mockService as unknown as AdaptivePracticeService);
  });

  it('enforces @Roles(STUDENT) and @ThrottlePolicy (#1003) on all 6 endpoints', () => {
    const roles = Reflect.getMetadata(ROLES_KEY, AdaptivePracticeController) as UserRole[];
    expect(roles).toEqual([UserRole.STUDENT]);

    const proto = AdaptivePracticeController.prototype;
    expect(Reflect.getMetadata(THROTTLE_POLICY, proto.getHistory)).toBe('questionsSearch');
    expect(Reflect.getMetadata(THROTTLE_POLICY, proto.startSession)).toBe('examsMutate');
    expect(Reflect.getMetadata(THROTTLE_POLICY, proto.getSession)).toBe('questionsSearch');
    expect(Reflect.getMetadata(THROTTLE_POLICY, proto.submitAnswer)).toBe('examAnswerSave');
    expect(Reflect.getMetadata(THROTTLE_POLICY, proto.completeSession)).toBe('examsMutate');
    expect(Reflect.getMetadata(THROTTLE_POLICY, proto.abandonSession)).toBe('examsMutate');
  });

  it('sets HTTP 201 on new session and HTTP 200 on resumed session', async () => {
    const res = { status: jest.fn() } as unknown as Response;

    mockService.startSession.mockResolvedValueOnce({ session: { id: 'new-1' }, isResumed: false });
    await controller.startSession(
      user,
      { mode: AdaptivePracticeMode.DAILY_RECOMMENDED, targetQuestionCount: 10 },
      res,
    );
    expect(res.status).toHaveBeenCalledWith(HttpStatus.CREATED);

    mockService.startSession.mockResolvedValueOnce({ session: { id: 'old-1' }, isResumed: true });
    await controller.startSession(
      user,
      {
        mode: AdaptivePracticeMode.DAILY_RECOMMENDED,
        targetQuestionCount: 10,
        resumeIfActive: true,
      },
      res,
    );
    expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
  });

  it('delegates history, detail, answer, complete, and abandon with current user id', async () => {
    await controller.getHistory(user, { page: 1, limit: 10 });
    expect(mockService.getHistory).toHaveBeenCalledWith(user.id, { page: 1, limit: 10 });

    await controller.getSession(user, 's1');
    expect(mockService.getSession).toHaveBeenCalledWith(user.id, 's1');

    await controller.submitAnswer(user, 's1', 'i1', {
      selectedOptionId: 'o1',
      timeSpentSeconds: 5,
    });
    expect(mockService.submitAnswer).toHaveBeenCalledWith(user.id, 's1', 'i1', {
      selectedOptionId: 'o1',
      timeSpentSeconds: 5,
    });

    await controller.completeSession(user, 's1');
    expect(mockService.completeSession).toHaveBeenCalledWith(user.id, 's1');

    await controller.abandonSession(user, 's1');
    expect(mockService.abandonSession).toHaveBeenCalledWith(user.id, 's1');
  });
});
