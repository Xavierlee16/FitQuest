import { EntityManager, Repository, QueryRunner } from 'typeorm';
import { challengeHarness, running } from '../../test/challenge-fixtures';
import { FitQuestUser } from '../auth/user.entity';
import { Follow } from '../follows/follow.entity';
import { ActivityType, Exercise } from '../activities/activity.types';
import { LeaderboardsService } from './leaderboards.service';
import { SnapshotScheduler } from './snapshot-scheduler';
import { ArchiveState } from './weekly-snapshot.entity';
import { withFinalizedWeeks } from './snapshot-store';
import { scoringDay, scoringInstant, scoringWeek } from './scoring-week';
import { WeeklyLeaderboardSnapshots1791504000000 } from '../database/migrations/1791504000000-weekly-leaderboard-snapshots';

// Serial/rollback adapter exercises transaction orchestration without a database.
// PostgreSQL advisory-lock and trigger execution require deployment verification.
function harness() {
  const h = challengeHarness();
  const users = [1, 2, 3].map((id) => ({
    id,
    username: `user_${id}`,
    createdAt: new Date('2026-01-01Z'),
  }));
  const edges = [
    { followerId: 1, followedId: 2 },
    { followerId: 2, followedId: 1 },
  ];
  const { manager, archive } = h.store;
  const original = manager.getRepository;
  manager.getRepository = (entity: unknown) => {
    if (entity === FitQuestUser) return { find: () => Promise.resolve(users) };
    if (entity === Follow) return { find: () => Promise.resolve(edges) };
    return original(entity);
  };
  let queue = Promise.resolve();
  manager.transaction = (callback) => {
    const task = queue.then(async () => {
      const backup = structuredClone({
        rows: h.state.rows,
        joins: h.store.joins,
        clocks: h.store.clocks,
        snapshots: archive.snapshots,
        nextWeek: archive.state.nextWeek,
      });
      try {
        return await callback(manager as unknown as EntityManager);
      } catch (error) {
        h.state.rows = backup.rows;
        for (const [target, source] of [
          [h.store.joins, backup.joins],
          [h.store.clocks, backup.clocks],
          [archive.snapshots, backup.snapshots],
        ] as const) {
          target.clear();
          for (const [key, value] of source)
            (target as Map<unknown, unknown>).set(key, value);
        }
        archive.state.nextWeek = backup.nextWeek;
        throw error;
      }
    });
    queue = task.then(
      () => undefined,
      () => undefined,
    );
    return task;
  };
  const repo = { manager } as unknown as Repository<FitQuestUser>;
  return {
    ...h,
    users,
    edges,
    archive,
    leaderboards: new LeaderboardsService(repo),
    scheduler: new SnapshotScheduler(repo),
  };
}

