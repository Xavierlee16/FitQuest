import { MigrationInterface, QueryRunner } from 'typeorm';

export class WeeklyScoreClocks1791245100000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "weekly_score_clocks" (
      "userId" integer PRIMARY KEY,
      "weekStart" date,
      "baselineAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "reachedAt" jsonb NOT NULL DEFAULT '{}'::jsonb,
      CONSTRAINT "FK_score_clock_user" FOREIGN KEY ("userId") REFERENCES "fitquest_users"("id") ON DELETE CASCADE,
      CONSTRAINT "CHK_score_clock_week" CHECK ("weekStart" IS NULL OR EXTRACT(ISODOW FROM "weekStart") = 1),
      CONSTRAINT "CHK_score_clock_map" CHECK (jsonb_typeof("reachedAt") = 'object')
    )`);
    // One shared baseline for unknown pre-feature timing. Never infer it from activity dates.
    await queryRunner.query(
      `INSERT INTO "weekly_score_clocks" ("userId") SELECT "id" FROM "fitquest_users"`,
    );
  }
  down(): Promise<void> {
    return Promise.reject(
      new Error(
        'First-reached timing cannot be reconstructed after dropping it; use a deliberate development backup.',
      ),
    );
  }
}
