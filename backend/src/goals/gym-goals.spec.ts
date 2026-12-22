import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Activity } from '../activities/activity.entity';
import { ActivityType, Exercise } from '../activities/activity.types';
import { summarizeActivities } from '../activities/activity-summary';
import { deriveActivityRecords } from '../activities/activity-records';
import type { Goal } from './goal.entity';
import { GoalCategory, GoalFocus, GoalMetric } from './goal.types';
import { validateGoal } from './goal.validation';
import { CreateGoalDto, UpdateGoalDto } from './goal.dto';
import { goalsWithProgress } from './goal-progress';
import { selectRecommendation } from '../recommendations/recommendation-rules';
import { RefineGymGoals1789862400000 } from '../database/migrations/1789862400000-refine-gym-goals';
import type { QueryRunner } from 'typeorm';

const goal: Goal = {
  startDate: '2026-09-14',
  endDate: '2026-09-20',
  id: 1,
  category: GoalCategory.GYM,
  exercise: Exercise.BENCH_PRESS,
  focus: GoalFocus.REPS_AT_WEIGHT,
  metric: GoalMetric.REPS_AT_WEIGHT,
  weightKg: 40.125,
  target: 40,
  isActive: true,
};
const now = new Date(2026, 8, 20, 12);
function session(
  date: string | null,
  groups: Activity['setGroups'],
  exercise = Exercise.BENCH_PRESS,
): Activity {
  return {
    id: 1,
    activityType: ActivityType.GYM,
    exercise,
    date,
    setGroups: groups,
    distanceKm: null,
    durationSeconds: null,
    steps: null,
    notes: '',
    legacyActivityType: null,
    legacyDuration: null,
    legacyDistance: null,
  };
}

describe('gym goal validation', () => {
  it('supports only type-specific metrics, positive targets and selected weights where required', () => {
    const sessionGoal = {
      ...goal,
      focus: GoalFocus.SESSION_FREQUENCY,
      metric: GoalMetric.ACTIVITY_COUNT,
      weightKg: null,
    };
    const weightGoal = {
      ...goal,
      focus: GoalFocus.TARGET_WEIGHT,
      metric: GoalMetric.WEIGHT,
      weightKg: null,
      target: 42.125,
    };
    for (const definition of [
      goal,
      { ...goal, weightKg: 0 },
      sessionGoal,
      weightGoal,
    ])
      expect(() => validateGoal(definition)).not.toThrow();
    for (const patch of [
      { focus: GoalFocus.REP_VOLUME },
      { focus: GoalFocus.CONSISTENCY },
      { metric: GoalMetric.REPS },
      { metric: GoalMetric.ACTIVITY_COUNT },
      { weightKg: null },
      { weightKg: -1 },
      { weightKg: NaN },
      { weightKg: Infinity },
      { target: 0 },
      { target: -1 },
      { target: 3.5 },
      { target: Infinity },
      { exercise: Exercise.PUSH_UP },
    ])
      expect(() => validateGoal({ ...goal, ...patch })).toThrow();
    expect(() => validateGoal({ ...sessionGoal, weightKg: 0 })).toThrow();
    expect(() => validateGoal({ ...weightGoal, weightKg: 0 })).toThrow();
    expect(() => validateGoal({ ...weightGoal, target: 0 })).toThrow();
    expect(() =>
      validateGoal({
        ...goal,
        category: GoalCategory.BODYWEIGHT,
        exercise: Exercise.PUSH_UP,
        focus: GoalFocus.REP_VOLUME,
        metric: GoalMetric.REPS,
      }),
    ).toThrow();
  });

  it('DTO accepts zero/decimal weights and explicit clearing but rejects text, negative and infinite values', async () => {
    expect(await validate(plainToInstance(CreateGoalDto, goal))).toEqual([]);
    for (const weightKg of [null, 0, 40.125])
      expect(
        await validate(plainToInstance(UpdateGoalDto, { weightKg })),
      ).toEqual([]);
    for (const weightKg of ['40', -1, Infinity, NaN])
      expect(
        (await validate(plainToInstance(UpdateGoalDto, { weightKg }))).length,
      ).toBeGreaterThan(0);
  });
});

