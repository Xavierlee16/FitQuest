import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { FollowsService } from './follows.service';
import { FitQuestUser } from '../auth/user.entity';
import { Follow } from './follow.entity';
import { followStore } from '../../test/follows-store.stub';

function harness() {
  const store = followStore();
  return {
    ...store,
    service: new FollowsService(
      store.users as unknown as Repository<FitQuestUser>,
      store.follows as unknown as Repository<Follow>,
    ),
  };
}
it('derives mutual friendships and removes friendship when either direction is removed', async () => {
  const { service, edges } = harness();
  await Promise.all([1, 2, 3].map(() => service.follow(1, 2)));
  expect(edges.size).toBe(1);
  expect(await service.connections(1)).toEqual([
    {
      id: 2,
      username: 'bob',
      isFollowing: true,
      followsYou: false,
      isFriend: false,
    },
  ]);
  await service.follow(2, 1);
  expect((await service.connections(1))[0].isFriend).toBe(true);
  expect((await service.connections(2))[0].isFriend).toBe(true);
  await service.unfollow(1, 2);
  await service.unfollow(1, 2);
  expect(edges).toEqual(new Set(['2:1']));
  expect((await service.connections(1))[0]).toMatchObject({
    isFollowing: false,
    followsYou: true,
    isFriend: false,
  });
  expect((await service.connections(2))[0]).toMatchObject({
    isFollowing: true,
    followsYou: false,
    isFriend: false,
  });
});
it('rejects self, invalid targets, unknown users and missing identity without writing', async () => {
  const { service, insert, follows } = harness();
  for (const target of [1, 0, -1, 1.5, 2147483648, 99]) {
    await expect(service.follow(1, target)).rejects.toThrow();
    await expect(service.unfollow(1, target)).rejects.toThrow();
  }
  await expect(
    service.search(undefined as unknown as number, 'bo'),
  ).rejects.toThrow();
  await expect(
    service.connections(null as unknown as number),
  ).rejects.toThrow();
  await expect(
    service.follow(undefined as unknown as number, 2),
  ).rejects.toThrow();
  expect(insert).not.toHaveBeenCalled();
  expect(follows.delete).not.toHaveBeenCalled();
});
it('projects only minimal public fields, excludes self and scopes status to the viewer', async () => {
  const { service } = harness();
  await service.follow(1, 2);
  expect(await service.search(2, 'bo')).toEqual([
    {
      id: 3,
      username: 'bob_runner',
      isFollowing: false,
      followsYou: false,
      isFriend: false,
    },
  ]);
  const results = await service.search(1, 'bo');
  expect(results).toHaveLength(2);
  expect(Object.keys(results[0]).sort()).toEqual(
    ['followsYou', 'id', 'isFollowing', 'isFriend', 'username'].sort(),
  );
  expect((await service.search(3, 'bo'))[0].isFollowing).toBe(false);
  expect(await service.search(1, 'nobody')).toEqual([]);
});
it('maps a target disappearing during insertion to 404 and preserves unexpected failures', async () => {
  const { service, insert } = harness();
  insert.mockRejectedValueOnce(
    new QueryFailedError(
      'synthetic',
      [],
      Object.assign(new Error(), { code: '23503' }),
    ),
  );
  await expect(service.follow(1, 2)).rejects.toThrow('User not found');
  insert.mockRejectedValueOnce(new Error('Unavailable'));
  await expect(service.follow(1, 2)).rejects.toThrow('Unavailable');
});
it('uses parameterized literal search, minimal SELECTs, stable ordering and a 20-result cap in real TypeORM SQL', async () => {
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
  const users = source.getRepository(FitQuestUser);
  const builder = users.createQueryBuilder('u');
  jest.spyOn(users, 'createQueryBuilder').mockReturnValue(builder);
  jest.spyOn(builder, 'getRawMany').mockResolvedValue([]);
  const service = new FollowsService(users, source.getRepository(Follow));
  await service.search(1, 'bob_');
  const [sql, params] = builder.getQueryAndParameters();
  expect(sql).toContain('strpos("u"."username", $2) > 0');
  expect(sql).toContain('"u"."id" <> $1');
  expect(sql).toContain('LIMIT 20');
  expect(sql).toContain('"u"."username" ASC');
  expect(sql).not.toMatch(/supabaseAuthUserId|createdAt|bob_/);
  expect(params).toEqual([1, 'bob_']);
  const insert = source
    .getRepository(Follow)
    .createQueryBuilder()
    .insert()
    .values({ followerId: 1, followedId: 2 })
    .onConflict('("followerId", "followedId") DO NOTHING')
    .getSql();
  expect(insert).toContain(
    'ON CONFLICT ("followerId", "followedId") DO NOTHING',
  );
});
