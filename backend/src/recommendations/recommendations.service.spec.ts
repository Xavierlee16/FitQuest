import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Activity } from '../activities/activity.entity';
import { ActivityType, Exercise } from '../activities/activity.types';
import { Goal } from '../goals/goal.entity';
import { GoalCategory, GoalFocus, GoalMetric } from '../goals/goal.types';
import { RecommendationsService } from './recommendations.service';

describe('RecommendationsService', () => {
  let service: RecommendationsService;
  const activities = { find: jest.fn() };
  const goals = { find: jest.fn() };
  beforeEach(async () => {
    jest.resetAllMocks();
    jest.useFakeTimers().setSystemTime(new Date(2026, 8, 16, 12));
    const module = await Test.createTestingModule({
      providers: [
        RecommendationsService,
        { provide: getRepositoryToken(Activity), useValue: activities },
        { provide: getRepositoryToken(Goal), useValue: goals },
      ],
    }).compile();
    service = module.get(RecommendationsService);
  });
  afterEach(() => jest.useRealTimers());

  it('uses shared current-week calculations and reads active goals only', async () => {
    goals.find.mockResolvedValue([
      {
        id: 1,
        startDate: '2026-09-14',
        endDate: '2026-09-20',
        category: GoalCategory.GENERAL,
        focus: GoalFocus.CONSISTENCY,
        exercise: null,
        metric: GoalMetric.ACTIVITY_COUNT,
        target: 2,
        isActive: true,
      },
    ]);
    activities.find.mockResolvedValue([
      { date: '2026-09-16' },
      { date: '2026-09-13' },
    ]);
    expect((await service.current(1)).recommendation?.key).toBe(
      'general_weekly_consistency_behind',
    );
    expect(goals.find).toHaveBeenCalledWith({
      where: { userId: 1, isActive: true },
      order: { id: 'ASC' },
    });
    activities.find.mockResolvedValue([
      { date: '2026-09-16' },
      { date: '2026-09-15' },
    ]);
    expect((await service.current(1)).recommendation).toBeNull();
  });

  it('uses grouped reps and ignores other exercises and prior weeks', async () => {
    goals.find.mockResolvedValue([
      {
        id: 1,
        startDate: '2026-09-14',
        endDate: '2026-09-20',
        category: GoalCategory.BODYWEIGHT,
        focus: GoalFocus.REP_VOLUME,
        exercise: Exercise.PUSH_UP,
        metric: GoalMetric.REPS,
        target: 30,
        isActive: true,
      },
    ]);
    activities.find.mockResolvedValue([
      {
        date: '2026-09-16',
        activityType: ActivityType.BODYWEIGHT,
        exercise: Exercise.PUSH_UP,
        setGroups: [{ setCount: 3, reps: 10 }],
      },
      {
        date: '2026-09-13',
        activityType: ActivityType.BODYWEIGHT,
        exercise: Exercise.PUSH_UP,
        setGroups: [{ setCount: 10, reps: 10 }],
      },
    ]);
    expect((await service.current(1)).recommendation).toBeNull();
  });

  it('does not turn repository failures into misleading recommendations', async () => {
    goals.find.mockResolvedValue([]);
    activities.find.mockRejectedValue(new Error('Read failed'));
    await expect(service.current(1)).rejects.toThrow('Read failed');
  });
});
