import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFullAudioUrlToExams1788000020000 implements MigrationInterface {
  name = 'AddFullAudioUrlToExams1788000020000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "exams"
      ADD COLUMN IF NOT EXISTS "full_audio_url" text NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "exams"
      DROP COLUMN IF EXISTS "full_audio_url"
    `);
  }
}
