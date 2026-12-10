import 'reflect-metadata';
import { hash } from 'bcrypt';
import { config } from 'dotenv';
import { UserRole } from '../../../../src/common/enums/user-role.enum';
import { UserStatus } from '../../../../src/common/enums/user-status.enum';
import dataSource from '../../../../src/database/data-source';
import { QuestionDifficulty } from '../../../../src/modules/questions/enums/question-difficulty.enum';
import { QuestionStatus } from '../../../../src/modules/questions/enums/question-status.enum';
import { QuestionType } from '../../../../src/modules/questions/enums/question-type.enum';
import { ReviewScheduleStatus } from '../../../../src/modules/review-schedule/enums/review-schedule-status.enum';
import { ReviewSourceType } from '../../../../src/modules/review-schedule/enums/review-source-type.enum';
import {
  addDaysDateVN,
  getTodayDateVN,
} from '../../../../src/modules/review-schedule/utils/leitner-scheduler.util';

config();

const STUDENT1_ID = 'f9000000-0000-4000-8000-000000000011';
const STUDENT2_ID = 'f9000000-0000-4000-8000-000000000012';
const TEACHER_ID = 'f9000000-0000-4000-8000-000000000001';
const GROUP_ID = 'f9000000-0000-4000-8000-000000000101';
const ALL_USER_IDS = [TEACHER_ID, STUDENT1_ID, STUDENT2_ID];

const TEST_ACCOUNTS = [
  { id: TEACHER_ID, email: 'spr9.teacher@example.com', role: UserRole.TEACHER },
  { id: STUDENT1_ID, email: 'spr9.student1@example.com', role: UserRole.STUDENT },
  { id: STUDENT2_ID, email: 'spr9.student2@example.com', role: UserRole.STUDENT },
];

async function cleanupSprint9Postman(): Promise<void> {
  // FK-safe order: delete adaptive_practice_sessions & review_schedules BEFORE questions (ON DELETE RESTRICT)
  await dataSource.query(
    `DELETE FROM "adaptive_practice_sessions" WHERE "user_id" = ANY($1::uuid[])`,
    [ALL_USER_IDS],
  );
  await dataSource.query(`DELETE FROM "review_schedules" WHERE "user_id" = ANY($1::uuid[])`, [
    ALL_USER_IDS,
  ]);
  await dataSource.query(`DELETE FROM "daily_study_activities" WHERE "user_id" = ANY($1::uuid[])`, [
    ALL_USER_IDS,
  ]);
  await dataSource.query(`DELETE FROM "study_roadmaps" WHERE "user_id" = ANY($1::uuid[])`, [
    ALL_USER_IDS,
  ]);
  await dataSource.query(`DELETE FROM "competency_update_logs" WHERE "user_id" = ANY($1::uuid[])`, [
    ALL_USER_IDS,
  ]);
  await dataSource.query(
    `DELETE FROM "student_part_competencies" WHERE "user_id" = ANY($1::uuid[])`,
    [ALL_USER_IDS],
  );
  await dataSource.query(
    `DELETE FROM "student_skill_competencies" WHERE "user_id" = ANY($1::uuid[])`,
    [ALL_USER_IDS],
  );
  await dataSource.query(
    `DELETE FROM "student_competency_profiles" WHERE "user_id" = ANY($1::uuid[])`,
    [ALL_USER_IDS],
  );
  await dataSource.query(`DELETE FROM "learning_goals" WHERE "user_id" = ANY($1::uuid[])`, [
    ALL_USER_IDS,
  ]);
  await dataSource.query(`DELETE FROM "auth_sessions" WHERE "user_id" = ANY($1::uuid[])`, [
    ALL_USER_IDS,
  ]);
  await dataSource.query(`DELETE FROM "questions" WHERE "created_by" = $1`, [TEACHER_ID]);
  await dataSource.query(`DELETE FROM "question_groups" WHERE "created_by" = $1`, [TEACHER_ID]);
  await dataSource.query(`DELETE FROM "users" WHERE "id" = ANY($1::uuid[])`, [ALL_USER_IDS]);
}

