import { activityExercises } from './activity-exercises';
import type { Activity } from './activity.entity';
import { ActivityType, Exercise, exercisesByCategory } from './activity.types';
import {
  positiveInteger,
  validDistanceKm,
  validGymGroup,
  bodyweightSession,
} from './activity-metric-eligibility';

export type RecordActivity = Pick<
  Activity,
  | 'activityType'
  | 'exercise'
  | 'distanceKm'
  | 'durationSeconds'
  | 'setGroups'
  | 'exercises'
>;

export interface ActivityRecords {
  cardio: {
    exercise: Exercise;
    milestones: {
      distanceKm: number;
      completionCount: number;
      fastestDurationSeconds: number | null;
    }[];
  }[];
  bodyweight: {
    exercise: Exercise;
    highestRepsInSet: number | null;
    highestTotalRepsInSession: number | null;
  }[];
  gym: {
    exercise: Exercise;
    heaviestWeightKg: number | null;
  }[];
}

const cardioMilestones = [
  { exercise: Exercise.RUNNING, distances: [5, 10, 21.1, 42.2] },
  { exercise: Exercise.CYCLING, distances: [10, 25, 50, 100] },
  { exercise: Exercise.SWIMMING, distances: [0.5, 1, 2, 5] },
];

function maximum(previous: number | null, value: number): number {
  return previous === null ? value : Math.max(previous, value);
}

// All-time records use only explicit, unit-labelled metrics, never legacy estimates.
export function deriveActivityRecords(
  activities: readonly RecordActivity[],
): ActivityRecords {
  const exerciseRows = activities.flatMap(activityExercises);
  const forExercise = (category: ActivityType, exercise: Exercise) =>
    exerciseRows.filter(
      (activity) =>
        activity.activityType === category && activity.exercise === exercise,
    );

  const cardio = cardioMilestones.map(({ exercise, distances }) => {
    const rows = forExercise(ActivityType.CARDIO, exercise);
    return {
      exercise,
      milestones: distances.map((distanceKm) => {
        let completionCount = 0;
        let fastestDurationSeconds: number | null = null;
        for (const activity of rows) {
          // Equality intentionally excludes nearby distances and longer workouts.
          if (
            !validDistanceKm(activity.distanceKm) ||
            activity.distanceKm !== distanceKm
          )
            continue;
          completionCount++;
          if (positiveInteger(activity.durationSeconds)) {
            fastestDurationSeconds =
              fastestDurationSeconds === null
                ? activity.durationSeconds
                : Math.min(fastestDurationSeconds, activity.durationSeconds);
          }
        }
        return { distanceKm, completionCount, fastestDurationSeconds };
      }),
    };
  });

  const bodyweight = exercisesByCategory[ActivityType.BODYWEIGHT].map(
    (exercise) => {
      let highestRepsInSet: number | null = null;
      let highestTotalRepsInSession: number | null = null;
      for (const activity of forExercise(ActivityType.BODYWEIGHT, exercise)) {
        const session = bodyweightSession(activity.setGroups);
        if (session.highestRepsInSet !== null)
          highestRepsInSet = maximum(
            highestRepsInSet,
            session.highestRepsInSet,
          );
        if (session.complete)
          highestTotalRepsInSession = maximum(
            highestTotalRepsInSession,
            session.usableReps,
          );
      }
      return { exercise, highestRepsInSet, highestTotalRepsInSession };
    },
  );

  const gym = exercisesByCategory[ActivityType.GYM].map((exercise) => {
    let heaviestWeightKg: number | null = null;
    for (const activity of forExercise(ActivityType.GYM, exercise)) {
      const groups: readonly unknown[] = Array.isArray(activity.setGroups)
        ? activity.setGroups
        : [];
      for (const group of groups) {
        if (!validGymGroup(group)) continue;
        heaviestWeightKg = maximum(heaviestWeightKg, group.weightKg);
      }
    }
    return { exercise, heaviestWeightKg };
  });

  return { cardio, bodyweight, gym };
}
