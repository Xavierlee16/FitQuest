import { attachArchiveStore } from './archive-store.stub';
import { EntityManager } from 'typeorm';
import { Follow } from '../src/follows/follow.entity';
import { FitQuestUser } from '../src/auth/user.entity';

export interface FollowInsertBuilder {
  insert(): FollowInsertBuilder;
  values(value: {
    followerId: number;
    followedId: number;
  }): FollowInsertBuilder;
  onConflict: jest.Mock<FollowInsertBuilder, [string]>;
  execute(): Promise<object>;
}

export const publicUsers = [
  { id: 1, username: 'alice' },
  { id: 2, username: 'bob' },
  { id: 3, username: 'bob_runner' },
].map((user) => ({
  ...user,
  supabaseAuthUserId: `00000000-0000-4000-8000-${String(user.id).padStart(12, '0')}`,
  createdAt: new Date('2026-01-01'),
}));

export function followStore(initialUsers: FitQuestUser[] = publicUsers) {
  const edges = new Set<string>();
  const insert = jest.fn(
    (value: { followerId: number; followedId: number }) => {
      edges.add(`${value.followerId}:${value.followedId}`);
      return Promise.resolve({});
    },
  );
  const users = {
    existsBy: jest.fn(({ id }: { id: number }) =>
      Promise.resolve(initialUsers.some((user) => user.id === id)),
    ),
    createQueryBuilder: () => {
      let viewer = 0,
        query: string | undefined,
        connected = false,
        limit = Infinity;
      const builder = {
        select: () => builder,
        addSelect: () => builder,
        orderBy: () => builder,
        addOrderBy: () => builder,
        where: (_sql: string, params: { userId: number }) => {
          viewer = params.userId;
          return builder;
        },
        andWhere: (_sql: string, params?: { query: string }) => {
          if (params) query = params.query;
          else connected = true;
          return builder;
        },
        limit: (value: number) => {
          limit = value;
          return builder;
        },
        getRawMany: () =>
          Promise.resolve(
            initialUsers
              .filter(
                (user) =>
                  user.id !== viewer &&
                  (query === undefined || user.username.includes(query)),
              )
              .map((user) => ({
                ...user,
                isFollowing: edges.has(`${viewer}:${user.id}`),
                followsYou: edges.has(`${user.id}:${viewer}`),
              }))
              .filter(
                (user) => !connected || user.isFollowing || user.followsYou,
              )
              .sort((a, b) => a.username.localeCompare(b.username))
              .slice(0, limit),
          ),
      };
      return builder;
    },
  };
  const follows = {
    delete: jest.fn(
      ({
        followerId,
        followedId,
      }: {
        followerId: number;
        followedId: number;
      }) =>
        Promise.resolve({
          affected: Number(edges.delete(`${followerId}:${followedId}`)),
        }),
    ),
    createQueryBuilder: () => {
      let pending: { followerId: number; followedId: number };
      const builder: FollowInsertBuilder = {
        insert: () => builder,
        values: (value: typeof pending) => {
          pending = value;
          return builder;
        },
        onConflict: jest.fn<FollowInsertBuilder, [string]>(() => builder),
        execute: () => insert(pending),
      };
      return builder;
    },
  };
  const manager = {
    query: () => Promise.resolve([]),
    transaction: (
      callback: (value: EntityManager) => Promise<unknown>,
    ): Promise<unknown> => callback(manager as unknown as EntityManager),
    getRepository: (entity: unknown) => (entity === Follow ? follows : users),
  };
  attachArchiveStore(manager);
  Object.assign(follows, { manager });
  return { users, follows, edges, insert };
}
