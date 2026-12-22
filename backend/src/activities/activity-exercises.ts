import { ActivityType, Exercise, WorkoutExercise } from './activity.types';
import type { ActivitySetGroup } from './activity.types';

interface ExerciseActivity {
  activityType: ActivityType | null;
  exercise: Exercise | null;
  setGroups?: ActivitySetGroup[] | null;
  exercises?: WorkoutExercise[] | null;
}

// Exercise views retain their parent date/ownership. Never use these views to
// count activities, award XP, or count category sessions.
export function activityExercises<T extends ExerciseActivity>(
  activity: T,
): T[] {
  if (
    (activity.activityType === ActivityType.GYM ||
      activity.activityType === ActivityType.BODYWEIGHT) &&
    Array.isArray(activity.exercises)
  ) {
    return activity.exercises.map((entry) => ({
      ...activity,
      exercise: entry.exercise,
      setGroups: entry.setGroups,
      exercises: null,
    }));
  }
  // Pre-session rows are one exercise in one session, never grouped by date.
  return [activity];
}