describe('Singapore leaderboard archive integration', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-09-27T15:59:00Z'));
  });
  afterEach(() => jest.useRealTimers());
  it('rolls over precisely at Singapore Monday midnight, independent of host dates', () => {
    expect(
      scoringWeek(new Date('2026-09-27T15:59:59.999Z')).description.startDate,
    ).toBe('2026-09-21');
    const monday = new Date('2026-09-27T16:00:00Z');
    expect(scoringWeek(monday).description).toEqual({
      startDate: '2026-09-28',
      endDate: '2026-10-04',
      timeZone: 'Asia/Singapore',
    });
    expect(scoringWeek(monday).endExclusive.toISOString()).toBe(
      '2026-10-04T16:00:00.000Z',
    );
    expect(scoringDay(monday)).toBe('2026-09-28');
    expect(Number.isNaN(scoringInstant('2026-02-30').getTime())).toBe(true);
  });
  it('freezes scores and tie order before deletion; current XP/challenges/records still recalculate', async () => {
    const h = harness();
    await h.challenges.join('run-10km', 1);
    const first = await h.activities.create(running, 1);
    const second = await h.activities.create(running, 1);
    expect((await h.activities.progression(1)).totalXp).toBe(90);
    jest.setSystemTime(new Date('2026-09-28T00:00:00Z'));
    await h.activities.remove(first.id, 1);
    const frozen = structuredClone(h.archive.snapshots.get('2026-09-21'));
    expect(frozen?.entries[0]).toMatchObject({ id: 1, score: 90, rank: 1 });
    expect((await h.activities.progression(1)).totalXp).toBe(20);
    expect(
      (await h.activities.records(1)).cardio
        .find((row) => row.exercise === Exercise.RUNNING)
        ?.milestones.find((row) => row.distanceKm === 5)?.completionCount,
    ).toBe(1);
    await h.activities.update(
      second.id,
      { distanceKm: 1, durationSeconds: 600 },
      1,
    );
    expect((await h.activities.progression(1)).activityXp).toBe(10);
    expect(h.archive.snapshots.get('2026-09-21')).toEqual(frozen);
    expect(
      (await h.leaderboards.current(1, 'global', '2026-09-21')).currentUser
        ?.score,
    ).toBe(90);
    expect((await h.leaderboards.current(1, 'global')).currentUser?.score).toBe(
      0,
    );
    expect(h.store.manager.query).toHaveBeenNthCalledWith(
      1,
      'SELECT pg_advisory_xact_lock($1, $2)',
      [17912454, 0],
    );
  });
  it('uses server logging week despite backdated date input and later date edits, including daily walking', async () => {
    const h = harness();
    const a = await h.activities.create({ ...running, date: '2020-01-01' }, 1);
    expect(a.loggedAt?.toISOString()).toBe('2026-09-27T15:59:00.000Z');
    expect(a.legacyScoringDate).toBeNull();
    await h.activities.update(a.id, { date: '2021-01-01' }, 1);
    expect((await h.leaderboards.current(1, 'global')).currentUser?.score).toBe(
      20,
    );
    const walking = {
      activityType: ActivityType.CARDIO,
      exercise: Exercise.WALKING,
      date: running.date,
      steps: 3000,
    };
    await h.activities.create(walking, 2);
    await h.activities.create({ ...walking, date: '2020-01-01' }, 2);
    expect((await h.activities.progression(2)).activityXp).toBe(10);
    jest.setSystemTime(new Date('2026-09-27T16:00:00Z'));
    await h.activities.create({ ...running, date: '2020-01-01' }, 1);
    expect((await h.leaderboards.current(1, 'global')).currentUser?.score).toBe(
      20,
    );
    expect(
      h.archive.snapshots.get('2026-09-21')?.entries.find((row) => row.id === 2)
        ?.score,
    ).toBe(10);
  });
  it('freezes mutual Friends membership and relative ranks; excludes users registered later', async () => {
    const h = harness();
    await h.activities.create(
      { ...running, distanceKm: 3, durationSeconds: 1800 },
      2,
    );
    jest.setSystemTime(new Date('2026-09-27T15:59:30Z'));
    await h.activities.create(
      { ...running, distanceKm: 3, durationSeconds: 1800 },
      1,
    );
    jest.setSystemTime(new Date('2026-09-28T00:00:00Z'));
    await withFinalizedWeeks(
      h.store.manager as unknown as EntityManager,
      () => {
        h.edges.splice(
          0,
          h.edges.length,
          { followerId: 1, followedId: 3 },
          { followerId: 3, followedId: 1 },
        );
        return Promise.resolve();
      },
    );
    const old = await h.leaderboards.current(1, 'friends', '2026-09-21');
    expect(old.entries.map((row) => [row.id, row.rank, row.score])).toEqual([
      [2, 1, 15],
      [1, 2, 15],
    ]);
    expect(
      (await h.leaderboards.current(1, 'friends')).entries.map((row) => row.id),
    ).toEqual([1, 3]);
    h.users.push({ id: 4, username: 'late', createdAt: new Date() });
    expect(
      (await h.leaderboards.current(4, 'global', '2026-09-21')).currentUser,
    ).toBeNull();
  });
  it('concurrent request/startup finalizers insert each elapsed week only once and preserve existing snapshots', async () => {
    const h = harness();
    await h.activities.create(running, 1);
    jest.setSystemTime(new Date('2026-10-12T00:00:00Z'));
    await Promise.all([
      h.scheduler.finalize(),
      h.leaderboards.weeks(1),
      h.leaderboards.current(1, 'global'),
    ]);
    expect([...h.archive.snapshots.keys()]).toEqual([
      '2026-09-21',
      '2026-09-28',
      '2026-10-05',
    ]);
    expect(h.archive.state.nextWeek).toBe('2026-10-12');
    const frozen = structuredClone([...h.archive.snapshots]);
    await h.scheduler.finalize();
    expect([...h.archive.snapshots]).toEqual(frozen);
    await expect(
      h.leaderboards.current(1, 'global', '2026-09-14'),
    ).rejects.toThrow('No finalized leaderboard');
  });
  it('rolls back cursor/snapshots with a failed dependent mutation, then retries safely', async () => {
    const h = harness();
    await h.activities.create(running, 1);
    jest.setSystemTime(new Date('2026-09-28T00:00:00Z'));
    await expect(h.activities.remove(999, 1)).rejects.toThrow(
      'Activity not found',
    );
    expect(h.archive.snapshots.size).toBe(0);
    expect(h.archive.state.nextWeek).toBe('2026-09-21');
    await h.leaderboards.weeks(1);
    expect(h.archive.snapshots.size).toBe(1);
    expect(h.archive.state.nextWeek).toBe('2026-09-28');
  });
  it('fails closed when archive setup is missing, preventing an unarchived score-changing write', async () => {
    const h = harness();
    const original = h.store.manager.getRepository;
    h.store.manager.getRepository = (entity) =>
      entity === ArchiveState
        ? { findOneBy: () => Promise.resolve(null) }
        : original(entity);
    await expect(h.activities.create(running, 1)).rejects.toThrow(
      'archive migration is required',
    );
    expect(h.state.rows).toHaveLength(0);
    expect(h.store.clocks.size).toBe(0);
  });
  it('serializes a rollover finalizer against an old activity edit without changing frozen results', async () => {
    const h = harness();
    const row = await h.activities.create(running, 1);
    jest.setSystemTime(new Date('2026-09-28T00:00:00Z'));
    await Promise.all([
      h.scheduler.finalize(),
      h.activities.update(row.id, { distanceKm: 1, durationSeconds: 600 }, 1),
    ]);
    expect(h.archive.snapshots.size).toBe(1);
    expect(h.archive.snapshots.get('2026-09-21')?.entries[0]).toMatchObject({
      id: 1,
      score: 20,
    });
    expect((await h.activities.progression(1)).activityXp).toBe(10);
    expect(
      (await h.leaderboards.current(1, 'global', '2026-09-21')).currentUser
        ?.score,
    ).toBe(20);
  });
  it('startup plus scheduled minute job finalizes at rollover and stops on shutdown', async () => {
    const h = harness();
    await h.scheduler.onApplicationBootstrap();
    expect(h.archive.snapshots.size).toBe(0);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(h.archive.snapshots.size).toBe(1);
    h.scheduler.onApplicationShutdown();
    expect(jest.getTimerCount()).toBe(0);
  });
  it('migration preserves activities, freezes original legacy dates, resets clocks, and protects frozen rows', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const migration = new WeeklyLeaderboardSnapshots1791504000000();
    await migration.up({ query } as unknown as QueryRunner);
    const sql = query.mock.calls
      .map(([statement]: [string]) => statement)
      .join('\n');
    expect(sql).toContain('SET "legacyScoringDate" = "date"');
    expect(sql).not.toMatch(/DELETE FROM|DROP TABLE|SET "loggedAt" =/);
    expect(sql).toContain('BEFORE UPDATE OR DELETE OR TRUNCATE');
    expect(sql).toContain('NEW."loggedAt" IS DISTINCT FROM OLD."loggedAt"');
    expect(sql).toContain("AT TIME ZONE 'Asia/Singapore'");
    expect(sql).toContain('"weekStart" = NULL');
    await expect(migration.down()).rejects.toThrow('reviewed backup');
  });
});
