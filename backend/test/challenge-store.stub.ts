import { attachArchiveStore } from './archive-store.stub';
import { FitQuestUser } from '../src/auth/user.entity';
import { Follow } from '../src/follows/follow.entity';
import { EntityManager } from 'typeorm';
import { ScoreClock } from '../src/leaderboards/score-clock.entity';
import { Activity } from '../src/activities/activity.entity';
import {
  ChallengeDefinition,
  ChallengeParticipation,
} from '../src/challenges/challenge.entity';

export interface Builder {
  insert: jest.Mock<Builder, []>;
  values: jest.Mock<Builder, [Partial<ChallengeParticipation>]>;
  onConflict: jest.Mock<Builder, [string]>;
  execute: jest.Mock<Promise<object>, []>;
}

// Database-free repository adapter; PostgreSQL join uniqueness is checked separately.
export function attachChallengeStore(
  activities: object,
  definitions: ChallengeDefinition[] = [],
) {
  const joins = new Map<number, ChallengeParticipation>();
  let nextId = 1;
  let pending: Partial<ChallengeParticipation> = {};
  const builder: Builder = {
    insert: jest.fn<Builder, []>(() => builder),
    values: jest.fn((value) => {
      pending = value;
      return builder;
    }),
    onConflict: jest.fn<Builder, [string]>(() => builder),
    execute: jest.fn(() => {
      if (
        ![...joins.values()].some(
          (row) =>
            row.userId === pending.userId &&
            row.challengeKey === pending.challengeKey &&
            row.weekStart === pending.weekStart,
        )
      ) {
        joins.set(nextId, {
          id: nextId++,
          userId: pending.userId,
          challengeKey: pending.challengeKey!,
          weekStart: pending.weekStart!,
          joinedAt: pending.joinedAt!,
        });
      }
      return Promise.resolve({});
    }),
  };
  const participations = {
    find: jest.fn((options?: { where: { userId: number } }) =>
      Promise.resolve(
        [...joins.values()]
          .filter((row) => !options || row.userId === options.where.userId)
          .map((row) => ({ ...row })),
      ),
    ),
    createQueryBuilder: () => builder,
  };
  const clocks = new Map<number, ScoreClock>();
  const clockRepository = {
    find: () => Promise.resolve([...clocks.values()]),
    findOneBy: ({ userId }: { userId: number }) =>
      Promise.resolve(clocks.get(userId) ?? null),
    create: (value: Partial<ScoreClock>) => value,
    save: (value: ScoreClock) => {
      clocks.set(value.userId, value);
      return Promise.resolve(value);
    },
  };
  const manager = {
    transaction: (
      callback: (transaction: EntityManager) => Promise<unknown>,
    ): Promise<unknown> => callback(manager as unknown as EntityManager),
    query: jest.fn().mockResolvedValue([]),
    getRepository: (entity: unknown) =>
      entity === FitQuestUser || entity === Follow
        ? { find: () => Promise.resolve([]) }
        : entity === ScoreClock
          ? clockRepository
          : entity === Activity
            ? activities
            : entity === ChallengeDefinition
              ? {
                  find: () => Promise.resolve(definitions),
                  findOneBy: ({ key }: { key: string }) =>
                    Promise.resolve(
                      definitions.find((row) => row.key === key) ?? null,
                    ),
                }
              : participations,
  };
  const archive = attachArchiveStore(manager);
  Object.assign(activities, { manager });
  return { joins, builder, participations, manager, clocks, archive };
}
