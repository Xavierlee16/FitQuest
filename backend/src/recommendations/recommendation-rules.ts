import { Exercise } from '../activities/activity.types';
import type { summarizeActivities } from '../activities/activity-summary';
import type { goalsWithProgress } from '../goals/goal-progress';
import {
  focusesFor,
  goalNeedsReview,
  gymMetricFor,
  GoalCategory,
  GoalFocus,
  GoalMetric,
} from '../goals/goal.types';
import {
  focusedRecommendation,
  BODYWEIGHT_RECOMMENDATIONS,
  GYM_RECOMMENDATIONS,
  RECOMMENDATION_BANK,
} from './recommendation-bank';
import type { Recommendation } from './recommendation-bank';

type Summary = ReturnType<typeof summarizeActivities>;
type GoalProgress = ReturnType<typeof goalsWithProgress>[number];
export const HIGH_DURATION_RATIO = 0.8;

export function selectRecommendation(
  summary: Summary,
  goals: readonly GoalProgress[],
) {
  const candidates: (Recommendation & {
    focus: GoalFocus;
    weightKg?: number;
    goalId: number;
    exercise: Exercise | null;
  })[] = [];
  for (const goal of goals) {
    if (
      goal.status !== 'ACTIVE' ||
      !goal.isActive ||
      goalNeedsReview(goal) ||
      !focusesFor(goal.category, goal.exercise).includes(goal.focus) ||
      !Number.isFinite(goal.target) ||
      goal.target <= 0 ||
      !Number.isFinite(goal.currentValue) ||
      goal.currentValue < 0
    )
      continue;
    let recommendation: Recommendation | undefined;
    const completed = goal.currentValue >= goal.target;
    if (
      goal.category === GoalCategory.GENERAL &&
      goal.metric === GoalMetric.ACTIVITY_COUNT &&
      goal.exercise === null
    ) {
      recommendation =
        goal.currentValue >= goal.target
          ? RECOMMENDATION_BANK.weekly_activity_completed
          : RECOMMENDATION_BANK.weekly_activity_behind;
    } else if (
      (goal.category === GoalCategory.CARDIO ||
        goal.category === GoalCategory.BODYWEIGHT) &&
      goal.focus === GoalFocus.SESSION_FREQUENCY
    ) {
      recommendation = {
        ...RECOMMENDATION_BANK[
          completed ? 'exercise_sessions_completed' : 'exercise_sessions_behind'
        ],
        category: goal.category,
      };
    } else if (goal.category === GoalCategory.CARDIO) {
      if (
        goal.exercise === Exercise.WALKING &&
        goal.metric === GoalMetric.STEPS &&
        !completed
      )
        recommendation = RECOMMENDATION_BANK.walking_steps_behind;
      else if (
        goal.exercise &&
        [Exercise.RUNNING, Exercise.CYCLING, Exercise.SWIMMING].includes(
          goal.exercise,
        )
      ) {
        if (goal.metric === GoalMetric.DISTANCE && !completed)
          recommendation = RECOMMENDATION_BANK.cardio_distance_behind;
        if (
          goal.metric === GoalMetric.DURATION &&
          goal.currentValue / goal.target >= HIGH_DURATION_RATIO
        )
          recommendation = RECOMMENDATION_BANK.cardio_duration_high;
      }
    } else if (
      goal.category === GoalCategory.BODYWEIGHT &&
      goal.metric === GoalMetric.REPS &&
      goal.exercise
    ) {
      recommendation =
        BODYWEIGHT_RECOMMENDATIONS[goal.exercise]?.[
          completed ? 'completed' : 'behind'
        ];
    } else if (
      goal.category === GoalCategory.GYM &&
      goal.metric === gymMetricFor(goal.focus) &&
      (goal.focus !== GoalFocus.REPS_AT_WEIGHT ||
        (typeof goal.weightKg === 'number' &&
          Number.isFinite(goal.weightKg) &&
          goal.weightKg >= 0)) &&
      goal.exercise
    ) {
      recommendation =
        GYM_RECOMMENDATIONS[goal.exercise]?.[
          completed ? 'completed' : 'behind'
        ];
    }
    if (recommendation)
      candidates.push({
        ...focusedRecommendation(recommendation, goal.exercise, goal.focus),
        ...(goal.category === GoalCategory.GYM &&
        goal.focus === GoalFocus.REPS_AT_WEIGHT
          ? { weightKg: goal.weightKg! }
          : {}),
        goalId: goal.id,
        exercise: goal.exercise,
      });
  }
  candidates.sort(
    (left, right) =>
      right.priority - left.priority ||
      left.goalId - right.goalId ||
      (left.key < right.key ? -1 : left.key > right.key ? 1 : 0),
  );
  return { week: summary.week, recommendation: candidates[0] ?? null };
}
