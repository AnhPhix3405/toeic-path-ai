import { applyDecorators } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { PaginatedCompetencyHistoryResponseDto } from '../dto/response/competency-history-response.dto';
import { CompetencyProfileResponseDto } from '../dto/response/competency-profile-response.dto';

export const ApiCompetencyProfileControllerDoc = () => applyDecorators(ApiBearerAuth('JWT-auth'));

export const ApiGetMyCompetencyProfileDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Học viên xem hồ sơ năng lực TOEIC hiện tại (UC30 / UC31)',
      description:
        'Trả về hồ sơ năng lực tổng quan (điểm ước lượng ETS, overallMastery, overallConfidence), phân rã 7 Part TOEIC, kỹ năng chi tiết và danh sách điểm yếu / điểm mạnh. Tự động chạy Lazy Self-Healing Backfill (tối đa 20 lượt thi đã chấm bị sót log) trước khi trả kết quả.',
    }),
    ApiOkResponse({
      description:
        'Lấy hồ sơ năng lực thành công (trả trạng thái rỗng isInitialized=false nếu học viên chưa hoàn thành bài thi nào)',
      type: CompetencyProfileResponseDto,
    }),
    ApiUnauthorizedResponse({
      description: 'Chưa xác thực hoặc JWT token không hợp lệ',
    }),
    ApiForbiddenResponse({
      description: 'Chỉ tài khoản Học viên (student) mới có quyền truy cập',
    }),
    ApiTooManyRequestsResponse({
      description: 'Vượt quá giới hạn tần suất truy vấn (questionsSearch)',
    }),
  );

export const ApiGetMyCompetencyHistoryDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Học viên xem lịch sử biến động hồ sơ năng lực theo thời gian (UC31)',
      description:
        'Trả về danh sách phân trang phẳng các bản ghi cập nhật hồ sơ năng lực sắp xếp mới nhất trước (processedAt DESC), bao gồm scoreDelta, masteryDelta và deltaSummary từng Part. Giữ nguyên thông tin đề thi kể cả khi đề đã xóa mềm.',
    }),
    ApiOkResponse({
      description: 'Lấy lịch sử biến động năng lực thành công',
      type: PaginatedCompetencyHistoryResponseDto,
    }),
    ApiBadRequestResponse({
      description: 'Tham số phân trang không hợp lệ (page < 1 hoặc limit ngoài [1, 50])',
    }),
    ApiUnauthorizedResponse({
      description: 'Chưa xác thực hoặc JWT token không hợp lệ',
    }),
    ApiForbiddenResponse({
      description: 'Chỉ tài khoản Học viên (student) mới có quyền truy cập',
    }),
    ApiTooManyRequestsResponse({
      description: 'Vượt quá giới hạn tần suất truy vấn (questionsSearch)',
    }),
  );
