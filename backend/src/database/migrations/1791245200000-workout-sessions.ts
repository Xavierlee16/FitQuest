import { MigrationInterface, QueryRunner } from 'typeorm';

export class WorkoutSessions1791245200000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // Existing single-exercise rows remain intact; no inferred grouping or units.
    await queryRunner.query(
      `ALTER TABLE "activities" ADD COLUMN "exercises" jsonb`,
    );
    await queryRunner.query(`ALTER TABLE "activities" ADD CONSTRAINT "CHK_activity_exercises"
      CHECK ("exercises" IS NULL OR
        (jsonb_typeof("exercises") = 'array' AND jsonb_array_length("exercises") > 0))`);
  }
  down(): Promise<void> {
    return Promise.reject(
      new Error(
        'Workout sessions cannot be flattened without losing meaning; restore a reviewed backup instead.',
      ),
    );
  }
}
