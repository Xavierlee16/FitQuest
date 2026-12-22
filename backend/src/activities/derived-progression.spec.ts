import { attachChallengeStore } from '../../test/challenge-store.stub';
import { Repository } from 'typeorm';
import { Activity } from './activity.entity';
import { ActivitiesService } from './activities.service';
import { ActivityType, Exercise } from './activity.types';

it('keeps achievements derived without awarding XP through edits and deletion', async () => {
  let rows = [
    {
      activityType: ActivityType.CARDIO,
      exercise: Exercise.RUNNING,
      distanceKm: 5,
      durationSeconds: 1800,
      setGroups: null,
    },
  ];
  const repository = {
    find: jest.fn(() => Promise.resolve(rows)),
    save: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };
  attachChallengeStore(repository);
  const service = new ActivitiesService(
    repository as unknown as Repository<Activity>,
  );
  for (const distance of [5, 1, 10, null, 5]) {
    rows =
      distance === null
        ? []
        : [
            {
              ...rows[0],
              activityType: ActivityType.CARDIO,
              exercise: Exercise.RUNNING,
              distanceKm: distance,
              durationSeconds: 1800,
              setGroups: null,
            },
          ];
    const unlocked = (await service.achievements(1)).achievements.filter(
      (item) => item.unlocked,
    ).length;
    const progression = await service.progression(1);
    expect(progression).not.toHaveProperty('achievementXp');
    expect(unlocked).toBe(distance === null ? 0 : distance === 1 ? 1 : 2);
    expect(progression.totalXp).toBe(
      distance === null ? 0 : distance === 1 ? 15 : 20,
    );
    expect(progression.currentLevel).toBe(
      Math.floor(progression.totalXp / 100) + 1,
    );
    if (distance === null) expect(progression.totalXp).toBe(0);
  }
  expect(repository.save).not.toHaveBeenCalled();
  expect(repository.update).not.toHaveBeenCalled();
  expect(repository.delete).not.toHaveBeenCalled();
});
