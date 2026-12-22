import { EntityManager, Repository } from 'typeorm';
import { challengeHarness, running } from '../../test/challenge-fixtures';
import { ownedRepository } from '../../test/owned-repository.stub';
import { Activity } from '../activities/activity.entity';
import { Goal } from './goal.entity';
import { GoalsService } from './goals.service';
import { GoalCategory, GoalFocus, GoalMetric } from './goal.types';

function gate() {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { wait, release };
}
const definition = {
  id: 1,
  userId: 1,
  category: GoalCategory.CARDIO,
  exercise: running.exercise,
  focus: GoalFocus.DISTANCE,
  metric: GoalMetric.DISTANCE,
  target: 5,
  weightKg: null,
  startDate: '2026-09-21',
  endDate: '2026-09-27',
  isActive: true,
};

function harness() {
  const h = challengeHarness([
    { ...running, userId: 1 },
    { ...running, userId: 2 },
  ]);
  const goals = ownedRepository([
    { ...definition },
    { ...definition, id: 2, userId: 2 },
  ]);
  const tails = new Map<string, Promise<void>>();
  const events: string[] = [];
  let onLockAttempt: (key: string) => void = () => {};
  let beforeDelete = (): Promise<void> => Promise.resolve();
  let failCommit = false;
  const originalRepository = h.store.manager.getRepository;
  const transactions: string[] = [];
  type Action = (transaction: EntityManager) => Promise<unknown>;
  Object.assign(h.store.manager, {
    transaction: async (
      isolationOrAction: string | Action,
      action?: Action,
    ) => {
      const releases: (() => void)[] = [];
      const removedRows: typeof goals.rows = [];
      transactions.push(
        typeof isolationOrAction === 'string' ? isolationOrAction : 'default',
      );
      const tx = {
        getRepository: (entity: unknown) =>
          entity === Goal
            ? {
                findOneBy: async (criteria: Record<string, unknown>) => {
                  events.push('goal-read');
                  return structuredClone(await goals.findOneBy(criteria));
                },
                delete: async (criteria: Record<string, unknown>) => {
                  events.push('goal-delete');
                  await beforeDelete();
                  const existing = goals.rows.find(
                    (row) => row.id === criteria.id,
                  );
                  const result = await goals.delete(criteria);
                  if (result.affected && existing) removedRows.push(existing);
                  return result;
                },
              }
            : entity === Activity
              ? {
                  ...h.repository,
                  find: async (options?: { where?: { userId?: number } }) => {
                    events.push('activity-read');
                    return structuredClone(await h.repository.find(options));
                  },
                }
              : originalRepository(entity),
        query: async (_sql: string, params: number[]) => {
          const key = params.join(':');
          events.push(`lock:${key}`);
          onLockAttempt(key);
          const previous = tails.get(key) ?? Promise.resolve();
          const next = gate();
          tails.set(
            key,
            previous.then(() => next.wait),
          );
          await previous;
          releases.push(next.release);
          return [];
        },
      };
      try {
        const result = await (
          typeof isolationOrAction === 'function' ? isolationOrAction : action!
        )(tx as unknown as EntityManager);
        if (failCommit) throw new Error('Commit failed');
        return result;
      } catch (error) {
        goals.rows.push(...removedRows);
        throw error;
      } finally {
        for (const release of releases.reverse()) release();
      }
    },
  });
  Object.assign(goals, { manager: h.store.manager });
  return {
    ...h,
    goals,
    events,
    transactions,
    service: new GoalsService(
      goals as unknown as Repository<Goal>,
      h.repository as unknown as Repository<Activity>,
    ),
    setBeforeDelete: (hook: () => Promise<void>) => {
      beforeDelete = hook;
    },
    setLockAttempt: (hook: (key: string) => void) => {
      onLockAttempt = hook;
    },
    failCommit: () => {
      failCommit = true;
    },
  };
}

