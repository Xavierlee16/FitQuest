import { attachGoalTransaction } from '../../test/goal-transaction.stub';
import { parseActivityDate } from '../activities/activity-week';
import { BadRequestException } from '@nestjs/common';
import type { Repository, QueryRunner } from 'typeorm';
import { Goal } from './goal.entity';
import { Activity } from '../activities/activity.entity';
import { GoalCategory, GoalFocus, GoalMetric } from './goal.types';
import { ActivityType, Exercise } from '../activities/activity.types';
import { goalsWithProgress } from './goal-progress';
import { validateGoalWindow } from './goal-window';
import { GoalsService } from './goals.service';
import { DateGoals1790899200000 } from '../database/migrations/1790899200000-date-goals';

const now = parseActivityDate('2026-09-25T12:00:00');
const definition: Goal = {
  id: 1,
  startDate: '2026-09-10',
  endDate: '2026-09-25',
  category: GoalCategory.CARDIO,
  exercise: Exercise.RUNNING,
  focus: GoalFocus.DISTANCE,
  metric: GoalMetric.DISTANCE,
  target: 20,
  weightKg: null,
  isActive: true,
};
function activity(date: string, distanceKm = 5): Activity {
  return {
    id: 1,
    activityType: ActivityType.CARDIO,
    exercise: Exercise.RUNNING,
    date,
    durationSeconds: 600,
    distanceKm,
    steps: null,
    setGroups: null,
    notes: '',
    legacyActivityType: null,
    legacyDuration: null,
    legacyDistance: null,
  };
}
it('validates inclusive same-day/backdated windows and rejects future starts, reversed and invalid dates', () => {
  expect(() => validateGoalWindow(definition, now)).not.toThrow();
  expect(() =>
    validateGoalWindow({ startDate: '2026-09-25', endDate: '2026-09-25' }, now),
  ).not.toThrow();
  for (const patch of [
    { startDate: '2026-09-26', endDate: '2026-09-30' },
    { endDate: '2026-09-09' },
    { startDate: null },
    { startDate: '2026-02-30' },
    { startDate: '2026-09-10T00:00:00Z' },
  ])
    expect(() => validateGoalWindow({ ...definition, ...patch }, now)).toThrow(
      BadRequestException,
    );
});
it('filters per goal, includes the deadline, ignores future activity and rounds percentage without rounding completion', () => {
  const rows = [
    activity('2026-09-09', 100),
    activity('2026-09-10'),
    activity('2026-09-25'),
    activity('2026-09-26', 100),
  ];
  const first = goalsWithProgress([definition], rows, now)[0];
  expect(first).toMatchObject({
    currentValue: 10,
    percentage: 50,
    status: 'ACTIVE',
    daysRemaining: 0,
  });
  const ended = goalsWithProgress(
    [definition],
    rows,
    parseActivityDate('2026-09-26'),
  )[0];
  expect(ended.status).toBe('EXPIRED');
  const rounded = goalsWithProgress(
    [{ ...definition, target: 10.01 }],
    rows,
    now,
  )[0];
  expect(rounded).toMatchObject({ percentage: 100, status: 'ACTIVE' });
  expect(
    goalsWithProgress(
      [{ ...definition, target: 10 }],
      rows,
      parseActivityDate('2026-09-26'),
    )[0].status,
  ).toBe('COMPLETED');
  expect(
    goalsWithProgress(
      [{ ...definition, startDate: '2026-09-25' }],
      rows,
      now,
    )[0].currentValue,
  ).toBe(5);
});
it('uses inclusive calendar boundaries across DST and leap dates', () => {
  for (const [startDate, endDate] of [
    ['2026-03-07', '2026-03-09'],
    ['2024-02-28', '2024-03-01'],
  ]) {
    const dates = { ...definition, startDate, endDate };
    const lastMoment = parseActivityDate(`${endDate}T23:59:59.999`);
    const result = goalsWithProgress(
      [dates],
      [activity(lastMoment.toISOString())],
      lastMoment,
    )[0];
    expect(result).toMatchObject({
      currentValue: 5,
      status: 'ACTIVE',
      daysRemaining: 0,
    });
    expect(
      goalsWithProgress([dates], [], new Date(lastMoment.getTime() + 1))[0]
        .status,
    ).toBe('EXPIRED');
  }
});
it('bounds both gym record types to their own window and retains exact-weight single-session rules', () => {
  const gym = {
    ...definition,
    category: GoalCategory.GYM,
    exercise: Exercise.BENCH_PRESS,
  };
  const rows = [
    {
      ...activity('2026-09-09'),
      activityType: ActivityType.GYM,
      exercise: Exercise.BENCH_PRESS,
      setGroups: [{ setCount: 10, reps: 10, weightKg: 100 }],
    },
    {
      ...activity('2026-09-10'),
      activityType: ActivityType.GYM,
      exercise: Exercise.BENCH_PRESS,
      setGroups: [
        { setCount: 2, reps: 10, weightKg: 40 },
        { setCount: 1, reps: 5, weightKg: 40 },
        { setCount: 1, reps: 50, weightKg: 60 },
      ],
    },
    {
      ...activity('2026-09-25'),
      activityType: ActivityType.GYM,
      exercise: Exercise.BENCH_PRESS,
      setGroups: [{ setCount: 1, reps: 20, weightKg: 40 }],
    },
  ];
  const goals = [
    {
      ...gym,
      focus: GoalFocus.TARGET_WEIGHT,
      metric: GoalMetric.WEIGHT,
      target: 100,
    },
    {
      ...gym,
      focus: GoalFocus.REPS_AT_WEIGHT,
      metric: GoalMetric.REPS_AT_WEIGHT,
      weightKg: 40,
      target: 30,
    },
  ];
  expect(
    goalsWithProgress(goals, rows, now).map((goal) => goal.currentValue),
  ).toEqual([60, 25]);
});
it('preserves undated legacy goals without progress or a terminal result', () => {
  expect(
    goalsWithProgress(
      [{ ...definition, startDate: null, endDate: null, isActive: false }],
      [activity('2026-09-25', 100)],
      now,
    )[0],
  ).toMatchObject({ needsReview: true, currentValue: 0, status: 'INACTIVE' });
});

