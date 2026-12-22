import { EntityManager } from 'typeorm';
import { Activity } from '../src/activities/activity.entity';
import { Goal } from '../src/goals/goal.entity';

// Simple adapter for sequential HTTP/unit tests. Lock contention is tested separately.
export function attachGoalTransaction(goals: object, activities: object) {
  const manager = {
    transaction: (
      _isolation: string,
      callback: (transaction: EntityManager) => Promise<unknown>,
    ): Promise<unknown> => callback(manager as unknown as EntityManager),
    query: jest.fn().mockResolvedValue([]),
    getRepository: (entity: unknown) => {
      if (entity === Goal) return goals;
      if (entity === Activity) return activities;
      throw new Error('Unexpected goal transaction repository');
    },
  };
  Object.assign(goals, { manager });
  return manager;
}
