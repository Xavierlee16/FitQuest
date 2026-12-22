import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateActivityDto } from '../activities/dto/create-activity.dto';
import { ActivityType, Exercise } from '../activities/activity.types';
import {
  validateActivityMetrics,
  durationSecondsTransformer,
} from '../activities/activity.validation';
import { DatabaseIdPipe } from './database-id.pipe';
import { POSTGRES_INT_MAX, MAX_DISTANCE_KM } from './numeric-limits';
import { validateGoal } from '../goals/goal.validation';
import { Goal } from '../goals/goal.entity';
import { GoalCategory, GoalFocus, GoalMetric } from '../goals/goal.types';

const cardio = {
  activityType: ActivityType.CARDIO,
  exercise: Exercise.RUNNING,
  date: '2026-09-21',
  durationSeconds: 600,
  distanceKm: 1.25,
};
it('accepts safe whole-second boundaries and rejects unsafe, fractional or non-finite durations at DTO/service/entity writes', async () => {
  for (const durationSeconds of [1, Number.MAX_SAFE_INTEGER]) {
    expect(() =>
      validateActivityMetrics({ ...cardio, durationSeconds }),
    ).not.toThrow();
    expect(durationSecondsTransformer.to(durationSeconds)).toBe(
      durationSeconds,
    );
    expect(
      await validate(
        plainToInstance(CreateActivityDto, { ...cardio, durationSeconds }),
      ),
    ).toHaveLength(0);
  }
  for (const durationSeconds of [
    0,
    -1,
    0.5,
    Number.MAX_SAFE_INTEGER + 1,
    Infinity,
    NaN,
  ]) {
    expect(() =>
      validateActivityMetrics({ ...cardio, durationSeconds }),
    ).toThrow();
    expect(() => durationSecondsTransformer.to(durationSeconds)).toThrow();
    expect(
      (
        await validate(
          plainToInstance(CreateActivityDto, { ...cardio, durationSeconds }),
        )
      ).length,
    ).toBeGreaterThan(0);
  }
});
it('keeps walking steps within PostgreSQL integer bounds instead of failing at persistence', async () => {
  const walking = {
    activityType: ActivityType.CARDIO,
    exercise: Exercise.WALKING,
    date: cardio.date,
    steps: POSTGRES_INT_MAX,
  };
  expect(() => validateActivityMetrics(walking)).not.toThrow();
  expect(
    await validate(plainToInstance(CreateActivityDto, walking)),
  ).toHaveLength(0);
  for (const steps of [
    POSTGRES_INT_MAX + 1,
    Number.MAX_SAFE_INTEGER + 1,
    1.5,
    0,
  ]) {
    expect(() => validateActivityMetrics({ ...walking, steps })).toThrow();
    expect(
      (
        await validate(
          plainToInstance(CreateActivityDto, { ...walking, steps }),
        )
      ).length,
    ).toBeGreaterThan(0);
  }
});
it('rejects unsafe group values, products and session sums without rejecting low-rep PRs or decimal weights', async () => {
  const workout = {
    activityType: ActivityType.GYM,
    date: cardio.date,
    exercises: [
      {
        exercise: Exercise.BENCH_PRESS,
        setGroups: [{ setCount: 1, reps: 1, weightKg: 100.125 }],
      },
    ],
  };
  expect(() => validateActivityMetrics(workout)).not.toThrow();
  for (const setGroups of [
    [{ setCount: Number.MAX_SAFE_INTEGER + 1, reps: 1, weightKg: 1 }],
    [{ setCount: 1, reps: Number.MAX_SAFE_INTEGER + 1, weightKg: 1 }],
    [{ setCount: 2, reps: Number.MAX_SAFE_INTEGER, weightKg: 1 }],
    [
      { setCount: 1, reps: Number.MAX_SAFE_INTEGER, weightKg: 1 },
      { setCount: 1, reps: 1, weightKg: 1 },
    ],
  ])
    expect(() =>
      validateActivityMetrics({
        ...workout,
        exercises: [{ exercise: Exercise.BENCH_PRESS, setGroups }],
      }),
    ).toThrow();
  const invalid = {
    ...workout,
    exercises: [
      {
        exercise: Exercise.BENCH_PRESS,
        setGroups: [
          { setCount: 1, reps: Number.MAX_SAFE_INTEGER + 1, weightKg: 1 },
        ],
      },
    ],
  };
  expect(
    (await validate(plainToInstance(CreateActivityDto, invalid))).length,
  ).toBeGreaterThan(0);
});
it('aligns activity and goal distance limits with safe hundredths, preserving two decimals and weight decimals', () => {
  expect(() =>
    validateActivityMetrics({ ...cardio, distanceKm: MAX_DISTANCE_KM }),
  ).not.toThrow();
  for (const distanceKm of [
    Number.MAX_SAFE_INTEGER,
    MAX_DISTANCE_KM + 1,
    1.005,
  ])
    expect(() => validateActivityMetrics({ ...cardio, distanceKm })).toThrow();
  const goal = {
    category: GoalCategory.CARDIO,
    exercise: Exercise.RUNNING,
    focus: GoalFocus.DISTANCE,
    metric: GoalMetric.DISTANCE,
    weightKg: null,
    target: MAX_DISTANCE_KM,
    isActive: true,
    startDate: cardio.date,
    endDate: cardio.date,
  } as Goal;
  expect(() => validateGoal(goal)).not.toThrow();
  expect(() =>
    validateGoal({ ...goal, target: Number.MAX_SAFE_INTEGER }),
  ).toThrow();
  expect(() =>
    validateGoal({
      ...goal,
      category: GoalCategory.GYM,
      exercise: Exercise.BENCH_PRESS,
      focus: GoalFocus.TARGET_WEIGHT,
      metric: GoalMetric.WEIGHT,
      target: 100.125,
    }),
  ).not.toThrow();
});
it('rejects unsafe/out-of-column route IDs before repository queries', async () => {
  const pipe = new DatabaseIdPipe();
  const metadata = { type: 'param' as const };
  expect(await pipe.transform(String(POSTGRES_INT_MAX), metadata)).toBe(
    POSTGRES_INT_MAX,
  );
  for (const id of [
    String(POSTGRES_INT_MAX + 1),
    '9007199254740992',
    '0',
    '-1',
    '1.5',
  ])
    await expect(pipe.transform(id, metadata)).rejects.toThrow();
});
