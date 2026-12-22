import { Repository } from 'typeorm';
import { Activity } from '../src/activities/activity.entity';
import { ActivityType, Exercise } from '../src/activities/activity.types';
import { ActivitiesService } from '../src/activities/activities.service';
import { ChallengeDefinition } from '../src/challenges/challenge.entity';
import { ChallengesService } from '../src/challenges/challenges.service';
import { attachChallengeStore } from './challenge-store.stub';

export const catalogue: ChallengeDefinition[] = [
  {
    key: 'run-10km',
    category: 'CARDIO',
    exercise: 'RUNNING',
    metric: 'distanceKm',
    target: 10,
    title: 'Run 10 km',
    description: 'Run this week.',
  },
  {
    key: 'walk-30000',
    category: 'CARDIO',
    exercise: 'WALKING',
    metric: 'steps',
    target: 30000,
    title: 'Walk 30,000 steps',
    description: 'Walk this week.',
  },
  {
    key: 'activities-3',
    category: 'GENERAL',
    exercise: null,
    metric: 'activityCount',
    target: 3,
    title: 'Complete 3 activities',
    description: 'Log three activities.',
  },
  {
    key: 'bodyweight-2',
    category: 'BODYWEIGHT',
    exercise: null,
    metric: 'activityCount',
    target: 2,
    title: 'Complete 2 BODYWEIGHT sessions',
    description: 'Train twice.',
  },
  {
    key: 'gym-2',
    category: 'GYM',
    exercise: null,
    metric: 'activityCount',
    target: 2,
    title: 'Complete 2 GYM sessions',
    description: 'Train twice.',
  },
];
export const running = {
  activityType: ActivityType.CARDIO,
  exercise: Exercise.RUNNING,
  date: '2026-09-22',
  durationSeconds: 1800,
  distanceKm: 5,
};
export function challengeHarness(initial: Partial<Activity>[] = []) {
  const state = {
    rows: initial.map(
      (row, index) =>
        ({
          userId: 1,
          id: index + 1,
          setGroups: null,
          steps: null,
          ...row,
        }) as Activity,
    ),
  };
  let nextId = 100;
  const repository = {
    find: (options?: { where?: { userId?: number } }) =>
      Promise.resolve(
        state.rows.filter(
          (row) =>
            options?.where?.userId === undefined ||
            row.userId === options.where.userId,
        ),
      ),
    findOneBy: ({ id, userId }: { id: number; userId?: number }) =>
      Promise.resolve(
        state.rows.find(
          (row) =>
            row.id === id && (userId === undefined || row.userId === userId),
        ) ?? null,
      ),
    create: (value: Activity) => value,
    save: (value: Activity) => {
      const saved = { ...value, id: nextId++ };
      state.rows.push(saved);
      return Promise.resolve(saved);
    },
    update: (
      { id, userId }: { id: number; userId: number },
      changes: Partial<Activity>,
    ) => {
      const row = state.rows.find(
        (item) => item.id === id && item.userId === userId,
      );
      if (row) Object.assign(row, changes);
      return Promise.resolve({ affected: row ? 1 : 0 });
    },
    delete: ({ id, userId }: { id: number; userId: number }) => {
      const before = state.rows.length;
      state.rows = state.rows.filter(
        (row) => row.id !== id || row.userId !== userId,
      );
      return Promise.resolve({ affected: before - state.rows.length });
    },
  };
  const store = attachChallengeStore(repository, catalogue);
  return {
    state,
    repository,
    store,
    activities: new ActivitiesService(
      repository as unknown as Repository<Activity>,
    ),
    challenges: new ChallengesService(
      repository as unknown as Repository<Activity>,
    ),
  };
}
