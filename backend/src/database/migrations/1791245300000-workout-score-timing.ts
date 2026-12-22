import { MigrationInterface, QueryRunner } from 'typeorm';

export class WorkoutScoreTiming1791245300000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // Count-based and retained-first-attainment clocks cannot establish latest
    // current-score timing. Clear both with one baseline, never invented history.
    await queryRunner.query(`UPDATE "weekly_score_clocks" SET "weekStart" = NULL,
      "reachedAt" = '{}'::jsonb, "baselineAt" = CURRENT_TIMESTAMP`);
  }
  down(): Promise<void> {
    return Promise.reject(
      new Error(
        'Previous score timing cannot be reconstructed; restore a reviewed backup instead.',
      ),
    );
  }
}
