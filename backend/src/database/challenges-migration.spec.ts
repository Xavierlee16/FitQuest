import { DeriveChallengeCompletion1791244800000 } from './migrations/1791244800000-derive-challenge-completion';
import { DataSource, QueryRunner } from 'typeorm';
import {
  ChallengeDefinition,
  ChallengeParticipation,
} from '../challenges/challenge.entity';
import { CreateWeeklyChallenges1791158400000 } from './migrations/1791158400000-create-weekly-challenges';
import { catalogue } from '../../test/challenge-fixtures';

class OfflineDataSource extends DataSource {
  prepare() {
    return this.buildMetadatas();
  }
}
it('seeds the fixed catalogue and enforces one participation/completion per challenge/week', async () => {
  const query = jest.fn<Promise<void>, [string]>().mockResolvedValue();
  const migration = new CreateWeeklyChallenges1791158400000();
  await migration.up({ query } as unknown as QueryRunner);
  expect(query).toHaveBeenCalledTimes(3);
  const sql = query.mock.calls.map(([value]) => value).join('\n');
  for (const definition of catalogue)
    expect(sql).toContain(`'${definition.key}'`);
  expect(sql).toContain('UNIQUE ("challengeKey", "weekStart")');
  expect(sql).toContain('REFERENCES "challenge_definitions"("key")');
  expect(sql).not.toMatch(/DROP|DELETE|CASCADE/);
  await expect(migration.down()).rejects.toThrow(
    'Cannot automatically discard',
  );
  const source = new OfflineDataSource({
    type: 'postgres',
    entities: [ChallengeDefinition, ChallengeParticipation],
  });
  await source.prepare();
  expect(
    source
      .getMetadata(ChallengeParticipation)
      .uniques[0].columns.map((column) => column.databaseName),
  ).toEqual(['userId', 'challengeKey', 'weekStart']);
  const [insert] = source
    .getRepository(ChallengeParticipation)
    .createQueryBuilder()
    .insert()
    .values({ userId: 1, challengeKey: 'run-10km', weekStart: '2026-09-21' })
    .onConflict('("userId", "challengeKey", "weekStart") DO NOTHING')
    .getQueryAndParameters();
  expect(insert).toContain(
    'ON CONFLICT ("userId", "challengeKey", "weekStart") DO NOTHING',
  );
});

it('removes only frozen completion columns, preserving joins and weekly uniqueness', async () => {
  const migration = new DeriveChallengeCompletion1791244800000();
  const query = jest.fn<Promise<void>, [string]>().mockResolvedValue();
  await migration.up({ query } as unknown as QueryRunner);
  const sql = query.mock.calls[0][0];
  expect(sql).toContain('DROP COLUMN IF EXISTS "completedAt"');
  expect(sql).toContain('DROP COLUMN IF EXISTS "completedValue"');
  expect(sql).toContain('DROP CONSTRAINT IF EXISTS "CHK_challenge_completion"');
  expect(sql).not.toMatch(/DROP TABLE|DELETE|CASCADE|UQ_challenge_week/);
  await expect(migration.down()).rejects.toThrow('cannot be reconstructed');
  const source = new OfflineDataSource({
    type: 'postgres',
    entities: [ChallengeDefinition, ChallengeParticipation],
  });
  await source.prepare();
  const fields = source
    .getMetadata(ChallengeParticipation)
    .columns.map((column) => column.databaseName);
  expect(fields).toEqual([
    'userId',
    'id',
    'challengeKey',
    'weekStart',
    'joinedAt',
  ]);
});
