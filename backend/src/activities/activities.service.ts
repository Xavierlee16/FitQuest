import { trackWeeklyScore } from '../leaderboards/score-clock';
import { ownedBy } from '../auth/current-user';
import { loadChallengeState } from '../challenges/challenge-state';
import { completedChallengeCount } from '../challenges/challenge-progress';
import { deriveActivityStreaks } from './activity-streaks';
import { parseActivityDate } from './activity-week';
import { deriveActivityAchievements } from './activity-achievements';
import { deriveActivityProgression } from './activity-progression';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { summarizeActivities } from './activity-summary';
import { deriveActivityRecords } from './activity-records';
import { Activity } from './activity.entity';
import { validateActivityMetrics, withPace } from './activity.validation';

import { CreateActivityDto } from './dto/create-activity.dto';
import { UpdateActivityDto } from './dto/update-activity.dto';

@Injectable()
export class ActivitiesService {
  constructor(
    @InjectRepository(Activity)
    private readonly activities: Repository<Activity>,
  ) {}

  async findAll(userId: number) {
    return (
      await this.activities.find({
        where: ownedBy(userId),
        order: { id: 'ASC' },
      })
    ).map(withPace);
  }

  async streaks(userId: number) {
    return deriveActivityStreaks(
      await this.activities.find({
        where: ownedBy(userId),
        select: { date: true },
      }),
    );
  }

  async progression(userId: number) {
    const { activities, definitions, participations } =
      await loadChallengeState(this.activities.manager, userId);
    return deriveActivityProgression(
      activities,
      completedChallengeCount(
        definitions,
        participations,
        activities,
        new Date(),
      ),
    );
  }

  async summary(userId: number) {
    const activities = await this.activities.find({
      where: ownedBy(userId),
      select: {
        activityType: true,
        exercise: true,
        date: true,
        distanceKm: true,
        durationSeconds: true,
        steps: true,
        exercises: true,
      },
    });
    return summarizeActivities(activities);
  }

  private achievementActivities(userId: number) {
    return this.activities.find({
      where: ownedBy(userId),
      select: {
        activityType: true,
        exercise: true,
        distanceKm: true,
        durationSeconds: true,
        setGroups: true,
        exercises: true,
      },
    });
  }

  async achievements(userId: number) {
    return deriveActivityAchievements(await this.achievementActivities(userId));
  }

  async records(userId: number) {
    const activities = await this.activities.find({
      where: ownedBy(userId),
      select: {
        activityType: true,
        exercise: true,
        distanceKm: true,
        durationSeconds: true,
        setGroups: true,
        exercises: true,
      },
    });
    return deriveActivityRecords(activities);
  }

  async create(createActivityDto: CreateActivityDto, userId: number) {
    return trackWeeklyScore(
      this.activities.manager,
      userId,
      async (manager, now) => {
        const activities = manager.getRepository(Activity);
        const activityDate = parseActivityDate(createActivityDto.date);
        const today = new Date();

        if (!Number.isFinite(activityDate.getTime())) {
          throw new BadRequestException('Activity date is invalid');
        }
        if (activityDate > today) {
          throw new BadRequestException(
            'Activity date cannot be in the future',
          );
        }

        validateActivityMetrics(createActivityDto);
        const newActivity = activities.create({
          ...createActivityDto,
          ...ownedBy(userId),
          loggedAt: now,
          legacyScoringDate: null,
          durationSeconds: createActivityDto.durationSeconds ?? null,
          distanceKm: createActivityDto.distanceKm ?? null,
          steps: createActivityDto.steps ?? null,
          setGroups: createActivityDto.setGroups ?? null,
          exercises: createActivityDto.exercises ?? null,
          exercise: createActivityDto.exercise ?? null,
          legacyActivityType: null,
          legacyDuration: null,
          legacyDistance: null,
          notes: createActivityDto.notes ?? '',
        });

        return withPace(await activities.save(newActivity));
      },
    );
  }

  async update(
    id: number,
    updateActivityDto: UpdateActivityDto,
    userId: number,
  ) {
    return trackWeeklyScore(
      this.activities.manager,
      userId,
      async (manager) => {
        const activities = manager.getRepository(Activity);
        const activity = await activities.findOneBy({
          id,
          ...ownedBy(userId),
        });

        if (!activity) {
          throw new NotFoundException('Activity not found');
        }

        if (updateActivityDto.date) {
          const activityDate = parseActivityDate(updateActivityDto.date);
          const today = new Date();

          if (!Number.isFinite(activityDate.getTime())) {
            throw new BadRequestException('Activity date is invalid');
          }
          if (activityDate > today) {
            throw new BadRequestException(
              'Activity date cannot be in the future',
            );
          }
        }

        const changes = Object.fromEntries(
          Object.entries(updateActivityDto).filter(
            ([, value]) => value !== undefined,
          ),
        );
        const merged = { ...activity, ...changes };
        if (
          [
            'activityType',
            'exercise',
            'durationSeconds',
            'distanceKm',
            'steps',
            'setGroups',
            'exercises',
          ].some((key) => Object.hasOwn(changes, key))
        ) {
          validateActivityMetrics(merged);
        }
        if (Object.keys(changes).length > 0) {
          const result = await activities.update(
            { id, ...ownedBy(userId) },
            changes,
          );
          if (!result.affected) {
            throw new NotFoundException('Activity not found');
          }
        }
        return withPace(merged);
      },
    );
  }

  async remove(id: number, userId: number) {
    return trackWeeklyScore(
      this.activities.manager,
      userId,
      async (manager) => {
        const activities = manager.getRepository(Activity);
        const activity = await activities.findOneBy({
          id,
          ...ownedBy(userId),
        });
        if (!activity) {
          throw new NotFoundException('Activity not found');
        }

        const result = await activities.delete({ id, ...ownedBy(userId) });
        if (!result.affected) {
          throw new NotFoundException('Activity not found');
        }
        return withPace(activity);
      },
    );
  }
}
