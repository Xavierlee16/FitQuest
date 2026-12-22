import { EntityManager, QueryRunner } from 'typeorm';
import {
  catalogue,
  challengeHarness,
  running,
} from '../../test/challenge-fixtures';
import { Activity } from '../activities/activity.entity';
import { ChallengeParticipation } from '../challenges/challenge.entity';
import { WeeklyScoreClocks1791245100000 } from '../database/migrations/1791245100000-weekly-score-clocks';
import { rankLeaderboard } from './leaderboard-ranking';
import { ScoreClock } from './score-clock.entity';
import { recordScoreChange, trackWeeklyScore } from './score-clock';
import { weeklyScore } from './weekly-score';

const now = new Date(2026, 8, 23, 12);
const user = (id: number, score: number, at = '2026-09-22T01:00:00Z') => ({
  id,
  username: `user_${id}`,
  score,
  createdAt: new Date(2026, 0, 1),
  clock: {
    weekStart: '2026-09-21',
    baselineAt: now,
    reachedAt: { [score]: at },
  } as ScoreClock,
});
describe('current-week leaderboards', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
  });
  afterEach(() => jest.useRealTimers());
  it('counts only current-week activities and completed current-week joins; deletion removes both', () => {
    const joins = [
      { challengeKey: 'run-10km', weekStart: '2026-09-21' },
      { challengeKey: 'activities-3', weekStart: '2026-09-14' },
    ] as ChallengeParticipation[];
    const rows = [
      running,
      running,
      { ...running, date: '2026-09-20' },
      { ...running, date: '2026-09-28' },
    ] as Activity[];
    expect(weeklyScore(rows, catalogue, joins, now)).toBe(90);
    expect(weeklyScore(rows.slice(1), catalogue, joins, now)).toBe(20);
    expect(weeklyScore(rows, catalogue, [], now)).toBe(40);
    expect(weeklyScore([], catalogue, joins, now)).toBe(0);
  });
  it('includes Sunday, excludes next Monday and resets weekly scores', () => {
    const sunday = new Date(2026, 8, 27, 23, 59, 59);
    expect(
      weeklyScore(
        [{ ...running, date: '2026-09-27' }] as Activity[],
        [],
        [],
        sunday,
      ),
    ).toBe(20);
    expect(
      weeklyScore([running] as Activity[], [], [], new Date(2026, 8, 28)),
    ).toBe(0);
  });
  it('orders score, current-score attainment, then stable user id independently of input order', () => {
    const result = rankLeaderboard(
      [
        user(3, 20),
        user(2, 20),
        user(1, 20, '2026-09-22T00:00:00Z'),
        user(4, 30),
      ],
      1,
      'global',
      now,
    );
    expect(result.entries.map((row) => row.id)).toEqual([4, 1, 2, 3]);
    expect(Object.keys(result.entries[0]).sort()).toEqual([
      'id',
      'isCurrentUser',
      'rank',
      'score',
      'username',
    ]);
  });
  it('returns separate current rank and exact 20th cutoff including zero; no cutoff inside top20', () => {
    const users = Array.from({ length: 21 }, (_, i) => user(i + 1, 0));
    const result = rankLeaderboard(users, 21, 'global', now);
    expect(result.entries).toHaveLength(20);
    expect(result.currentUser!.rank).toBe(21);
    expect(result.cutoffScore).toBe(0);
    expect(
      rankLeaderboard(users.slice(0, 19), 19, 'friends', now).cutoffScore,
    ).toBeNull();
    expect(rankLeaderboard(users, 1, 'global', now).cutoffScore).toBeNull();
  });
  it('records jumps only at the actual score and invalidates higher scores on a decrease', () => {
    const map: Record<string, string> = {};
    recordScoreChange(map, 0, 60, now);
    expect(Object.keys(map)).toEqual(['60']);
    const later = new Date(now.getTime() + 1000);
    recordScoreChange(map, 60, 15, later);
    expect(map).toEqual({ 15: later.toISOString() });
    recordScoreChange(map, 15, 15, new Date(now.getTime() + 2000));
    expect(map['15']).toBe(later.toISOString());
    recordScoreChange(map, 15, 60, new Date(now.getTime() + 3000));
    expect(map['60']).toBe(new Date(now.getTime() + 3000).toISOString());
    expect(map['20']).toBeUndefined();
  });
  it('captures create/edit/delete/join timing and refreshes timing after loss/regain', async () => {
    const h = challengeHarness();
    const first = await h.activities.create(running, 1);
    await h.activities.create(running, 1);
    jest.setSystemTime(new Date(now.getTime() + 1000));
    await h.challenges.join('run-10km', 1);
    const earned = h.store.clocks.get(1)!.reachedAt['90'];
    await h.activities.update(first.id, { distanceKm: 1 }, 1);
    expect(
      weeklyScore(
        h.state.rows,
        catalogue,
        [...h.store.joins.values()],
        new Date(),
      ),
    ).toBe(35);
    expect(h.store.clocks.get(1)!.reachedAt['90']).toBeUndefined();
    jest.setSystemTime(new Date(now.getTime() + 2000));
    await h.activities.update(first.id, { distanceKm: 5 }, 1);
    expect(h.store.clocks.get(1)!.reachedAt['90']).not.toBe(earned);
    expect(h.store.clocks.get(1)!.reachedAt['90']).toBe(
      new Date().toISOString(),
    );
    await h.activities.remove(first.id, 1);
    expect(
      weeklyScore(
        h.state.rows,
        catalogue,
        [...h.store.joins.values()],
        new Date(),
      ),
    ).toBe(20);
    expect(h.store.manager.query).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock($1, $2)',
      [17912451, 1],
    );
    jest.setSystemTime(new Date(2026, 8, 28, 12));
    await h.activities.create({ ...running, date: '2026-09-28' }, 1);
    expect(h.store.clocks.get(1)!.weekStart).toBe('2026-09-28');
    expect(Object.keys(h.store.clocks.get(1)!.reachedAt)).toEqual(['20']);
  });
  it('timestamps a decrease to an earlier score and zero, while same-score writes preserve time', async () => {
    const h = challengeHarness();
    const first = await h.activities.create(running, 1);
    await h.activities.create(running, 1);
    jest.setSystemTime(new Date(now.getTime() + 1000));
    await h.activities.remove(first.id, 1);
    const lowered = h.store.clocks.get(1)!.reachedAt['20'];
    expect(lowered).toBe(new Date().toISOString());
    expect(h.store.clocks.get(1)!.reachedAt['40']).toBeUndefined();
    jest.setSystemTime(new Date(now.getTime() + 2000));
    const remaining = h.state.rows[0];
    await h.activities.update(remaining.id, { notes: 'No score change' }, 1);
    expect(h.store.clocks.get(1)!.reachedAt['20']).toBe(lowered);
    await h.activities.remove(remaining.id, 1);
    expect(h.store.clocks.get(1)!.reachedAt).toEqual({
      0: new Date().toISOString(),
    });
    const result = rankLeaderboard(
      [
        { ...user(1, 0), clock: h.store.clocks.get(1) },
        { ...user(2, 0), clock: undefined },
      ],
      1,
      'global',
      new Date(),
    );
    expect(result.entries.map((row) => row.id)).toEqual([2, 1]);
  });
  it('does not save clock changes when a mutation rejects', async () => {
    const h = challengeHarness();
    await expect(
      trackWeeklyScore(h.store.manager as unknown as EntityManager, 1, () =>
        Promise.reject(new Error('failed')),
      ),
    ).rejects.toThrow('failed');
    expect(h.store.clocks.size).toBe(0);
  });
  it('uses shared rollout baseline for existing scores, not first page visit', async () => {
    const h = challengeHarness([running]);
    const baseline = new Date(now.getTime() - 1000);
    h.store.clocks.set(1, {
      userId: 1,
      baselineAt: baseline,
      weekStart: null,
      reachedAt: {},
    } as ScoreClock);
    await h.activities.create(running, 1);
    expect(h.store.clocks.get(1)!.reachedAt['20']).toBe(baseline.toISOString());
    expect(h.store.clocks.get(1)!.reachedAt['40']).toBe(now.toISOString());
  });
  it('migration creates only timing metadata with a shared baseline and user uniqueness', async () => {
    const query = jest.fn().mockResolvedValue([]);
    await new WeeklyScoreClocks1791245100000().up({
      query,
    } as unknown as QueryRunner);
    const sql = query.mock.calls.flat().join('\n');
    expect(sql).toContain('"userId" integer PRIMARY KEY');
    expect(sql).toContain('ON DELETE CASCADE');
    expect(sql).toContain('DEFAULT CURRENT_TIMESTAMP');
    expect(sql).not.toContain('ALTER TABLE "activities"');
  });
});
