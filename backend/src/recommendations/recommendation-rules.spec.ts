import {
  GoalCategory,
  GoalFocus,
  GoalMetric,
  focusesFor,
  gymMetricFor,
  nonGymMetricFor,
} from '../goals/goal.types';
import { Exercise, exercisesByCategory } from '../activities/activity.types';
import { summarizeActivities } from '../activities/activity-summary';
import type { goalsWithProgress } from '../goals/goal-progress';
import { selectRecommendation } from './recommendation-rules';
type Progress = ReturnType<typeof goalsWithProgress>[number];
const summary = summarizeActivities([], new Date(2026, 8, 16, 12));
const base: Progress = {
  id: 1,
  startDate: '2026-09-01',
  endDate: '2026-09-30',
  category: GoalCategory.GENERAL,
  exercise: null,
  focus: GoalFocus.CONSISTENCY,
  metric: GoalMetric.ACTIVITY_COUNT,
  target: 10,
  weightKg: null,
  isActive: true,
  needsReview: false,
  currentValue: 0,
  percentage: 0,
  status: 'ACTIVE',
  daysRemaining: 14,
  timeZone: 'UTC',
};
const selected = (goal: Progress) =>
  selectRecommendation(summary, [goal]).recommendation;
it('uses goal-window progress rather than dashboard weekly count', () => {
  expect(
    selectRecommendation({ ...summary, totalActivities: 100 }, [base])
      .recommendation?.key,
  ).toBe('general_weekly_consistency_behind');
});
it.each(['COMPLETED', 'EXPIRED', 'INACTIVE'] as const)(
  'never recommends a %s goal awaiting removal',
  (status) => {
    expect(selected({ ...base, status })).toBeNull();
  },
);
it('rejects inactive and invalid goals', () => {
  for (const patch of [
    { isActive: false },
    { target: 0 },
    { currentValue: NaN },
    { currentValue: -1 },
    { focus: GoalFocus.ENDURANCE },
  ])
    expect(selected({ ...base, ...patch })).toBeNull();
});
it('uses deterministic deadline advice for every supported active definition', () => {
  for (const [category, exercises] of Object.entries(exercisesByCategory))
    for (const exercise of exercises)
      for (const focus of focusesFor(category as GoalCategory, exercise)) {
        const goal: Progress = {
          ...base,
          category: category as GoalCategory,
          exercise,
          focus,
          metric:
            category === 'GYM' ? gymMetricFor(focus)! : nonGymMetricFor(focus)!,
          weightKg: focus === GoalFocus.REPS_AT_WEIGHT ? 40.125 : null,
          currentValue: focus === GoalFocus.DURATION ? 8 : 0,
        };
        const result = selected(goal);
        expect(result?.key).toContain(`${exercise}_${focus}`.toLowerCase());
        expect(result?.message).not.toMatch(/weekly|this week|next week/i);
        expect(selected(goal)).toEqual(result);
        expect(
          selected({ ...goal, status: 'COMPLETED', currentValue: 10 }),
        ).toBeNull();
        if (focus === GoalFocus.REPS_AT_WEIGHT)
          expect(result?.weightKg).toBe(40.125);
      }
});
it('keeps the duration 80% rule and priority/ID tie-breaking', () => {
  const duration: Progress = {
    ...base,
    id: 9,
    category: GoalCategory.CARDIO,
    exercise: Exercise.RUNNING,
    focus: GoalFocus.DURATION,
    metric: GoalMetric.DURATION,
    currentValue: 8,
  };
  expect(selected({ ...duration, currentValue: 7.999 })).toBeNull();
  const goals = [base, duration, { ...duration, id: 2 }];
  expect(selectRecommendation(summary, goals).recommendation?.goalId).toBe(2);
  expect(selectRecommendation(summary, [...goals].reverse())).toEqual(
    selectRecommendation(summary, goals),
  );
});
