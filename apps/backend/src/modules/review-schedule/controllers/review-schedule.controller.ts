import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { UserRole } from '../../../common/enums/user-role.enum';
import { RolesGuard } from '../../../common/guards/roles.guard';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { ThrottlePolicy } from '../../../common/rate-limit/decorators/throttle-policy.decorator';
import { PolicyThrottlerGuard } from '../../../common/rate-limit/guards/policy-throttler.guard';
import { AdaptivePracticeSessionResponseDto } from '../../adaptive-practice/dto/response/adaptive-practice-session-response.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import {
  ApiGetMyReviewSchedulesDoc,
  ApiReviewScheduleControllerDoc,
  ApiStartReviewSessionDoc,
  ApiUpdateReviewScheduleStatusDoc,
} from '../docs/review-schedule.doc';
import { QueryReviewScheduleDto } from '../dto/request/query-review-schedule.dto';
import { StartReviewSessionDto } from '../dto/request/start-review-session.dto';
import { UpdateReviewScheduleStatusDto } from '../dto/request/update-review-schedule-status.dto';
import {
  ReviewScheduleItemResponseDto,
  ReviewScheduleListResponseDto,
} from '../dto/response/review-schedule-response.dto';
import { ReviewScheduleService } from '../services/review-schedule.service';

@ApiTags('Review Schedules')
@ApiReviewScheduleControllerDoc()
@UseGuards(JwtAuthGuard, RolesGuard, PolicyThrottlerGuard)
@Roles(UserRole.STUDENT)
@Controller('review-schedules')
export class ReviewScheduleController {
  constructor(private readonly reviewScheduleService: ReviewScheduleService) {}

  @Get('me')
  @ThrottlePolicy('questionsSearch')
  @ApiGetMyReviewSchedulesDoc()
  async getMySchedules(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryReviewScheduleDto,
  ): Promise<ReviewScheduleListResponseDto> {
    return this.reviewScheduleService.getMySchedules(user.id, query);
  }

  @Post('start-review')
  @ThrottlePolicy('examsMutate')
  @ApiStartReviewSessionDoc()
  async startReviewSession(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: StartReviewSessionDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AdaptivePracticeSessionResponseDto> {
    const { session, isResumed } = await this.reviewScheduleService.startReviewSession(
      user.id,
      dto,
    );
    res.status(isResumed ? HttpStatus.OK : HttpStatus.CREATED);
    return session;
  }

  @Patch(':id/status')
  @ThrottlePolicy('profileManage')
  @ApiUpdateReviewScheduleStatusDoc()
  async updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) scheduleId: string,
    @Body() dto: UpdateReviewScheduleStatusDto,
  ): Promise<ReviewScheduleItemResponseDto> {
    return this.reviewScheduleService.updateStatus(user.id, scheduleId, dto);
  }
}
