import { ServiceUnavailableException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Activity } from '../activities/activity.entity';
import { FitQuestUser } from '../auth/user.entity';
import { Follow } from '../follows/follow.entity';
import {
  ChallengeDefinition,
  ChallengeParticipation,
} from '../challenges/challenge.entity';
import { ScoreClock } from './score-clock.entity';
import { rankAllUsers } from './leaderboard-ranking';
import { scoringInstant, scoringWeek } from './scoring-week';
import { weeklyScore } from './weekly-score';
import { ArchiveState, WeeklySnapshot } from './weekly-snapshot.entity';

export async function loadRankedWeek(manager: EntityManager, now: Date) {
  const [users, activities, definitions, participations, clocks, follows] =
    await Promise.all([
      manager
        .getRepository(FitQuestUser)
        .find({ select: { id: true, username: true, createdAt: true } }),
      manager.getRepository(Activity).find(),
      manager.getRepository(ChallengeDefinition).find(),
      manager.getRepository(ChallengeParticipation).find(),
      manager.getRepository(ScoreClock).find(),
      manager.getRepository(Follow).find(),
    ]);
  const end = scoringWeek(now).endExclusive;
  const eligible = users.filter((user) => user.createdAt < end);
  const activityByUser = new Map<number, Activity[]>();
  const joinByUser = new Map<number, ChallengeParticipation[]>();
  for (const row of activities) {
    if (row.userId == null) continue;
    const values = activityByUser.get(row.userId) ?? [];
    values.push(row);
    activityByUser.set(row.userId, values);
  }
  for (const row of participations) {
    if (row.userId == null) continue;
    const values = joinByUser.get(row.userId) ?? [];
    values.push(row);
    joinByUser.set(row.userId, values);
  }
  const byId = new Map(clocks.map((clock) => [clock.userId, clock]));
  const entries = rankAllUsers(
    eligible.map((user) => ({
      ...user,
      score: weeklyScore(
        activityByUser.get(user.id) ?? [],
        definitions,
        joinByUser.get(user.id) ?? [],
        now,
      ),
      clock: byId.get(user.id),
    })),
    now,
  );
  const ids = new Set(eligible.map((user) => user.id));
  const edges = new Set(
    follows.map((edge) => `${edge.followerId}:${edge.followedId}`),
  );
  const friends: Record<string, number[]> = {};
  for (const edge of follows) {
    if (
      ids.has(edge.followerId) &&
      ids.has(edge.followedId) &&
      edges.has(`${edge.followedId}:${edge.followerId}`)
    ) {
      (friends[edge.followerId] ??= []).push(edge.followedId);
    }
  }
  return { entries, friends };
}

// Caller holds the global advisory transaction lock. Snapshot insert and cursor
// advance are atomic; failures leave the week pending and block dependent writes.
export async function finalizePastWeeks(manager: EntityManager, now: Date) {
  const stateRepository = manager.getRepository(ArchiveState);
  const state = await stateRepository.findOneBy({ id: 1 });
  if (!state)
    throw new ServiceUnavailableException(
      'Leaderboard archive migration is required',
    );
  const snapshots = manager.getRepository(WeeklySnapshot);
  let week = scoringWeek(scoringInstant(state.nextWeek));
  while (week.endExclusive <= now) {
    const weekStart = week.description.startDate;
    if (!(await snapshots.findOneBy({ weekStart }))) {
      const frozen = await loadRankedWeek(
        manager,
        new Date(week.endExclusive.getTime() - 1),
      );
      await snapshots.insert({ weekStart, finalizedAt: now, ...frozen });
    }
    state.nextWeek = scoringWeek(week.endExclusive).description.startDate;
    await stateRepository.save(state);
    week = scoringWeek(scoringInstant(state.nextWeek));
  }
}

export async function lockAndFinalize(manager: EntityManager): Promise<Date> {
  // Shared by finalizers, leaderboard reads, activity/challenge writes, and
  // follow changes. READ COMMITTED observes the previous lock holder's commit.
  await manager.query('SELECT pg_advisory_xact_lock($1, $2)', [17912454, 0]);
  const now = new Date();
  await finalizePastWeeks(manager, now);
  return now;
}
export function withFinalizedWeeks<T>(
  manager: EntityManager,
  action: (transaction: EntityManager, now: Date) => Promise<T>,
): Promise<T> {
  return manager.transaction(async (transaction) =>
    action(transaction, await lockAndFinalize(transaction)),
  );
}