describe('goal finalization coordinated with activity mutations', () => {
  beforeEach(() =>
    jest.useFakeTimers().setSystemTime(new Date('2026-09-23T12:00:00+08:00')),
  );
  afterEach(() => jest.useRealTimers());
  it.each(['edit', 'delete'] as const)(
    'waits for an earlier activity %s and rechecks current committed progress',
    async (mode) => {
      const h = harness();
      const writeStarted = gate(),
        allowWrite = gate(),
        finishWaiting = gate();
      const original =
        mode === 'edit' ? h.repository.update : h.repository.delete;
      if (mode === 'edit')
        h.repository.update = async (criteria, changes) => {
          writeStarted.release();
          await allowWrite.wait;
          return original(criteria, changes);
        };
      else
        h.repository.delete = async (criteria) => {
          writeStarted.release();
          await allowWrite.wait;
          return (original as typeof h.repository.delete)(criteria);
        };
      const write =
        mode === 'edit'
          ? h.activities.update(1, { distanceKm: 1 }, 1)
          : h.activities.remove(1, 1);
      await writeStarted.wait;
      h.setLockAttempt((key) => {
        if (key === '17912451:1') finishWaiting.release();
      });
      const finish = h.service.finish(1, 1);
      await finishWaiting.wait;
      expect(h.events).not.toContain('goal-read');
      allowWrite.release();
      await write;
      expect(await finish).toEqual({ result: null });
      expect(h.goals.rows.some((row) => row.id === 1)).toBe(true);
      expect(h.transactions).toContain('READ COMMITTED');
    },
  );
  it.each(['edit', 'delete'] as const)(
    'holds the activity lock through deletion when finish wins before activity %s',
    async (mode) => {
      const h = harness();
      const checked = gate(),
        allowRemoval = gate(),
        writeWaiting = gate();
      h.setBeforeDelete(async () => {
        checked.release();
        await allowRemoval.wait;
      });
      const finish = h.service.finish(1, 1);
      await checked.wait;
      h.setLockAttempt((key) => {
        if (key === '17912451:1') writeWaiting.release();
      });
      const write =
        mode === 'edit'
          ? h.activities.update(1, { distanceKm: 1 }, 1)
          : h.activities.remove(1, 1);
      await writeWaiting.wait;
      expect(h.state.rows[0].distanceKm).toBe(5);
      expect(h.state.rows).toHaveLength(2);
      allowRemoval.release();
      expect((await finish).result).toMatchObject({
        status: 'COMPLETED',
        currentValue: 5,
      });
      await write;
      expect(h.goals.rows.some((row) => row.id === 1)).toBe(false);
      expect(await h.service.finish(1, 1)).toEqual({ result: null });
    },
  );
  it('returns the current final expiration progress after an activity edit wins', async () => {
    const h = harness();
    jest.setSystemTime(new Date('2026-09-28T12:00:00+08:00'));
    await h.activities.update(1, { distanceKm: 1 }, 1);
    expect((await h.service.finish(1, 1)).result).toMatchObject({
      status: 'EXPIRED',
      currentValue: 1,
      percentage: 20,
    });
  });
  it('only one concurrent finish returns a result; another user is not blocked by this user lock', async () => {
    const h = harness();
    const checked = gate(),
      allowRemoval = gate(),
      secondWaiting = gate();
    let calls = 0;
    h.setBeforeDelete(async () => {
      if (++calls === 1) {
        checked.release();
        await allowRemoval.wait;
      }
    });
    const first = h.service.finish(1, 1);
    await checked.wait;
    h.setLockAttempt((key) => {
      if (key === '17912451:1') secondWaiting.release();
    });
    const second = h.service.finish(1, 1);
    await secondWaiting.wait;
    expect((await h.service.finish(2, 2)).result?.status).toBe('COMPLETED');
    allowRemoval.release();
    expect((await first).result?.status).toBe('COMPLETED');
    expect(await second).toEqual({ result: null });
  });
  it('keeps the existing compare-and-delete protection against a concurrent goal edit', async () => {
    const h = harness();
    h.setBeforeDelete(async () => {
      await h.goals.update({ id: 1 }, { target: 10 });
    });
    expect(await h.service.finish(1, 1)).toEqual({ result: null });
    expect(h.goals.rows.find((row) => row.id === 1)?.target).toBe(10);
  });
  it('does not report completion on failed commit and preserves the goal', async () => {
    const h = harness();
    h.failCommit();
    await expect(h.service.finish(1, 1)).rejects.toThrow('Commit failed');
    expect(h.goals.rows.some((row) => row.id === 1)).toBe(true);
    expect(h.state.rows).toHaveLength(2);
  });
});
