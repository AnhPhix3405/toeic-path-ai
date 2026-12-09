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
import { ExamAttemptSummaryResponseDto } from '../../exam-attempts/dto/response/exam-attempt-summary-response.dto';
import { PlacementTestStatusResponseDto } from '../dto/response/placement-test-status-response.dto';

export const ApiPlacementTestsControllerDoc = () => applyDecorators(ApiBearerAuth('JWT-auth'));

export const ApiGetPlacementTestStatusDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Học viên kiểm tra trạng thái và danh sách đề kiểm tra đầu vào (UC08)',
      description:
        'Trả về cờ hasCompletedPlacement, kết quả đầu vào gần nhất (bảo toàn ngay cả khi đề cũ bị xóa mềm), lượt thi đang in_progress (kèm isExpired theo grace period 30s) và danh sách đề placement_test đang mở với partsSummary & remainingAttempts (Zero Answer Leakage).',
    }),
    ApiOkResponse({
      description: 'Lấy trạng thái kiểm tra đầu vào thành công',
      type: PlacementTestStatusResponseDto,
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

export const ApiStartPlacementTestDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Học viên bắt đầu hoặc tiếp tục bài kiểm tra đầu vào (UC08)',
      description:
        'Nếu truyền examId (UUID v4), kiểm tra đúng đề placement_test rồi khởi chạy ở mode=full_exam. Nếu bỏ trống examId, chạy thuật toán Auto-Select 4 bước xác định (ưu tiên resume lượt placement_test đang làm chưa quá grace 30s -> lọc đề đang mở -> lọc đề còn maxAttempts -> ưu tiên đề chưa làm & mới nhất). Trả động 201 Created (tạo mới) hoặc 200 OK (isResumed=true).',
    }),
    ApiCreatedResponse({
      description: 'Khởi tạo lượt kiểm tra đầu vào mới thành công (isResumed = false)',
      type: ExamAttemptSummaryResponseDto,
    }),
    ApiOkResponse({
      description: 'Khôi phục lượt kiểm tra đầu vào đang làm dở thành công (isResumed = true)',
      type: ExamAttemptSummaryResponseDto,
    }),
    ApiBadRequestResponse({
      description:
        'examId không đúng UUID v4 hoặc không phải đề placement_test (ERR_NOT_A_PLACEMENT_TEST)',
    }),
    ApiUnauthorizedResponse({
      description: 'Chưa xác thực hoặc JWT token không hợp lệ',
    }),
    ApiForbiddenResponse({
      description:
        'Không phải Học viên, đề đã đóng/chưa mở, hoặc hết maxAttempts (ERR_MAX_ATTEMPTS_EXCEEDED)',
    }),
    ApiNotFoundResponse({
      description:
        'Không tìm thấy đề (ERR_EXAM_NOT_AVAILABLE) hoặc chưa có đề đầu vào khả dụng (ERR_NO_PLACEMENT_TEST_AVAILABLE)',
    }),
    ApiConflictResponse({
      description: 'Đang có bài thi khác ở trạng thái in_progress (ERR_ANOTHER_EXAM_IN_PROGRESS)',
    }),
    ApiTooManyRequestsResponse({
      description: 'Vượt quá giới hạn tần suất khởi tạo lượt thi (examsMutate)',
    }),
  );
