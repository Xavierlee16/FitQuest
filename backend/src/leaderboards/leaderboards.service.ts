import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ownedBy } from '../auth/current-user';
import { FitQuestUser } from '../auth/user.entity';
import { leaderboardView, LeaderboardScope } from './leaderboard-ranking';
import { scoringInstant, scoringWeek } from './scoring-week';
import { loadRankedWeek, withFinalizedWeeks } from './snapshot-store';
import { WeeklySnapshot } from './weekly-snapshot.entity';

@Injectable()
export class LeaderboardsService {
  constructor(
    @InjectRepository(FitQuestUser)
    private readonly users: Repository<FitQuestUser>,
  ) {}
  async weeks(userId: number) {
    ownedBy(userId);
    return withFinalizedWeeks(this.users.manager, async (manager, now) => {
      const snapshots = await manager
        .getRepository(WeeklySnapshot)
        .find({ select: { weekStart: true }, order: { weekStart: 'DESC' } });
      return {
        currentWeek: scoringWeek(now).description.startDate,
        finalizedWeeks: snapshots.map((row) => row.weekStart),
      };
    });
  }
  async current(
    userId: number,
    scope: LeaderboardScope,
    requestedWeek?: string,
  ) {
    ownedBy(userId);
    return withFinalizedWeeks(this.users.manager, async (manager, now) => {
      const liveWeek = scoringWeek(now).description.startDate;
      const selected = requestedWeek ?? liveWeek;
      const instant = scoringInstant(selected);
      if (
        !Number.isFinite(instant.getTime()) ||
        scoringWeek(instant).description.startDate !== selected ||
        selected > liveWeek
      )
        throw new BadRequestException(
          'Choose a current or finalized Monday week',
        );
      const finalized = selected < liveWeek;
      const data = finalized
        ? await manager
            .getRepository(WeeklySnapshot)
            .findOneBy({ weekStart: selected })
        : await loadRankedWeek(manager, now);
      if (!data)
        throw new NotFoundException('No finalized leaderboard for this week');
      if (!finalized && !data.entries.some((user) => user.id === userId))
        throw new UnauthorizedException();
      const allowed = new Set([userId, ...(data.friends[userId] ?? [])]);
      const entries =
        scope === 'friends'
          ? data.entries
              .filter((user) => allowed.has(user.id))
              .map((user, index) => ({ ...user, rank: index + 1 }))
          : data.entries;
      return { ...leaderboardView(entries, userId, scope, instant), finalized };
    });
  }
}