describe('gym progress and recommendations', () => {
  const activities = [
    session('2020-01-01', [
      { setCount: 3, reps: 10, weightKg: 40.125 },
      { setCount: 2, reps: 8, weightKg: 40.125 },
      { setCount: 5, reps: 20, weightKg: 40.12 },
    ]),
    session('2026-09-14', [
      { setCount: 4, reps: 10, weightKg: 40.125 },
      { setCount: 1, reps: 3, weightKg: 80.5 },
    ]),
    session('2026-09-20', [{ setCount: 1, reps: 8, weightKg: 40.125 }]),
    session('2026-09-21', [{ setCount: 1, reps: 1, weightKg: 0 }]),
    session(
      '2026-09-16',
      [{ setCount: 10, reps: 100, weightKg: 100 }],
      Exercise.SQUAT,
    ),
  ];

  it('uses the best exact-weight session total within the goal window, not summed sessions or best-set reps', () => {
    const result = goalsWithProgress([goal], activities, now)[0];
    expect(result.currentValue).toBe(40);
    expect(result.percentage).toBe(100);
    expect(result.weightKg).toBe(40.125);
    expect(result.needsReview).toBe(false);
    expect(
      goalsWithProgress([{ ...goal, weightKg: 40.12 }], activities, now)[0]
        .currentValue,
    ).toBe(0);
    expect(
      goalsWithProgress([{ ...goal, weightKg: 40.13 }], activities, now)[0]
        .currentValue,
    ).toBe(0);
    expect(
      goalsWithProgress([{ ...goal, weightKg: 0 }], activities, now)[0]
        .currentValue,
    ).toBe(0);
    expect(
      goalsWithProgress([goal], activities.slice(1), now)[0].currentValue,
    ).toBe(40);
  });

  it('counts sessions only within the goal window for both session and weight targets', () => {
    const weekly = {
      ...goal,
      focus: GoalFocus.SESSION_FREQUENCY,
      metric: GoalMetric.ACTIVITY_COUNT,
      weightKg: null,
      target: 3,
    };
    const weight = {
      ...goal,
      focus: GoalFocus.TARGET_WEIGHT,
      metric: GoalMetric.WEIGHT,
      weightKg: null,
      target: 80,
    };
    const result = goalsWithProgress([weekly, weight], activities, now);
    expect(result[0].currentValue).toBe(2);
    expect(result[0].startDate).toBe('2026-09-14');
    expect(result[1].currentValue).toBe(80.5);
    expect(result[1].percentage).toBe(101);
    expect(result[1].currentValue).toBe(
      deriveActivityRecords(activities).gym.find(
        (value) => value.exercise === Exercise.BENCH_PRESS,
      )?.heaviestWeightKg,
    );
    expect(
      goalsWithProgress([weight], [activities[0]], now)[0].currentValue,
    ).toBe(0);
    expect(
      goalsWithProgress([weekly, weight, goal], [], now).map(
        (value) => value.currentValue,
      ),
    ).toEqual([0, 0, 0]);
  });

  it('ignores malformed groups, other categories and unknown legacy units', () => {
    const invalid = [
      null,
      { setCount: 0, reps: 100, weightKg: 40.125 },
      { setCount: 2, reps: -1, weightKg: 40.125 },
      { setCount: 1, reps: 2.5, weightKg: 40.125 },
    ] as unknown as Activity['setGroups'];
    const rows = [
      session(null, invalid),
      {
        ...session(null, [{ setCount: 1, reps: 100, weightKg: 40.125 }]),
        activityType: ActivityType.BODYWEIGHT,
      },
      session(null, null),
    ];
    expect(goalsWithProgress([goal], rows, now)[0].currentValue).toBe(0);
  });

  it.each([GoalFocus.REP_VOLUME, GoalFocus.CONSISTENCY])(
    'marks preserved %s gym goals for review and does not recommend from them',
    (focus) => {
      const legacy = {
        ...goal,
        focus,
        metric: GoalMetric.ACTIVITY_COUNT,
        weightKg: null,
        isActive: false,
      };
      const progress = goalsWithProgress([legacy], activities, now);
      expect(progress[0]).toMatchObject({
        focus,
        target: 40,
        needsReview: true,
        currentValue: 0,
        percentage: 0,
      });
      expect(
        selectRecommendation(summarizeActivities(activities, now), progress)
          .recommendation,
      ).toBeNull();
      expect(
        selectRecommendation(summarizeActivities(activities, now), [
          { ...progress[0], isActive: true },
        ]).recommendation,
      ).toBeNull();
    },
  );

  it.each([
    [GoalFocus.SESSION_FREQUENCY, GoalMetric.ACTIVITY_COUNT, null],
    [GoalFocus.REPS_AT_WEIGHT, GoalMetric.REPS_AT_WEIGHT, 40.125],
    [GoalFocus.TARGET_WEIGHT, GoalMetric.WEIGHT, null],
  ] as const)(
    'uses predefined behind/completed messages for %s',
    (focus, metric, weightKg) => {
      const summary = summarizeActivities(activities, now);
      const behind = goalsWithProgress(
        [{ ...goal, focus, metric, weightKg, target: 1000 }],
        activities,
        now,
      );
      const recommendation = selectRecommendation(
        summary,
        behind,
      ).recommendation;
      expect(recommendation?.key).toBe(
        `gym_bench_press_${focus.toLowerCase()}_behind`,
      );
      expect(recommendation?.priority).toBe(40);
      const completed = goalsWithProgress(
        [{ ...goal, focus, metric, weightKg, target: 1 }],
        activities,
        now,
      );
      const recovery = selectRecommendation(summary, completed).recommendation;
      expect(recovery).toBeNull();
      expect(recommendation?.message).not.toMatch(/weekly/);
      if (focus === GoalFocus.REPS_AT_WEIGHT)
        expect(recommendation?.weightKg).toBe(40.125);
    },
  );
});

describe('gym migration safety (query runner mock; no database)', () => {
  it('only disables incompatible definitions, preserves targets, and includes selected weight in uniqueness', async () => {
    const query = jest.fn().mockResolvedValue(undefined);
    await new RefineGymGoals1789862400000().up({
      query,
    } as unknown as QueryRunner);
    const sql = query.mock.calls.map(([statement]: [string]) => statement);
    expect(sql[0]).toContain('ADD COLUMN "weightKg" double precision');
    expect(sql[1]).toContain('SET "isActive" = false');
    expect(sql[1]).toContain('"category" = \'GYM\'');
    expect(sql[1]).toContain('"focus" <> \'SESSION_FREQUENCY\'');
    expect(sql[1]).not.toMatch(/SET "(target|metric|focus|weightKg)"/);
    expect(sql[3]).toContain('COALESCE("weightKg", -1)');
    expect(sql.join(' ')).not.toMatch(/DELETE FROM|DROP TABLE/);
  });

  it('stops rollback before dropping fields when record-goal preservation guard fails', async () => {
    const query = jest
      .fn()
      .mockRejectedValue(new Error('record-based goals exist'));
    await expect(
      new RefineGymGoals1789862400000().down({
        query,
      } as unknown as QueryRunner),
    ).rejects.toThrow();
    expect(query).toHaveBeenCalledTimes(1);
  });
});
