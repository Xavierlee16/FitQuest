import { activityPoints, ScoringActivity } from './activity-scoring';
import { ActivityType, Exercise } from './activity.types';
import { validateActivityMetrics } from './activity.validation';
import { deriveActivityRecords } from './activity-records';
import { deriveActivityProgression } from './activity-progression';
import { weeklyScore } from '../leaderboards/weekly-score';
import { Activity } from './activity.entity';
import { challengeHarness } from '../../test/challenge-fixtures';
import { recordScoreChange } from '../leaderboards/score-clock';
import { rankLeaderboard } from '../leaderboards/leaderboard-ranking';
import { ScoreClock } from '../leaderboards/score-clock.entity';
import { WorkoutScoreTiming1791245300000 } from '../database/migrations/1791245300000-workout-score-timing';
import { QueryRunner } from 'typeorm';

const row = (patch: Partial<ScoringActivity>): ScoringActivity => ({
  activityType: ActivityType.CARDIO,
  exercise: Exercise.RUNNING,
  exercises: null,
  setGroups: null,
  date: '2026-09-22',
  distanceKm: 0.01,
  durationSeconds: 1,
  steps: null,
  ...patch,
});
const walk = (steps: number, date = '2026-09-22') =>
  row({
    exercise: Exercise.WALKING,
    durationSeconds: null,
    distanceKm: null,
    steps,
    date,
  });

