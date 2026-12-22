import { isNumber } from 'class-validator';
import type { ActivitySetGroup } from './activity.types';

export function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export function validDistanceKm(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    value > 0 &&
    isNumber(value, { maxDecimalPlaces: 2 }) &&
    Number.isSafeInteger(Math.round(value * 100))
  );
}

function validRepsGroup(group: unknown): group is ActivitySetGroup {
  return (
    typeof group === 'object' &&
    group !== null &&
    'setCount' in group &&
    positiveInteger(group.setCount) &&
    'reps' in group &&
    positiveInteger(group.reps)
  );
}

export function validBodyweightGroup(
  group: unknown,
): group is ActivitySetGroup {
  return validRepsGroup(group) && group.weightKg === undefined;
}

export function validGymGroup(
  group: unknown,
): group is ActivitySetGroup & { weightKg: number } {
  return (
    validRepsGroup(group) &&
    typeof group.weightKg === 'number' &&
    Number.isFinite(group.weightKg) &&
    group.weightKg >= 0
  );
}

// Partial legacy sessions contribute their usable groups to volume, never a full-session record.
export function bodyweightSession(groups: unknown) {
  let highestRepsInSet: number | null = null;
  let usableReps = 0;
  let complete = Array.isArray(groups) && groups.length > 0;
  for (const group of Array.isArray(groups) ? (groups as unknown[]) : []) {
    if (!validBodyweightGroup(group)) {
      complete = false;
      continue;
    }
    highestRepsInSet = Math.max(highestRepsInSet ?? 0, group.reps);
    const reps = group.setCount * group.reps;
    if (!positiveInteger(reps) || !Number.isSafeInteger(usableReps + reps)) {
      complete = false;
      continue;
    }
    usableReps += reps;
  }
  return { highestRepsInSet, usableReps, complete };
}
