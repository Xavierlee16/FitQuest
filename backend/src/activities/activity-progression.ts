import { CHALLENGE_XP } from '../challenges/challenge-progress';

import { activityPoints } from './activity-scoring';
import type { ScoringActivity } from './activity-scoring';

export function levelFromXp(totalXp: number) {
  const xpIntoLevel = totalXp % 100;
  return {
    totalXp,
    currentLevel: Math.floor(totalXp / 100) + 1,
    xpIntoLevel,
    xpNeededForNextLevel: 100 - xpIntoLevel,
  };
}

// XP uses the same metric-based calculation as current-week leaderboard points.
export function deriveActivityProgression(
  activities: readonly ScoringActivity[],
  completedChallengeCount = 0,
) {
  const activityXp = activityPoints(activities);
  const challengeXp = completedChallengeCount * CHALLENGE_XP;
  return {
    ...levelFromXp(activityXp + challengeXp),
    challengeXp,
    activityXp,
  };
}
