import { MigrationInterface, QueryRunner } from 'typeorm';
export class CreateGoals1789689600000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "goals" (
      "id" SERIAL PRIMARY KEY,
      "category" varchar NOT NULL,
      "exercise" varchar,
      "metric" varchar NOT NULL,
      "target" double precision NOT NULL CHECK ("target" > 0),
      "isActive" boolean NOT NULL DEFAULT true
    )`);
    // COALESCE makes GENERAL's null exercise participate in uniqueness too.
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_active_goal_definition"
      ON "goals" ("category", COALESCE("exercise", ''), "metric") WHERE "isActive" = true`);
  }
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "goals"');
  }
}
