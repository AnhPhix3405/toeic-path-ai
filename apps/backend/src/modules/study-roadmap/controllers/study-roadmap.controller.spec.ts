import { ROLES_KEY } from '../../../common/decorators/roles.decorator';
import { UserRole } from '../../../common/enums/user-role.enum';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { THROTTLE_POLICY } from '../../../common/rate-limit/rate-limit.constants';
import { RoadmapItemStatus } from '../enums/roadmap-item-status.enum';
import { StudyRoadmapService } from '../services/study-roadmap.service';
import { StudyRoadmapController } from './study-roadmap.controller';

describe('StudyRoadmapController', () => {
  const user: AuthenticatedUser = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'student@toeic.test',
    role: UserRole.STUDENT,
    sessionId: 'sess-auth-1',
  };

  let mockService: {
    getMyRoadmap: jest.Mock;
    generateRoadmap: jest.Mock;
    updateItemStatus: jest.Mock;
    rebalanceRoadmap: jest.Mock;
  };
  let controller: StudyRoadmapController;

  beforeEach(() => {
    mockService = {
      getMyRoadmap: jest.fn().mockResolvedValue({ hasRoadmap: false, roadmap: null }),
      generateRoadmap: jest.fn().mockResolvedValue({ hasRoadmap: true }),
      updateItemStatus: jest.fn().mockResolvedValue({ hasRoadmap: true }),
      rebalanceRoadmap: jest.fn().mockResolvedValue({ hasRoadmap: true }),
    };
    controller = new StudyRoadmapController(mockService as unknown as StudyRoadmapService);
  });

  it('enforces @Roles(STUDENT) and @ThrottlePolicy (#1003) on all 4 endpoints', () => {
    expect(Reflect.getMetadata(ROLES_KEY, StudyRoadmapController)).toEqual([UserRole.STUDENT]);

    const proto = StudyRoadmapController.prototype;
    expect(Reflect.getMetadata(THROTTLE_POLICY, proto.getMyRoadmap)).toBe('catalogRead');
    expect(Reflect.getMetadata(THROTTLE_POLICY, proto.generateRoadmap)).toBe('examsMutate');
    expect(Reflect.getMetadata(THROTTLE_POLICY, proto.updateItemStatus)).toBe('profileManage');
    expect(Reflect.getMetadata(THROTTLE_POLICY, proto.rebalanceRoadmap)).toBe('examsMutate');
  });

  it('delegates all 4 endpoints with authenticated user id', async () => {
    await controller.getMyRoadmap(user);
    expect(mockService.getMyRoadmap).toHaveBeenCalledWith(user.id);

    await controller.generateRoadmap(user, { durationWeeks: 4 });
    expect(mockService.generateRoadmap).toHaveBeenCalledWith(user.id, { durationWeeks: 4 });

    await controller.updateItemStatus(user, 'item-1', {
      status: RoadmapItemStatus.COMPLETED,
      version: 1,
    });
    expect(mockService.updateItemStatus).toHaveBeenCalledWith(user.id, 'item-1', {
      status: RoadmapItemStatus.COMPLETED,
      version: 1,
    });

    await controller.rebalanceRoadmap(user);
    expect(mockService.rebalanceRoadmap).toHaveBeenCalledWith(user.id);
  });
});
