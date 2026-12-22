import { trackWeeklyScore } from '../leaderboards/score-clock';
import { ownedBy } from '../auth/current-user';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Activity } from '../activities/activity.entity';
import { scoringWeek } from '../leaderboards/scoring-week';
import {
  ChallengeDefinition,
  ChallengeParticipation,
} from './challenge.entity';
import { challengeCard } from './challenge-progress';
import { loadChallengeState } from './challenge-state';

@Injectable()
export class ChallengesService {
  constructor(
    @InjectRepository(Activity)
    private readonly activities: Repository<Activity>,
  ) {}

  private async current(
    userId: number,
    joinKey?: string,
    manager = this.activities.manager,
    now = new Date(),
  ) {
    ownedBy(userId);
    const week = scoringWeek(now).description;
    if (joinKey !== undefined) {
      const definition = await manager
        .getRepository(ChallengeDefinition)
        .findOneBy({ key: joinKey });
      if (!definition) throw new NotFoundException('Challenge not found');
      await manager
        .getRepository(ChallengeParticipation)
        .createQueryBuilder()
        .insert()
        .values({
          ...ownedBy(userId),
          challengeKey: definition.key,
          weekStart: week.startDate,
          joinedAt: now,
        })
        .onConflict('("userId", "challengeKey", "weekStart") DO NOTHING')
        .execute();
    }
    const { activities, definitions, participations } =
      await loadChallengeState(manager, userId);
    return {
      week,
      challenges: definitions.map((definition) =>
        challengeCard(
          definition,
          participations.find(
            (item) =>
              item.challengeKey === definition.key &&
              item.weekStart === week.startDate,
          ),
          activities,
          now,
        ),
      ),
    };
  }
  findAll(userId: number) {
    return this.current(userId);
  }
  join(key: string, userId: number) {
    return trackWeeklyScore(this.activities.manager, userId, (manager, now) =>
      this.current(userId, key, manager, now),
    );
  }
}
