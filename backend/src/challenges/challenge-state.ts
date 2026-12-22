import { ownedBy } from '../auth/current-user';
import { EntityManager } from 'typeorm';
import { Activity } from '../activities/activity.entity';
import {
  ChallengeDefinition,
  ChallengeParticipation,
} from './challenge.entity';

// Reads only: activity history is the source of truth for completion, including past weeks.
export async function loadChallengeState(
  manager: EntityManager,
  userId: number,
) {
  const [activities, definitions, participations] = await Promise.all([
    manager.getRepository(Activity).find({ where: ownedBy(userId) }),
    manager.getRepository(ChallengeDefinition).find({ order: { key: 'ASC' } }),
    manager
      .getRepository(ChallengeParticipation)
      .find({ where: ownedBy(userId) }),
  ]);
  return { activities, definitions, participations };
}
