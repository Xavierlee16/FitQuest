import { ownedBy } from './current-user';
import { ActivitiesService } from '../activities/activities.service';
import { GoalsService } from '../goals/goals.service';
import { ChallengesService } from '../challenges/challenges.service';
import { RecommendationsService } from '../recommendations/recommendations.service';
import { Repository } from 'typeorm';
import { Activity } from '../activities/activity.entity';
import { Goal } from '../goals/goal.entity';

it('fails closed for absent or invalid owners instead of dropping TypeORM predicates', async () => {
  const find = jest.fn();
  const repository = {
    find,
    manager: { getRepository: () => ({ find }) },
  } as unknown as Repository<Activity>;
  const activities = new ActivitiesService(repository);
  const goals = new GoalsService(
    { find } as unknown as Repository<Goal>,
    repository,
  );
  const challenges = new ChallengesService(repository);
  const recommendations = new RecommendationsService(repository, {
    find,
  } as unknown as Repository<Goal>);
  for (const owner of [undefined, null, 0, -1, 1.5, NaN]) {
    const id = owner as number;
    expect(() => ownedBy(id)).toThrow();
    for (const read of [
      () => activities.findAll(id),
      () => activities.summary(id),
      () => activities.records(id),
      () => activities.achievements(id),
      () => activities.streaks(id),
      () => activities.progression(id),
      () => goals.findAll(id),
      () => challenges.findAll(id),
      () => recommendations.current(id),
    ]) {
      await expect(read()).rejects.toThrow();
    }
  }
  expect(find).not.toHaveBeenCalled();
});
