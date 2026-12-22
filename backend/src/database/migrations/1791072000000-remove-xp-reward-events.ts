import { MigrationInterface, QueryRunner } from 'typeorm';

export class RemoveXpRewardEvents1791072000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // Works whether the old ledger exists or has already been removed.
    // No CASCADE: unexpected dependencies must fail rather than be deleted.
    await queryRunner.query('DROP TABLE IF EXISTS "xp_reward_events"');
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error('Removed reward history cannot be reconstructed safely'),
    );
  }
}
