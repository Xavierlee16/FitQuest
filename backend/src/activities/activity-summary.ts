import { activityExercises } from './activity-exercises';
import {
  positiveInteger,
  validDistanceKm,
} from './activity-metric-eligibility';
import { activityWeek, activitiesInWeek } from './activity-week';
import type { Activity } from './activity.entity';
import { ActivityType, Exercise, exercisesByCategory } from './activity.types';

type SummaryActivity = Pick<
  Activity,
  | 'activityType'
  | 'exercise'
  | 'date'
  | 'distanceKm'
  | 'durationSeconds'
  | 'steps'
  | 'exercises'
>;

export interface CategorySummary {
  category: ActivityType;
  activityCount: number;
  exercises: { exercise: Exercise; activityCount: number }[];
  totals?: { distanceKm: number; durationSeconds: number; steps: number };
}

export function summarizeActivities(
  activities: SummaryActivity[],
  now = new Date(),
) {
  const week = activityWeek(now);
  const categories: CategorySummary[] = Object.values(ActivityType).map(
    (category) => ({
      category,
      activityCount: 0,
      exercises: exercisesByCategory[category].map((exercise) => ({
        exercise,
        activityCount: 0,
      })),
      ...(category === ActivityType.CARDIO
        ? { totals: { distanceKm: 0, durationSeconds: 0, steps: 0 } }
        : {}),
    }),
  );
  let totalActivities = 0;
  let distanceHundredths = 0;
  for (const activity of activitiesInWeek(activities, week)) {
    totalActivities++;
    const category = categories.find(
      (item) => item.category === activity.activityType,
    );
    if (!category) continue; // Unclassified legacy records still count in the weekly total.
    category.activityCount++;
    if (activity.activityType !== ActivityType.CARDIO) {
      for (const performed of activityExercises(activity)) {
        const item = category.exercises.find(
          (entry) => entry.exercise === performed.exercise,
        );
        if (item) item.activityCount++;
      }
      continue;
    }
    const exercise = category.exercises.find(
      (item) => item.exercise === activity.exercise,
    );
    if (!exercise) continue;
    exercise.activityCount++;
    if (!category.totals) continue;
    if (activity.exercise === Exercise.WALKING) {
      if (
        positiveInteger(activity.steps) &&
        Number.isSafeInteger(category.totals.steps + activity.steps)
      )
        category.totals.steps += activity.steps;
    } else {
      if (
        validDistanceKm(activity.distanceKm) &&
        Number.isSafeInteger(
          distanceHundredths + Math.round(activity.distanceKm * 100),
        )
      ) {
        distanceHundredths += Math.round(activity.distanceKm * 100);
      }
      if (
        positiveInteger(activity.durationSeconds) &&
        Number.isSafeInteger(
          category.totals.durationSeconds + activity.durationSeconds,
        )
      ) {
        category.totals.durationSeconds += activity.durationSeconds;
      }
    }
  }
  categories.find(
    (category) => category.category === ActivityType.CARDIO,
  )!.totals!.distanceKm = distanceHundredths / 100;
  return {
    week: week.description,
    totalActivities,
    categories,
  };
}
