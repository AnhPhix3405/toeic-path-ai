import { applyDecorators } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { StudentDashboardResponseDto } from '../dto/response/student-dashboard-response.dto';

export const ApiStudentDashboardControllerDoc = () => applyDecorators(ApiBearerAuth('JWT-auth'));

export const ApiGetStudentDashboardDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Xem Dashboard học tập tổng quan của học viên (UC09)',
      description:
        'Tổng hợp tiến độ mục tiêu, tóm tắt hồ sơ năng lực, chuỗi ngày học (streak & biểu đồ 7 ngày theo múi giờ Asia/Ho_Chi_Minh), kế hoạch hôm nay, phiên đang dở dang và 5 hoạt động gần nhất. Hỗ trợ Cold Start trả về cấu trúc sạch.',
    }),
    ApiOkResponse({ type: StudentDashboardResponseDto }),
    ApiUnauthorizedResponse({ description: 'Chưa xác thực JWT' }),
    ApiForbiddenResponse({ description: 'Chỉ dành cho Học viên (student)' }),
    ApiTooManyRequestsResponse({ description: 'Vượt quá giới hạn tần suất (catalogRead)' }),
  );
