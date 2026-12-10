import { Controller, Get, UseGuards } from '@nestjs/common';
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
  ApiGetStudentDashboardDoc,
  ApiStudentDashboardControllerDoc,
} from '../docs/student-dashboard.doc';
import { StudentDashboardResponseDto } from '../dto/response/student-dashboard-response.dto';
import { StudentDashboardService } from '../services/student-dashboard.service';

@ApiTags('Student Dashboard')
@ApiStudentDashboardControllerDoc()
@UseGuards(JwtAuthGuard, RolesGuard, PolicyThrottlerGuard)
@Roles(UserRole.STUDENT)
@Controller('dashboard')
export class StudentDashboardController {
  constructor(private readonly studentDashboardService: StudentDashboardService) {}

  @Get('student')
  @ThrottlePolicy('catalogRead')
  @ApiGetStudentDashboardDoc()
  async getStudentDashboard(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<StudentDashboardResponseDto> {
    return this.studentDashboardService.getStudentDashboard(user.id);
  }
}
