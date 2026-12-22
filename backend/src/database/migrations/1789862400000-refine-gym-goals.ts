import { MigrationInterface, QueryRunner } from 'typeorm';

export class RefineGymGoals1789862400000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "goals" ADD COLUMN "weightKg" double precision`,
    );
    // Keep the original focus, metric and target. Never infer a weight or rep target.
    await queryRunner.query(`UPDATE "goals" SET "isActive" = false
      WHERE "category" = 'GYM' AND ("focus" <> 'SESSION_FREQUENCY' OR "metric" <> 'activityCount')`);
    await queryRunner.query(`DROP INDEX "UQ_active_goal_definition"`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_active_goal_definition"
      ON "goals" ("category", COALESCE("exercise", ''), "metric", "focus", COALESCE("weightKg", -1))
      WHERE "isActive" = true`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // A rollback must not discard selected weights or reinterpret new goal types.
    await queryRunner.query(`DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM "goals" WHERE "weightKg" IS NOT NULL OR
        ("category" = 'GYM' AND "focus" IN ('REPS_AT_WEIGHT', 'TARGET_WEIGHT'))) THEN
        RAISE EXCEPTION 'Cannot revert while record-based gym goals exist; explicitly resolve those definitions first';
      END IF;
    END; $$`);
    await queryRunner.query(`DROP INDEX "UQ_active_goal_definition"`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_active_goal_definition"
      ON "goals" ("category", COALESCE("exercise", ''), "metric", "focus") WHERE "isActive" = true`);
    await queryRunner.query(`ALTER TABLE "goals" DROP COLUMN "weightKg"`);
    // Disabled legacy goals remain disabled; do not guess whether to reactivate them.
  }
}
