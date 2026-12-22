import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Activity } from '../activities/activity.entity';
import {
  ActivityType,
  Exercise,
  exercisesByCategory,
} from '../activities/activity.types';
import { Goal } from './goal.entity';
import {
  defaultGoalFocus,
  gymMetricFor,
  nonGymMetricFor,
  focusesFor,
  GoalCategory,
  GoalFocus,
  GoalMetric,
} from './goal.types';
import { CreateGoalDto, UpdateGoalDto } from './goal.dto';
import { validateGoal } from './goal.validation';
import { goalsWithProgress } from './goal-progress';
import { GoalsService } from './goals.service';

const general: Goal = {
  startDate: '2026-09-14',
  endDate: '2026-09-20',
  weightKg: null,
  id: 1,
  focus: GoalFocus.CONSISTENCY,
  category: GoalCategory.GENERAL,
  exercise: null,
  metric: GoalMetric.ACTIVITY_COUNT,
  target: 5,
  isActive: true,
};
const baseActivity: Activity = {
  id: 1,
  activityType: ActivityType.CARDIO,
  exercise: Exercise.RUNNING,
  date: '2026-09-16',
  durationSeconds: 600,
  distanceKm: 2.5,
  steps: null,
  setGroups: null,
  notes: '',
  legacyActivityType: null,
  legacyDuration: null,
  legacyDistance: null,
};

describe('goal rules', () => {
  it('allows GENERAL and every supported exercise/metric combination', () => {
    expect(() => validateGoal(general)).not.toThrow();
    for (const category of [
      GoalCategory.CARDIO,
      GoalCategory.BODYWEIGHT,
      GoalCategory.GYM,
    ]) {
      const activityType = Object.values(ActivityType).find(
        (value) => String(value) === String(category),
      )!;
      for (const exercise of exercisesByCategory[activityType]) {
        const metrics =
          category === GoalCategory.CARDIO
            ? exercise === Exercise.WALKING
              ? [GoalMetric.STEPS]
              : [
                  GoalMetric.DISTANCE,
                  GoalMetric.DURATION,
                  GoalMetric.ACTIVITY_COUNT,
                ]
            : category === GoalCategory.BODYWEIGHT
              ? [GoalMetric.REPS, GoalMetric.ACTIVITY_COUNT]
              : [GoalMetric.ACTIVITY_COUNT];
        for (const metric of metrics)
          expect(() =>
            validateGoal({
              ...general,
              category,
              exercise,
              metric,
              focus: defaultGoalFocus(category, metric),
            }),
          ).not.toThrow();
      }
    }
  });
  it.each([
    { ...general, exercise: Exercise.RUNNING },
    { ...general, metric: GoalMetric.REPS },
    { ...general, category: GoalCategory.GYM, exercise: null },
    { ...general, category: GoalCategory.GYM, exercise: Exercise.RUNNING },
    {
      ...general,
      category: GoalCategory.GYM,
      exercise: Exercise.SQUAT,
      focus: GoalFocus.REP_VOLUME,
      metric: GoalMetric.REPS,
    },
    {
      ...general,
      category: GoalCategory.CARDIO,
      exercise: Exercise.WALKING,
      focus: GoalFocus.DISTANCE,
      metric: GoalMetric.DISTANCE,
    },
    {
      ...general,
      category: GoalCategory.CARDIO,
      exercise: Exercise.RUNNING,
      focus: GoalFocus.STEPS,
      metric: GoalMetric.STEPS,
    },
    { ...general, target: 0 },
    { ...general, target: -1 },
    { ...general, target: 1.5 },
    { ...general, target: Infinity },
    {
      ...general,
      category: GoalCategory.CARDIO,
      exercise: Exercise.RUNNING,
      focus: GoalFocus.DISTANCE,
      metric: GoalMetric.DISTANCE,
      target: 1.005,
    },
  ])('rejects invalid definition %#', (goal) => {
    expect(() => validateGoal(goal)).toThrow();
  });
  it('permits decimal distance but only whole-second duration targets', () => {
    expect(() =>
      validateGoal({
        ...general,
        category: GoalCategory.CARDIO,
        exercise: Exercise.RUNNING,
        focus: GoalFocus.DISTANCE,
        metric: GoalMetric.DISTANCE,
        target: 1.25,
      }),
    ).not.toThrow();
    expect(() =>
      validateGoal({
        ...general,
        category: GoalCategory.CARDIO,
        exercise: Exercise.RUNNING,
        focus: GoalFocus.DURATION,
        metric: GoalMetric.DURATION,
        target: 1.25,
      }),
    ).toThrow();
  });
  it('validates DTOs and rejects computed fields', async () => {
    expect(
      await validate(
        plainToInstance(CreateGoalDto, {
          startDate: '2026-09-14',
          endDate: '2026-09-20',
          category: 'GENERAL',
          metric: 'activityCount',
          target: 4,
        }),
      ),
    ).toEqual([]);
    expect(await validate(new UpdateGoalDto())).toEqual([]);
    for (const patch of [
      { category: null },
      { metric: null },
      { focus: null },
      { focus: 'FREE_TEXT' },
      { target: null },
      { isActive: null },
      { exercise: 'INVALID' },
      { currentValue: 5 },
      { percentage: 20 },
      { target: '5' },
    ]) {
      expect(
        (
          await validate(plainToInstance(UpdateGoalDto, patch), {
            whitelist: true,
            forbidNonWhitelisted: true,
          })
        ).length,
      ).toBeGreaterThan(0);
    }
  });
});

