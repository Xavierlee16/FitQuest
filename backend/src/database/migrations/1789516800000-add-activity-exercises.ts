import { MigrationInterface, QueryRunner } from 'typeorm';

// Replaces the unapplied taxonomy migration. Do not substitute for an applied migration.
export class AddActivityExercises1789516800000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Historical duration/distance units were unspecified. Retain their exact values
    // separately rather than guessing a conversion or rounding legacy distances.
    await queryRunner.query(
      'ALTER TABLE "activities" RENAME COLUMN "duration" TO "legacyDuration"',
    );
    await queryRunner.query(
      'ALTER TABLE "activities" RENAME COLUMN "distance" TO "legacyDistance"',
    );
    await queryRunner.query(`
      ALTER TABLE "activities"
        ADD COLUMN "durationSeconds" double precision,
        ADD COLUMN "distanceKm" double precision,
        ADD COLUMN "exercise" varchar,
        ADD COLUMN "steps" integer,
        ADD COLUMN "sets" jsonb,
        ADD COLUMN "legacyActivityType" varchar,
        ALTER COLUMN "legacyDistance" DROP DEFAULT
    `);
    await queryRunner.query(`
      UPDATE "activities"
      SET "legacyActivityType" = "activityType",
          "exercise" = CASE
            WHEN "activityType" IN ('WALKING', 'RUNNING', 'CYCLING', 'SWIMMING')
              THEN "activityType"
            ELSE NULL
          END,
          "activityType" = CASE
            WHEN "activityType" IN ('WALKING', 'RUNNING', 'CYCLING', 'SWIMMING') THEN 'CARDIO'
            WHEN "activityType" IN ('CARDIO', 'BODYWEIGHT', 'GYM') THEN "activityType"
            ELSE NULL
          END
    `);
  }

  public down(): Promise<void> {
    return Promise.reject(
      new Error(
        'Automatic rollback would discard exercise and set data; restore from a backup instead.',
      ),
    );
  }
}
