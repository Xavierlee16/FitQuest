import { MigrationInterface, QueryRunner } from 'typeorm';

export class DeriveChallengeCompletion1791244800000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // Keep definitions, joins, week identities and uniqueness; discard obsolete frozen results only.
    await queryRunner.query(`ALTER TABLE "challenge_participations"
      DROP CONSTRAINT IF EXISTS "CHK_challenge_completion",
      DROP COLUMN IF EXISTS "completedAt",
      DROP COLUMN IF EXISTS "completedValue"`);
  }
  down(): Promise<void> {
    return Promise.reject(
      new Error(
        'Historical completion snapshots cannot be reconstructed safely',
      ),
    );
  }
}