describe('goal progress', () => {
  const now = new Date(2026, 8, 21, 12);
  it('uses exercise-specific weekly activities and setCount times reps', () => {
    const activities: Activity[] = [
      baseActivity,
      { ...baseActivity, exercise: Exercise.CYCLING, distanceKm: 99 },
      { ...baseActivity, exercise: Exercise.WALKING, steps: 2000 },
      {
        ...baseActivity,
        activityType: ActivityType.BODYWEIGHT,
        exercise: Exercise.PUSH_UP,
        setGroups: [
          { setCount: 3, reps: 10 },
          { setCount: 2, reps: 8 },
        ],
      },
      {
        ...baseActivity,
        activityType: ActivityType.BODYWEIGHT,
        exercise: Exercise.PULL_UP,
        setGroups: [{ setCount: 9, reps: 9 }],
      },
      {
        ...baseActivity,
        activityType: ActivityType.GYM,
        exercise: Exercise.BENCH_PRESS,
        setGroups: [{ setCount: 100, reps: 10, weightKg: 50 }],
      },
      {
        ...baseActivity,
        activityType: ActivityType.GYM,
        exercise: Exercise.BENCH_PRESS,
      },
      { ...baseActivity, date: '2026-09-13' },
      { ...baseActivity, date: '2026-09-21' },
      { ...baseActivity, date: null },
    ];
    const definitions: Goal[] = [
      general,
      {
        ...general,
        category: GoalCategory.CARDIO,
        exercise: Exercise.RUNNING,
        focus: GoalFocus.DISTANCE,
        metric: GoalMetric.DISTANCE,
      },
      {
        ...general,
        category: GoalCategory.CARDIO,
        exercise: Exercise.RUNNING,
        focus: GoalFocus.DURATION,
        metric: GoalMetric.DURATION,
        target: 1200,
      },
      {
        ...general,
        category: GoalCategory.CARDIO,
        exercise: Exercise.WALKING,
        focus: GoalFocus.STEPS,
        metric: GoalMetric.STEPS,
        target: 1000,
      },
      {
        ...general,
        category: GoalCategory.BODYWEIGHT,
        exercise: Exercise.PUSH_UP,
        focus: GoalFocus.REP_VOLUME,
        metric: GoalMetric.REPS,
        target: 100,
      },
      {
        ...general,
        category: GoalCategory.GYM,
        focus: GoalFocus.SESSION_FREQUENCY,
        exercise: Exercise.BENCH_PRESS,
        target: 2,
      },
    ];
    const result = goalsWithProgress(definitions, activities, now);
    expect(result.map((goal) => goal.currentValue)).toEqual([
      7, 2.5, 600, 2000, 46, 2,
    ]);
    expect(result.map((goal) => goal.percentage)).toEqual([
      140, 50, 50, 200, 46, 100,
    ]);
    expect(result[0].startDate).toBe('2026-09-14');
    expect(
      goalsWithProgress(definitions, [], now).every(
        (goal) => goal.currentValue === 0 && goal.percentage === 0,
      ),
    ).toBe(true);
  });
  it('preserves precision, ignores unknown metrics, and includes Sunday through its final millisecond', () => {
    const goal = {
      ...general,
      category: GoalCategory.CARDIO,
      exercise: Exercise.RUNNING,
      focus: GoalFocus.DISTANCE,
      metric: GoalMetric.DISTANCE,
      target: 1,
    };
    const result = goalsWithProgress(
      [goal],
      [
        {
          ...baseActivity,
          date: new Date(2026, 8, 14, 0).toISOString(),
          distanceKm: 0.1,
        },
        {
          ...baseActivity,
          date: new Date(2026, 8, 20, 23, 59, 59, 999).toISOString(),
          distanceKm: 0.2,
        },
        { ...baseActivity, date: new Date(2026, 8, 21, 0).toISOString() },
        { ...baseActivity, distanceKm: null },
      ],
      now,
    );
    expect(result[0].currentValue).toBe(0.3);
    expect(result[0].percentage).toBe(30);
  });
});

