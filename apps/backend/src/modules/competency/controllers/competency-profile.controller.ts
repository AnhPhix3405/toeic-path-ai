import { Controller, Get, Query, UseGuards } from '@nestjs/common';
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
  ApiCompetencyProfileControllerDoc,
  ApiGetMyCompetencyHistoryDoc,
  ApiGetMyCompetencyProfileDoc,
} from '../docs/competency-profile.doc';
import { QueryCompetencyHistoryDto } from '../dto/request/query-competency-history.dto';
import { PaginatedCompetencyHistoryResponseDto } from '../dto/response/competency-history-response.dto';
import { CompetencyProfileResponseDto } from '../dto/response/competency-profile-response.dto';
import { CompetencyProfileService } from '../services/competency-profile.service';

@ApiTags('Competency Profile')
@ApiCompetencyProfileControllerDoc()
@UseGuards(JwtAuthGuard, RolesGuard, PolicyThrottlerGuard)
@Roles(UserRole.STUDENT)
@Controller('competency-profile')
export class CompetencyProfileController {
  constructor(private readonly competencyProfileService: CompetencyProfileService) {}

  @Get('me')
  @ThrottlePolicy('questionsSearch')
  @ApiGetMyCompetencyProfileDoc()
  async getMyProfile(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<CompetencyProfileResponseDto> {
    return this.competencyProfileService.getMyProfile(user.id);
  }

  @Get('me/history')
  @ThrottlePolicy('questionsSearch')
  @ApiGetMyCompetencyHistoryDoc()
  async getMyHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryCompetencyHistoryDto,
  ): Promise<PaginatedCompetencyHistoryResponseDto> {
    return this.competencyProfileService.getMyHistory(user.id, query);
  }
}
