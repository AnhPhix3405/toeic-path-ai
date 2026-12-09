import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSprint9AdaptiveRoadmapAndDashboardSchema1788000022000 implements MigrationInterface {
  name = 'CreateSprint9AdaptiveRoadmapAndDashboardSchema1788000022000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Create 9 new PostgreSQL ENUM types
    await queryRunner.query(`
      CREATE TYPE "adaptive_practice_mode_enum" AS ENUM (
        'daily_recommended',
        'weak_skills',
        'part_focus',
        'review_due',
        'roadmap_item'
      )
    `);
    await queryRunner.query(`
      CREATE TYPE "adaptive_practice_status_enum" AS ENUM (
        'in_progress',
        'completed',
        'abandoned'
      )
    `);
    await queryRunner.query(`
      CREATE TYPE "post_processing_status_enum" AS ENUM (
        'pending',
        'done',
        'failed'
      )
    `);
    await queryRunner.query(`
      CREATE TYPE "adaptive_selection_reason_enum" AS ENUM (
        'weak_part',
        'weak_skill',
        'review_due',
        'difficulty_progression',
        'exploration'
      )
    `);
    await queryRunner.query(`
      CREATE TYPE "review_schedule_status_enum" AS ENUM (
        'active',
        'mastered',
        'suspended'
      )
    `);
    await queryRunner.query(`
      CREATE TYPE "review_source_type_enum" AS ENUM (
        'exam_attempt',
        'adaptive_practice'
      )
    `);
    await queryRunner.query(`
      CREATE TYPE "roadmap_status_enum" AS ENUM (
        'active',
        'completed',
        'archived'
      )
    `);
    await queryRunner.query(`
      CREATE TYPE "roadmap_item_type_enum" AS ENUM (
        'adaptive_practice',
        'review_session',
        'mini_test',
        'full_test'
      )
    `);
    await queryRunner.query(`
      CREATE TYPE "roadmap_item_status_enum" AS ENUM (
        'pending',
        'in_progress',
        'completed',
        'skipped'
      )
    `);

    // Extend existing competency_trigger_type_enum
    await queryRunner.query(`
      ALTER TYPE "competency_trigger_type_enum"
      ADD VALUE IF NOT EXISTS 'adaptive_practice_update'
    `);

    // 2. Create study_roadmaps
    await queryRunner.query(`
      CREATE TABLE "study_roadmaps" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "title" varchar(255) NOT NULL,
        "status" "roadmap_status_enum" NOT NULL DEFAULT 'active',
        "start_date" date NOT NULL,
        "end_date" date NOT NULL,
        "total_weeks" smallint NOT NULL,
        "target_score_snapshot" integer NOT NULL,
        "starting_score_snapshot" integer,
        "daily_study_minutes_snapshot" integer NOT NULL DEFAULT 45,
        "weekly_study_days_snapshot" smallint NOT NULL DEFAULT 5,
        "completion_percentage" numeric(5,2) NOT NULL DEFAULT 0,
        "completed_items_count" integer NOT NULL DEFAULT 0,
        "total_items_count" integer NOT NULL DEFAULT 0,
        "version" integer NOT NULL DEFAULT 1,
        "generated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_study_roadmaps" PRIMARY KEY ("id"),
        CONSTRAINT "FK_study_roadmaps_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "chk_study_roadmaps_bounds" CHECK (
          "total_weeks" BETWEEN 1 AND 24
          AND "end_date" >= "start_date"
          AND "completion_percentage" BETWEEN 0 AND 100
          AND "completed_items_count" >= 0
          AND "total_items_count" >= 0
          AND "target_score_snapshot" BETWEEN 10 AND 990
          AND "daily_study_minutes_snapshot" BETWEEN 15 AND 360
          AND "weekly_study_days_snapshot" BETWEEN 1 AND 7
        )
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_user_single_active_roadmap"
      ON "study_roadmaps" ("user_id")
      WHERE "status" = 'active'
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_study_roadmaps_user_created"
      ON "study_roadmaps" ("user_id", "created_at" DESC)
    `);

    // 3. Create roadmap_items (no FK on linked_session_id to avoid circular FK)
    await queryRunner.query(`
      CREATE TABLE "roadmap_items" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "roadmap_id" uuid NOT NULL,
        "week_number" smallint NOT NULL,
        "order_index" integer NOT NULL,
        "title" varchar(255) NOT NULL,
        "description" text,
        "item_type" "roadmap_item_type_enum" NOT NULL,
        "target_part_numbers" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "target_skill_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "estimated_minutes" integer NOT NULL DEFAULT 30,
        "status" "roadmap_item_status_enum" NOT NULL DEFAULT 'pending',
        "linked_session_id" uuid,
        "completed_at" timestamptz,
        "version" integer NOT NULL DEFAULT 1,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_roadmap_items" PRIMARY KEY ("id"),
        CONSTRAINT "FK_roadmap_items_roadmap" FOREIGN KEY ("roadmap_id")
          REFERENCES "study_roadmaps"("id") ON DELETE CASCADE,
        CONSTRAINT "uq_roadmap_items_week_order" UNIQUE ("roadmap_id", "week_number", "order_index"),
        CONSTRAINT "chk_roadmap_items_bounds" CHECK (
          "week_number" >= 1
          AND "order_index" >= 1
          AND "estimated_minutes" BETWEEN 5 AND 360
        )
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_roadmap_items_roadmap_status"
      ON "roadmap_items" ("roadmap_id", "status", "week_number" ASC, "order_index" ASC)
    `);

    // 4. Create adaptive_practice_sessions
    await queryRunner.query(`
      CREATE TABLE "adaptive_practice_sessions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "mode" "adaptive_practice_mode_enum" NOT NULL,
        "status" "adaptive_practice_status_enum" NOT NULL DEFAULT 'in_progress',
        "target_question_count" integer NOT NULL,
        "total_questions" integer NOT NULL,
        "answered_count" integer NOT NULL DEFAULT 0,
        "correct_count" integer NOT NULL DEFAULT 0,
        "wrong_count" integer NOT NULL DEFAULT 0,
        "skipped_count" integer NOT NULL DEFAULT 0,
        "accuracy_percentage" numeric(5,2),
        "duration_spent_seconds" integer,
        "config_snapshot" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "roadmap_item_id" uuid,
        "post_processing_status" "post_processing_status_enum" NOT NULL DEFAULT 'pending',
        "post_processing_error" varchar(500),
        "started_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "completed_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_adaptive_practice_sessions" PRIMARY KEY ("id"),
        CONSTRAINT "FK_adaptive_sessions_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_adaptive_sessions_roadmap_item" FOREIGN KEY ("roadmap_item_id")
          REFERENCES "roadmap_items"("id") ON DELETE SET NULL,
        CONSTRAINT "chk_adaptive_sessions_counts" CHECK (
          "target_question_count" BETWEEN 5 AND 30
          AND "total_questions" > 0
          AND "answered_count" >= 0
          AND "correct_count" >= 0
          AND "wrong_count" >= 0
          AND "skipped_count" >= 0
        ),
        CONSTRAINT "chk_adaptive_sessions_accuracy" CHECK (
          "accuracy_percentage" IS NULL
          OR ("accuracy_percentage" >= 0 AND "accuracy_percentage" <= 100)
        ),
        CONSTRAINT "chk_adaptive_sessions_duration" CHECK (
          "duration_spent_seconds" IS NULL OR "duration_spent_seconds" >= 0
        )
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_user_single_active_adaptive_session"
      ON "adaptive_practice_sessions" ("user_id")
      WHERE "status" = 'in_progress'
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_adaptive_sessions_user_created"
      ON "adaptive_practice_sessions" ("user_id", "created_at" DESC)
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_adaptive_sessions_post_proc"
      ON "adaptive_practice_sessions" ("post_processing_status", "completed_at")
      WHERE "status" = 'completed' AND "post_processing_status" = 'failed'
    `);

    // 5. Create adaptive_practice_items
    await queryRunner.query(`
      CREATE TABLE "adaptive_practice_items" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "session_id" uuid NOT NULL,
        "question_id" uuid NOT NULL,
        "question_group_id" uuid,
        "part_number" smallint NOT NULL,
        "order_index" integer NOT NULL,
        "selection_reason" "adaptive_selection_reason_enum" NOT NULL,
        "correct_option_id" uuid NOT NULL,
        "options_snapshot" jsonb NOT NULL,
        "selected_option_id" uuid,
        "is_correct" boolean,
        "time_spent_seconds" integer NOT NULL DEFAULT 0,
        "answered_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_adaptive_practice_items" PRIMARY KEY ("id"),
        CONSTRAINT "FK_adaptive_items_session" FOREIGN KEY ("session_id")
          REFERENCES "adaptive_practice_sessions"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_adaptive_items_question" FOREIGN KEY ("question_id")
          REFERENCES "questions"("id") ON DELETE RESTRICT,
        CONSTRAINT "uq_adaptive_items_session_question" UNIQUE ("session_id", "question_id"),
        CONSTRAINT "uq_adaptive_items_session_order" UNIQUE ("session_id", "order_index"),
        CONSTRAINT "chk_adaptive_items_bounds" CHECK (
          "part_number" BETWEEN 1 AND 7
          AND "order_index" >= 1
          AND "time_spent_seconds" >= 0
        )
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_adaptive_items_session_answered"
      ON "adaptive_practice_items" ("session_id", "answered_at" DESC)
    `);

    // 6. Create review_schedules
    await queryRunner.query(`
      CREATE TABLE "review_schedules" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "question_id" uuid NOT NULL,
        "part_number" smallint NOT NULL,
        "box_level" smallint NOT NULL DEFAULT 1,
        "status" "review_schedule_status_enum" NOT NULL DEFAULT 'active',
        "due_date" date,
        "lapse_count" integer NOT NULL DEFAULT 0,
        "review_count" integer NOT NULL DEFAULT 0,
        "last_source_type" "review_source_type_enum" NOT NULL,
        "last_reviewed_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_review_schedules" PRIMARY KEY ("id"),
        CONSTRAINT "FK_review_schedules_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_review_schedules_question" FOREIGN KEY ("question_id")
          REFERENCES "questions"("id") ON DELETE CASCADE,
        CONSTRAINT "uq_review_schedules_user_question" UNIQUE ("user_id", "question_id"),
        CONSTRAINT "chk_review_schedules_bounds" CHECK (
          "part_number" BETWEEN 1 AND 7
          AND "box_level" BETWEEN 1 AND 5
          AND "lapse_count" >= 0
          AND "review_count" >= 0
        )
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_review_schedules_user_status_due"
      ON "review_schedules" ("user_id", "status", "due_date" ASC)
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_review_schedules_question"
      ON "review_schedules" ("question_id")
    `);

    // 7. Create daily_study_activities
    await queryRunner.query(`
      CREATE TABLE "daily_study_activities" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "activity_date" date NOT NULL,
        "study_minutes" integer NOT NULL DEFAULT 0,
        "questions_answered" integer NOT NULL DEFAULT 0,
        "exam_attempts_submitted" integer NOT NULL DEFAULT 0,
        "practice_sessions_completed" integer NOT NULL DEFAULT 0,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_daily_study_activities" PRIMARY KEY ("id"),
        CONSTRAINT "FK_daily_study_activities_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "uq_daily_study_activities_user_date" UNIQUE ("user_id", "activity_date"),
        CONSTRAINT "chk_daily_study_activities_non_negative" CHECK (
          "study_minutes" >= 0
          AND "questions_answered" >= 0
          AND "exam_attempts_submitted" >= 0
          AND "practice_sessions_completed" >= 0
        )
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_daily_study_activities_user_date_desc"
      ON "daily_study_activities" ("user_id", "activity_date" DESC)
    `);

    // 8. Extend competency_update_logs with XOR practice_session_id
    await queryRunner.query(`
      ALTER TABLE "competency_update_logs"
      ALTER COLUMN "attempt_id" DROP NOT NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "competency_update_logs"
      ADD COLUMN "practice_session_id" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "competency_update_logs"
      ADD CONSTRAINT "UQ_competency_logs_practice_session_id" UNIQUE ("practice_session_id")
    `);
    await queryRunner.query(`
      ALTER TABLE "competency_update_logs"
      ADD CONSTRAINT "FK_competency_logs_practice_session"
      FOREIGN KEY ("practice_session_id") REFERENCES "adaptive_practice_sessions"("id") ON DELETE CASCADE
    `);
    await queryRunner.query(`
      ALTER TABLE "competency_update_logs"
      ADD CONSTRAINT "chk_competency_logs_source_exclusive" CHECK (
        ("attempt_id" IS NOT NULL AND "practice_session_id" IS NULL)
        OR ("attempt_id" IS NULL AND "practice_session_id" IS NOT NULL)
      )
    `);

    // 9. Add anti-repetition index on exam_attempt_answers
    await queryRunner.query(`
      CREATE INDEX "idx_attempt_answers_attempt_answered_at"
      ON "exam_attempt_answers" ("attempt_id", "answered_at" DESC)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // 1. Drop index on exam_attempt_answers
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_attempt_answers_attempt_answered_at"`);

    // 2. Revert competency_update_logs XOR columns & enum safely
    await queryRunner.query(`
      ALTER TABLE "competency_update_logs"
      DROP CONSTRAINT IF EXISTS "chk_competency_logs_source_exclusive"
    `);
    await queryRunner.query(`
      DELETE FROM "competency_update_logs"
      WHERE "practice_session_id" IS NOT NULL
         OR "trigger_type"::text = 'adaptive_practice_update'
    `);
    await queryRunner.query(`
      ALTER TABLE "competency_update_logs"
      DROP CONSTRAINT IF EXISTS "FK_competency_logs_practice_session"
    `);
    await queryRunner.query(`
      ALTER TABLE "competency_update_logs"
      DROP CONSTRAINT IF EXISTS "UQ_competency_logs_practice_session_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "competency_update_logs"
      DROP COLUMN IF EXISTS "practice_session_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "competency_update_logs"
      ALTER COLUMN "attempt_id" SET NOT NULL
    `);

    // Safely downgrade competency_trigger_type_enum back to 4 values
    await queryRunner.query(`
      ALTER TYPE "competency_trigger_type_enum" RENAME TO "competency_trigger_type_enum_old"
    `);
    await queryRunner.query(`
      CREATE TYPE "competency_trigger_type_enum" AS ENUM (
        'placement_init',
        'implicit_init',
        'attempt_update',
        'recalculation'
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "competency_update_logs"
      ALTER COLUMN "trigger_type" TYPE "competency_trigger_type_enum"
      USING ("trigger_type"::text::"competency_trigger_type_enum")
    `);
    await queryRunner.query(`DROP TYPE IF EXISTS "competency_trigger_type_enum_old" CASCADE`);

    // 3. Drop 6 new tables in reverse FK DAG order
    await queryRunner.query(`DROP TABLE IF EXISTS "daily_study_activities"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "review_schedules"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "adaptive_practice_items"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "adaptive_practice_sessions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "roadmap_items"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "study_roadmaps"`);

    // 4. Drop 9 new ENUM types
    await queryRunner.query(`DROP TYPE IF EXISTS "roadmap_item_status_enum" CASCADE`);
    await queryRunner.query(`DROP TYPE IF EXISTS "roadmap_item_type_enum" CASCADE`);
    await queryRunner.query(`DROP TYPE IF EXISTS "roadmap_status_enum" CASCADE`);
    await queryRunner.query(`DROP TYPE IF EXISTS "review_source_type_enum" CASCADE`);
    await queryRunner.query(`DROP TYPE IF EXISTS "review_schedule_status_enum" CASCADE`);
    await queryRunner.query(`DROP TYPE IF EXISTS "adaptive_selection_reason_enum" CASCADE`);
    await queryRunner.query(`DROP TYPE IF EXISTS "post_processing_status_enum" CASCADE`);
    await queryRunner.query(`DROP TYPE IF EXISTS "adaptive_practice_status_enum" CASCADE`);
    await queryRunner.query(`DROP TYPE IF EXISTS "adaptive_practice_mode_enum" CASCADE`);
  }
}
