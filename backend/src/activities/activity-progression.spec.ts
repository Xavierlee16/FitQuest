import type { ScoringActivity } from './activity-scoring';
const rows = (count: number) =>
  Array.from(
    { length: count },
    () =>
      ({
        activityType: 'CARDIO',
        exercise: 'RUNNING',
        distanceKm: 1,
        durationSeconds: 60,
      }) as ScoringActivity,
  );
import { deriveActivityProgression, levelFromXp } from './activity-progression';

it.each([
  [0, 1, 0, 100],
  [99, 1, 99, 1],
  [100, 2, 0, 100],
  [199, 2, 99, 1],
  [200, 3, 0, 100],
])(
  'derives level boundaries at %i XP',
  (totalXp, currentLevel, xpIntoLevel, xpNeededForNextLevel) => {
    expect(levelFromXp(totalXp)).toEqual({
      totalXp,
      currentLevel,
      xpIntoLevel,
      xpNeededForNextLevel,
    });
  },
);

it.each([0, 1, 4, 5, 9, 10, 1000])(
  'scores qualifying 10-point workouts for %i activities',
  (count) => {
    expect(deriveActivityProgression(rows(count))).toEqual({
      ...levelFromXp(count * 10),
      challengeXp: 0,
      activityXp: count * 10,
    });
  },
);

it('derives only Activity and currently completed Challenge XP', () => {
  expect(deriveActivityProgression(rows(3), 2)).toEqual({
    ...levelFromXp(130),
    activityXp: 30,
    challengeXp: 100,
  });
  expect(deriveActivityProgression(rows(3), 0)).toEqual({
    ...levelFromXp(30),
    activityXp: 30,
    challengeXp: 0,
  });
});
