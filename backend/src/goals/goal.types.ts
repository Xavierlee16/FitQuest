import {
  ActivityType,
  Exercise,
  exercisesByCategory,
} from '../activities/activity.types';

export enum GoalCategory {
  GENERAL = 'GENERAL',
  CARDIO = 'CARDIO',
  BODYWEIGHT = 'BODYWEIGHT',
  GYM = 'GYM',
}
export enum GoalMetric {
  ACTIVITY_COUNT = 'activityCount',
  DISTANCE = 'distanceKm',
  DURATION = 'durationSeconds',
  STEPS = 'steps',
  REPS = 'totalReps',
  REPS_AT_WEIGHT = 'repsAtWeight',
  WEIGHT = 'weightKg',
}

export enum GoalFocus {
  ENDURANCE = 'ENDURANCE', // Retained for reading legacy definitions.
  DURATION = 'DURATION',
  DISTANCE = 'DISTANCE',
  CONSISTENCY = 'CONSISTENCY',
  STEPS = 'STEPS',
  REP_VOLUME = 'REP_VOLUME',
  SESSION_FREQUENCY = 'SESSION_FREQUENCY',
  REPS_AT_WEIGHT = 'REPS_AT_WEIGHT',
  TARGET_WEIGHT = 'TARGET_WEIGHT',
}

export function focusesFor(
  category: GoalCategory,
  exercise: Exercise | null,
): readonly GoalFocus[] {
  if (category === GoalCategory.GENERAL)
    return exercise === null ? [GoalFocus.CONSISTENCY] : [];
  const activityType = Object.values(ActivityType).find(
    (value) => String(value) === String(category),
  );
  if (
    !activityType ||
    !exercise ||
    !exercisesByCategory[activityType].includes(exercise)
  )
    return [];
  if (category === GoalCategory.CARDIO)
    return exercise === Exercise.WALKING
      ? [GoalFocus.STEPS]
      : [GoalFocus.DISTANCE, GoalFocus.DURATION, GoalFocus.SESSION_FREQUENCY];
  if (category === GoalCategory.BODYWEIGHT)
    return [GoalFocus.REP_VOLUME, GoalFocus.SESSION_FREQUENCY];
  return [
    GoalFocus.SESSION_FREQUENCY,
    GoalFocus.REPS_AT_WEIGHT,
    GoalFocus.TARGET_WEIGHT,
  ];
}

// Defaults preserve the meaning of goals created before focus was introduced.
export function defaultGoalFocus(
  category: GoalCategory,
  metric: GoalMetric,
): GoalFocus {
  if (category === GoalCategory.GENERAL) return GoalFocus.CONSISTENCY;
  if (category === GoalCategory.BODYWEIGHT)
    return metric === GoalMetric.ACTIVITY_COUNT
      ? GoalFocus.SESSION_FREQUENCY
      : GoalFocus.REP_VOLUME;
  if (category === GoalCategory.GYM)
    return metric === GoalMetric.REPS_AT_WEIGHT
      ? GoalFocus.REPS_AT_WEIGHT
      : metric === GoalMetric.WEIGHT
        ? GoalFocus.TARGET_WEIGHT
        : GoalFocus.SESSION_FREQUENCY;
  if (metric === GoalMetric.ACTIVITY_COUNT) return GoalFocus.SESSION_FREQUENCY;
  if (metric === GoalMetric.STEPS) return GoalFocus.STEPS;
  return metric === GoalMetric.DURATION
    ? GoalFocus.DURATION
    : GoalFocus.DISTANCE;
}

export function gymMetricFor(focus: GoalFocus): GoalMetric | undefined {
  if (focus === GoalFocus.SESSION_FREQUENCY) return GoalMetric.ACTIVITY_COUNT;
  if (focus === GoalFocus.REPS_AT_WEIGHT) return GoalMetric.REPS_AT_WEIGHT;
  if (focus === GoalFocus.TARGET_WEIGHT) return GoalMetric.WEIGHT;
}

export function gymGoalNeedsReview(goal: {
  category: GoalCategory;
  exercise: Exercise | null;
  focus: GoalFocus;
  metric: GoalMetric;
}): boolean {
  return (
    goal.category === GoalCategory.GYM &&
    (!focusesFor(goal.category, goal.exercise).includes(goal.focus) ||
      gymMetricFor(goal.focus) !== goal.metric)
  );
}

// Each current non-GYM focus has exactly one measurable meaning.
export function nonGymMetricFor(focus: GoalFocus): GoalMetric | undefined {
  if (focus === GoalFocus.DISTANCE) return GoalMetric.DISTANCE;
  if (focus === GoalFocus.DURATION) return GoalMetric.DURATION;
  if (focus === GoalFocus.STEPS) return GoalMetric.STEPS;
  if (focus === GoalFocus.REP_VOLUME) return GoalMetric.REPS;
  if (focus === GoalFocus.SESSION_FREQUENCY) return GoalMetric.ACTIVITY_COUNT;
}

export function goalNeedsReview(
  goal: Parameters<typeof gymGoalNeedsReview>[0],
): boolean {
  if (goal.category === GoalCategory.GYM) return gymGoalNeedsReview(goal);
  if (goal.category === GoalCategory.GENERAL) return false;
  return (
    !focusesFor(goal.category, goal.exercise).includes(goal.focus) ||
    nonGymMetricFor(goal.focus) !== goal.metric
  );
}
