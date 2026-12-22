import type { QueryRunner } from 'typeorm';
import type { Activity } from '../activities/activity.entity';
import { ActivityType, Exercise } from '../activities/activity.types';
import { summarizeActivities } from '../activities/activity-summary';
import { selectRecommendation } from '../recommendations/recommendation-rules';
import { SimplifyWeeklyGoals1790294400000 } from '../database/migrations/1790294400000-simplify-weekly-goals';
import type { Goal } from './goal.entity';
import { GoalCategory, GoalFocus, GoalMetric } from './goal.types';
import { goalsWithProgress } from './goal-progress';

const now = new Date(2026, 8, 27, 12);
const base: Goal = {
  startDate: '2026-09-21',
  endDate: '2026-09-27',
  id: 1,
  category: GoalCategory.CARDIO,
  exercise: Exercise.RUNNING,
  focus: GoalFocus.SESSION_FREQUENCY,
  metric: GoalMetric.ACTIVITY_COUNT,
  target: 3,
  weightKg: null,
  isActive: true,
};
function activity(
  date: string,
  type = ActivityType.CARDIO,
  exercise = Exercise.RUNNING,
): Activity {
  return {
    id: 1,
    activityType: type,
    exercise,
    date,
    durationSeconds: 600,
    distanceKm: 2,
    steps: null,
    setGroups: [{ setCount: 3, reps: 10 }],
    notes: '',
    legacyActivityType: null,
    legacyDuration: null,
    legacyDistance: null,
  };
}

it.each([
  [GoalCategory.CARDIO, ActivityType.CARDIO, Exercise.RUNNING],
  [GoalCategory.CARDIO, ActivityType.CARDIO, Exercise.CYCLING],
  [GoalCategory.CARDIO, ActivityType.CARDIO, Exercise.SWIMMING],
  [GoalCategory.BODYWEIGHT, ActivityType.BODYWEIGHT, Exercise.PUSH_UP],
] as const)(
  'counts weekly sessions for %s / %s / %s rather than sets or other exercises',
  (category, type, exercise) => {
    const rows = ['2026-09-20', '2026-09-21', '2026-09-27', '2026-09-28'].map(
      (date) => activity(date, type, exercise),
    );
    rows.push(activity('2026-09-23', ActivityType.GYM, Exercise.SQUAT));
    const [progress] = goalsWithProgress(
      [{ ...base, category, exercise }],
      rows,
      now,
    );
    expect(progress.currentValue).toBe(2);
    expect(progress.percentage).toBe(67);
    const summary = summarizeActivities(rows, now);
    const behind = selectRecommendation(summary, [progress]).recommendation;
    expect(behind?.key).toBe(
      `${category}_${exercise}_session_frequency_behind`.toLowerCase(),
    );
    expect(behind?.message).toContain('goal session target');
    const completed = selectRecommendation(summary, [
      { ...progress, target: 2, status: 'COMPLETED' },
    ]).recommendation;
    expect(completed).toBeNull();
  },
);

it.each([
  { focus: GoalFocus.ENDURANCE, metric: GoalMetric.DURATION },
  { focus: GoalFocus.CONSISTENCY, metric: GoalMetric.DISTANCE },
  { focus: GoalFocus.DISTANCE, metric: GoalMetric.DURATION },
  {
    category: GoalCategory.BODYWEIGHT,
    exercise: Exercise.PUSH_UP,
    focus: GoalFocus.CONSISTENCY,
    metric: GoalMetric.REPS,
  },
])(
  'preserves incompatible legacy definition without interpreting progress: %j',
  (patch) => {
    const goal = { ...base, ...patch };
    const rows = [activity('2026-09-23')];
    const [progress] = goalsWithProgress([goal], rows, now);
    expect(progress).toMatchObject({
      ...goal,
      needsReview: true,
      currentValue: 0,
    });
    expect(
      selectRecommendation(summarizeActivities(rows, now), [progress])
        .recommendation,
    ).toBeNull();
  },
);

it('migration only disables incompatible non-gym definitions, retaining targets and uniqueness', async () => {
  const query = jest.fn<Promise<void>, [string]>().mockResolvedValue(undefined);
  const migration = new SimplifyWeeklyGoals1790294400000();
  await migration.up({ query } as unknown as QueryRunner);
  expect(query).toHaveBeenCalledTimes(1);
  const sql = String(query.mock.calls[0][0]);
  expect(sql).toContain(`WHERE "category" IN ('CARDIO', 'BODYWEIGHT')`);
  expect(sql).toContain('NOT COALESCE');
  expect(sql).toContain(
    `"focus" = 'DURATION' AND "metric" = 'durationSeconds'`,
  );
  expect(sql).not.toMatch(/DELETE|DROP|SET "(target|focus|metric|weightKg)"/);
  await expect(migration.down()).rejects.toThrow(
    'Cannot automatically restore',
  );
});
