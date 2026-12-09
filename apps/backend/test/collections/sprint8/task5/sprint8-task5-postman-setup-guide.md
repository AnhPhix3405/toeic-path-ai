# Hướng Dẫn Thiết Lập & Chạy Kiểm Thử Tự Động Sprint 8 (Newman CLI)

Tài liệu này cung cấp quy trình chuẩn hóa để chạy bộ kiểm thử tự động toàn diện **Sprint 8 Master Postman Collection** (`sprint8-comprehensive-e2e.postman_collection.json`) kiểm chứng toàn bộ vòng đời **Mục Tiêu Học Tập, Kiểm Tra Đầu Vào & Hồ Sơ Năng Lực**:
- **UC07 (`LearningGoalsModule`):** `GET /api/v1/learning-goals/me` (schema phẳng thống nhất ở cả `hasGoal=false|true`, 5 chỉ số dẫn xuất) & `PUT /api/v1/learning-goals/me` (Atomic Upsert tăng `version`, Full Replace, mã lỗi `ERR_INVALID_TOEIC_SCORE`, `ERR_TARGET_SCORE_BELOW_CURRENT`, `ERR_INVALID_TARGET_EXAM_DATE` kể cả ngày ảo `2026-02-30`).
- **UC08 (`PlacementTestsModule`):** `GET /api/v1/placement-tests/status` (batch `partsSummary` & `remainingAttempts`, Zero Answer Leakage) & `POST /api/v1/placement-tests/start` (Auto-Select 4 bước, mã HTTP động `201 Created` / `200 OK` resume, chặn `400 ERR_NOT_A_PLACEMENT_TEST`).
- **UC30 & UC31 (`CompetencyModule`):** Khởi tạo tự động sau nộp bài (`placement_init` và `implicit_init`), 7 Part TOEIC với số thập phân kiểu `number`, cập nhật liên tục `part_practice` Part 5 **giữ nguyên tuyệt đối `estimatedListeningScore`**, lịch sử biến động phân trang phẳng (`GET /api/v1/competency-profile/me/history`, chặn `limit > 50`), và RBAC `403` cho Teacher.

---

## 1. Yêu Cầu Môi Trường (Prerequisites)

1. **Hạ tầng Docker Compose (Rule #1001):**
   Đảm bảo 2 containers hiện hữu đang hoạt động:
   - PostgreSQL 16: `toeic-path-ai-postgres` (Port `5400`, đã chạy migration `1788000021000`)
   - Redis 8: `toeic-path-ai-redis` (Port `6379`)

2. **Dịch Vụ Backend NestJS:**
   Backend đang khởi chạy tại `http://localhost:3001` (tiền tố `api/v1`):
   ```bash
   pnpm --filter backend start:dev
   ```

---

## 2. Bước Chuẩn Bị: Xóa Bộ Đếm Rate Limit & Seed Dữ Liệu Mẫu

1. **Dọn dẹp Redis Rate Limit counter:**
   ```bash
   docker exec toeic-path-ai-redis redis-cli FLUSHDB
   ```

2. **Khởi tạo dữ liệu mẫu idempotent cho Newman E2E:**
   Tạo 3 tài khoản (`spr8.student1@example.com`, `spr8.student2@example.com`, `spr8.teacher@example.com`, mật khẩu `Password123!`), 1 đề `placement_test` (`e0000000-0000-4000-8000-000000000001`, Part 1 + Part 5, `maxAttempts = 2`), và 1 đề `full_test` (`e0000000-0000-4000-8000-000000000002`, `allowPartPractice = true`):
   ```bash
   pnpm --filter backend exec ts-node test/collections/sprint8/task5/seed-sprint8-postman.ts
   ```

---

## 3. Lệnh Thực Thi Kiểm Thử Tự Động (One-Touch Execution)

Mỗi request gắn tường minh `Authorization: Bearer {{...Token}}` theo từng actor và tính động ngày UTC (`validTargetExamDate = todayUTC + 60d`, `tooSoonTargetExamDate = todayUTC + 3d`) trong Pre-request Script:

```bash
npx newman run apps/backend/test/collections/sprint8/task5/sprint8-comprehensive-e2e.postman_collection.json \
  --delay-request 100 \
  --reporters cli \
  --bail
```

> **Tiêu chí nghiệm thu (Rule #777):** 100% requests và assertions phải PASS (0 failures).

---

## 4. Script Dọn Dẹp CSDL Sau Khi Kiểm Thử (SQL Cleanup)

Thực thi theo đúng thứ tự khóa ngoại:

```sql
-- 1. Xóa dữ liệu Competency & Learning Goals Sprint 8
DELETE FROM competency_update_logs
WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com');

DELETE FROM student_skill_competencies
WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com');

DELETE FROM student_part_competencies
WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com');

DELETE FROM student_competency_profiles
WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com');

DELETE FROM learning_goals
WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com');

-- 2. Xóa answers, snapshots và attempts
DELETE FROM exam_attempt_answers
WHERE attempt_id IN (
  SELECT id FROM exam_attempts
  WHERE exam_id IN ('e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002')
     OR user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com')
);

DELETE FROM exam_attempt_snapshots
WHERE attempt_id IN (
  SELECT id FROM exam_attempts
  WHERE exam_id IN ('e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002')
     OR user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com')
);

DELETE FROM exam_attempts
WHERE exam_id IN ('e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002')
   OR user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com');

-- 3. Xóa cấu trúc đề thi
DELETE FROM exam_questions WHERE exam_id IN ('e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002');
DELETE FROM exam_sections WHERE exam_id IN ('e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002');
DELETE FROM exams WHERE id IN ('e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002');

-- 4. Xóa phương án, kỹ năng và câu hỏi
DELETE FROM question_options WHERE question_id IN (SELECT id FROM questions WHERE explanation LIKE 'TEST_POSTMAN_SPR8_%');
DELETE FROM question_skills WHERE question_id IN (SELECT id FROM questions WHERE explanation LIKE 'TEST_POSTMAN_SPR8_%');
DELETE FROM questions WHERE explanation LIKE 'TEST_POSTMAN_SPR8_%';
DELETE FROM skills WHERE code LIKE 'TEST_POSTMAN_SPR8_%';

-- 5. Xóa sessions, profiles và users
DELETE FROM auth_sessions WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com');
DELETE FROM user_profiles WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com');
DELETE FROM users WHERE email LIKE 'spr8.%@example.com';
```
