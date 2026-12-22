import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateActivities1789084800000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "activities" (
        "id" SERIAL PRIMARY KEY,
        "activityType" varchar,
        "date" varchar,
        "duration" double precision,
        "distance" double precision DEFAULT 0,
        "notes" text DEFAULT ''
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "activities"');
  }
}
