import { DataSource, QueryRunner } from 'typeorm';
import { Follow } from '../follows/follow.entity';
import { FitQuestUser } from '../auth/user.entity';
import { UserFollows1791245000000 } from './migrations/1791245000000-user-follows';
import { databaseOptions } from './database.config';

it('creates only directed edges with composite uniqueness, no-self check and two user foreign keys', async () => {
  const query = jest.fn<Promise<void>, [string]>().mockResolvedValue();
  await new UserFollows1791245000000().up({ query } as unknown as QueryRunner);
  const sql = query.mock.calls.map(([text]) => text).join('\n');
  expect(sql).toContain('PRIMARY KEY ("followerId", "followedId")');
  expect(sql).toContain('CHECK ("followerId" <> "followedId")');
  expect(sql.match(/REFERENCES "fitquest_users"/g)).toHaveLength(2);
  expect(sql).toContain('IDX_follows_followed');
  expect(sql).not.toMatch(/UPDATE |DELETE FROM|DROP TABLE|INSERT INTO|friends/);
  const options = databaseOptions({
    DB_HOST: 'localhost',
    DB_USERNAME: 'synthetic',
    DB_PASSWORD: 'synthetic',
    DB_DATABASE: 'synthetic',
  });
  expect(options.entities).toContain(Follow);
  expect(options.migrations).toContain(UserFollows1791245000000);
  class OfflineSource extends DataSource {
    prepare() {
      return this.buildMetadatas();
    }
  }
  const source = new OfflineSource({
    type: 'postgres',
    entities: [FitQuestUser, Follow],
  });
  await source.prepare();
  const metadata = source.getMetadata(Follow);
  expect(metadata.primaryColumns.map((column) => column.propertyName)).toEqual([
    'followerId',
    'followedId',
  ]);
  expect(metadata.foreignKeys).toHaveLength(2);
  expect(metadata.checks[0].expression).toBe('"followerId" <> "followedId"');
});
