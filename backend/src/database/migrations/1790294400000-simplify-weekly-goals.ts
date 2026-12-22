import { MigrationInterface, QueryRunner } from 'typeorm';

export class SimplifyWeeklyGoals1790294400000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // Preserve original definitions and targets. No inferred conversion of intent.
    await queryRunner.query(`UPDATE "goals" SET "isActive" = false
      WHERE "category" IN ('CARDIO', 'BODYWEIGHT') AND NOT COALESCE((
        ("category" = 'CARDIO' AND "exercise" = 'WALKING' AND "focus" = 'STEPS' AND "metric" = 'steps') OR
        ("category" = 'CARDIO' AND "exercise" IN ('RUNNING', 'CYCLING', 'SWIMMING') AND (
          ("focus" = 'DISTANCE' AND "metric" = 'distanceKm') OR
          ("focus" = 'DURATION' AND "metric" = 'durationSeconds') OR
          ("focus" = 'SESSION_FREQUENCY' AND "metric" = 'activityCount'))) OR
        ("category" = 'BODYWEIGHT' AND "exercise" IN ('PUSH_UP', 'SIT_UP', 'PULL_UP', 'MUSCLE_UP') AND (
          ("focus" = 'REP_VOLUME' AND "metric" = 'totalReps') OR
          ("focus" = 'SESSION_FREQUENCY' AND "metric" = 'activityCount')))
      ), false)`);
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error(
        'Cannot automatically restore prior active states; review preserved goal definitions explicitly.',
      ),
    );
  }
}
