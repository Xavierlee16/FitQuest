import { deriveActivityAchievements } from './activity-achievements';
import { ActivityType, Exercise, exercisesByCategory } from './activity.types';
import type { RecordActivity } from './activity-records';
const row: RecordActivity = {
  activityType: ActivityType.CARDIO,
  exercise: Exercise.RUNNING,
  distanceKm: 5,
  durationSeconds: 1200,
  setGroups: null,
};
const derive = (rows: RecordActivity[]) =>
  deriveActivityAchievements(rows).achievements;

it('returns all 71 unique milestones locked for empty history, excluding walking', () => {
  const values = derive([]);
  expect(values).toHaveLength(71);
  expect(new Set(values.map((value) => value.key)).size).toBe(71);
  expect(
    values.every((value) => !value.unlocked && value.currentValue === 0),
  ).toBe(true);
  expect(values.some((value) => value.exercise === Exercise.WALKING)).toBe(
    false,
  );
});
it.each([1, 5, 10, 20, 50, 100, 200])(
  'unlocks activity count %i exactly at the threshold',
  (threshold) => {
    for (const count of [threshold - 1, threshold, threshold + 1]) {
      const achievement = derive(Array.from({ length: count }, () => row)).find(
        (value) => value.key === `GENERAL_activities_${threshold}`,
      )!;
      expect(achievement.currentValue).toBe(count);
      expect(achievement.unlocked).toBe(count >= threshold);
    }
  },
);
it.each([
  [Exercise.RUNNING, [5, 10, 21.1, 42.2]],
  [Exercise.CYCLING, [10, 25, 50, 100]],
  [Exercise.SWIMMING, [0.5, 1, 2, 5]],
] as const)(
  'reuses exact-distance completions for %s, not splits or accumulated distance',
  (exercise, distances) => {
    for (const distanceKm of distances) {
      const rows = [{ ...row, exercise, distanceKm }];
      const result = derive(rows).filter(
        (value) => value.exercise === exercise,
      );
      expect(
        result
          .filter((value) => value.unlocked)
          .map((value) => value.threshold),
      ).toEqual([distanceKm]);
      expect(result.find((value) => value.unlocked)).toMatchObject({
        currentValue: 1,
        target: 1,
      });
      expect(
        derive([{ ...row, exercise, distanceKm: distanceKm + 0.01 }])
          .filter((value) => value.exercise === exercise)
          .every((value) => !value.unlocked),
      ).toBe(true);
    }
  },
);
it.each(exercisesByCategory[ActivityType.BODYWEIGHT])(
  'uses best complete session total for %s',
  (exercise) => {
    const session = {
      ...row,
      activityType: ActivityType.BODYWEIGHT,
      exercise,
      setGroups: [
        { setCount: 2, reps: 10 },
        { setCount: 1, reps: 5 },
      ],
    };
    const values = derive([session, session]).filter(
      (value) => value.exercise === exercise,
    );
    expect(values.map((value) => value.unlocked)).toEqual([true, true, false]);
    expect(values.every((value) => value.currentValue === 25)).toBe(true);
    expect(
      derive([{ ...session, setGroups: [{ setCount: 5, reps: 10 }] }])
        .filter((value) => value.exercise === exercise)
        .every((value) => value.unlocked),
    ).toBe(true);
  },
);
it.each(exercisesByCategory[ActivityType.GYM])(
  'uses heaviest recorded weight for %s',
  (exercise) => {
    for (const weightKg of [19.99, 20, 40, 60, 80, 100, 110]) {
      const values = derive([
        {
          ...row,
          activityType: ActivityType.GYM,
          exercise,
          setGroups: [{ setCount: 3, reps: 10, weightKg }],
        },
      ]).filter((value) => value.exercise === exercise);
      expect(
        values.every((value) => value.unlocked === value.threshold <= weightKg),
      ).toBe(true);
      expect(values.every((value) => value.currentValue === weightKg)).toBe(
        true,
      );
    }
  },
);
it('does not invent legacy metrics and relocks milestones after activity removal', () => {
  expect(derive([row]).filter((value) => value.unlocked)).toHaveLength(2);
  expect(derive([]).some((value) => value.unlocked)).toBe(false);
  const legacy = {
    ...row,
    exercise: null,
    distanceKm: null,
    durationSeconds: null,
  };
  expect(
    derive([legacy])
      .filter((value) => value.unlocked)
      .map((value) => value.category),
  ).toEqual(['GENERAL']);
});
