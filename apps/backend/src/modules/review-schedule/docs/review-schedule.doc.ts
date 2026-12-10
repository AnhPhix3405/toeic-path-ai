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
import { AdaptivePracticeSessionResponseDto } from '../../adaptive-practice/dto/response/adaptive-practice-session-response.dto';
import {
  ReviewScheduleItemResponseDto,
  ReviewScheduleListResponseDto,
} from '../dto/response/review-schedule-response.dto';

export const ApiReviewScheduleControllerDoc = () => applyDecorators(ApiBearerAuth('JWT-auth'));

export const ApiGetMyReviewSchedulesDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Xem lịch ôn tập ngắt quãng Leitner của tôi (UC36)',
      description:
        'Trả về tổng quan số lượng câu quá hạn, đến hạn hôm nay, sắp tới 7 ngày, đã thành thạo (theo múi giờ Asia/Ho_Chi_Minh) cùng danh sách phân trang theo bucket (Zero Answer Leakage).',
    }),
    ApiOkResponse({ type: ReviewScheduleListResponseDto }),
    ApiBadRequestResponse({ description: 'Tham số lọc hoặc phân trang không hợp lệ' }),
    ApiUnauthorizedResponse({ description: 'Chưa xác thực JWT' }),
    ApiForbiddenResponse({ description: 'Chỉ dành cho Học viên (student)' }),
    ApiTooManyRequestsResponse({ description: 'Vượt quá giới hạn tần suất (questionsSearch)' }),
  );

export const ApiStartReviewSessionDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Bắt đầu phiên ôn tập các câu đến hạn (UC36 -> UC32)',
      description:
        'Ủy quyền sang buổi luyện tập thích ứng chế độ review_due (strictReviewOnly=true). Trả 404 ERR_NO_DUE_REVIEWS nếu không có câu đến hạn nào còn published.',
    }),
    ApiCreatedResponse({ type: AdaptivePracticeSessionResponseDto }),
    ApiOkResponse({ type: AdaptivePracticeSessionResponseDto }),
    ApiNotFoundResponse({ description: 'Không có câu hỏi đến hạn ôn (ERR_NO_DUE_REVIEWS)' }),
    ApiConflictResponse({ description: 'Đang có phiên luyện tập thích ứng dở dang' }),
    ApiUnauthorizedResponse({ description: 'Chưa xác thực JWT' }),
    ApiForbiddenResponse({ description: 'Chỉ dành cho Học viên (student)' }),
    ApiTooManyRequestsResponse({ description: 'Vượt quá giới hạn tần suất (examsMutate)' }),
  );

export const ApiUpdateReviewScheduleStatusDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Tạm dừng hoặc khôi phục một mục ôn tập (UC36)',
      description:
        'Chuyển trạng thái mục ôn tập giữa active và suspended (không áp dụng cho mục đã mastered).',
    }),
    ApiOkResponse({ type: ReviewScheduleItemResponseDto }),
    ApiBadRequestResponse({
      description: 'Mục ôn tập đã ở trạng thái mastered (ERR_REVIEW_ITEM_ALREADY_MASTERED)',
    }),
    ApiNotFoundResponse({ description: 'Không tìm thấy mục ôn tập (ERR_REVIEW_ITEM_NOT_FOUND)' }),
    ApiUnauthorizedResponse({ description: 'Chưa xác thực JWT' }),
    ApiForbiddenResponse({ description: 'Chỉ dành cho Học viên (student)' }),
    ApiTooManyRequestsResponse({ description: 'Vượt quá giới hạn tần suất (profileManage)' }),
  );
