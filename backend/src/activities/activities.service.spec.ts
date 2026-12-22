import { attachChallengeStore } from '../../test/challenge-store.stub';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Activity } from './activity.entity';
import { ActivitiesService } from './activities.service';
import { ActivityType, Exercise } from './activity.types';

describe('ActivitiesService', () => {
  let service: ActivitiesService;
  const repository = {
    find: jest.fn(),
    count: jest.fn(),
    findOneBy: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };
  const input = {
    activityType: ActivityType.CARDIO,
    exercise: Exercise.RUNNING,
    date: '2020-01-01',
    durationSeconds: 1800,
    distanceKm: 5,
  };
  const row = {
    id: 1,
    ...input,
    steps: null,
    setGroups: null,
    notes: '',
    legacyActivityType: null,
    legacyDuration: null,
    legacyDistance: null,
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    attachChallengeStore(repository);
    repository.find.mockResolvedValue([]);
    const module = await Test.createTestingModule({
      providers: [
        ActivitiesService,
        { provide: getRepositoryToken(Activity), useValue: repository },
      ],
    }).compile();
    service = module.get(ActivitiesService);
    repository.findOneBy.mockResolvedValue({ ...row });
    repository.update.mockResolvedValue({ affected: 1 });
  });

  it('derives progression from current history and loses XP after deletion without writing totals', async () => {
    const rows = new Map([[1, row]]);
    repository.find.mockImplementation(() =>
      Promise.resolve([...rows.values()]),
    );
    repository.delete.mockImplementation(
      ({ id }: { id: number; userId: number }) =>
        Promise.resolve({ affected: rows.delete(id) ? 1 : 0 }),
    );
    expect(await service.progression(1)).toEqual({
      challengeXp: 0,
      totalXp: 20,
      activityXp: 20,
      currentLevel: 1,
      xpIntoLevel: 20,
      xpNeededForNextLevel: 80,
    });
    await service.update(1, { notes: 'Edited' }, 1);
    expect((await service.progression(1)).totalXp).toBe(20);
    await service.remove(1, 1);
    expect(await service.progression(1)).toEqual({
      challengeXp: 0,
      totalXp: 0,
      activityXp: 0,
      currentLevel: 1,
      xpIntoLevel: 0,
      xpNeededForNextLevel: 100,
    });
    expect(repository.save).not.toHaveBeenCalled();
    expect(repository.update).toHaveBeenCalledTimes(1);
    expect(repository.update).toHaveBeenCalledWith(
      { id: 1, userId: 1 },
      { notes: 'Edited' },
    );
  });

  it('propagates a progression read failure instead of returning zero XP', async () => {
    repository.find.mockRejectedValue(new Error('Read failed'));
    await expect(service.progression(1)).rejects.toThrow('Read failed');
  });

  it('derives achievements from current repository rows without persisting unlocks', async () => {
    repository.find.mockResolvedValue([row]);
    expect(
      (await service.achievements(1)).achievements.filter(
        (value) => value.unlocked,
      ),
    ).toHaveLength(2);
    repository.find.mockResolvedValue([]);
    expect(
      (await service.achievements(1)).achievements.some(
        (value) => value.unlocked,
      ),
    ).toBe(false);
    expect(repository.save).not.toHaveBeenCalled();
    expect(repository.update).not.toHaveBeenCalled();
    repository.find.mockRejectedValue(new Error('Read failed'));
    await expect(service.achievements(1)).rejects.toThrow('Read failed');
  });

  it('accepts today after local midnight on create/PATCH and rejects tomorrow and invalid calendar dates', async () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 8, 25, 0, 30));
    repository.create.mockImplementation((value: unknown) => value);
    repository.save.mockImplementation((value: unknown) =>
      Promise.resolve(value),
    );
    try {
      await expect(
        service.create({ ...input, date: '2026-09-25' }, 1),
      ).resolves.toMatchObject({ date: '2026-09-25' });
      await expect(
        service.update(1, { date: '2026-09-25' }, 1),
      ).resolves.toMatchObject({ date: '2026-09-25' });
      for (const date of ['2026-09-26', '2026-02-30']) {
        await expect(service.create({ ...input, date }, 1)).rejects.toThrow(
          BadRequestException,
        );
        await expect(service.update(1, { date }, 1)).rejects.toThrow(
          BadRequestException,
        );
      }
    } finally {
      jest.useRealTimers();
    }
  });

  it('derives streaks from fresh date-only repository reads and propagates errors', async () => {
    repository.find.mockResolvedValue([{ date: new Date().toISOString() }]);
    expect(await service.streaks(1)).toEqual({
      currentStreak: 1,
      longestStreak: 1,
    });
    expect(repository.find).toHaveBeenCalledWith({
      where: { userId: 1 },
      select: { date: true },
    });
    repository.find.mockResolvedValue([]);
    expect(await service.streaks(1)).toEqual({
      currentStreak: 0,
      longestStreak: 0,
    });
    expect(repository.save).not.toHaveBeenCalled();
    repository.find.mockRejectedValue(new Error('Read failed'));
    await expect(service.streaks(1)).rejects.toThrow('Read failed');
  });

  it('derives a fresh summary from stored activities without saving it', async () => {
    repository.find.mockResolvedValue([
      { ...row, date: new Date().toISOString() },
    ]);
    const result = await service.summary(1);
    expect(result.totalActivities).toBe(1);
    expect(result.categories[0].totals).toEqual({
      distanceKm: 5,
      durationSeconds: 1800,
      steps: 0,
    });
    expect(repository.save).not.toHaveBeenCalled();
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('reads ordered rows and derives pace without persisting it', async () => {
    repository.find.mockResolvedValue([row]);
    expect(await service.findAll(1)).toEqual([{ ...row, pace: 6 }]);
    expect(repository.find).toHaveBeenCalledWith({
      where: { userId: 1 },
      order: { id: 'ASC' },
    });
    repository.create.mockReturnValue(row);
    repository.save.mockResolvedValue(row);
    expect(await service.create(input, 1)).toEqual({ ...row, pace: 6 });
    expect(repository.create).toHaveBeenCalledWith({
      userId: 1,
      loggedAt: expect.any(Date) as Date,
      legacyScoringDate: null,
      ...input,
      steps: null,
      setGroups: null,
      exercises: null,
      notes: '',
      legacyActivityType: null,
      legacyDuration: null,
      legacyDistance: null,
    });
    expect(repository.save).toHaveBeenCalledWith(row);
  });

  it('rejects future dates and invalid metrics before writing', async () => {
    await expect(
      service.create({ ...input, date: '2999-01-01' }, 1),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.create({ ...input, distanceKm: undefined }, 1),
    ).rejects.toThrow(BadRequestException);
    await expect(service.update(1, { date: '2999-01-01' }, 1)).rejects.toThrow(
      BadRequestException,
    );
    expect(repository.save).not.toHaveBeenCalled();
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('validates merged PATCH metrics and recalculates pace', async () => {
    expect(await service.update(1, { durationSeconds: 2400 }, 1)).toEqual({
      ...row,
      durationSeconds: 2400,
      pace: 8,
    });
    await expect(service.update(1, { distanceKm: null }, 1)).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      service.update(1, { activityType: ActivityType.GYM }, 1),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.update(1, { exercise: Exercise.WALKING, steps: 100 }, 1),
    ).rejects.toThrow(BadRequestException);
    expect(
      await service.update(
        1,
        {
          exercise: Exercise.WALKING,
          steps: 100,
          durationSeconds: null,
          distanceKm: null,
        },
        1,
      ),
    ).toEqual({
      ...row,
      exercise: Exercise.WALKING,
      steps: 100,
      durationSeconds: null,
      distanceKm: null,
      pace: null,
    });
  });

  it('rejects excessive distance precision on PATCH before writing', async () => {
    await expect(service.update(1, { distanceKm: 1.005 }, 1)).rejects.toThrow(
      BadRequestException,
    );
    expect(repository.update).not.toHaveBeenCalled();
    expect(await service.update(1, { distanceKm: 1.15 }, 1)).toEqual({
      ...row,
      distanceKm: 1.15,
      pace: 1800 / 60 / 1.15,
    });
  });

  it('rejects fractional seconds on create and PATCH without writing', async () => {
    await expect(
      service.create({ ...input, durationSeconds: 1.25 }, 1),
    ).rejects.toThrow('durationSeconds must be a positive integer');
    await expect(
      service.update(1, { durationSeconds: 1.25 }, 1),
    ).rejects.toThrow('durationSeconds must be a positive integer');
    expect(repository.save).not.toHaveBeenCalled();
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('keeps legacy data readable and permits metadata edits without inventing metrics', async () => {
    const legacy = {
      ...row,
      activityType: null,
      exercise: null,
      durationSeconds: null,
      distanceKm: null,
      legacyDuration: 30,
      legacyDistance: 5.123,
      legacyActivityType: 'STRENGTH',
    };
    repository.findOneBy.mockResolvedValue(legacy);
    repository.find.mockResolvedValue([legacy]);
    expect(await service.findAll(1)).toEqual([{ ...legacy, pace: null }]);
    expect(await service.update(1, { notes: 'Legacy' }, 1)).toEqual({
      ...legacy,
      notes: 'Legacy',
      pace: null,
    });
    expect(await service.update(1, {}, 1)).toEqual({ ...legacy, pace: null });
    await expect(
      service.update(1, { activityType: ActivityType.GYM }, 1),
    ).rejects.toThrow(BadRequestException);
    expect(
      await service.update(
        1,
        {
          activityType: ActivityType.GYM,
          exercise: Exercise.SQUAT,
          distanceKm: null,
          setGroups: [{ setCount: 1, reps: 5, weightKg: 50 }],
        },
        1,
      ),
    ).toEqual({
      ...legacy,
      activityType: ActivityType.GYM,
      exercise: Exercise.SQUAT,
      distanceKm: null,
      setGroups: [{ setCount: 1, reps: 5, weightKg: 50 }],
      pace: null,
    });
  });

  it('deletes and returns the original activity and reports missing rows', async () => {
    repository.delete.mockResolvedValue({ affected: 1 });
    expect(await service.remove(1, 1)).toEqual({ ...row, pace: 6 });
    expect(repository.delete).toHaveBeenCalledWith({ id: 1, userId: 1 });
    repository.findOneBy.mockResolvedValue(null);
    await expect(service.remove(99, 1)).rejects.toThrow(NotFoundException);
    await expect(service.update(99, {}, 1)).rejects.toThrow(NotFoundException);
  });

  it('returns 404 when a row disappears before mutation', async () => {
    repository.update.mockResolvedValue({ affected: 0 });
    repository.delete.mockResolvedValue({ affected: 0 });
    await expect(service.update(1, { notes: 'Changed' }, 1)).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.remove(1, 1)).rejects.toThrow(NotFoundException);
  });
  it('derives all-time records from fresh history after changes without writing aggregates', async () => {
    repository.find.mockResolvedValue([row]); // Dated 2020: records are not restricted to this week.
    expect((await service.records(1)).cardio[0].milestones[0]).toEqual({
      distanceKm: 5,
      completionCount: 1,
      fastestDurationSeconds: 1800,
    });
    expect(repository.find).toHaveBeenCalledWith({
      where: { userId: 1 },
      select: {
        activityType: true,
        exercise: true,
        distanceKm: true,
        durationSeconds: true,
        setGroups: true,
        exercises: true,
      },
    });
    repository.find.mockResolvedValue([{ ...row, durationSeconds: 1200 }]);
    expect(
      (await service.records(1)).cardio[0].milestones[0].fastestDurationSeconds,
    ).toBe(1200);
    repository.find.mockResolvedValue([]);
    expect(
      (await service.records(1)).cardio[0].milestones[0].completionCount,
    ).toBe(0);
    for (const write of [
      repository.create,
      repository.save,
      repository.update,
      repository.delete,
    ])
      expect(write).not.toHaveBeenCalled();
  });

  it('propagates a records read failure instead of reporting empty records', async () => {
    repository.find.mockRejectedValue(new Error('Read failed'));
    await expect(service.records(1)).rejects.toThrow('Read failed');
  });
});