describe('GoalsService', () => {
  let service: GoalsService;
  const goals = {
    find: jest.fn(),
    findOneBy: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };
  const activities = { find: jest.fn() };
  const conflict = new QueryFailedError(
    'test',
    [],
    Object.assign(new Error('duplicate'), {
      code: '23505',
      constraint: 'UQ_active_goal_definition',
    }),
  );
  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        GoalsService,
        { provide: getRepositoryToken(Goal), useValue: goals },
        { provide: getRepositoryToken(Activity), useValue: activities },
      ],
    }).compile();
    service = module.get(GoalsService);
    goals.findOneBy.mockResolvedValue(general);
    goals.create.mockImplementation((value: Goal) => value);
    goals.save.mockResolvedValue(general);
    goals.update.mockResolvedValue({ affected: 1 });
    goals.delete.mockResolvedValue({ affected: 1 });
    activities.find.mockResolvedValue([]);
  });
  it('persists definitions only and derives fresh progress', async () => {
    const result = await service.create(
      {
        startDate: general.startDate!,
        endDate: general.endDate!,
        category: GoalCategory.GENERAL,
        metric: GoalMetric.ACTIVITY_COUNT,
        target: 5,
      },
      1,
    );
    expect(result.currentValue).toBe(0);
    expect(goals.save).toHaveBeenCalledWith({
      userId: 1,
      startDate: general.startDate,
      endDate: general.endDate,
      category: GoalCategory.GENERAL,
      metric: GoalMetric.ACTIVITY_COUNT,
      target: 5,
      exercise: null,
      weightKg: null,
      focus: GoalFocus.CONSISTENCY,
      isActive: true,
    });
    activities.find.mockResolvedValue([baseActivity]);
    expect((await service.findOne(1, 1)).currentValue).toBe(1);
  });
  it('maps duplicate definitions to conflict for create and reactivation/update', async () => {
    goals.save.mockRejectedValue(conflict);
    goals.update.mockRejectedValue(conflict);
    await expect(
      service.create(
        {
          ...general,
          startDate: general.startDate!,
          endDate: general.endDate!,
        },
        1,
      ),
    ).rejects.toThrow(ConflictException);
    await expect(service.update(1, { isActive: true }, 1)).rejects.toThrow(
      ConflictException,
    );
  });
  it('merges patches, supports deactivation, and handles empty PATCH', async () => {
    expect(
      (await service.update(1, { target: 10, isActive: false }, 1)).target,
    ).toBe(10);
    expect(goals.update).toHaveBeenCalledWith(
      { id: 1, userId: 1 },
      {
        target: 10,
        isActive: false,
      },
    );
    expect((await service.update(1, {}, 1)).target).toBe(5);
    await expect(
      service.update(1, { exercise: Exercise.RUNNING }, 1),
    ).rejects.toThrow();
  });
  it('requires explicit valid replacement of disabled legacy gym definitions', async () => {
    goals.findOneBy.mockResolvedValue({
      ...general,
      category: GoalCategory.GYM,
      exercise: Exercise.SQUAT,
      focus: GoalFocus.REP_VOLUME,
      isActive: false,
    });
    expect((await service.findOne(1, 1)).needsReview).toBe(true);
    await expect(service.update(1, { isActive: true }, 1)).rejects.toThrow();
    expect(goals.update).not.toHaveBeenCalled();
    const result = await service.update(
      1,
      {
        focus: GoalFocus.REPS_AT_WEIGHT,
        metric: GoalMetric.REPS_AT_WEIGHT,
        target: 30,
        weightKg: 40.125,
        isActive: true,
      },
      1,
    );
    expect(result).toMatchObject({
      needsReview: false,
      target: 30,
      weightKg: 40.125,
      isActive: true,
    });
  });

  it('supports listing/deletion and returns 404 for missing records', async () => {
    goals.find.mockResolvedValue([general]);
    expect(await service.findAll(1)).toHaveLength(1);
    expect(await service.remove(1, 1)).toEqual(general);
    goals.findOneBy.mockResolvedValue(null);
    await expect(service.findOne(99, 1)).rejects.toThrow(NotFoundException);
    await expect(service.update(99, {}, 1)).rejects.toThrow(NotFoundException);
    await expect(service.remove(99, 1)).rejects.toThrow(NotFoundException);
  });
  it('does not upsert deleted goals or suppress non-uniqueness failures', async () => {
    goals.update.mockResolvedValue({ affected: 0 });
    goals.delete.mockResolvedValue({ affected: 0 });
    await expect(service.update(1, { target: 10 }, 1)).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.remove(1, 1)).rejects.toThrow(NotFoundException);
    goals.save.mockRejectedValue(new Error('Storage unavailable'));
    await expect(
      service.create(
        {
          ...general,
          startDate: general.startDate!,
          endDate: general.endDate!,
        },
        1,
      ),
    ).rejects.toThrow('Storage unavailable');
  });
});