it.each([
  [0, 0],
  [1, 10],
  [2, 15],
  [3, 15],
  [4, 20],
  [100, 20],
])(
  'scores %i qualifying sets as %i for both strength categories',
  (sets, expected) => {
    for (const activityType of [ActivityType.GYM, ActivityType.BODYWEIGHT]) {
      const group = {
        setCount: sets || 1,
        reps: sets ? 5 : 4,
        ...(activityType === ActivityType.GYM ? { weightKg: 0 } : {}),
      };
      expect(
        activityPoints([
          row({
            activityType,
            exercise: null,
            exercises: [
              {
                exercise:
                  activityType === ActivityType.GYM
                    ? Exercise.SQUAT
                    : Exercise.PUSH_UP,
                setGroups: [group],
              },
            ],
          }),
        ]),
      ).toBe(expected);
    }
  },
);
it('counts setCount, not rows or exercises, and leaves low-rep PRs valid', () => {
  const activity = row({
    activityType: ActivityType.GYM,
    exercise: null,
    durationSeconds: null,
    distanceKm: null,
    exercises: [
      {
        exercise: Exercise.SQUAT,
        setGroups: [{ setCount: 1, reps: 1, weightKg: 100 }],
      },
      {
        exercise: Exercise.BENCH_PRESS,
        setGroups: [{ setCount: 2, reps: 4, weightKg: 60 }],
      },
    ],
  });
  expect(() => validateActivityMetrics(activity)).not.toThrow();
  expect(activityPoints([activity])).toBe(0);
  expect(
    deriveActivityRecords([activity]).gym.find(
      (item) => item.exercise === Exercise.SQUAT,
    )?.heaviestWeightKg,
  ).toBe(100);
  activity.exercises![1].setGroups = [{ setCount: 3, reps: 5, weightKg: 40 }];
  expect(activityPoints([activity])).toBe(15);
  activity.exercises![0].setGroups.push({ setCount: 1, reps: 8, weightKg: 40 });
  expect(activityPoints([activity])).toBe(20);
});
it.each([
  [599, 0],
  [600, 10],
  [1799, 10],
  [1800, 15],
  [3599, 15],
  [3600, 20],
  [7200, 20],
])('duration %i seconds scores %i', (durationSeconds, points) => {
  for (const exercise of [
    Exercise.RUNNING,
    Exercise.CYCLING,
    Exercise.SWIMMING,
  ])
    expect(activityPoints([row({ exercise, durationSeconds })])).toBe(points);
});
it.each([
  [Exercise.RUNNING, [1, 3, 5]],
  [Exercise.CYCLING, [3, 10, 20]],
  [Exercise.SWIMMING, [0.25, 0.5, 1]],
] as const)(
  'scores exact and just-below distance tiers for %s',
  (exercise, tiers) => {
    tiers.forEach((distanceKm: number, index: number) => {
      expect(activityPoints([row({ exercise, distanceKm })])).toBe(
        [10, 15, 20][index],
      );
      expect(
        activityPoints([
          row({
            exercise,
            distanceKm: Math.round((distanceKm - 0.01) * 100) / 100,
          }),
        ]),
      ).toBe([0, 10, 15][index]);
    });
    expect(
      activityPoints([
        row({ exercise, distanceKm: tiers[2], durationSeconds: 3600 }),
      ]),
    ).toBe(20);
    expect(
      activityPoints([
        row({ exercise, distanceKm: tiers[0], durationSeconds: 1800 }),
      ]),
    ).toBe(15);
  },
);
it.each([
  [4999, 0],
  [5000, 10],
  [9999, 10],
  [10000, 15],
  [19999, 15],
  [20000, 20],
  [50000, 20],
])('walking %i steps scores %i daily', (steps, points) => {
  expect(activityPoints([walk(steps)])).toBe(points);
});
it('aggregates split walks by local day, separates days and ignores invalid/unknown legacy metrics', () => {
  const local = new Date(2026, 8, 22, 23, 30).toISOString();
  expect(activityPoints([walk(3000), walk(2000, local)])).toBe(10);
  expect(activityPoints([walk(3000), walk(2000, '2026-09-23')])).toBe(0);
  expect(
    activityPoints([walk(20000), walk(20000), walk(5000, '2026-09-23')]),
  ).toBe(30);
  expect(
    activityPoints([
      walk(5000, 'bad'),
      walk(-1),
      row({ distanceKm: NaN, durationSeconds: 1.5 }),
      row({ activityType: null }),
    ]),
  ).toBe(0);
});
it('uses identical XP/week rules and preserves logging-day tiers through date edits and recalculates metric edits/deletion', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 8, 23, 12));
  try {
    const h = challengeHarness();
    const input = {
      activityType: ActivityType.CARDIO,
      exercise: Exercise.WALKING,
      date: '2026-09-22',
      steps: 3000,
    };
    const first = await h.activities.create(input, 1);
    const second = await h.activities.create({ ...input, steps: 2000 }, 1);
    expect((await h.activities.progression(1)).activityXp).toBe(10);
    expect(weeklyScore(h.state.rows, [], [], new Date())).toBe(10);
    await h.activities.update(second.id, { date: '2026-09-23' }, 1);
    expect((await h.activities.progression(1)).activityXp).toBe(10);
    await h.activities.update(
      second.id,
      { date: '2026-09-22', steps: 7000 },
      1,
    );
    expect((await h.activities.progression(1)).activityXp).toBe(15);
    await h.activities.remove(first.id, 1);
    expect((await h.activities.progression(1)).activityXp).toBe(10);
    expect(
      deriveActivityProgression([walk(5000, '2026-09-20')], 1).totalXp,
    ).toBe(60);
    expect(
      weeklyScore([walk(5000, '2026-09-20')] as Activity[], [], [], new Date()),
    ).toBe(0);
  } finally {
    jest.useRealTimers();
  }
});
it('ranks sustained 15 points above later regained 15 points', () => {
  const earlier = new Date(2026, 8, 22, 10),
    later = new Date(2026, 8, 22, 11);
  const a = {},
    b = {};
  recordScoreChange(a, 0, 15, earlier);
  recordScoreChange(a, 15, 0, later);
  recordScoreChange(a, 0, 15, new Date(later.getTime() + 1000));
  recordScoreChange(b, 0, 15, later);
  const users = [b, a].map((reachedAt, i) => ({
    id: i + 1,
    username: 'user' + i,
    createdAt: earlier,
    score: 15,
    clock: {
      weekStart: '2026-09-21',
      reachedAt,
      baselineAt: earlier,
    } as ScoreClock,
  }));
  expect(
    rankLeaderboard(users, 1, 'global', later).entries.map((user) => user.id),
  ).toEqual([1, 2]);
});
it('rebases only obsolete timing metadata, never activities or reward data', async () => {
  const query = jest.fn<Promise<unknown[]>, [string]>().mockResolvedValue([]);
  await new WorkoutScoreTiming1791245300000().up({
    query,
  } as unknown as QueryRunner);
  expect(query.mock.calls[0][0]).toContain('UPDATE "weekly_score_clocks"');
  expect(query.mock.calls[0][0]).toContain('CURRENT_TIMESTAMP');
  expect(query.mock.calls[0][0]).not.toMatch(/activities|DELETE|DROP/);
});
