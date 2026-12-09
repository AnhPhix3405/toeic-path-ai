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
import { LearningGoalResponseDto } from '../dto/response/learning-goal-response.dto';

export const ApiLearningGoalsControllerDoc = () => applyDecorators(ApiBearerAuth('JWT-auth'));

export const ApiGetMyLearningGoalDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Học viên xem mục tiêu học tập TOEIC cá nhân và chỉ số dẫn xuất (UC07)',
      description:
        'Trả về duy nhất 1 schema phẳng LearningGoalResponseDto cho cả trạng thái đã có và chưa có mục tiêu, kèm tóm tắt hồ sơ năng lực (competencySummary) và 5 chỉ số dẫn xuất (effectiveCurrentScore, scoreGap, daysRemaining, isTargetAchieved, shouldTakePlacementTest).',
    }),
    ApiOkResponse({
      description: 'Lấy mục tiêu học tập cá nhân thành công',
      type: LearningGoalResponseDto,
    }),
    ApiUnauthorizedResponse({
      description: 'Chưa xác thực hoặc JWT token không hợp lệ',
    }),
    ApiForbiddenResponse({
      description: 'Chỉ tài khoản Học viên (student) mới có quyền truy cập',
    }),
    ApiTooManyRequestsResponse({
      description: 'Vượt quá giới hạn tần suất truy vấn (catalogRead)',
    }),
  );

export const ApiUpsertMyLearningGoalDoc = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Học viên thiết lập hoặc cập nhật toàn phần mục tiêu học tập TOEIC (UC07)',
      description:
        'Thực thi Atomic Upsert (ON CONFLICT DO UPDATE) với ngữ nghĩa Full Replace: các trường tùy chọn không gửi hoặc gửi null sẽ reset về mặc định (currentScore=null, targetExamDate=null, dailyStudyMinutes=45, weeklyStudyDays=5, focusMode=balanced) và tự tăng version.',
    }),
    ApiOkResponse({
      description: 'Lưu mục tiêu học tập cá nhân thành công',
      type: LearningGoalResponseDto,
    }),
    ApiBadRequestResponse({
      description:
        'Dữ liệu không hợp lệ (ERR_INVALID_TOEIC_SCORE, ERR_TARGET_SCORE_BELOW_CURRENT, ERR_INVALID_TARGET_EXAM_DATE hoặc ràng buộc thời lượng học)',
    }),
    ApiUnauthorizedResponse({
      description: 'Chưa xác thực hoặc JWT token không hợp lệ',
    }),
    ApiForbiddenResponse({
      description: 'Chỉ tài khoản Học viên (student) mới có quyền truy cập',
    }),
    ApiTooManyRequestsResponse({
      description: 'Vượt quá giới hạn tần suất cập nhật (profileManage)',
    }),
  );
