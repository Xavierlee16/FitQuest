import { POSTGRES_INT_MAX } from '../common/numeric-limits';
import {
  positiveInteger,
  validDistanceKm,
} from './activity-metric-eligibility';
import { isNumber } from 'class-validator';
import { BadRequestException } from '@nestjs/common';
import { ActivityType, Exercise, exercisesByCategory } from './activity.types';
import type { ActivitySetGroup, WorkoutExercise } from './activity.types';

interface Metrics {
  activityType?: ActivityType | null;
  exercise?: Exercise | null;
  durationSeconds?: number | null;
  distanceKm?: number | null;
  steps?: number | null;
  setGroups?: ActivitySetGroup[] | null;
  exercises?: WorkoutExercise[] | null;
}

export function validateDurationSeconds(value: unknown): void {
  if (!positiveInteger(value)) {
    throw new BadRequestException('durationSeconds must be a positive integer');
  }
}

// Enforce the same rule for repository writes; reads preserve existing data.
export const durationSecondsTransformer = {
  to(value: number | null | undefined): number | null | undefined {
    if (value != null) validateDurationSeconds(value);
    return value;
  },
  from(value: number | null): number | null {
    return value;
  },
};

export function validateActivityMetrics(activity: Metrics): void {
  const fail = (message: string): never => {
    throw new BadRequestException(message);
  };
  if (activity.exercises != null) {
    if (
      ![ActivityType.GYM, ActivityType.BODYWEIGHT].includes(
        activity.activityType!,
      )
    )
      fail('Only Gym and Bodyweight accept workout exercises');
    if (
      activity.exercise != null ||
      activity.setGroups != null ||
      activity.steps != null ||
      activity.durationSeconds != null ||
      activity.distanceKm != null
    )
      fail('Workout metrics belong inside exercises, not on the session');
    if (!Array.isArray(activity.exercises) || activity.exercises.length === 0)
      fail('At least one valid exercise is required');
    const seen = new Set<Exercise>();
    for (const entry of activity.exercises) {
      if (!entry || seen.has(entry.exercise))
        fail(
          'Each exercise may appear only once; add set groups for different reps or weights',
        );
      seen.add(entry.exercise);
      validateActivityMetrics({
        activityType: activity.activityType,
        exercise: entry.exercise,
        setGroups: entry.setGroups,
      });
    }
    return;
  }
  const positive = (value: unknown): value is number =>
    typeof value === 'number' && Number.isFinite(value) && value > 0;
  const {
    activityType,
    exercise,
    durationSeconds,
    distanceKm,
    steps,
    setGroups,
  } = activity;
  if (
    !activityType ||
    !exercise ||
    !exercisesByCategory[activityType]?.includes(exercise)
  ) {
    fail('Exercise must belong to the selected category');
  }
  if (exercise === Exercise.WALKING) {
    if (!positiveInteger(steps) || steps > POSTGRES_INT_MAX)
      fail(
        `Walking requires a positive integer steps count no greater than ${POSTGRES_INT_MAX}`,
      );
    if (durationSeconds != null || distanceKm != null || setGroups != null)
      fail('Walking accepts only steps');
  } else if (activityType === ActivityType.CARDIO) {
    validateDurationSeconds(durationSeconds);
    if (!positive(distanceKm)) fail('Cardio requires positive distanceKm');
    if (!isNumber(distanceKm, { maxDecimalPlaces: 2 }))
      fail('distanceKm must have at most two decimal places');
    if (!validDistanceKm(distanceKm))
      fail('distanceKm must fit safely in integer hundredths');
    if (steps != null || setGroups != null)
      fail('This cardio exercise accepts only durationSeconds and distanceKm');
  } else {
    if (steps != null || durationSeconds != null || distanceKm != null)
      fail('Strength exercises accept only setGroups');
    if (!Array.isArray(setGroups) || setGroups.length === 0)
      fail('At least one set group is required');
    let sessionReps = 0;
    for (const set of setGroups!) {
      if (!set || !positiveInteger(set.setCount))
        fail('Each set group requires a positive integer setCount');
      if (!set || !positiveInteger(set.reps))
        fail('Each set group requires positive integer reps');
      const groupReps = set.setCount * set.reps;
      if (
        !Number.isSafeInteger(groupReps) ||
        !Number.isSafeInteger(sessionReps + groupReps)
      )
        fail('Set-group and session rep totals must be safe integers');
      sessionReps += groupReps;
      if (
        activityType === ActivityType.GYM &&
        (typeof set.weightKg !== 'number' ||
          !Number.isFinite(set.weightKg) ||
          set.weightKg < 0)
      )
        fail(
          'Each gym set group requires weightKg greater than or equal to zero',
        );
      if (
        activityType === ActivityType.BODYWEIGHT &&
        set.weightKg !== undefined
      )
        fail('Bodyweight set groups accept only setCount and reps');
    }
  }
}

// Pace is derived in minutes per kilometre; durationSeconds is never converted in storage.
export function withPace<T extends Metrics>(
  activity: T,
): T & { pace: number | null } {
  const pace =
    activity.activityType === ActivityType.CARDIO &&
    [Exercise.RUNNING, Exercise.CYCLING, Exercise.SWIMMING].includes(
      activity.exercise!,
    ) &&
    typeof activity.durationSeconds === 'number' &&
    activity.durationSeconds > 0 &&
    typeof activity.distanceKm === 'number' &&
    activity.distanceKm > 0
      ? activity.durationSeconds / 60 / activity.distanceKm
      : null;
  return { ...activity, pace };
}
