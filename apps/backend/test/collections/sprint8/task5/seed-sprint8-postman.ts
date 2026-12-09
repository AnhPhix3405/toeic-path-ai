import 'reflect-metadata';
import { hash } from 'bcrypt';
import { config } from 'dotenv';
import dataSource from '../../../../src/database/data-source';
import { UserRole } from '../../../../src/common/enums/user-role.enum';
import { UserStatus } from '../../../../src/common/enums/user-status.enum';
import { ExamStatus } from '../../../../src/modules/exams/enums/exam-status.enum';
import { ExamType } from '../../../../src/modules/exams/enums/exam-type.enum';
import { ScoreConversionType } from '../../../../src/modules/exams/enums/score-conversion-type.enum';
import { QuestionDifficulty } from '../../../../src/modules/questions/enums/question-difficulty.enum';
import { QuestionStatus } from '../../../../src/modules/questions/enums/question-status.enum';
import { QuestionType } from '../../../../src/modules/questions/enums/question-type.enum';

config();

export const POSTMAN_SPR8_PLACEMENT_EXAM_ID = 'e0000000-0000-4000-8000-000000000001';
export const POSTMAN_SPR8_FULL_EXAM_ID = 'e0000000-0000-4000-8000-000000000002';

export const POSTMAN_SPR8_PQ1_ID = 'e0000000-0000-4000-8000-000000000011';
export const POSTMAN_SPR8_PQ1_OPT_CORRECT = 'e0000000-0000-4000-8000-000000000111';
export const POSTMAN_SPR8_PQ1_OPT_WRONG = 'e0000000-0000-4000-8000-000000000112';

export const POSTMAN_SPR8_PQ2_ID = 'e0000000-0000-4000-8000-000000000012';
export const POSTMAN_SPR8_PQ2_OPT_CORRECT = 'e0000000-0000-4000-8000-000000000121';
export const POSTMAN_SPR8_PQ2_OPT_WRONG = 'e0000000-0000-4000-8000-000000000122';

export const POSTMAN_SPR8_PQ3_ID = 'e0000000-0000-4000-8000-000000000013';
export const POSTMAN_SPR8_PQ3_OPT_CORRECT = 'e0000000-0000-4000-8000-000000000131';
export const POSTMAN_SPR8_PQ3_OPT_WRONG = 'e0000000-0000-4000-8000-000000000132';

export const POSTMAN_SPR8_PQ4_ID = 'e0000000-0000-4000-8000-000000000014';
export const POSTMAN_SPR8_PQ4_OPT_CORRECT = 'e0000000-0000-4000-8000-000000000141';
export const POSTMAN_SPR8_PQ4_OPT_WRONG = 'e0000000-0000-4000-8000-000000000142';

export const POSTMAN_SPR8_FQ1_ID = 'e0000000-0000-4000-8000-000000000021';
export const POSTMAN_SPR8_FQ1_OPT_CORRECT = 'e0000000-0000-4000-8000-000000000211';
export const POSTMAN_SPR8_FQ1_OPT_WRONG = 'e0000000-0000-4000-8000-000000000212';

export const POSTMAN_SPR8_FQ2_ID = 'e0000000-0000-4000-8000-000000000022';
export const POSTMAN_SPR8_FQ2_OPT_CORRECT = 'e0000000-0000-4000-8000-000000000221';
export const POSTMAN_SPR8_FQ2_OPT_WRONG = 'e0000000-0000-4000-8000-000000000222';

const ALL_POSTMAN_EXAM_IDS = [POSTMAN_SPR8_PLACEMENT_EXAM_ID, POSTMAN_SPR8_FULL_EXAM_ID];
const ALL_POSTMAN_QUESTION_IDS = [
  POSTMAN_SPR8_PQ1_ID,
  POSTMAN_SPR8_PQ2_ID,
  POSTMAN_SPR8_PQ3_ID,
  POSTMAN_SPR8_PQ4_ID,
  POSTMAN_SPR8_FQ1_ID,
  POSTMAN_SPR8_FQ2_ID,
];

const TEST_ACCOUNTS = [
  { email: 'spr8.student1@example.com', role: UserRole.STUDENT },
  { email: 'spr8.student2@example.com', role: UserRole.STUDENT },
  { email: 'spr8.teacher@example.com', role: UserRole.TEACHER },
  { email: 'spr8.admin@example.com', role: UserRole.ADMIN },
];

