import { lockUserActivities } from '../activities/activity-write-lock';
import { EntityManager } from 'typeorm';
import { ownedBy } from '../auth/current-user';
import { scoringWeek } from './scoring-week';
import { lockAndFinalize } from './snapshot-store';
import { loadChallengeState } from '../challenges/challenge-state';
import { ScoreClock } from './score-clock.entity';
import { weeklyScore } from './weekly-score';

// Only actual score changes establish a new attainment time. A jump does not
// pretend the user held intermediate scores; decreases discard higher clocks.
export function recordScoreChange(
  reachedAt: Record<string, string>,
  previousScore: number,
  currentScore: number,
  at: Date,
) {
  if (previousScore === currentScore) return;
  if (currentScore < previousScore) {
    for (const key of Object.keys(reachedAt)) {
      if (Number(key) > currentScore) delete reachedAt[key];
    }
  }
  reachedAt[currentScore] = at.toISOString();
}

async function score(manager: EntityManager, userId: number, now: Date) {
  const { activities, definitions, participations } = await loadChallengeState(
    manager,
    userId,
  );
  return weeklyScore(activities, definitions, participations, now);
}

// All score-changing writes and their timing metadata commit or roll back together.
export async function trackWeeklyScore<T>(
  manager: EntityManager,
  userId: number,
  mutate: (transaction: EntityManager, now: Date) => Promise<T>,
): Promise<T> {
  ownedBy(userId);
  return manager.transaction(async (transaction) => {
    const now = await lockAndFinalize(transaction);
    // Serialize writes for one user, including the first write before a clock row exists.
    await lockUserActivities(transaction, userId);
    const week = scoringWeek(now);
    const repository = transaction.getRepository(ScoreClock);
    const stored = await repository.findOneBy({ userId });
    const clock =
      stored ??
      repository.create({
        userId,
        weekStart: null,
        baselineAt: now,
        reachedAt: {},
      });
    const reachedAt =
      clock.weekStart === week.description.startDate
        ? { ...clock.reachedAt }
        : {};
    // Unknown pre-feature scores share a rollout baseline, never a visit-order timestamp.
    const baseline =
      clock.weekStart === null
        ? new Date(Math.max(clock.baselineAt.getTime(), week.start.getTime()))
        : now;
    const previousScore = await score(transaction, userId, now);
    if (previousScore > 0) reachedAt[previousScore] ??= baseline.toISOString();
    const result = await mutate(transaction, now);
    recordScoreChange(
      reachedAt,
      previousScore,
      await score(transaction, userId, now),
      now,
    );
    await repository.save({
      ...clock,
      weekStart: week.description.startDate,
      reachedAt,
    });
    return result;
  });
}
