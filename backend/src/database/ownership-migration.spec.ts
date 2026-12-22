import { DataSource, QueryRunner } from 'typeorm';
import { UserOwnership1791244900000 } from './migrations/1791244900000-user-ownership';
import { databaseOptions } from './database.config';
import { FitQuestUser } from '../auth/user.entity';

it('preserves unowned rows, enforces owners for new writes and scopes uniqueness without assigning data', async () => {
  const migration = new UserOwnership1791244900000();
  const query = jest.fn<Promise<void>, [string]>().mockResolvedValue();
  await migration.up({ query } as unknown as QueryRunner);
  const sql = query.mock.calls.map(([text]) => text).join('\n');
  expect(sql).toContain('"supabaseAuthUserId" uuid NOT NULL UNIQUE');
  expect(sql).toContain('"username" varchar(40) NOT NULL UNIQUE');
  for (const table of ['activities', 'goals', 'challenge_participations']) {
    expect(sql).toContain(`ALTER TABLE "${table}"`);
    expect(sql).toContain(`"CHK_${table}_owner"`);
  }
  expect(sql).toContain('CHECK ("userId" IS NOT NULL) NOT VALID');
  expect(sql).toContain('REFERENCES "fitquest_users"("id") ON DELETE RESTRICT');
  expect(sql).toContain('UNIQUE ("userId", "challengeKey", "weekStart")');
  expect(sql).toContain(
    '("userId", "category", COALESCE("exercise", \'\'), "metric"',
  );
  expect(sql).not.toMatch(
    /UPDATE |DELETE FROM|DROP TABLE|TRUNCATE|INSERT INTO/,
  );
  await expect(migration.down()).rejects.toThrow(
    'Ownership cannot safely be discarded',
  );
});

it('registers the user and migration with automatic schema changes disabled', async () => {
  const options = databaseOptions({
    DB_HOST: 'localhost',
    DB_USERNAME: 'synthetic',
    DB_PASSWORD: 'synthetic',
    DB_DATABASE: 'synthetic',
  });
  expect(options.entities).toContain(FitQuestUser);
  expect(options.migrations).toContain(UserOwnership1791244900000);
  expect(options.synchronize).toBe(false);
  expect(options.migrationsRun).toBe(false);
  class OfflineSource extends DataSource {
    prepare() {
      return this.buildMetadatas();
    }
  }
  const source = new OfflineSource(options);
  await source.prepare();
  expect(
    source
      .getMetadata(FitQuestUser)
      .uniques.map((item) => item.columns[0].propertyName),
  ).toEqual(expect.arrayContaining(['username', 'supabaseAuthUserId']));
});