async function seedSprint8Postman(): Promise<void> {
  await dataSource.initialize();
  const qr = dataSource.createQueryRunner();
  await qr.connect();

  try {
    await qr.startTransaction();

    // 1. Cleanup existing Sprint 8 Postman test data in strict FK order
    await qr.query(
      `DELETE FROM competency_update_logs
       WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com')`,
    );
    await qr.query(
      `DELETE FROM student_skill_competencies
       WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com')`,
    );
    await qr.query(
      `DELETE FROM student_part_competencies
       WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com')`,
    );
    await qr.query(
      `DELETE FROM student_competency_profiles
       WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com')`,
    );
    await qr.query(
      `DELETE FROM learning_goals
       WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com')`,
    );

    await qr.query(
      `DELETE FROM exam_attempt_answers
       WHERE attempt_id IN (
         SELECT id FROM exam_attempts
         WHERE exam_id = ANY($1)
            OR user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com')
       )`,
      [ALL_POSTMAN_EXAM_IDS],
    );
    await qr.query(
      `DELETE FROM exam_attempt_snapshots
       WHERE attempt_id IN (
         SELECT id FROM exam_attempts
         WHERE exam_id = ANY($1)
            OR user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com')
       )`,
      [ALL_POSTMAN_EXAM_IDS],
    );
    await qr.query(
      `DELETE FROM exam_attempts
       WHERE exam_id = ANY($1)
          OR user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com')`,
      [ALL_POSTMAN_EXAM_IDS],
    );

    await qr.query(`DELETE FROM exam_questions WHERE exam_id = ANY($1)`, [ALL_POSTMAN_EXAM_IDS]);
    await qr.query(`DELETE FROM exam_sections WHERE exam_id = ANY($1)`, [ALL_POSTMAN_EXAM_IDS]);
    await qr.query(`DELETE FROM exams WHERE id = ANY($1)`, [ALL_POSTMAN_EXAM_IDS]);

    await qr.query(`DELETE FROM question_options WHERE question_id = ANY($1)`, [
      ALL_POSTMAN_QUESTION_IDS,
    ]);
    await qr.query(`DELETE FROM question_skills WHERE question_id = ANY($1)`, [
      ALL_POSTMAN_QUESTION_IDS,
    ]);
    await qr.query(`DELETE FROM questions WHERE id = ANY($1)`, [ALL_POSTMAN_QUESTION_IDS]);
    await qr.query(`DELETE FROM skills WHERE code LIKE 'TEST_POSTMAN_SPR8_%'`);

    await qr.query(
      `DELETE FROM auth_sessions WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com')`,
    );
    await qr.query(
      `DELETE FROM user_profiles WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'spr8.%@example.com')`,
    );
    await qr.query(`DELETE FROM users WHERE email LIKE 'spr8.%@example.com'`);

    // 2. Seed test accounts (password: Password123!)
    const passwordHash = await hash('Password123!', 10);
    let teacherId = '';
    for (const acc of TEST_ACCOUNTS) {
      const uRes: Array<{ id: string }> = await qr.query(
        `INSERT INTO users (id, email, password_hash, role, status)
         VALUES (gen_random_uuid(), $1, $2, $3, $4)
         RETURNING id`,
        [acc.email, passwordHash, acc.role, UserStatus.ACTIVE],
      );
      if (acc.role === UserRole.TEACHER) {
        teacherId = uRes[0].id;
      }
    }

    // 3. Load TOEIC parts dynamically
    const parts: Array<{ id: string; part_number: number }> = await qr.query(
      `SELECT id, part_number FROM toeic_parts ORDER BY part_number ASC`,
    );
    const partMap = new Map<number, string>();
    for (const p of parts) {
      partMap.set(Number(p.part_number), p.id);
    }

    // 4. Seed 2 skills
    const sListenRes: Array<{ id: string }> = await qr.query(
      `INSERT INTO skills (id, code, name, description)
       VALUES (gen_random_uuid(), 'TEST_POSTMAN_SPR8_LISTENING', 'Nghe Tranh Part 1 (Postman)', 'Skill seed Sprint 8')
       RETURNING id`,
    );
    const sGramRes: Array<{ id: string }> = await qr.query(
      `INSERT INTO skills (id, code, name, description)
       VALUES (gen_random_uuid(), 'TEST_POSTMAN_SPR8_GRAMMAR', 'Ngữ Pháp Part 5 (Postman)', 'Skill seed Sprint 8')
       RETURNING id`,
    );
    const skillListenId = sListenRes[0].id;
    const skillGramId = sGramRes[0].id;

    // 5. Seed Placement Test (published_at = NOW(), max_attempts = 2)
    await qr.query(
      `INSERT INTO exams (
         id, title, slug, description, type, status, duration_minutes,
         allow_part_practice, max_attempts, score_conversion_type, passing_score,
         is_shuffled_questions, is_shuffled_options, published_at, created_by, version, is_deleted
       )
       VALUES (
         $1, 'TEST_POSTMAN_SPR8_Placement_Test', 'test-postman-spr8-placement-test',
         'Đề kiểm tra đầu vào Newman Sprint 8', $2, $3, 45,
         false, 2, $4, 450, false, false, NOW(), $5, 1, false
       )`,
      [
        POSTMAN_SPR8_PLACEMENT_EXAM_ID,
        ExamType.PLACEMENT_TEST,
        ExamStatus.PUBLISHED,
        ScoreConversionType.DEFAULT_ETS,
        teacherId,
      ],
    );

    // 6. Seed Full Test (allow_part_practice = true for Part 5 drill & Implicit Init)
    await qr.query(
      `INSERT INTO exams (
         id, title, slug, description, type, status, duration_minutes,
         allow_part_practice, max_attempts, score_conversion_type, passing_score,
         is_shuffled_questions, is_shuffled_options, published_at, created_by, version, is_deleted
       )
       VALUES (
         $1, 'TEST_POSTMAN_SPR8_Full_Test', 'test-postman-spr8-full-test',
         'Đề thi luyện tập Newman Sprint 8', $2, $3, 120,
         true, 5, $4, 500, false, false, NOW(), $5, 1, false
       )`,
      [
        POSTMAN_SPR8_FULL_EXAM_ID,
        ExamType.FULL_TEST,
        ExamStatus.PUBLISHED,
        ScoreConversionType.DEFAULT_ETS,
        teacherId,
      ],
    );

    const seedQuestionWithOptions = async (params: {
      id: string;
      partNumber: number;
      difficulty: QuestionDifficulty;
      skillId: string;
      correctOptId: string;
      wrongOptId: string;
      label: string;
    }): Promise<void> => {
      const isPart1 = params.partNumber === 1;
      await qr.query(
        `INSERT INTO questions (
           id, content, question_type, difficulty, status, part_id,
           created_by, explanation, version
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 1)`,
        [
          params.id,
          isPart1 ? null : `TEST_POSTMAN_SPR8_Q_${params.label}`,
          QuestionType.SINGLE_CHOICE,
          params.difficulty,
          QuestionStatus.PUBLISHED,
          partMap.get(params.partNumber)!,
          teacherId,
          `TEST_POSTMAN_SPR8_EXP_${params.label}`,
        ],
      );
      await qr.query(`INSERT INTO question_skills (question_id, skill_id) VALUES ($1, $2)`, [
        params.id,
        params.skillId,
      ]);

      await qr.query(
        `INSERT INTO question_options (id, question_id, label, content, is_correct, position)
         VALUES
           ($1, $2, 'A', $3, true, 1),
           ($4, $2, 'B', $5, false, 2),
           (gen_random_uuid(), $2, 'C', $6, false, 3),
           (gen_random_uuid(), $2, 'D', $7, false, 4)`,
        [
          params.correctOptId,
          params.id,
          isPart1 ? null : `Correct A ${params.label}`,
          params.wrongOptId,
          isPart1 ? null : `Wrong B ${params.label}`,
          isPart1 ? null : `Wrong C ${params.label}`,
          isPart1 ? null : `Wrong D ${params.label}`,
        ],
      );
    };

    // Seed 4 questions for Placement Test (2 Part 1 + 2 Part 5)
    await seedQuestionWithOptions({
      id: POSTMAN_SPR8_PQ1_ID,
      partNumber: 1,
      difficulty: QuestionDifficulty.MEDIUM,
      skillId: skillListenId,
      correctOptId: POSTMAN_SPR8_PQ1_OPT_CORRECT,
      wrongOptId: POSTMAN_SPR8_PQ1_OPT_WRONG,
      label: 'PL_P1_1',
    });
    await seedQuestionWithOptions({
      id: POSTMAN_SPR8_PQ2_ID,
      partNumber: 1,
      difficulty: QuestionDifficulty.HARD,
      skillId: skillListenId,
      correctOptId: POSTMAN_SPR8_PQ2_OPT_CORRECT,
      wrongOptId: POSTMAN_SPR8_PQ2_OPT_WRONG,
      label: 'PL_P1_2',
    });
    await seedQuestionWithOptions({
      id: POSTMAN_SPR8_PQ3_ID,
      partNumber: 5,
      difficulty: QuestionDifficulty.EASY,
      skillId: skillGramId,
      correctOptId: POSTMAN_SPR8_PQ3_OPT_CORRECT,
      wrongOptId: POSTMAN_SPR8_PQ3_OPT_WRONG,
      label: 'PL_P5_1',
    });
    await seedQuestionWithOptions({
      id: POSTMAN_SPR8_PQ4_ID,
      partNumber: 5,
      difficulty: QuestionDifficulty.HARD,
      skillId: skillGramId,
      correctOptId: POSTMAN_SPR8_PQ4_OPT_CORRECT,
      wrongOptId: POSTMAN_SPR8_PQ4_OPT_WRONG,
      label: 'PL_P5_2',
    });

    const pSec1: Array<{ id: string }> = await qr.query(
      `INSERT INTO exam_sections (id, exam_id, part_id, target_questions_count, target_duration_minutes)
       VALUES (gen_random_uuid(), $1, $2, 2, 15) RETURNING id`,
      [POSTMAN_SPR8_PLACEMENT_EXAM_ID, partMap.get(1)!],
    );
    const pSec5: Array<{ id: string }> = await qr.query(
      `INSERT INTO exam_sections (id, exam_id, part_id, target_questions_count, target_duration_minutes)
       VALUES (gen_random_uuid(), $1, $2, 2, 15) RETURNING id`,
      [POSTMAN_SPR8_PLACEMENT_EXAM_ID, partMap.get(5)!],
    );

    await qr.query(
      `INSERT INTO exam_questions (id, exam_id, exam_section_id, question_id, order_index)
       VALUES
         (gen_random_uuid(), $1, $2, $3, 1),
         (gen_random_uuid(), $1, $2, $4, 2),
         (gen_random_uuid(), $1, $5, $6, 3),
         (gen_random_uuid(), $1, $5, $7, 4)`,
      [
        POSTMAN_SPR8_PLACEMENT_EXAM_ID,
        pSec1[0].id,
        POSTMAN_SPR8_PQ1_ID,
        POSTMAN_SPR8_PQ2_ID,
        pSec5[0].id,
        POSTMAN_SPR8_PQ3_ID,
        POSTMAN_SPR8_PQ4_ID,
      ],
    );

    // Seed 2 Part 5 questions for Full Test
    await seedQuestionWithOptions({
      id: POSTMAN_SPR8_FQ1_ID,
      partNumber: 5,
      difficulty: QuestionDifficulty.HARD,
      skillId: skillGramId,
      correctOptId: POSTMAN_SPR8_FQ1_OPT_CORRECT,
      wrongOptId: POSTMAN_SPR8_FQ1_OPT_WRONG,
      label: 'FT_P5_1',
    });
    await seedQuestionWithOptions({
      id: POSTMAN_SPR8_FQ2_ID,
      partNumber: 5,
      difficulty: QuestionDifficulty.MEDIUM,
      skillId: skillGramId,
      correctOptId: POSTMAN_SPR8_FQ2_OPT_CORRECT,
      wrongOptId: POSTMAN_SPR8_FQ2_OPT_WRONG,
      label: 'FT_P5_2',
    });

    const fSec5: Array<{ id: string }> = await qr.query(
      `INSERT INTO exam_sections (id, exam_id, part_id, target_questions_count, target_duration_minutes)
       VALUES (gen_random_uuid(), $1, $2, 2, 15) RETURNING id`,
      [POSTMAN_SPR8_FULL_EXAM_ID, partMap.get(5)!],
    );

    await qr.query(
      `INSERT INTO exam_questions (id, exam_id, exam_section_id, question_id, order_index)
       VALUES
         (gen_random_uuid(), $1, $2, $3, 1),
         (gen_random_uuid(), $1, $2, $4, 2)`,
      [POSTMAN_SPR8_FULL_EXAM_ID, fSec5[0].id, POSTMAN_SPR8_FQ1_ID, POSTMAN_SPR8_FQ2_ID],
    );

    await qr.commitTransaction();
    console.log('✅ Sprint 8 Postman test fixtures seeded successfully.');
  } catch (error) {
    await qr.rollbackTransaction();
    console.error('❌ Failed to seed Sprint 8 Postman fixtures:', error);
    process.exitCode = 1;
  } finally {
    await qr.release();
    await dataSource.destroy();
  }
}

void seedSprint8Postman();
