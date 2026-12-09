import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { UserRole } from '../../../common/enums/user-role.enum';
import { RolesGuard } from '../../../common/guards/roles.guard';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { ThrottlePolicy } from '../../../common/rate-limit/decorators/throttle-policy.decorator';
import { PolicyThrottlerGuard } from '../../../common/rate-limit/guards/policy-throttler.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import {
  ApiGetMyLearningGoalDoc,
  ApiLearningGoalsControllerDoc,
  ApiUpsertMyLearningGoalDoc,
} from '../docs/learning-goals.doc';
import { UpsertLearningGoalDto } from '../dto/request/upsert-learning-goal.dto';
import { LearningGoalResponseDto } from '../dto/response/learning-goal-response.dto';
import { LearningGoalsService } from '../services/learning-goals.service';

@ApiTags('Learning Goals')
@ApiLearningGoalsControllerDoc()
@UseGuards(JwtAuthGuard, RolesGuard, PolicyThrottlerGuard)
@Roles(UserRole.STUDENT)
@Controller('learning-goals')
export class LearningGoalsController {
  constructor(private readonly learningGoalsService: LearningGoalsService) {}

  @Get('me')
  @ThrottlePolicy('catalogRead')
  @ApiGetMyLearningGoalDoc()
  async getMyGoal(@CurrentUser() user: AuthenticatedUser): Promise<LearningGoalResponseDto> {
    return this.learningGoalsService.getMyGoal(user.id);
  }

  @Put('me')
  @ThrottlePolicy('profileManage')
  @ApiUpsertMyLearningGoalDoc()
  async upsertMyGoal(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpsertLearningGoalDto,
  ): Promise<LearningGoalResponseDto> {
    return this.learningGoalsService.upsertMyGoal(user.id, dto);
  }
}
