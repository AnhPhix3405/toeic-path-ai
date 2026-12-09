import { Body, Controller, Get, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { UserRole } from '../../../common/enums/user-role.enum';
import { RolesGuard } from '../../../common/guards/roles.guard';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { ThrottlePolicy } from '../../../common/rate-limit/decorators/throttle-policy.decorator';
import { PolicyThrottlerGuard } from '../../../common/rate-limit/guards/policy-throttler.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { ExamAttemptSummaryResponseDto } from '../../exam-attempts/dto/response/exam-attempt-summary-response.dto';
import {
  ApiGetPlacementTestStatusDoc,
  ApiPlacementTestsControllerDoc,
  ApiStartPlacementTestDoc,
} from '../docs/placement-tests.doc';
import { StartPlacementTestDto } from '../dto/request/start-placement-test.dto';
import { PlacementTestStatusResponseDto } from '../dto/response/placement-test-status-response.dto';
import { PlacementTestsService } from '../services/placement-tests.service';

const MAX_IP_ADDRESS_LENGTH = 50;

@ApiTags('Placement Tests')
@ApiPlacementTestsControllerDoc()
@UseGuards(JwtAuthGuard, RolesGuard, PolicyThrottlerGuard)
@Roles(UserRole.STUDENT)
@Controller('placement-tests')
export class PlacementTestsController {
  constructor(private readonly placementTestsService: PlacementTestsService) {}

  @Get('status')
  @ThrottlePolicy('questionsSearch')
  @ApiGetPlacementTestStatusDoc()
  async getStatus(@CurrentUser() user: AuthenticatedUser): Promise<PlacementTestStatusResponseDto> {
    return this.placementTestsService.getStatus(user.id);
  }

  @Post('start')
  @ThrottlePolicy('examsMutate')
  @ApiStartPlacementTestDoc()
  async startPlacementTest(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: StartPlacementTestDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ExamAttemptSummaryResponseDto> {
    const ipAddress = this.extractClientIp(req);
    const result = await this.placementTestsService.startPlacementTest(user.id, dto, ipAddress);

    if (result.isResumed) {
      res.status(HttpStatus.OK);
    } else {
      res.status(HttpStatus.CREATED);
    }

    return result;
  }

  private extractClientIp(req: Request): string | undefined {
    const forwarded = req.headers['x-forwarded-for'];
    const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    const firstHop = raw?.split(',')[0]?.trim();
    const candidate = firstHop || req.ip?.trim();
    return candidate ? candidate.slice(0, MAX_IP_ADDRESS_LENGTH) : undefined;
  }
}