async function seedSprint9Postman(): Promise<void> {
  await cleanupSprint9Postman();

  const passwordHash = await hash('Password123!', 10);
  for (const acc of TEST_ACCOUNTS) {
    await dataSource.query(
      `INSERT INTO "users" ("id", "email", "password_hash", "role", "status")
       VALUES ($1, $2, $3, $4, $5)`,
      [acc.id, acc.email, passwordHash, acc.role, UserStatus.ACTIVE],
    );
  }

  const parts = await dataSource.query(
    `SELECT "id", "part_number" FROM "toeic_parts" ORDER BY "part_number" ASC`,
  );
  const partIdByNumber = new Map<number, string>();
  for (const p of parts) {
    partIdByNumber.set(Number(p.part_number), p.id);
  }

  await dataSource.query(
    `INSERT INTO "question_groups" ("id", "title", "context", "created_by")
     VALUES ($1, 'Sprint 9 Postman Part 3 Dialogue', 'Speaker A: Ready? Speaker B: Yes.', $2)`,
    [GROUP_ID, TEACHER_ID],
  );

  const insertQuestion = async (
    idx: number,
    partNumber: number,
    content: string | null,
    difficulty: QuestionDifficulty,
    groupId: string | null = null,
    groupOrder: number | null = null,
  ): Promise<string> => {
    const qId = `f9000000-0000-4000-8000-0000000010${String(idx).padStart(2, '0')}`;
    const optA = `f9000000-0000-4000-8000-0000000020${String(idx).padStart(2, '0')}`;
    const optB = `f9000000-0000-4000-8000-0000000030${String(idx).padStart(2, '0')}`;

    await dataSource.query(
      `INSERT INTO "questions" ("id", "content", "question_type", "status", "created_by", "question_group_id", "group_order", "explanation", "part_id", "difficulty")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        qId,
        content,
        QuestionType.SINGLE_CHOICE,
        QuestionStatus.PUBLISHED,
        TEACHER_ID,
        groupId,
        groupOrder,
        `Explanation for Sprint 9 Postman Q${idx}`,
        partIdByNumber.get(partNumber),
        difficulty,
      ],
    );

    await dataSource.query(
      `INSERT INTO "question_options" ("id", "question_id", "label", "content", "is_correct", "position")
       VALUES ($1, $2, 'A', $3, true, 1), ($4, $2, 'B', $5, false, 2)`,
      [
        optA,
        qId,
        partNumber <= 2 ? null : `Correct choice ${idx}`,
        optB,
        partNumber <= 2 ? null : `Wrong choice ${idx}`,
      ],
    );
    return qId;
  };

  // Part 1 (nullable content #1002)
  await insertQuestion(1, 1, null, QuestionDifficulty.EASY);
  await insertQuestion(2, 1, null, QuestionDifficulty.MEDIUM);
  // Part 3 Group (3 questions)
  await insertQuestion(3, 3, 'What is the topic?', QuestionDifficulty.MEDIUM, GROUP_ID, 1);
  await insertQuestion(4, 3, 'Who is speaking?', QuestionDifficulty.MEDIUM, GROUP_ID, 2);
  await insertQuestion(5, 3, 'What happens next?', QuestionDifficulty.HARD, GROUP_ID, 3);
  // Part 5 singles (7 questions)
  const q6 = await insertQuestion(6, 5, 'Part 5 Postman question #6', QuestionDifficulty.EASY);
  const q7 = await insertQuestion(7, 5, 'Part 5 Postman question #7', QuestionDifficulty.MEDIUM);
  for (let i = 8; i <= 12; i++) {
    await insertQuestion(i, 5, `Part 5 Postman question #${i}`, QuestionDifficulty.MEDIUM);
  }

  // Pre-seed 2 due review_schedules (1 overdue + 1 due today VN) for student1
  const todayVN = getTodayDateVN();
  const yesterdayVN = addDaysDateVN(todayVN, -1);
  await dataSource.query(
    `INSERT INTO "review_schedules" ("user_id", "question_id", "part_number", "box_level", "status", "due_date", "lapse_count", "review_count", "last_source_type")
     VALUES
       ($1, $2, 5, 1, $4, $5, 1, 0, $7),
       ($1, $3, 5, 1, $4, $6, 1, 0, $7)`,
    [
      STUDENT1_ID,
      q6,
      q7,
      ReviewScheduleStatus.ACTIVE,
      yesterdayVN,
      todayVN,
      ReviewSourceType.EXAM_ATTEMPT,
    ],
  );
}

async function main(): Promise<void> {
  const isCleanup = process.argv.includes('--cleanup');
  await dataSource.initialize();
  try {
    if (isCleanup) {
      await cleanupSprint9Postman();
      console.log('[Sprint 9 Postman] Cleanup completed cleanly.');
    } else {
      await seedSprint9Postman();
      console.log('[Sprint 9 Postman] Seed completed cleanly.');
    }
  } finally {
    await dataSource.destroy();
  }
}

void main();
