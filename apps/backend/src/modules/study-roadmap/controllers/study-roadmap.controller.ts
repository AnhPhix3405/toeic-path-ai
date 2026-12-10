import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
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
  ApiGenerateStudyRoadmapDoc,
  ApiGetMyStudyRoadmapDoc,
  ApiRebalanceStudyRoadmapDoc,
  ApiStudyRoadmapControllerDoc,
  ApiUpdateRoadmapItemStatusDoc,
} from '../docs/study-roadmap.doc';
import { GenerateStudyRoadmapDto } from '../dto/request/generate-study-roadmap.dto';
import { UpdateRoadmapItemStatusDto } from '../dto/request/update-roadmap-item-status.dto';
import { StudyRoadmapResponseDto } from '../dto/response/study-roadmap-response.dto';
import { StudyRoadmapService } from '../services/study-roadmap.service';

@ApiTags('Study Roadmaps')
@ApiStudyRoadmapControllerDoc()
@UseGuards(JwtAuthGuard, RolesGuard, PolicyThrottlerGuard)
@Roles(UserRole.STUDENT)
@Controller('study-roadmaps')
export class StudyRoadmapController {
  constructor(private readonly studyRoadmapService: StudyRoadmapService) {}

  @Get('me')
  @ThrottlePolicy('catalogRead')
  @ApiGetMyStudyRoadmapDoc()
  async getMyRoadmap(@CurrentUser() user: AuthenticatedUser): Promise<StudyRoadmapResponseDto> {
    return this.studyRoadmapService.getMyRoadmap(user.id);
  }

  @Post('generate')
  @ThrottlePolicy('examsMutate')
  @ApiGenerateStudyRoadmapDoc()
  async generateRoadmap(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: GenerateStudyRoadmapDto,
  ): Promise<StudyRoadmapResponseDto> {
    return this.studyRoadmapService.generateRoadmap(user.id, dto);
  }

  @Patch('items/:itemId/status')
  @ThrottlePolicy('profileManage')
  @ApiUpdateRoadmapItemStatusDoc()
  async updateItemStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: UpdateRoadmapItemStatusDto,
  ): Promise<StudyRoadmapResponseDto> {
    return this.studyRoadmapService.updateItemStatus(user.id, itemId, dto);
  }

  @Post('rebalance')
  @HttpCode(HttpStatus.OK)
  @ThrottlePolicy('examsMutate')
  @ApiRebalanceStudyRoadmapDoc()
  async rebalanceRoadmap(@CurrentUser() user: AuthenticatedUser): Promise<StudyRoadmapResponseDto> {
    return this.studyRoadmapService.rebalanceRoadmap(user.id);
  }
}
