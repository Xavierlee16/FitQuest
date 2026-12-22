import { deriveActivityRecords } from './activity-records';
import type { RecordActivity } from './activity-records';
import type { ActivityType, Exercise } from './activity.types';

export interface Achievement {
  key: string;
  category: 'GENERAL' | ActivityType;
  exercise: Exercise | null;
  threshold: number;
  unit: 'activities' | 'km' | 'reps' | 'kg';
  currentValue: number;
  target: number;
  unlocked: boolean;
}

export function deriveActivityAchievements(
  activities: readonly RecordActivity[],
) {
  const records = deriveActivityRecords(activities);
  const achievements: Achievement[] = [];
  const add = (
    category: Achievement['category'],
    exercise: Exercise | null,
    thresholds: number[],
    unit: Achievement['unit'],
    currentValue: number,
  ) => {
    for (const threshold of thresholds)
      achievements.push({
        key: `${category}_${exercise ?? 'activities'}_${threshold}`,
        category,
        exercise,
        threshold,
        unit,
        currentValue,
        target: threshold,
        unlocked: currentValue >= threshold,
      });
  };
  add(
    'GENERAL',
    null,
    [1, 5, 10, 20, 50, 100, 200],
    'activities',
    activities.length,
  );
  for (const record of records.cardio) {
    for (const milestone of record.milestones)
      achievements.push({
        key: `CARDIO_${record.exercise}_${milestone.distanceKm}`,
        category: 'CARDIO' as ActivityType,
        exercise: record.exercise,
        threshold: milestone.distanceKm,
        unit: 'km',
        // Cardio progress is exact-distance completions, not estimated distance progress.
        currentValue: milestone.completionCount,
        target: 1,
        unlocked: milestone.completionCount >= 1,
      });
  }
  for (const record of records.bodyweight)
    add(
      'BODYWEIGHT' as ActivityType,
      record.exercise,
      [10, 25, 50],
      'reps',
      record.highestTotalRepsInSession ?? 0,
    );
  for (const record of records.gym)
    add(
      'GYM' as ActivityType,
      record.exercise,
      [20, 40, 60, 80, 100],
      'kg',
      record.heaviestWeightKg ?? 0,
    );
  return { achievements };
}
