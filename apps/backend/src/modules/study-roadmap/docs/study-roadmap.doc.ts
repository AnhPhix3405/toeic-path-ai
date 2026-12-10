import { applyDecorators } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { StudyRoadmapResponseDto } from '../dto/response/study-roadmap-response.dto';

export const ApiStudyRoadmapControllerDoc = () => applyDecorators(ApiBearerAuth('JWT-auth'));

export const ApiGetMyStudyRoadmapDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Xem lộ trình học tập cá nhân hóa hiện tại (UC34)',
      description:
        'Trả về schema phẳng gồm trạng thái hasRoadmap, canGenerate, isOutdated (lệch >= 50 điểm so với snapshot) và chi tiết lộ trình theo tuần.',
    }),
    ApiOkResponse({ type: StudyRoadmapResponseDto }),
    ApiUnauthorizedResponse({ description: 'Chưa xác thực JWT' }),
    ApiForbiddenResponse({ description: 'Chỉ dành cho Học viên (student)' }),
    ApiTooManyRequestsResponse({ description: 'Vượt quá giới hạn tần suất (catalogRead)' }),
  );

export const ApiGenerateStudyRoadmapDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Tạo lộ trình học tập cá nhân hóa mới (UC35)',
      description:
        'Sinh lộ trình theo mục tiêu điểm và hồ sơ năng lực hiện tại; tự động lưu trữ (archived) lộ trình active cũ trong 1 Transaction.',
    }),
    ApiCreatedResponse({ type: StudyRoadmapResponseDto }),
    ApiBadRequestResponse({ description: 'Tham số durationWeeks không hợp lệ (1..24)' }),
    ApiConflictResponse({
      description: 'Xung đột tạo lộ trình đồng thời (ERR_ROADMAP_GENERATION_CONFLICT)',
    }),
    ApiUnauthorizedResponse({ description: 'Chưa xác thực JWT' }),
    ApiForbiddenResponse({ description: 'Chỉ dành cho Học viên (student)' }),
    ApiTooManyRequestsResponse({ description: 'Vượt quá giới hạn tần suất (examsMutate)' }),
  );

export const ApiUpdateRoadmapItemStatusDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Cập nhật trạng thái một nhiệm vụ trong lộ trình (UC35)',
      description:
        'Hỗ trợ Optimistic Locking qua version, tính lại completionPercentage theo công thức chuẩn hóa và tự hoàn tất lộ trình khi toàn bộ nhiệm vụ đã xong.',
    }),
    ApiOkResponse({ type: StudyRoadmapResponseDto }),
    ApiBadRequestResponse({ description: 'Lộ trình không còn active (ERR_ROADMAP_NOT_ACTIVE)' }),
    ApiNotFoundResponse({
      description: 'Không tìm thấy nhiệm vụ lộ trình (ERR_ROADMAP_ITEM_NOT_FOUND)',
    }),
    ApiConflictResponse({
      description: 'Xung đột version Optimistic Locking (ERR_OPTIMISTIC_LOCK_CONFLICT)',
    }),
    ApiUnauthorizedResponse({ description: 'Chưa xác thực JWT' }),
    ApiForbiddenResponse({ description: 'Chỉ dành cho Học viên (student)' }),
    ApiTooManyRequestsResponse({ description: 'Vượt quá giới hạn tần suất (profileManage)' }),
  );

export const ApiRebalanceStudyRoadmapDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Tái cân bằng phần lộ trình còn lại theo năng lực mới nhất (UC35)',
      description:
        'Giữ nguyên các nhiệm vụ completed, skipped, in_progress; chỉ cập nhật lại Part/Skill mục tiêu cho các nhiệm vụ pending.',
    }),
    ApiOkResponse({ type: StudyRoadmapResponseDto }),
    ApiNotFoundResponse({
      description: 'Chưa có lộ trình đang hoạt động (ERR_ACTIVE_ROADMAP_NOT_FOUND)',
    }),
    ApiUnauthorizedResponse({ description: 'Chưa xác thực JWT' }),
    ApiForbiddenResponse({ description: 'Chỉ dành cho Học viên (student)' }),
    ApiTooManyRequestsResponse({ description: 'Vượt quá giới hạn tần suất (examsMutate)' }),
  );
