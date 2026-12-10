import { HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { ROLES_KEY } from '../../../common/decorators/roles.decorator';
import { UserRole } from '../../../common/enums/user-role.enum';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { THROTTLE_POLICY } from '../../../common/rate-limit/rate-limit.constants';
import { ReviewScheduleStatus } from '../enums/review-schedule-status.enum';
import { ReviewScheduleService } from '../services/review-schedule.service';
import { ReviewScheduleController } from './review-schedule.controller';

describe('ReviewScheduleController', () => {
  const user: AuthenticatedUser = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'student@toeic.test',
    role: UserRole.STUDENT,
    sessionId: 'sess-auth-1',
  };

  let mockService: {
    getMySchedules: jest.Mock;
    startReviewSession: jest.Mock;
    updateStatus: jest.Mock;
  };
  let controller: ReviewScheduleController;

  beforeEach(() => {
    mockService = {
      getMySchedules: jest.fn().mockResolvedValue({ items: [], total: 0 }),
      startReviewSession: jest.fn(),
      updateStatus: jest
        .fn()
        .mockResolvedValue({ id: 'r1', status: ReviewScheduleStatus.SUSPENDED }),
    };
    controller = new ReviewScheduleController(mockService as unknown as ReviewScheduleService);
  });

  it('enforces @Roles(STUDENT) and @ThrottlePolicy (#1003) on all 3 endpoints', () => {
    expect(Reflect.getMetadata(ROLES_KEY, ReviewScheduleController)).toEqual([UserRole.STUDENT]);

    const proto = ReviewScheduleController.prototype;
    expect(Reflect.getMetadata(THROTTLE_POLICY, proto.getMySchedules)).toBe('questionsSearch');
    expect(Reflect.getMetadata(THROTTLE_POLICY, proto.startReviewSession)).toBe('examsMutate');
    expect(Reflect.getMetadata(THROTTLE_POLICY, proto.updateStatus)).toBe('profileManage');
  });

  it('sets dynamic HTTP 201 / 200 on start-review and delegates all endpoints with user.id', async () => {
    const res = { status: jest.fn() } as unknown as Response;

    mockService.startReviewSession.mockResolvedValueOnce({
      session: { id: 's1' },
      isResumed: false,
    });
    await controller.startReviewSession(user, { targetQuestionCount: 10 }, res);
    expect(res.status).toHaveBeenCalledWith(HttpStatus.CREATED);

    mockService.startReviewSession.mockResolvedValueOnce({
      session: { id: 's1' },
      isResumed: true,
    });
    await controller.startReviewSession(
      user,
      { targetQuestionCount: 10, resumeIfActive: true },
      res,
    );
    expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);

    await controller.getMySchedules(user, { bucket: 'due', page: 1, limit: 10 });
    expect(mockService.getMySchedules).toHaveBeenCalledWith(user.id, {
      bucket: 'due',
      page: 1,
      limit: 10,
    });

    await controller.updateStatus(user, 'r1', { status: ReviewScheduleStatus.SUSPENDED });
    expect(mockService.updateStatus).toHaveBeenCalledWith(user.id, 'r1', {
      status: ReviewScheduleStatus.SUSPENDED,
    });
  });
});
