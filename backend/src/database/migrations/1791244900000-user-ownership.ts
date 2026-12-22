import { MigrationInterface, QueryRunner } from 'typeorm';

export class UserOwnership1791244900000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "fitquest_users" (
      "id" SERIAL PRIMARY KEY,
      "supabaseAuthUserId" uuid NOT NULL UNIQUE,
      "username" varchar(40) NOT NULL UNIQUE CHECK ("username" ~ '^[a-z0-9_]{3,40}$'),
      "createdAt" timestamptz NOT NULL DEFAULT now()
    )`);
    for (const table of ['activities', 'goals', 'challenge_participations']) {
      // Preserve legacy rows without claiming they belong to the next person signing up.
      await queryRunner.query(`ALTER TABLE "${table}"
        ADD COLUMN "userId" integer REFERENCES "fitquest_users"("id") ON DELETE RESTRICT`);
      await queryRunner.query(
        `CREATE INDEX "IDX_${table}_user" ON "${table}" ("userId")`,
      );
      // NOT VALID keeps existing unowned rows, while rejecting new/updated unowned rows.
      await queryRunner.query(`ALTER TABLE "${table}" ADD CONSTRAINT "CHK_${table}_owner"
        CHECK ("userId" IS NOT NULL) NOT VALID`);
    }
    await queryRunner.query(`DROP INDEX "UQ_active_goal_definition"`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_active_goal_definition" ON "goals"
      ("userId", "category", COALESCE("exercise", ''), "metric", "focus", COALESCE("weightKg", -1))
      WHERE "isActive" = true`);
    await queryRunner.query(`ALTER TABLE "challenge_participations" DROP CONSTRAINT "UQ_challenge_week",
      ADD CONSTRAINT "UQ_challenge_week" UNIQUE ("userId", "challengeKey", "weekStart")`);
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error(
        'Ownership cannot safely be discarded. Restore an explicit development backup instead.',
      ),
    );
  }
}
