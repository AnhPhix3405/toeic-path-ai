import 'reflect-metadata';
import { HttpStatus } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Request, Response } from 'express';
import { ROLES_KEY } from '../../../common/decorators/roles.decorator';
import { UserRole } from '../../../common/enums/user-role.enum';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { THROTTLE_POLICY } from '../../../common/rate-limit/rate-limit.constants';
import { ExamAttemptSummaryResponseDto } from '../../exam-attempts/dto/response/exam-attempt-summary-response.dto';
import { StartPlacementTestDto } from '../dto/request/start-placement-test.dto';
import { PlacementTestStatusResponseDto } from '../dto/response/placement-test-status-response.dto';
import { PlacementTestsService } from '../services/placement-tests.service';
import { PlacementTestsController } from './placement-tests.controller';

describe('PlacementTestsController (UC08)', () => {
  let controller: PlacementTestsController;
  let mockService: {
    getStatus: jest.Mock;
    startPlacementTest: jest.Mock;
  };

  const mockStudent: AuthenticatedUser = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'student@toeicpath.ai',
    role: UserRole.STUDENT,
  };

  beforeEach(() => {
    mockService = {
      getStatus: jest.fn(),
      startPlacementTest: jest.fn(),
    };

    controller = new PlacementTestsController(mockService as unknown as PlacementTestsService);
  });

  it('delegates getStatus and sets dynamic HTTP 201 (new) vs 200 (resumed) on startPlacementTest', async () => {
    const statusDto = { hasCompletedPlacement: false } as PlacementTestStatusResponseDto;
    mockService.getStatus.mockResolvedValueOnce(statusDto);

    await expect(controller.getStatus(mockStudent)).resolves.toBe(statusDto);
    expect(mockService.getStatus).toHaveBeenCalledWith(mockStudent.id);

    const mockRes = { status: jest.fn() };
    const mockReq = { headers: {}, ip: '127.0.0.1' };

    const createdResult = { attemptId: 'att-1', isResumed: false } as ExamAttemptSummaryResponseDto;
    mockService.startPlacementTest.mockResolvedValueOnce(createdResult);
    await expect(
      controller.startPlacementTest(
        mockStudent,
        {},
        mockReq as unknown as Request,
        mockRes as unknown as Response,
      ),
    ).resolves.toBe(createdResult);
    expect(mockRes.status).toHaveBeenCalledWith(HttpStatus.CREATED);

    const resumedResult = { attemptId: 'att-1', isResumed: true } as ExamAttemptSummaryResponseDto;
    mockService.startPlacementTest.mockResolvedValueOnce(resumedResult);
    await expect(
      controller.startPlacementTest(
        mockStudent,
        {},
        mockReq as unknown as Request,
        mockRes as unknown as Response,
      ),
    ).resolves.toBe(resumedResult);
    expect(mockRes.status).toHaveBeenCalledWith(HttpStatus.OK);
  });

  it('extracts first-hop x-forwarded-for IP, trims, and caps at 50 chars (R1)', async () => {
    const mockRes = { status: jest.fn() };
    const summaryDto = { attemptId: 'att-1', isResumed: false } as ExamAttemptSummaryResponseDto;
    mockService.startPlacementTest.mockResolvedValue(summaryDto);

    // Multi-hop x-forwarded-for > 50 chars -> takes first hop cleanly
    const multiHopReq = {
      headers: {
        'x-forwarded-for': ' 203.0.113.10 , 198.51.100.2, 10.0.0.1, 172.16.0.1, 192.0.2.1',
      },
      ip: '127.0.0.1',
    };
    await controller.startPlacementTest(
      mockStudent,
      {},
      multiHopReq as unknown as Request,
      mockRes as unknown as Response,
    );
    expect(mockService.startPlacementTest).toHaveBeenLastCalledWith(
      mockStudent.id,
      {},
      '203.0.113.10',
    );

    // Oversized single value -> capped at 50 chars
    const oversizedIp = 'a'.repeat(80);
    const oversizedReq = {
      headers: { 'x-forwarded-for': [oversizedIp] },
      ip: '127.0.0.1',
    };
    await controller.startPlacementTest(
      mockStudent,
      {},
      oversizedReq as unknown as Request,
      mockRes as unknown as Response,
    );
    expect(mockService.startPlacementTest).toHaveBeenLastCalledWith(
      mockStudent.id,
      {},
      'a'.repeat(50),
    );
  });

  it('enforces @Roles(UserRole.STUDENT) and @ThrottlePolicy(questionsSearch / examsMutate)', () => {
    const controllerRoles = Reflect.getMetadata(ROLES_KEY, PlacementTestsController) as
      UserRole[] | undefined;
    expect(controllerRoles).toEqual([UserRole.STUDENT]);

    const statusPolicy = Reflect.getMetadata(
      THROTTLE_POLICY,
      PlacementTestsController.prototype.getStatus,
    ) as string | undefined;
    const startPolicy = Reflect.getMetadata(
      THROTTLE_POLICY,
      PlacementTestsController.prototype.startPlacementTest,
    ) as string | undefined;

    expect(statusPolicy).toBe('questionsSearch');
    expect(startPolicy).toBe('examsMutate');
  });

  it('validates StartPlacementTestDto examId as optional UUID v4', async () => {
    const emptyDto = plainToInstance(StartPlacementTestDto, {});
    expect(await validate(emptyDto)).toHaveLength(0);

    const validUuidDto = plainToInstance(StartPlacementTestDto, {
      examId: '33333333-3333-4333-8333-333333333331',
    });
    expect(await validate(validUuidDto)).toHaveLength(0);

    const invalidDto = plainToInstance(StartPlacementTestDto, { examId: 'not-a-uuid' });
    expect((await validate(invalidDto)).some((e) => e.property === 'examId')).toBe(true);
  });
});
