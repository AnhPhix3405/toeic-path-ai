import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import {
  ApiAbandonAdaptiveSessionDoc,
  ApiAdaptivePracticeControllerDoc,
  ApiCompleteAdaptiveSessionDoc,
  ApiGetAdaptiveHistoryDoc,
  ApiGetAdaptiveSessionDoc,
  ApiStartAdaptiveSessionDoc,
  ApiSubmitAdaptiveAnswerDoc,
} from '../docs/adaptive-practice.doc';
import { QueryAdaptiveHistoryDto } from '../dto/request/query-adaptive-history.dto';
import { StartAdaptivePracticeDto } from '../dto/request/start-adaptive-practice.dto';
import { SubmitAdaptiveAnswerDto } from '../dto/request/submit-adaptive-answer.dto';
import { AdaptiveAnswerFeedbackResponseDto } from '../dto/response/adaptive-answer-feedback-response.dto';
import { PaginatedAdaptiveHistoryResponseDto } from '../dto/response/adaptive-practice-history-response.dto';
import { AdaptivePracticeSessionResponseDto } from '../dto/response/adaptive-practice-session-response.dto';
import { AdaptivePracticeSummaryResponseDto } from '../dto/response/adaptive-practice-summary-response.dto';
import { AdaptivePracticeStatus } from '../enums/adaptive-practice-status.enum';
import { AdaptivePracticeService } from '../services/adaptive-practice.service';

@ApiTags('Adaptive Practice')
@ApiAdaptivePracticeControllerDoc()
@UseGuards(JwtAuthGuard, RolesGuard, PolicyThrottlerGuard)
@Roles(UserRole.STUDENT)
@Controller('adaptive-practice/sessions')
export class AdaptivePracticeController {
  constructor(private readonly adaptivePracticeService: AdaptivePracticeService) {}

  // Static route MUST stay above dynamic :id route
  @Get('history')
  @ThrottlePolicy('questionsSearch')
  @ApiGetAdaptiveHistoryDoc()
  async getHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryAdaptiveHistoryDto,
  ): Promise<PaginatedAdaptiveHistoryResponseDto> {
    return this.adaptivePracticeService.getHistory(user.id, query);
  }

  @Post()
  @ThrottlePolicy('examsMutate')
  @ApiStartAdaptiveSessionDoc()
  async startSession(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: StartAdaptivePracticeDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AdaptivePracticeSessionResponseDto> {
    const { session, isResumed } = await this.adaptivePracticeService.startSession(user.id, dto);
    res.status(isResumed ? HttpStatus.OK : HttpStatus.CREATED);
    return session;
  }

  @Get(':id')
  @ThrottlePolicy('questionsSearch')
  @ApiGetAdaptiveSessionDoc()
  async getSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) sessionId: string,
  ): Promise<AdaptivePracticeSessionResponseDto> {
    return this.adaptivePracticeService.getSession(user.id, sessionId);
  }

  @Post(':id/items/:itemId/answer')
  @HttpCode(HttpStatus.OK)
  @ThrottlePolicy('examAnswerSave')
  @ApiSubmitAdaptiveAnswerDoc()
  async submitAnswer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) sessionId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: SubmitAdaptiveAnswerDto,
  ): Promise<AdaptiveAnswerFeedbackResponseDto> {
    return this.adaptivePracticeService.submitAnswer(user.id, sessionId, itemId, dto);
  }

  @Post(':id/complete')
  @HttpCode(HttpStatus.OK)
  @ThrottlePolicy('examsMutate')
  @ApiCompleteAdaptiveSessionDoc()
  async completeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) sessionId: string,
  ): Promise<AdaptivePracticeSummaryResponseDto> {
    return this.adaptivePracticeService.completeSession(user.id, sessionId);
  }

  @Post(':id/abandon')
  @HttpCode(HttpStatus.OK)
  @ThrottlePolicy('examsMutate')
  @ApiAbandonAdaptiveSessionDoc()
  async abandonSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) sessionId: string,
  ): Promise<{ sessionId: string; status: AdaptivePracticeStatus }> {
    return this.adaptivePracticeService.abandonSession(user.id, sessionId);
  }
}
