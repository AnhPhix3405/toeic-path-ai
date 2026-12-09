import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ROLES_KEY } from '../../../common/decorators/roles.decorator';
import { UserRole } from '../../../common/enums/user-role.enum';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { THROTTLE_POLICY } from '../../../common/rate-limit/rate-limit.constants';
import { QueryCompetencyHistoryDto } from '../dto/request/query-competency-history.dto';
import { PaginatedCompetencyHistoryResponseDto } from '../dto/response/competency-history-response.dto';
import { CompetencyProfileResponseDto } from '../dto/response/competency-profile-response.dto';
import { CompetencyProfileService } from '../services/competency-profile.service';
import { CompetencyProfileController } from './competency-profile.controller';

describe('CompetencyProfileController', () => {
  let controller: CompetencyProfileController;
  let mockService: {
    getMyProfile: jest.Mock;
    getMyHistory: jest.Mock;
  };

  const mockStudent: AuthenticatedUser = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'student@toeicpath.ai',
    role: UserRole.STUDENT,
  };

  beforeEach(() => {
    mockService = {
      getMyProfile: jest.fn(),
      getMyHistory: jest.fn(),
    };

    controller = new CompetencyProfileController(
      mockService as unknown as CompetencyProfileService,
    );
  });

  it('delegates getMyProfile and getMyHistory with authenticated student id and query', async () => {
    const profileDto = { isInitialized: false } as CompetencyProfileResponseDto;
    const historyDto = {
      items: [],
      total: 0,
      page: 1,
      limit: 10,
      totalPages: 0,
    } as PaginatedCompetencyHistoryResponseDto;

    mockService.getMyProfile.mockResolvedValueOnce(profileDto);
    mockService.getMyHistory.mockResolvedValueOnce(historyDto);

    await expect(controller.getMyProfile(mockStudent)).resolves.toBe(profileDto);
    expect(mockService.getMyProfile).toHaveBeenCalledWith(mockStudent.id);

    const query: QueryCompetencyHistoryDto = { page: 2, limit: 20 };
    await expect(controller.getMyHistory(mockStudent, query)).resolves.toBe(historyDto);
    expect(mockService.getMyHistory).toHaveBeenCalledWith(mockStudent.id, query);
  });

  it('enforces @Roles(UserRole.STUDENT) on controller and @ThrottlePolicy(questionsSearch) on both endpoints', () => {
    const controllerRoles = Reflect.getMetadata(ROLES_KEY, CompetencyProfileController) as
      UserRole[] | undefined;
    expect(controllerRoles).toEqual([UserRole.STUDENT]);

    const profilePolicy = Reflect.getMetadata(
      THROTTLE_POLICY,
      CompetencyProfileController.prototype.getMyProfile,
    ) as string | undefined;
    const historyPolicy = Reflect.getMetadata(
      THROTTLE_POLICY,
      CompetencyProfileController.prototype.getMyHistory,
    ) as string | undefined;

    expect(profilePolicy).toBe('questionsSearch');
    expect(historyPolicy).toBe('questionsSearch');
  });

  it('validates QueryCompetencyHistoryDto bounds (accepts limit=50, rejects limit=51 and page=0)', async () => {
    const validDto = plainToInstance(QueryCompetencyHistoryDto, { page: '1', limit: '50' });
    const validErrors = await validate(validDto);
    expect(validErrors).toHaveLength(0);
    expect(validDto.page).toBe(1);
    expect(validDto.limit).toBe(50);

    const invalidLimitDto = plainToInstance(QueryCompetencyHistoryDto, { page: '1', limit: '51' });
    const invalidLimitErrors = await validate(invalidLimitDto);
    expect(invalidLimitErrors.some((e) => e.property === 'limit')).toBe(true);

    const invalidPageDto = plainToInstance(QueryCompetencyHistoryDto, { page: '0', limit: '10' });
    const invalidPageErrors = await validate(invalidPageDto);
    expect(invalidPageErrors.some((e) => e.property === 'page')).toBe(true);
  });
});
