import type { Activity } from '../activities/activity.entity';
import { ActivityType, Exercise } from '../activities/activity.types';
import { deriveActivityRecords } from '../activities/activity-records';
import { deriveActivityAchievements } from '../activities/activity-achievements';
import { summarizeActivities } from '../activities/activity-summary';
import { bodyweightSession } from '../activities/activity-metric-eligibility';
import type { Goal } from './goal.entity';
import { GoalCategory, GoalFocus, GoalMetric } from './goal.types';
import { goalsWithProgress } from './goal-progress';

const now = new Date(2026, 8, 23, 12);
const row: Activity = {
  id: 1,
  activityType: ActivityType.BODYWEIGHT,
  exercise: Exercise.PUSH_UP,
  date: '2026-09-23',
  durationSeconds: null,
  distanceKm: null,
  steps: null,
  setGroups: null,
  notes: '',
  legacyActivityType: null,
  legacyDuration: null,
  legacyDistance: null,
};
const goal: Goal = {
  startDate: '2026-09-21',
  endDate: '2026-09-27',
  id: 1,
  category: GoalCategory.BODYWEIGHT,
  exercise: Exercise.PUSH_UP,
  focus: GoalFocus.REP_VOLUME,
  metric: GoalMetric.REPS,
  target: 100,
  weightKg: null,
  isActive: true,
};

it.each([null, 0, 20])(
  'excludes incompatible weight %s while counting usable groups only toward volume and best set',
  (weightKg) => {
    const activity = {
      ...row,
      setGroups: [
        { setCount: 2, reps: 10 },
        { setCount: 3, reps: 50, weightKg },
      ],
    } as Activity;
    const records = deriveActivityRecords([activity]).bodyweight[0];
    expect(records).toMatchObject({
      highestRepsInSet: 10,
      highestTotalRepsInSession: null,
    });
    expect(goalsWithProgress([goal], [activity], now)[0].currentValue).toBe(20);
    expect(
      deriveActivityAchievements([activity])
        .achievements.filter(
          (value) => value.category === ActivityType.BODYWEIGHT,
        )
        .some((value) => value.unlocked),
    ).toBe(false);
  },
);
it('uses a complete grouped session consistently without adding separate sessions into a record', () => {
  const activity = {
    ...row,
    setGroups: [
      { setCount: 2, reps: 10 },
      { setCount: 1, reps: 5 },
    ],
  };
  expect(
    deriveActivityRecords([activity, activity]).bodyweight[0]
      .highestTotalRepsInSession,
  ).toBe(25);
  expect(
    goalsWithProgress([goal], [activity, activity], now)[0].currentValue,
  ).toBe(50);
});
it.each([
  null,
  {},
  [null],
  [{ setCount: 1, reps: '10' }],
  [{ setCount: 1, reps: Number.MAX_SAFE_INTEGER + 1 }],
])(
  'ignores malformed legacy groups %j rather than throwing or estimating',
  (groups) => {
    const activity = { ...row, setGroups: groups } as unknown as Activity;
    expect(goalsWithProgress([goal], [activity], now)[0].currentValue).toBe(0);
    expect(
      deriveActivityRecords([activity]).bodyweight[0].highestTotalRepsInSession,
    ).toBeNull();
  },
);
it('excludes unsafe products and additions without rounding session volume', () => {
  const groups = [
    { setCount: 2, reps: Number.MAX_SAFE_INTEGER },
    { setCount: 1, reps: 10 },
  ];
  expect(bodyweightSession(groups)).toMatchObject({
    usableReps: 10,
    complete: false,
  });
  expect(
    bodyweightSession([
      { setCount: 1, reps: Number.MAX_SAFE_INTEGER },
      { setCount: 1, reps: 10 },
    ]),
  ).toMatchObject({ usableReps: Number.MAX_SAFE_INTEGER, complete: false });
});
it('shares safe numeric eligibility for duration and distance without reading unknown legacy units', () => {
  const cardio = {
    ...row,
    activityType: ActivityType.CARDIO,
    exercise: Exercise.RUNNING,
    durationSeconds: Number.MAX_SAFE_INTEGER + 1,
    distanceKm: 5,
    legacyDuration: 600,
  };
  const durationGoal = {
    ...goal,
    category: GoalCategory.CARDIO,
    exercise: Exercise.RUNNING,
    focus: GoalFocus.DURATION,
    metric: GoalMetric.DURATION,
  };
  expect(goalsWithProgress([durationGoal], [cardio], now)[0].currentValue).toBe(
    0,
  );
  expect(
    summarizeActivities([cardio], now).categories[0].totals?.durationSeconds,
  ).toBe(0);
  expect(deriveActivityRecords([cardio]).cardio[0].milestones[0]).toMatchObject(
    { completionCount: 1, fastestDurationSeconds: null },
  );
  const distanceGoal = {
    ...durationGoal,
    focus: GoalFocus.DISTANCE,
    metric: GoalMetric.DISTANCE,
  };
  for (const distanceKm of [null, Infinity, 1.005, Number.MAX_SAFE_INTEGER]) {
    const activity = { ...cardio, distanceKm, legacyDistance: 5 };
    expect(
      goalsWithProgress([distanceGoal], [activity], now)[0].currentValue,
    ).toBe(0);
    expect(
      summarizeActivities([activity], now).categories[0].totals?.distanceKm,
    ).toBe(0);
  }
});
