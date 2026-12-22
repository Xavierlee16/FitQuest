import { EntityManager } from 'typeorm';
import { ownedBy } from '../auth/current-user';

// Activity writes and goal finalization must use the same transaction-scoped lock.
export async function lockUserActivities(
  manager: EntityManager,
  userId: number,
) {
  ownedBy(userId);
  await manager.query('SELECT pg_advisory_xact_lock($1, $2)', [
    17912451,
    userId,
  ]);
}
