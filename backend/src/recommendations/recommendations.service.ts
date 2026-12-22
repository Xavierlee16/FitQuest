import { ownedBy } from '../auth/current-user';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Activity } from '../activities/activity.entity';
import { summarizeActivities } from '../activities/activity-summary';
import { Goal } from '../goals/goal.entity';
import { goalsWithProgress } from '../goals/goal-progress';
import { selectRecommendation } from './recommendation-rules';

@Injectable()
export class RecommendationsService {
  constructor(
    @InjectRepository(Activity)
    private readonly activities: Repository<Activity>,
    @InjectRepository(Goal) private readonly goals: Repository<Goal>,
  ) {}

  async current(userId: number) {
    const now = new Date();
    const [activities, goals] = await Promise.all([
      this.activities.find({
        where: ownedBy(userId),
        select: {
          activityType: true,
          exercise: true,
          date: true,
          distanceKm: true,
          durationSeconds: true,
          steps: true,
          setGroups: true,
          exercises: true,
        },
      }),
      this.goals.find({
        where: { ...ownedBy(userId), isActive: true },
        order: { id: 'ASC' },
      }),
    ]);
    // Both calculations share exactly the same activity rows and reference time.
    return selectRecommendation(
      summarizeActivities(activities, now),
      goalsWithProgress(goals, activities, now),
    );
  }
}
