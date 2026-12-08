import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSprint8GoalsAndCompetencySchema1788000021000 implements MigrationInterface {
  name = 'CreateSprint8GoalsAndCompetencySchema1788000021000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "learning_focus_mode_enum" AS ENUM (
        'balanced',
        'listening',
        'reading'
      )
    `);

    await queryRunner.query(`
      CREATE TYPE "competency_level_enum" AS ENUM (
        'weak',
        'developing',
        'proficient',
        'mastered'
      )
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
      CREATE TABLE "learning_goals" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "current_score" integer NULL,
        "target_score" integer NOT NULL,
        "target_exam_date" date NULL,
        "daily_study_minutes" integer NOT NULL DEFAULT 45,
        "weekly_study_days" integer NOT NULL DEFAULT 5,
        "focus_mode" "learning_focus_mode_enum" NOT NULL DEFAULT 'balanced',
        "version" integer NOT NULL DEFAULT 1,
        "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "UQ_learning_goals_user_id" UNIQUE ("user_id"),
        CONSTRAINT "FK_learning_goals_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "chk_learning_goals_target_score"
          CHECK ("target_score" BETWEEN 10 AND 990 AND "target_score" % 5 = 0),
        CONSTRAINT "chk_learning_goals_current_score"
          CHECK ("current_score" IS NULL OR ("current_score" BETWEEN 10 AND 990 AND "current_score" % 5 = 0)),
        CONSTRAINT "chk_learning_goals_target_gte_current"
          CHECK ("current_score" IS NULL OR "target_score" >= "current_score"),
        CONSTRAINT "chk_learning_goals_daily_minutes"
          CHECK ("daily_study_minutes" BETWEEN 15 AND 360),
        CONSTRAINT "chk_learning_goals_weekly_days"
          CHECK ("weekly_study_days" BETWEEN 1 AND 7),
        CONSTRAINT "chk_learning_goals_version"
          CHECK ("version" >= 1)
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "student_competency_profiles" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "is_initialized" boolean NOT NULL DEFAULT false,
        "initialized_from_attempt_id" uuid NULL,
        "initialized_at" timestamptz NULL,
        "last_processed_attempt_id" uuid NULL,
        "estimated_listening_score" integer NULL,
        "estimated_reading_score" integer NULL,
        "estimated_total_score" integer NULL,
        "overall_mastery" numeric(5,4) NOT NULL DEFAULT 0,
        "overall_confidence" numeric(5,4) NOT NULL DEFAULT 0,
        "total_attempts_processed" integer NOT NULL DEFAULT 0,
        "total_questions_evaluated" integer NOT NULL DEFAULT 0,
        "version" integer NOT NULL DEFAULT 1,
        "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "UQ_competency_profiles_user_id" UNIQUE ("user_id"),
        CONSTRAINT "FK_competency_profiles_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_competency_profiles_init_attempt" FOREIGN KEY ("initialized_from_attempt_id")
          REFERENCES "exam_attempts"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_competency_profiles_last_attempt" FOREIGN KEY ("last_processed_attempt_id")
          REFERENCES "exam_attempts"("id") ON DELETE SET NULL,
        CONSTRAINT "chk_competency_profile_mastery_range"
          CHECK ("overall_mastery" >= 0 AND "overall_mastery" <= 1),
        CONSTRAINT "chk_competency_profile_confidence_range"
          CHECK ("overall_confidence" >= 0 AND "overall_confidence" <= 1),
        CONSTRAINT "chk_competency_profile_scores_range"
          CHECK (
            ("estimated_listening_score" IS NULL OR ("estimated_listening_score" BETWEEN 5 AND 495 AND "estimated_listening_score" % 5 = 0)) AND
            ("estimated_reading_score" IS NULL OR ("estimated_reading_score" BETWEEN 5 AND 495 AND "estimated_reading_score" % 5 = 0)) AND
            ("estimated_total_score" IS NULL OR ("estimated_total_score" BETWEEN 10 AND 990 AND "estimated_total_score" % 5 = 0))
          ),
        CONSTRAINT "chk_competency_profile_counters_non_negative"
          CHECK ("total_attempts_processed" >= 0 AND "total_questions_evaluated" >= 0 AND "version" >= 1)
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "student_part_competencies" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "part_id" uuid NOT NULL,
        "part_number" smallint NOT NULL,
        "mastery_score" numeric(5,4) NOT NULL DEFAULT 0.5000,
        "confidence_score" numeric(5,4) NOT NULL DEFAULT 0.0000,
        "level" "competency_level_enum" NOT NULL DEFAULT 'developing',
        "total_questions" integer NOT NULL DEFAULT 0,
        "correct_count" integer NOT NULL DEFAULT 0,
        "wrong_count" integer NOT NULL DEFAULT 0,
        "skipped_count" integer NOT NULL DEFAULT 0,
        "avg_time_seconds" numeric(7,2) NOT NULL DEFAULT 0.00,
        "last_practiced_at" timestamptz NULL,
        "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "UQ_part_competencies_user_part" UNIQUE ("user_id", "part_id"),
        CONSTRAINT "UQ_part_competencies_user_part_number" UNIQUE ("user_id", "part_number"),
        CONSTRAINT "FK_part_competencies_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_part_competencies_part" FOREIGN KEY ("part_id")
          REFERENCES "toeic_parts"("id") ON DELETE RESTRICT,
        CONSTRAINT "chk_part_comp_part_number"
          CHECK ("part_number" BETWEEN 1 AND 7),
        CONSTRAINT "chk_part_comp_mastery_range"
          CHECK ("mastery_score" >= 0 AND "mastery_score" <= 1),
        CONSTRAINT "chk_part_comp_confidence_range"
          CHECK ("confidence_score" >= 0 AND "confidence_score" <= 1),
        CONSTRAINT "chk_part_comp_counters_non_negative"
          CHECK (
            "total_questions" >= 0 AND
            "correct_count" >= 0 AND
            "wrong_count" >= 0 AND
            "skipped_count" >= 0 AND
            "avg_time_seconds" >= 0 AND
            ("correct_count" + "wrong_count" + "skipped_count" = "total_questions")
          )
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_part_comp_user_mastery"
      ON "student_part_competencies" ("user_id", "mastery_score" ASC)
    `);

    await queryRunner.query(`
      CREATE TABLE "student_skill_competencies" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "skill_id" uuid NOT NULL,
        "mastery_score" numeric(5,4) NOT NULL DEFAULT 0.5000,
        "confidence_score" numeric(5,4) NOT NULL DEFAULT 0.0000,
        "level" "competency_level_enum" NOT NULL DEFAULT 'developing',
        "total_questions" integer NOT NULL DEFAULT 0,
        "correct_count" integer NOT NULL DEFAULT 0,
        "wrong_count" integer NOT NULL DEFAULT 0,
        "skipped_count" integer NOT NULL DEFAULT 0,
        "avg_time_seconds" numeric(7,2) NOT NULL DEFAULT 0.00,
        "last_practiced_at" timestamptz NULL,
        "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "UQ_skill_competencies_user_skill" UNIQUE ("user_id", "skill_id"),
        CONSTRAINT "FK_skill_competencies_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_skill_competencies_skill" FOREIGN KEY ("skill_id")
          REFERENCES "skills"("id") ON DELETE RESTRICT,
        CONSTRAINT "chk_skill_comp_mastery_range"
          CHECK ("mastery_score" >= 0 AND "mastery_score" <= 1),
        CONSTRAINT "chk_skill_comp_confidence_range"
          CHECK ("confidence_score" >= 0 AND "confidence_score" <= 1),
        CONSTRAINT "chk_skill_comp_counters_non_negative"
          CHECK (
            "total_questions" >= 0 AND
            "correct_count" >= 0 AND
            "wrong_count" >= 0 AND
            "skipped_count" >= 0 AND
            "avg_time_seconds" >= 0 AND
            ("correct_count" + "wrong_count" + "skipped_count" = "total_questions")
          )
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_skill_comp_user_mastery"
      ON "student_skill_competencies" ("user_id", "mastery_score" ASC)
    `);

    await queryRunner.query(`
      CREATE TABLE "competency_update_logs" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "attempt_id" uuid NOT NULL,
        "trigger_type" "competency_trigger_type_enum" NOT NULL,
        "before_estimated_total_score" integer NULL,
        "after_estimated_total_score" integer NULL,
        "before_overall_mastery" numeric(5,4) NOT NULL DEFAULT 0,
        "after_overall_mastery" numeric(5,4) NOT NULL DEFAULT 0,
        "delta_summary" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "processed_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "UQ_competency_logs_attempt_id" UNIQUE ("attempt_id"),
        CONSTRAINT "FK_competency_logs_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_competency_logs_attempt" FOREIGN KEY ("attempt_id")
          REFERENCES "exam_attempts"("id") ON DELETE CASCADE,
        CONSTRAINT "chk_competency_logs_mastery_range"
          CHECK (
            "before_overall_mastery" >= 0 AND "before_overall_mastery" <= 1 AND
            "after_overall_mastery" >= 0 AND "after_overall_mastery" <= 1
          ),
        CONSTRAINT "chk_competency_logs_scores_range"
          CHECK (
            ("before_estimated_total_score" IS NULL OR ("before_estimated_total_score" BETWEEN 10 AND 990 AND "before_estimated_total_score" % 5 = 0)) AND
            ("after_estimated_total_score" IS NULL OR ("after_estimated_total_score" BETWEEN 10 AND 990 AND "after_estimated_total_score" % 5 = 0))
          )
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_competency_logs_user_processed"
      ON "competency_update_logs" ("user_id", "processed_at" DESC)
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "competency_update_logs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "student_skill_competencies"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "student_part_competencies"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "student_competency_profiles"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "learning_goals"`);

    await queryRunner.query(`DROP TYPE IF EXISTS "competency_trigger_type_enum" CASCADE`);
    await queryRunner.query(`DROP TYPE IF EXISTS "competency_level_enum" CASCADE`);
    await queryRunner.query(`DROP TYPE IF EXISTS "learning_focus_mode_enum" CASCADE`);
  }
}
