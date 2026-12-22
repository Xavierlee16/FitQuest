import { MigrationInterface, QueryRunner } from 'typeorm';
export class DateGoals1790899200000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "goals" ADD COLUMN "startDate" date, ADD COLUMN "endDate" date,
      ADD CONSTRAINT "CHK_goal_dates" CHECK (("startDate" IS NULL AND "endDate" IS NULL) OR
        ("startDate" IS NOT NULL AND "endDate" IS NOT NULL AND "endDate" >= "startDate"))`);
    // No creation dates or intended deadlines exist to infer from. Preserve every definition.
    await queryRunner.query(
      `UPDATE "goals" SET "isActive" = false WHERE "startDate" IS NULL`,
    );
  }
  down(): Promise<void> {
    return Promise.reject(
      new Error(
        'Cannot safely discard goal windows or restore legacy active states automatically',
      ),
    );
  }
}
