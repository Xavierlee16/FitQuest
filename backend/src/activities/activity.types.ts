export enum ActivityType {
  CARDIO = 'CARDIO',
  BODYWEIGHT = 'BODYWEIGHT',
  GYM = 'GYM',
}

export enum Exercise {
  WALKING = 'WALKING',
  RUNNING = 'RUNNING',
  CYCLING = 'CYCLING',
  SWIMMING = 'SWIMMING',
  PUSH_UP = 'PUSH_UP',
  SIT_UP = 'SIT_UP',
  PULL_UP = 'PULL_UP',
  MUSCLE_UP = 'MUSCLE_UP',
  SQUAT = 'SQUAT',
  BENCH_PRESS = 'BENCH_PRESS',
  DEADLIFT = 'DEADLIFT',
  SHOULDER_PRESS = 'SHOULDER_PRESS',
  LAT_PULLDOWN = 'LAT_PULLDOWN',
  LEG_PRESS = 'LEG_PRESS',
  BICEP_CURL = 'BICEP_CURL',
  TRICEP_EXTENSION = 'TRICEP_EXTENSION',
}

export const exercisesByCategory: Record<ActivityType, readonly Exercise[]> = {
  [ActivityType.CARDIO]: [
    Exercise.WALKING,
    Exercise.RUNNING,
    Exercise.CYCLING,
    Exercise.SWIMMING,
  ],
  [ActivityType.BODYWEIGHT]: [
    Exercise.PUSH_UP,
    Exercise.SIT_UP,
    Exercise.PULL_UP,
    Exercise.MUSCLE_UP,
  ],
  [ActivityType.GYM]: [
    Exercise.SQUAT,
    Exercise.BENCH_PRESS,
    Exercise.DEADLIFT,
    Exercise.SHOULDER_PRESS,
    Exercise.LAT_PULLDOWN,
    Exercise.LEG_PRESS,
    Exercise.BICEP_CURL,
    Exercise.TRICEP_EXTENSION,
  ],
};

export interface ActivitySetGroup {
  setCount: number;
  reps: number;
  weightKg?: number;
}

export interface WorkoutExercise {
  exercise: Exercise;
  setGroups: ActivitySetGroup[];
}
