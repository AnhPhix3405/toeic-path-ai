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
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { AdaptiveAnswerFeedbackResponseDto } from '../dto/response/adaptive-answer-feedback-response.dto';
import { PaginatedAdaptiveHistoryResponseDto } from '../dto/response/adaptive-practice-history-response.dto';
import { AdaptivePracticeSessionResponseDto } from '../dto/response/adaptive-practice-session-response.dto';
import { AdaptivePracticeSummaryResponseDto } from '../dto/response/adaptive-practice-summary-response.dto';

export const ApiAdaptivePracticeControllerDoc = () => applyDecorators(ApiBearerAuth('JWT-auth'));

export const ApiGetAdaptiveHistoryDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Xem lịch sử các buổi luyện tập thích ứng (UC32)',
      description:
        'Trả về danh sách phân trang phẳng các buổi luyện tập thích ứng của học viên sắp xếp mới nhất trước.',
    }),
    ApiOkResponse({ type: PaginatedAdaptiveHistoryResponseDto }),
    ApiBadRequestResponse({ description: 'Tham số lọc hoặc phân trang không hợp lệ' }),
    ApiUnauthorizedResponse({ description: 'Chưa xác thực JWT' }),
    ApiForbiddenResponse({ description: 'Chỉ dành cho Học viên (student)' }),
    ApiTooManyRequestsResponse({ description: 'Vượt quá giới hạn tần suất (questionsSearch)' }),
  );

export const ApiStartAdaptiveSessionDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Khởi tạo hoặc khôi phục buổi luyện tập thích ứng (UC32 / UC33)',
      description:
        'Tuyển chọn câu hỏi thích ứng theo 5 chế độ (daily_recommended, weak_skills, part_focus, review_due, roadmap_item). Trả 201 khi tạo mới, 200 khi khôi phục (resumeIfActive=true), hoặc 409 nếu đang có phiên in_progress.',
    }),
    ApiCreatedResponse({ type: AdaptivePracticeSessionResponseDto }),
    ApiOkResponse({ type: AdaptivePracticeSessionResponseDto }),
    ApiBadRequestResponse({
      description: 'Cấu hình luyện tập không hợp lệ (ERR_INVALID_PRACTICE_CONFIG)',
    }),
    ApiConflictResponse({
      description: 'Đang có phiên luyện tập dở dang (ERR_ADAPTIVE_SESSION_IN_PROGRESS)',
    }),
    ApiUnprocessableEntityResponse({
      description: 'Không đủ câu hỏi published phù hợp (ERR_INSUFFICIENT_ADAPTIVE_QUESTIONS)',
    }),
    ApiUnauthorizedResponse({ description: 'Chưa xác thực JWT' }),
    ApiForbiddenResponse({ description: 'Chỉ dành cho Học viên (student)' }),
    ApiTooManyRequestsResponse({ description: 'Vượt quá giới hạn tần suất (examsMutate)' }),
  );

export const ApiGetAdaptiveSessionDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Xem chi tiết / khôi phục buổi luyện tập thích ứng (UC32)',
      description:
        'Trả về danh sách câu hỏi và nhóm câu hỏi deduplicate. Bảo mật Zero Answer Leakage: ẩn đáp án đúng và lời giải với các câu chưa trả lời.',
    }),
    ApiOkResponse({ type: AdaptivePracticeSessionResponseDto }),
    ApiNotFoundResponse({
      description: 'Không tìm thấy buổi luyện tập (ERR_ADAPTIVE_SESSION_NOT_FOUND)',
    }),
    ApiUnauthorizedResponse({ description: 'Chưa xác thực JWT' }),
    ApiForbiddenResponse({ description: 'Chỉ dành cho Học viên (student)' }),
    ApiTooManyRequestsResponse({ description: 'Vượt quá giới hạn tần suất (questionsSearch)' }),
  );

export const ApiSubmitAdaptiveAnswerDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Trả lời 1 câu hỏi và nhận phản hồi tức thì (UC32)',
      description:
        'Chấm điểm tức thì dựa trên snapshot đáp án bằng conditional UPDATE nguyên tử chống bấm đúp, trả về isCorrect, correctOptionId, explanation, transcript và tiến độ phiên.',
    }),
    ApiOkResponse({ type: AdaptiveAnswerFeedbackResponseDto }),
    ApiBadRequestResponse({
      description: 'Đáp án không thuộc câu hỏi hoặc phiên không còn in_progress',
    }),
    ApiNotFoundResponse({ description: 'Không tìm thấy phiên hoặc câu hỏi trong phiên' }),
    ApiConflictResponse({
      description: 'Câu hỏi đã được trả lời trước đó (ERR_ITEM_ALREADY_ANSWERED)',
    }),
    ApiUnauthorizedResponse({ description: 'Chưa xác thực JWT' }),
    ApiForbiddenResponse({ description: 'Chỉ dành cho Học viên (student)' }),
    ApiTooManyRequestsResponse({ description: 'Vượt quá giới hạn tần suất (examAnswerSave)' }),
  );

export const ApiCompleteAdaptiveSessionDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Hoàn thành buổi luyện tập thích ứng (UC32)',
      description:
        'Chốt kết quả buổi luyện tập, kích hoạt hậu xử lý cô lập lỗi (cập nhật hồ sơ năng lực, lịch ôn tập, streak, lộ trình) và trả về tổng kết.',
    }),
    ApiOkResponse({ type: AdaptivePracticeSummaryResponseDto }),
    ApiBadRequestResponse({ description: 'Phiên đã hủy (ERR_ADAPTIVE_SESSION_NOT_IN_PROGRESS)' }),
    ApiNotFoundResponse({ description: 'Không tìm thấy buổi luyện tập' }),
    ApiConflictResponse({
      description: 'Phiên đã hoàn thành trước đó (ERR_ADAPTIVE_SESSION_ALREADY_COMPLETED)',
    }),
    ApiUnauthorizedResponse({ description: 'Chưa xác thực JWT' }),
    ApiForbiddenResponse({ description: 'Chỉ dành cho Học viên (student)' }),
    ApiTooManyRequestsResponse({ description: 'Vượt quá giới hạn tần suất (examsMutate)' }),
  );

export const ApiAbandonAdaptiveSessionDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Hủy buổi luyện tập thích ứng đang mở (UC32)',
      description:
        'Chuyển trạng thái phiên in_progress sang abandoned để giải phóng khóa phiên hoạt động; không cập nhật hồ sơ năng lực.',
    }),
    ApiOkResponse({ description: 'Hủy phiên luyện tập thành công' }),
    ApiBadRequestResponse({ description: 'Phiên không ở trạng thái in_progress' }),
    ApiNotFoundResponse({ description: 'Không tìm thấy buổi luyện tập' }),
    ApiUnauthorizedResponse({ description: 'Chưa xác thực JWT' }),
    ApiForbiddenResponse({ description: 'Chỉ dành cho Học viên (student)' }),
    ApiTooManyRequestsResponse({ description: 'Vượt quá giới hạn tần suất (examsMutate)' }),
  );
