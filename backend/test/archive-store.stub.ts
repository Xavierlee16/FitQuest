import {
  ArchiveState,
  WeeklySnapshot,
} from '../src/leaderboards/weekly-snapshot.entity';
import { scoringWeek } from '../src/leaderboards/scoring-week';

export function attachArchiveStore<
  T extends { getRepository: (entity: never) => unknown },
>(manager: T) {
  const state: ArchiveState = {
    id: 1,
    nextWeek: scoringWeek().description.startDate,
  };
  const snapshots = new Map<string, WeeklySnapshot>();
  const original = manager.getRepository;
  manager.getRepository = (entity: unknown) => {
    if (entity === ArchiveState)
      return {
        findOneBy: () => Promise.resolve({ ...state }),
        save: (next: ArchiveState) => {
          Object.assign(state, next);
          return Promise.resolve(next);
        },
      };
    if (entity === WeeklySnapshot)
      return {
        findOneBy: ({ weekStart }: { weekStart: string }) =>
          Promise.resolve(snapshots.get(weekStart) ?? null),
        find: () =>
          Promise.resolve(
            [...snapshots.values()].sort((a, b) =>
              b.weekStart.localeCompare(a.weekStart),
            ),
          ),
        insert: (row: WeeklySnapshot) => {
          if (snapshots.has(row.weekStart))
            throw new Error('Duplicate frozen week');
          snapshots.set(row.weekStart, structuredClone(row));
          return Promise.resolve({});
        },
      };
    return original(entity as never);
  };
  return { state, snapshots };
}
