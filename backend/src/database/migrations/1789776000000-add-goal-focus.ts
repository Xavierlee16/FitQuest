import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGoalFocus1789776000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "goals" ADD COLUMN "focus" varchar`);
    await queryRunner.query(`UPDATE "goals" SET "focus" = CASE
      WHEN "category" = 'GENERAL' THEN 'CONSISTENCY'
      WHEN "category" = 'BODYWEIGHT' THEN 'REP_VOLUME'
      WHEN "category" = 'GYM' THEN 'SESSION_FREQUENCY'
      WHEN "metric" = 'steps' THEN 'STEPS'
      WHEN "metric" = 'durationSeconds' THEN 'ENDURANCE'
      ELSE 'DISTANCE' END`);
    await queryRunner.query(
      `ALTER TABLE "goals" ALTER COLUMN "focus" SET NOT NULL`,
    );
    await queryRunner.query(`DROP INDEX "UQ_active_goal_definition"`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_active_goal_definition"
      ON "goals" ("category", COALESCE("exercise", ''), "metric", "focus")
      WHERE "isActive" = true`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // Refuse an unsafe rollback if goals now differ only by focus. Never delete or deactivate them.
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_active_goal_definition_rollback"
      ON "goals" ("category", COALESCE("exercise", ''), "metric")
      WHERE "isActive" = true`);
    await queryRunner.query(`DROP INDEX "UQ_active_goal_definition"`);
    await queryRunner.query(
      `ALTER INDEX "UQ_active_goal_definition_rollback" RENAME TO "UQ_active_goal_definition"`,
    );
    await queryRunner.query(`ALTER TABLE "goals" DROP COLUMN "focus"`);
  }
}
