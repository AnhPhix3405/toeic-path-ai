import { ROLES_KEY } from '../../../common/decorators/roles.decorator';
import { UserRole } from '../../../common/enums/user-role.enum';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { THROTTLE_POLICY } from '../../../common/rate-limit/rate-limit.constants';
import { StudentDashboardService } from '../services/student-dashboard.service';
import { StudentDashboardController } from './student-dashboard.controller';

describe('StudentDashboardController', () => {
  const user: AuthenticatedUser = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'student@toeic.test',
    role: UserRole.STUDENT,
    sessionId: 'sess-auth-1',
  };

  it('enforces @Roles(STUDENT), @ThrottlePolicy(catalogRead) (#1003), and delegates with user.id', async () => {
    expect(Reflect.getMetadata(ROLES_KEY, StudentDashboardController)).toEqual([UserRole.STUDENT]);
    expect(
      Reflect.getMetadata(
        THROTTLE_POLICY,
        StudentDashboardController.prototype.getStudentDashboard,
      ),
    ).toBe('catalogRead');

    const mockService = {
      getStudentDashboard: jest.fn().mockResolvedValue({ recentActivities: [] }),
    };
    const controller = new StudentDashboardController(
      mockService as unknown as StudentDashboardService,
    );

    const result = await controller.getStudentDashboard(user);
    expect(mockService.getStudentDashboard).toHaveBeenCalledWith(user.id);
    expect(result).toEqual({ recentActivities: [] });
  });
});