describe('explicit finish action', () => {
  const goals = { findOneBy: jest.fn(), delete: jest.fn() };
  const activities = { find: jest.fn(), delete: jest.fn() };
  const manager = attachGoalTransaction(goals, activities);
  const service = new GoalsService(
    goals as unknown as Repository<Goal>,
    activities as unknown as Repository<Activity>,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    manager.query.mockResolvedValue([]);
    jest.useFakeTimers().setSystemTime(now);
    goals.findOneBy.mockResolvedValue(definition);
    goals.delete.mockResolvedValue({ affected: 1 });
  });
  afterEach(() => jest.useRealTimers());
  it('returns completion only once, conditionally deletes the exact goal and never deletes activities', async () => {
    activities.find.mockResolvedValue([activity('2026-09-25', 20)]);
    expect((await service.finish(1, 1)).result).toMatchObject({
      status: 'COMPLETED',
      currentValue: 20,
    });
    expect(goals.delete).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 1,
        startDate: definition.startDate,
        endDate: definition.endDate,
        target: 20,
        isActive: true,
      }),
    );
    goals.findOneBy.mockResolvedValue(null);
    expect(await service.finish(1, 1)).toEqual({ result: null });
    expect(activities.delete).not.toHaveBeenCalled();
  });
  it('returns final rounded progress on expiration', async () => {
    jest.setSystemTime(parseActivityDate('2026-09-26'));
    activities.find.mockResolvedValue([activity('2026-09-25', 6.67)]);
    expect((await service.finish(1, 1)).result).toMatchObject({
      status: 'EXPIRED',
      currentValue: 6.67,
      percentage: 33,
    });
  });
  it('keeps an unfinished or legacy goal and does not trust client completion', async () => {
    activities.find.mockResolvedValue([]);
    expect(await service.finish(1, 1)).toEqual({ result: null });
    goals.findOneBy.mockResolvedValue({
      ...definition,
      startDate: null,
      endDate: null,
    });
    expect(await service.finish(1, 1)).toEqual({ result: null });
    expect(goals.delete).not.toHaveBeenCalled();
  });
  it('does not report completion when a concurrent edit/delete defeats conditional deletion', async () => {
    activities.find.mockResolvedValue([activity('2026-09-25', 20)]);
    goals.delete.mockResolvedValue({ affected: 0 });
    expect(await service.finish(1, 1)).toEqual({ result: null });
  });
  it('propagates storage failure without deleting the goal', async () => {
    activities.find.mockRejectedValue(new Error('Read failed'));
    await expect(service.finish(1, 1)).rejects.toThrow('Read failed');
    expect(goals.delete).not.toHaveBeenCalled();
  });
});
it('migration adds nullable dates and deactivates without inventing dates or deleting definitions', async () => {
  const query = jest.fn<Promise<void>, [string]>().mockResolvedValue();
  const migration = new DateGoals1790899200000();
  await migration.up({ query } as unknown as QueryRunner);
  const sql = query.mock.calls.map(([value]) => value).join('\n');
  expect(sql).toContain('ADD COLUMN "startDate" date');
  expect(sql).toContain('SET "isActive" = false');
  expect(sql).not.toMatch(/DELETE|SET "startDate"|CURRENT_DATE/);
  await expect(migration.down()).rejects.toThrow('Cannot safely discard');
});
