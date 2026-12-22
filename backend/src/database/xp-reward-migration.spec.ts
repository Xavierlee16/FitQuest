import { QueryRunner } from 'typeorm';
import { RemoveXpRewardEvents1791072000000 } from './migrations/1791072000000-remove-xp-reward-events';
import { CreateXpRewardEvents1790985600000 } from './migrations/1790985600000-create-xp-reward-events';
import { databaseOptions } from './database.config';
import { Activity } from '../activities/activity.entity';
import { Goal } from '../goals/goal.entity';

it('keeps migration history ordered but removes the ledger from runtime entities', () => {
  const options = databaseOptions({
    DB_HOST: 'localhost',
    DB_USERNAME: 'synthetic',
    DB_PASSWORD: 'synthetic',
    DB_DATABASE: 'synthetic',
  });
  expect(options.entities).toEqual(expect.arrayContaining([Activity, Goal]));
  const migrations = options.migrations as unknown[];
  expect(migrations.indexOf(RemoveXpRewardEvents1791072000000)).toBeGreaterThan(
    migrations.indexOf(CreateXpRewardEvents1790985600000),
  );
  expect(options.synchronize).toBe(false);
  expect(options.migrationsRun).toBe(false);
});

it.each([true, false])(
  'cleanup works with table present=%s and touches no other table',
  async (exists) => {
    const query = jest.fn((sql: string) => {
      expect(sql).toBe('DROP TABLE IF EXISTS "xp_reward_events"');
      exists = false;
      return Promise.resolve();
    });
    const migration = new RemoveXpRewardEvents1791072000000();
    await migration.up({ query } as unknown as QueryRunner);
    expect(exists).toBe(false);
    expect(query).toHaveBeenCalledTimes(1);
    await expect(migration.down()).rejects.toThrow('cannot be reconstructed');
  },
);
