import { MigrationInterface, QueryRunner } from 'typeorm';
export class WeeklyLeaderboardSnapshots1791504000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "activities" ADD COLUMN "loggedAt" timestamptz, ADD COLUMN "legacyScoringDate" varchar`,
    );
    // Preserve the original legacy scoring date, not an invented logging time.
    await queryRunner.query(
      `UPDATE "activities" SET "legacyScoringDate" = "date"`,
    );
    await queryRunner.query(
      `ALTER TABLE "activities" ALTER COLUMN "loggedAt" SET DEFAULT CURRENT_TIMESTAMP`,
    );
    await queryRunner.query(`CREATE FUNCTION fitquest_protect_logging_date() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW."loggedAt" IS DISTINCT FROM OLD."loggedAt" OR NEW."legacyScoringDate" IS DISTINCT FROM OLD."legacyScoringDate" THEN
        RAISE EXCEPTION 'Activity scoring date is immutable'; END IF; RETURN NEW; END $$`);
    await queryRunner.query(
      `CREATE TRIGGER protect_activity_logging_date BEFORE UPDATE ON "activities" FOR EACH ROW EXECUTE FUNCTION fitquest_protect_logging_date()`,
    );
    await queryRunner.query(`CREATE TABLE "weekly_leaderboard_snapshots" (
      "weekStart" date PRIMARY KEY CHECK (EXTRACT(ISODOW FROM "weekStart") = 1),
      "finalizedAt" timestamptz NOT NULL, "entries" jsonb NOT NULL, "friends" jsonb NOT NULL)`);
    await queryRunner.query(`CREATE FUNCTION fitquest_protect_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Finalized leaderboards are immutable'; END $$`);
    await queryRunner.query(
      `CREATE TRIGGER protect_weekly_snapshot BEFORE UPDATE OR DELETE OR TRUNCATE ON "weekly_leaderboard_snapshots" FOR EACH STATEMENT EXECUTE FUNCTION fitquest_protect_snapshot()`,
    );
    await queryRunner.query(
      `CREATE TABLE "leaderboard_archive_state" ("id" integer PRIMARY KEY CHECK ("id" = 1), "nextWeek" date NOT NULL)`,
    );
    await queryRunner.query(
      `INSERT INTO "leaderboard_archive_state" VALUES (1, date_trunc('week', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Singapore')::date)`,
    );
    // Align pre-rollout score timing with fixed Singapore weeks.
    await queryRunner.query(
      `UPDATE "weekly_score_clocks" SET "weekStart" = NULL, "reachedAt" = '{}'::jsonb, "baselineAt" = CURRENT_TIMESTAMP`,
    );
  }
  down(): Promise<void> {
    return Promise.reject(
      new Error(
        'Immutable history and original logging dates require a reviewed backup to restore.',
      ),
    );
  }
}