describe('goal focus', () => {
  it('validates every focus against every exercise with one metric per focus', () => {
    for (const [category, exercises] of Object.entries(exercisesByCategory)) {
      for (const exercise of exercises) {
        const goalCategory = category as GoalCategory;
        const metrics =
          goalCategory === GoalCategory.CARDIO
            ? exercise === Exercise.WALKING
              ? [GoalMetric.STEPS]
              : [
                  GoalMetric.DISTANCE,
                  GoalMetric.DURATION,
                  GoalMetric.ACTIVITY_COUNT,
                ]
            : goalCategory === GoalCategory.BODYWEIGHT
              ? [GoalMetric.REPS, GoalMetric.ACTIVITY_COUNT]
              : [
                  GoalMetric.ACTIVITY_COUNT,
                  GoalMetric.REPS_AT_WEIGHT,
                  GoalMetric.WEIGHT,
                ];
        const allowed =
          goalCategory === GoalCategory.CARDIO
            ? exercise === Exercise.WALKING
              ? [GoalFocus.STEPS]
              : [
                  GoalFocus.DISTANCE,
                  GoalFocus.DURATION,
                  GoalFocus.SESSION_FREQUENCY,
                ]
            : goalCategory === GoalCategory.BODYWEIGHT
              ? [GoalFocus.REP_VOLUME, GoalFocus.SESSION_FREQUENCY]
              : [
                  GoalFocus.SESSION_FREQUENCY,
                  GoalFocus.REPS_AT_WEIGHT,
                  GoalFocus.TARGET_WEIGHT,
                ];
        expect(focusesFor(goalCategory, exercise)).toEqual(allowed);
        for (const metric of metrics) {
          expect(allowed).toContain(defaultGoalFocus(goalCategory, metric));
          for (const focus of Object.values(GoalFocus)) {
            const validateDefinition = () =>
              validateGoal({
                ...general,
                category: goalCategory,
                exercise,
                metric,
                focus,
                weightKg:
                  goalCategory === GoalCategory.GYM &&
                  focus === GoalFocus.REPS_AT_WEIGHT
                    ? 40
                    : null,
              });
            if (
              allowed.includes(focus) &&
              (goalCategory === GoalCategory.GYM
                ? gymMetricFor(focus)
                : nonGymMetricFor(focus)) === metric
            )
              expect(validateDefinition).not.toThrow();
            else expect(validateDefinition).toThrow();
          }
        }
      }
    }
    for (const focus of Object.values(GoalFocus).filter(
      (value) => value !== GoalFocus.CONSISTENCY,
    ))
      expect(() => validateGoal({ ...general, focus })).toThrow();
  });

  it('stops interpreting legacy gym rep-volume goals while preserving bodyweight grouped reps', () => {
    const now = new Date(2026, 8, 21, 12);
    const gym = {
      ...general,
      category: GoalCategory.GYM,
      exercise: Exercise.SQUAT,
      focus: GoalFocus.REP_VOLUME,
    };
    const body = {
      ...general,
      category: GoalCategory.BODYWEIGHT,
      exercise: Exercise.PUSH_UP,
      focus: GoalFocus.REP_VOLUME,
      metric: GoalMetric.REPS,
    };
    const activities = [
      {
        ...baseActivity,
        activityType: ActivityType.GYM,
        exercise: Exercise.SQUAT,
        setGroups: [{ setCount: 3, reps: 10, weightKg: 40 }],
      },
      {
        ...baseActivity,
        activityType: ActivityType.BODYWEIGHT,
        exercise: Exercise.PUSH_UP,
        setGroups: [{ setCount: 3, reps: 10 }],
      },
    ];
    expect(
      goalsWithProgress([gym, body], activities, now).map(
        (goal) => goal.currentValue,
      ),
    ).toEqual([0, 30]);
  });
});

describe('legacy focus defaults', () => {
  it.each([
    [GoalCategory.GENERAL, GoalMetric.ACTIVITY_COUNT, GoalFocus.CONSISTENCY],
    [GoalCategory.CARDIO, GoalMetric.DISTANCE, GoalFocus.DISTANCE],
    [GoalCategory.CARDIO, GoalMetric.DURATION, GoalFocus.DURATION],
    [GoalCategory.CARDIO, GoalMetric.STEPS, GoalFocus.STEPS],
    [GoalCategory.BODYWEIGHT, GoalMetric.REPS, GoalFocus.REP_VOLUME],
    [GoalCategory.GYM, GoalMetric.ACTIVITY_COUNT, GoalFocus.SESSION_FREQUENCY],
  ])('defaults %s / %s to %s', (category, metric, focus) => {
    expect(defaultGoalFocus(category, metric)).toBe(focus);
  });
});
