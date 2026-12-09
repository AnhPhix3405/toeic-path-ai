import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ROLES_KEY } from '../../../common/decorators/roles.decorator';
import { UserRole } from '../../../common/enums/user-role.enum';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { THROTTLE_POLICY } from '../../../common/rate-limit/rate-limit.constants';
import { UpsertLearningGoalDto } from '../dto/request/upsert-learning-goal.dto';
import { LearningGoalResponseDto } from '../dto/response/learning-goal-response.dto';
import { LearningFocusMode } from '../enums/learning-focus-mode.enum';
import { LearningGoalsService } from '../services/learning-goals.service';
import { LearningGoalsController } from './learning-goals.controller';

describe('LearningGoalsController (UC07)', () => {
  let controller: LearningGoalsController;
  let mockService: {
    getMyGoal: jest.Mock;
    upsertMyGoal: jest.Mock;
  };

  const mockStudent: AuthenticatedUser = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'student@toeicpath.ai',
    role: UserRole.STUDENT,
  };

  beforeEach(() => {
    mockService = {
      getMyGoal: jest.fn(),
      upsertMyGoal: jest.fn(),
    };

    controller = new LearningGoalsController(mockService as unknown as LearningGoalsService);
  });

  it('delegates getMyGoal and upsertMyGoal with authenticated student id and dto', async () => {
    const responseDto = { hasGoal: false, goal: null } as LearningGoalResponseDto;
    mockService.getMyGoal.mockResolvedValueOnce(responseDto);
    mockService.upsertMyGoal.mockResolvedValueOnce(responseDto);

    await expect(controller.getMyGoal(mockStudent)).resolves.toBe(responseDto);
    expect(mockService.getMyGoal).toHaveBeenCalledWith(mockStudent.id);

    const dto: UpsertLearningGoalDto = {
      targetScore: 750,
      currentScore: 550,
      targetExamDate: '2027-06-30',
      dailyStudyMinutes: 45,
      weeklyStudyDays: 5,
      focusMode: LearningFocusMode.BALANCED,
    };
    await expect(controller.upsertMyGoal(mockStudent, dto)).resolves.toBe(responseDto);
    expect(mockService.upsertMyGoal).toHaveBeenCalledWith(mockStudent.id, dto);
  });

  it('enforces @Roles(UserRole.STUDENT) on controller and @ThrottlePolicy(catalogRead / profileManage) on endpoints', () => {
    const controllerRoles = Reflect.getMetadata(ROLES_KEY, LearningGoalsController) as
      UserRole[] | undefined;
    expect(controllerRoles).toEqual([UserRole.STUDENT]);

    const getPolicy = Reflect.getMetadata(
      THROTTLE_POLICY,
      LearningGoalsController.prototype.getMyGoal,
    ) as string | undefined;
    const putPolicy = Reflect.getMetadata(
      THROTTLE_POLICY,
      LearningGoalsController.prototype.upsertMyGoal,
    ) as string | undefined;

    expect(getPolicy).toBe('catalogRead');
    expect(putPolicy).toBe('profileManage');
  });

  it('validates UpsertLearningGoalDto structural constraints and nullable resets', async () => {
    const validDto = plainToInstance(UpsertLearningGoalDto, {
      targetScore: 700,
      currentScore: null,
      targetExamDate: null,
      dailyStudyMinutes: 45,
      weeklyStudyDays: 5,
      focusMode: LearningFocusMode.BALANCED,
    });
    expect(await validate(validDto)).toHaveLength(0);

    const invalidMinutesLow = plainToInstance(UpsertLearningGoalDto, {
      targetScore: 700,
      dailyStudyMinutes: 10,
    });
    expect(
      (await validate(invalidMinutesLow)).some((e) => e.property === 'dailyStudyMinutes'),
    ).toBe(true);

    const invalidMinutesHigh = plainToInstance(UpsertLearningGoalDto, {
      targetScore: 700,
      dailyStudyMinutes: 400,
    });
    expect(
      (await validate(invalidMinutesHigh)).some((e) => e.property === 'dailyStudyMinutes'),
    ).toBe(true);

    const invalidDays = plainToInstance(UpsertLearningGoalDto, {
      targetScore: 700,
      weeklyStudyDays: 8,
    });
    expect((await validate(invalidDays)).some((e) => e.property === 'weeklyStudyDays')).toBe(true);

    const invalidFocus = plainToInstance(UpsertLearningGoalDto, {
      targetScore: 700,
      focusMode: 'speaking',
    });
    expect((await validate(invalidFocus)).some((e) => e.property === 'focusMode')).toBe(true);
  });
});
