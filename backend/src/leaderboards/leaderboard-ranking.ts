import { scoringWeek } from './scoring-week';
import type { FrozenEntry } from './weekly-snapshot.entity';
import { ScoreClock } from './score-clock.entity';

export type LeaderboardScope = 'global' | 'friends';
export interface ScoredUser {
  id: number;
  username: string;
  createdAt: Date;
  score: number;
  clock?: ScoreClock;
}

export function rankAllUsers(users: ScoredUser[], now: Date) {
  const week = scoringWeek(now);
  const time = (user: ScoredUser) => {
    const clock = user.clock;
    const recorded =
      clock?.weekStart === week.description.startDate
        ? clock.reachedAt[user.score]
        : undefined;
    if (recorded) return Date.parse(recorded);
    if (user.score === 0)
      return Math.max(user.createdAt.getTime(), week.start.getTime());
    return Math.max(
      (clock?.baselineAt ?? user.createdAt).getTime(),
      week.start.getTime(),
    );
  };
  const ranked = [...users]
    .sort((a, b) => b.score - a.score || time(a) - time(b) || a.id - b.id)
    .map((user, index) => ({
      id: user.id,
      username: user.username,
      score: user.score,
      rank: index + 1,
    }));
  return ranked;
}

export function leaderboardView(
  ranked: FrozenEntry[],
  userId: number,
  scope: LeaderboardScope,
  now: Date,
) {
  const rows = ranked.map((user) => ({
    ...user,
    isCurrentUser: user.id === userId,
  }));
  const currentUser = rows.find((user) => user.id === userId) ?? null;
  return {
    scope,
    week: scoringWeek(now).description,
    totalUsers: rows.length,
    entries: rows.slice(0, 20),
    currentUser,
    cutoffScore:
      currentUser && currentUser.rank > 20 && rows.length >= 20
        ? rows[19].score
        : null,
  };
}
export function rankLeaderboard(
  users: ScoredUser[],
  userId: number,
  scope: LeaderboardScope,
  now: Date,
) {
  return leaderboardView(rankAllUsers(users, now), userId, scope, now);
}
