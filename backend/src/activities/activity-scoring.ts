import type { Activity } from './activity.entity';
import { activityExercises } from './activity-exercises';
import { ActivityType, Exercise, exercisesByCategory } from './activity.types';
import {
  positiveInteger,
  validDistanceKm,
  validBodyweightGroup,
  validGymGroup,
} from './activity-metric-eligibility';
import { scoringDate } from '../leaderboards/scoring-week';

export type ScoringActivity = Pick<
  Activity,
  | 'activityType'
  | 'exercise'
  | 'exercises'
  | 'setGroups'
  | 'durationSeconds'
  | 'distanceKm'
  | 'steps'
  | 'date'
  | 'loggedAt'
  | 'legacyScoringDate'
>;
function tier(value: number, thresholds: readonly number[]): number {
  return value >= thresholds[2]
    ? 20
    : value >= thresholds[1]
      ? 15
      : value >= thresholds[0]
        ? 10
        : 0;
}
const distances: Partial<Record<Exercise, readonly number[]>> = {
  [Exercise.RUNNING]: [1, 3, 5],
  [Exercise.CYCLING]: [3, 10, 20],
  [Exercise.SWIMMING]: [0.25, 0.5, 1],
};

// Scoring eligibility is deliberately separate from activity validity and PR rules.
export function activityPoints(activities: readonly ScoringActivity[]): number {
  let total = 0;
  const walkingDays = new Map<string, number>();
  for (const activity of activities) {
    if (activity.activityType === ActivityType.CARDIO) {
      if (activity.exercise === Exercise.WALKING) {
        if (!positiveInteger(activity.steps)) continue;
        const day = scoringDate(activity);
        if (!day) continue;
        // Saturate at the top tier, avoiding overflow from legacy values.
        walkingDays.set(
          day,
          Math.min(
            20000,
            (walkingDays.get(day) ?? 0) + Math.min(activity.steps, 20000),
          ),
        );
      } else {
        const thresholds = distances[activity.exercise!];
        if (!thresholds) continue;
        total += Math.max(
          tier(
            validDistanceKm(activity.distanceKm) ? activity.distanceKm : 0,
            thresholds,
          ),
          tier(
            positiveInteger(activity.durationSeconds)
              ? activity.durationSeconds
              : 0,
            [600, 1800, 3600],
          ),
        );
      }
    } else if (
      activity.activityType === ActivityType.GYM ||
      activity.activityType === ActivityType.BODYWEIGHT
    ) {
      let qualifyingSets = 0;
      for (const entry of activityExercises(activity)) {
        if (
          !exercisesByCategory[activity.activityType].includes(entry.exercise!)
        )
          continue;
        for (const group of Array.isArray(entry.setGroups)
          ? entry.setGroups
          : []) {
          const valid =
            activity.activityType === ActivityType.GYM
              ? validGymGroup(group)
              : validBodyweightGroup(group);
          if (valid && group.reps >= 5)
            qualifyingSets = Math.min(
              4,
              qualifyingSets + Math.min(group.setCount, 4),
            );
        }
      }
      total += tier(qualifyingSets, [1, 2, 4]);
    }
  }
  for (const steps of walkingDays.values())
    total += tier(steps, [5000, 10000, 20000]);
  return total;
}
