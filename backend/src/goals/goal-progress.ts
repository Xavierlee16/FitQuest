import { CALENDAR_TIME_ZONE } from '../common/singapore-calendar';
import { activityExercises } from '../activities/activity-exercises';
import {
  bodyweightSession,
  positiveInteger,
  validDistanceKm,
  validGymGroup,
} from '../activities/activity-metric-eligibility';
import { Activity } from '../activities/activity.entity';
import { parseActivityDate } from '../activities/activity-week';
import { goalWindow, calendarDaysRemaining } from './goal-window';
import { Goal } from './goal.entity';
import { deriveActivityRecords } from '../activities/activity-records';
import { ActivityType } from '../activities/activity.types';
import {
  GoalCategory,
  GoalFocus,
  GoalMetric,
  goalNeedsReview,
} from './goal.types';

export function goalsWithProgress(
  goals: Goal[],
  activities: Activity[],
  now = new Date(),
) {
  return goals.map((goal) => {
    let currentValue = 0;
    const window = goalWindow(goal);
    const needsReview = goalNeedsReview(goal) || !window;
    const matching = !window
      ? []
      : (goal.category === GoalCategory.GENERAL
          ? activities
          : activities.flatMap(activityExercises)
        ).filter((activity) => {
          if (!activity.date) return false;
          const date = parseActivityDate(activity.date);
          return (
            Number.isFinite(date.getTime()) &&
            date >= window.start &&
            date < window.endExclusive &&
            date <= now &&
            (goal.category === GoalCategory.GENERAL ||
              (String(activity.activityType) === String(goal.category) &&
                activity.exercise === goal.exercise))
          );
        });
    if (needsReview) {
      // Retained legacy definitions are readable, but no longer interpreted as current goals.
      currentValue = 0;
    } else if (
      goal.category === GoalCategory.GYM &&
      goal.focus === GoalFocus.TARGET_WEIGHT
    ) {
      currentValue =
        deriveActivityRecords(matching).gym.find(
          (record) => record.exercise === goal.exercise,
        )?.heaviestWeightKg ?? 0;
    } else if (
      goal.category === GoalCategory.GYM &&
      goal.focus === GoalFocus.REPS_AT_WEIGHT
    ) {
      if (
        typeof goal.weightKg === 'number' &&
        Number.isFinite(goal.weightKg) &&
        goal.weightKg >= 0
      ) {
        for (const activity of matching) {
          if (
            activity.activityType !== ActivityType.GYM ||
            activity.exercise !== goal.exercise
          )
            continue;
          let sessionReps = 0;
          for (const group of Array.isArray(activity.setGroups)
            ? activity.setGroups
            : []) {
            if (validGymGroup(group) && group.weightKg === goal.weightKg)
              sessionReps += group.setCount * group.reps;
          }
          if (Number.isSafeInteger(sessionReps))
            currentValue = Math.max(currentValue, sessionReps);
        }
      }
    } else if (goal.metric === GoalMetric.ACTIVITY_COUNT) {
      currentValue = matching.length;
    } else {
      for (const activity of matching) {
        if (goal.metric === GoalMetric.REPS) {
          const { usableReps } = bodyweightSession(activity.setGroups);
          if (Number.isSafeInteger(currentValue + usableReps))
            currentValue += usableReps;
        } else {
          const value =
            goal.metric === GoalMetric.DISTANCE
              ? activity.distanceKm
              : goal.metric === GoalMetric.DURATION
                ? activity.durationSeconds
                : goal.metric === GoalMetric.STEPS
                  ? activity.steps
                  : null;
          if (goal.metric === GoalMetric.DISTANCE) {
            if (
              validDistanceKm(value) &&
              Number.isSafeInteger(currentValue + Math.round(value * 100))
            )
              currentValue += Math.round(value * 100);
          } else if (
            positiveInteger(value) &&
            Number.isSafeInteger(currentValue + value)
          )
            currentValue += value;
        }
      }
      if (goal.metric === GoalMetric.DISTANCE) currentValue /= 100;
    }
    const status =
      needsReview || !goal.isActive
        ? ('INACTIVE' as const)
        : currentValue >= goal.target
          ? ('COMPLETED' as const)
          : window.endExclusive <= now
            ? ('EXPIRED' as const)
            : ('ACTIVE' as const);
    return {
      ...goal,
      status,
      daysRemaining: window ? calendarDaysRemaining(window.end, now) : null,
      timeZone: CALENDAR_TIME_ZONE,
      needsReview,
      currentValue,
      percentage: Math.round((currentValue / goal.target) * 100),
    };
  });
}
