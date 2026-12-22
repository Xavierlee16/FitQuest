import { deriveActivityRecords } from './activity-records';
import type { RecordActivity } from './activity-records';
import { ActivityType, Exercise, exercisesByCategory } from './activity.types';

const row = (patch: Partial<RecordActivity> = {}): RecordActivity => ({
  activityType: ActivityType.CARDIO,
  exercise: Exercise.RUNNING,
  distanceKm: 5,
  durationSeconds: 1800,
  setGroups: null,
  ...patch,
});
const strength = (
  exercise: Exercise,
  setGroups: RecordActivity['setGroups'],
  category = ActivityType.BODYWEIGHT,
) =>
  row({
    activityType: category,
    exercise,
    distanceKm: null,
    durationSeconds: null,
    setGroups,
  });

describe('all-time activity records', () => {
  it('returns stable exercise/milestone lists, zeros and nulls for empty history; excludes walking', () => {
    const result = deriveActivityRecords([]);
    expect(
      result.cardio.map(({ exercise, milestones }) => [
        exercise,
        milestones.map((m) => m.distanceKm),
      ]),
    ).toEqual([
      ['RUNNING', [5, 10, 21.1, 42.2]],
      ['CYCLING', [10, 25, 50, 100]],
      ['SWIMMING', [0.5, 1, 2, 5]],
    ]);
    for (const exercise of result.cardio) {
      for (const milestone of exercise.milestones) {
        expect(milestone.completionCount).toBe(0);
        expect(milestone.fastestDurationSeconds).toBeNull();
      }
    }
    expect(result.bodyweight.map((value) => value.exercise)).toEqual(
      exercisesByCategory.BODYWEIGHT,
    );
    expect(result.gym.map((value) => value.exercise)).toEqual(
      exercisesByCategory.GYM,
    );
    expect(
      result.bodyweight.every(
        (value) =>
          value.highestRepsInSet === null &&
          value.highestTotalRepsInSession === null,
      ),
    ).toBe(true);
    expect(result.gym.every((value) => value.heaviestWeightKg === null)).toBe(
      true,
    );
    expect(
      deriveActivityRecords([row({ exercise: Exercise.WALKING })]),
    ).toEqual(result);
  });

  it.each([
    [Exercise.RUNNING, 5],
    [Exercise.RUNNING, 10],
    [Exercise.RUNNING, 21.1],
    [Exercise.RUNNING, 42.2],
    [Exercise.CYCLING, 10],
    [Exercise.CYCLING, 25],
    [Exercise.CYCLING, 50],
    [Exercise.CYCLING, 100],
    [Exercise.SWIMMING, 0.5],
    [Exercise.SWIMMING, 1],
    [Exercise.SWIMMING, 2],
    [Exercise.SWIMMING, 5],
  ] as const)(
    'counts exact %s %s km completions and chooses the fastest whole duration',
    (exercise, distanceKm) => {
      const result = deriveActivityRecords([
        row({ exercise, distanceKm, durationSeconds: 900 }),
        row({ exercise, distanceKm, durationSeconds: 800 }),
        row({ exercise, distanceKm, durationSeconds: 800 }),
        row({ exercise, distanceKm: distanceKm + 0.01, durationSeconds: 1 }),
        row({ exercise, distanceKm: distanceKm - 0.01, durationSeconds: 1 }),
        row({ exercise, distanceKm: distanceKm + 0.001, durationSeconds: 1 }),
        row({ exercise, distanceKm: distanceKm - 0.001, durationSeconds: 1 }),
      ]);
      expect(
        result.cardio
          .find((value) => value.exercise === exercise)
          ?.milestones.find((value) => value.distanceKm === distanceKm),
      ).toEqual({
        distanceKm,
        completionCount: 3,
        fastestDurationSeconds: 800,
      });
    },
  );

  it('does not infer splits or pool different exercises/categories', () => {
    const result = deriveActivityRecords([
      row({ distanceKm: 10, durationSeconds: 3000 }),
      row({ distanceKm: 42.2, durationSeconds: 14000 }),
      row({ exercise: Exercise.SWIMMING, durationSeconds: 1000 }),
      row({ activityType: ActivityType.GYM, durationSeconds: 1 }),
    ]);
    expect(result.cardio[0].milestones).toEqual([
      { distanceKm: 5, completionCount: 0, fastestDurationSeconds: null },
      { distanceKm: 10, completionCount: 1, fastestDurationSeconds: 3000 },
      { distanceKm: 21.1, completionCount: 0, fastestDurationSeconds: null },
      { distanceKm: 42.2, completionCount: 1, fastestDurationSeconds: 14000 },
    ]);
    expect(result.cardio[2].milestones[3]).toEqual({
      distanceKm: 5,
      completionCount: 1,
      fastestDurationSeconds: 1000,
    });
  });

  it('counts explicit milestone distances but never invents missing/invalid legacy times', () => {
    const rows = [null, 0, -1, 1.5, NaN, Infinity].map((durationSeconds) =>
      row({ durationSeconds }),
    );
    expect(deriveActivityRecords(rows).cardio[0].milestones[0]).toEqual({
      distanceKm: 5,
      completionCount: 6,
      fastestDurationSeconds: null,
    });
    expect(
      deriveActivityRecords([...rows, row({ durationSeconds: 123 })]).cardio[0]
        .milestones[0].fastestDurationSeconds,
    ).toBe(123);
    const legacy = {
      ...row(),
      exercise: null,
      distanceKm: null,
      durationSeconds: null,
      legacyActivityType: 'RUNNING',
      legacyDistance: 5,
      legacyDuration: 30,
    };
    expect(
      deriveActivityRecords([
        legacy,
        row({ distanceKm: NaN }),
        row({ distanceKm: null }),
      ]),
    ).toEqual(deriveActivityRecords([]));
  });

  it.each(exercisesByCategory.BODYWEIGHT)(
    'derives %s per-set and session bests independently from grouped sets',
    (exercise) => {
      const result = deriveActivityRecords([
        strength(exercise, [
          { setCount: 3, reps: 10 },
          { setCount: 2, reps: 8 },
        ]),
        strength(exercise, [{ setCount: 1, reps: 25 }]),
      ]).bodyweight.find((value) => value.exercise === exercise);
      expect(result).toEqual({
        exercise,
        highestRepsInSet: 25,
        highestTotalRepsInSession: 46,
      });
    },
  );

  it('keeps bodyweight sessions and exercises separate and skips partial legacy session totals', () => {
    const malformed = [
      null,
      { setCount: 1, reps: 30 },
    ] as unknown as RecordActivity['setGroups'];
    const result = deriveActivityRecords([
      strength(Exercise.PUSH_UP, [{ setCount: 2, reps: 10 }]),
      strength(Exercise.PUSH_UP, malformed),
      strength(Exercise.PUSH_UP, [{ setCount: 1, reps: 100, weightKg: 0 }]),
      strength(Exercise.PUSH_UP, [{ setCount: 0, reps: 100 }]),
      strength(Exercise.PUSH_UP, [{ setCount: 1, reps: 1.5 }]),
      strength(Exercise.PUSH_UP, null),
      strength(Exercise.PULL_UP, [{ setCount: 2, reps: 50 }]),
    ]);
    expect(result.bodyweight[0]).toEqual({
      exercise: Exercise.PUSH_UP,
      highestRepsInSet: 30,
      highestTotalRepsInSession: 20,
    });
    expect(result.bodyweight[2].highestTotalRepsInSession).toBe(100);
  });

  it.each(exercisesByCategory.GYM)(
    'returns only the heaviest recorded weight for %s',
    (exercise) => {
      const result = deriveActivityRecords([
        strength(
          exercise,
          [
            { setCount: 4, reps: 10, weightKg: 40 },
            { setCount: 1, reps: 5, weightKg: 50 },
          ],
          ActivityType.GYM,
        ),
        strength(
          exercise,
          [
            { setCount: 2, reps: 12, weightKg: 40 },
            { setCount: 3, reps: 7, weightKg: 50 },
          ],
          ActivityType.GYM,
        ),
      ]).gym.find((value) => value.exercise === exercise);
      expect(result).toEqual({
        exercise,
        heaviestWeightKg: 50,
      });
    },
  );

  it('preserves exact decimal weights and zero and ignores invalid groups', () => {
    const groups = [
      { setCount: 1, reps: 5, weightKg: 20.125 },
      { setCount: 2, reps: 6, weightKg: 20.12 },
      { setCount: 3, reps: 15, weightKg: 0 },
      { setCount: 2, reps: 8, weightKg: 2 },
      { setCount: 1, reps: 20, weightKg: -1 },
      { setCount: 1, reps: 20, weightKg: Infinity },
      { setCount: 1, reps: 20 },
      { setCount: 0, reps: 20, weightKg: 200 },
      { setCount: 1, reps: 0, weightKg: 200 },
    ];
    const rows = [
      strength(Exercise.SQUAT, groups, ActivityType.GYM),
      strength(
        Exercise.DEADLIFT,
        [{ setCount: 1, reps: 5, weightKg: 100 }],
        ActivityType.GYM,
      ),
    ];
    const original = structuredClone(rows);
    const result = deriveActivityRecords(rows);
    expect(result.gym[0]).toEqual({
      exercise: Exercise.SQUAT,
      heaviestWeightKg: 20.125,
    });
    expect(rows).toEqual(original);
    expect(deriveActivityRecords([...rows].reverse())).toEqual(result);
    expect(
      deriveActivityRecords([
        strength(
          Exercise.SQUAT,
          [{ setCount: 1, reps: 5, weightKg: 0 }],
          ActivityType.GYM,
        ),
      ]).gym[0].heaviestWeightKg,
    ).toBe(0);
  });
});
