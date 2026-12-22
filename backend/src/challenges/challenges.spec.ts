import {
  challengeHarness,
  catalogue,
  running,
} from '../../test/challenge-fixtures';
import { challengeValue } from './challenge-progress';
import { Activity } from '../activities/activity.entity';
import { ActivityType, Exercise } from '../activities/activity.types';

const now = new Date(2026, 8, 23, 12);
beforeEach(() => jest.useFakeTimers().setSystemTime(now));
afterEach(() => jest.useRealTimers());

it('browses all five without joining or earning XP and counts pre-join activity when joined', async () => {
  const { challenges, activities, store } = challengeHarness([
    { ...running, distanceKm: 10 },
  ]);
  expect(
    (await challenges.findAll(1)).challenges.every(
      (item) => item.status === 'AVAILABLE',
    ),
  ).toBe(true);
  expect((await activities.progression(1)).challengeXp).toBe(0);
  const result = await challenges.join('run-10km', 1);
  expect(result.challenges[0]).toMatchObject({
    status: 'COMPLETED',
    currentValue: 10,
    rewardXp: 50,
  });
  expect(store.joins.size).toBe(1);
  expect((await activities.progression(1)).challengeXp).toBe(50);
  await expect(challenges.join('not-a-challenge', 1)).rejects.toThrow(
    'Challenge not found',
  );
});

it('prevents duplicate joins/completions on concurrent retries and revokes and restores XP after edits/deletion', async () => {
  const { challenges, activities, store } = challengeHarness([
    { ...running, distanceKm: 10 },
  ]);
  await Promise.all(
    Array.from({ length: 6 }, () => challenges.join('run-10km', 1)),
  );
  expect(store.joins.size).toBe(1);
  expect(store.builder.onConflict).toHaveBeenCalledWith(
    '("userId", "challengeKey", "weekStart") DO NOTHING',
  );
  await activities.update(1, { distanceKm: 1 }, 1);
  await activities.remove(1, 1);
  expect(await activities.progression(1)).toMatchObject({
    activityXp: 0,
    challengeXp: 0,
    totalXp: 0,
  });
  expect((await challenges.findAll(1)).challenges[0]).toMatchObject({
    status: 'JOINED',
    currentValue: 0,
    remaining: 10,
  });
});

it('tracks activity mutations, completes without a page visit, and resets availability each Monday', async () => {
  const { challenges, activities, store } = challengeHarness([running]);
  expect((await challenges.join('run-10km', 1)).challenges[0]).toMatchObject({
    status: 'JOINED',
    currentValue: 5,
    remaining: 5,
  });
  await activities.create(running, 1);
  expect((await challenges.findAll(1)).challenges[0].status).toBe('COMPLETED');
  jest.setSystemTime(new Date(2026, 8, 28, 12));
  expect((await challenges.findAll(1)).challenges[0].status).toBe('AVAILABLE');
  expect((await challenges.join('run-10km', 1)).challenges[0]).toMatchObject({
    status: 'JOINED',
    currentValue: 0,
  });
  expect(store.joins.size).toBe(2);
  expect((await activities.progression(1)).challengeXp).toBe(50);
});

it('restores completion when the week qualifies again and reevaluates previous weeks', async () => {
  const { challenges, activities, store } = challengeHarness([
    { ...running, distanceKm: 10 },
  ]);
  await challenges.join('run-10km', 1);
  await activities.update(1, { distanceKm: 1 }, 1);
  expect((await challenges.findAll(1)).challenges[0].status).toBe('JOINED');
  expect((await activities.progression(1)).challengeXp).toBe(0);
  await activities.update(1, { distanceKm: 10 }, 1);
  expect((await challenges.findAll(1)).challenges[0].status).toBe('COMPLETED');
  expect((await activities.progression(1)).challengeXp).toBe(50);
  jest.setSystemTime(new Date(2026, 8, 28, 12));
  await challenges.join('run-10km', 1);
  expect((await activities.progression(1)).challengeXp).toBe(50);
  await activities.remove(1, 1);
  expect((await activities.progression(1)).challengeXp).toBe(0);
  await activities.create({ ...running, distanceKm: 10 }, 1);
  expect((await activities.progression(1)).challengeXp).toBe(50);
  expect(store.joins.size).toBe(2);
  expect(
    [...store.joins.values()].every((row) => !('completedAt' in row)),
  ).toBe(true);
});

it('uses Monday-inclusive / next-Monday-exclusive local dates and never counts future or invalid dates', () => {
  const rows = [
    '2026-09-20',
    '2026-09-21',
    '2026-09-27',
    '2026-09-28',
    'bad',
  ].map((date) => ({ ...running, date }) as Activity);
  expect(
    challengeValue(
      catalogue[0],
      rows,
      '2026-09-21',
      new Date(2026, 8, 27, 23, 59),
    ),
  ).toBe(10);
  expect(challengeValue(catalogue[0], rows, '2026-09-21', now)).toBe(5);
});

it('uses exercise/category and shared metric eligibility for the five challenge types', () => {
  const rows = [
    { ...running, distanceKm: 5.25 },
    { ...running, distanceKm: 4.75 },
    { ...running, distanceKm: 10.001 },
    { ...running, exercise: Exercise.CYCLING, distanceKm: 50 },
    { ...running, exercise: Exercise.WALKING, steps: 15000 },
    { ...running, exercise: Exercise.WALKING, steps: 15000 },
    { ...running, exercise: Exercise.WALKING, steps: 1.5 },
    {
      ...running,
      activityType: ActivityType.BODYWEIGHT,
      exercise: Exercise.PUSH_UP,
    },
    {
      ...running,
      activityType: ActivityType.BODYWEIGHT,
      exercise: Exercise.PULL_UP,
    },
    { ...running, activityType: ActivityType.GYM, exercise: Exercise.SQUAT },
    {
      ...running,
      activityType: ActivityType.GYM,
      exercise: Exercise.BENCH_PRESS,
    },
  ] as Activity[];
  expect(
    catalogue.map((definition) =>
      challengeValue(definition, rows, '2026-09-21', now),
    ),
  ).toEqual([10, 30000, 11, 2, 2]);
});
