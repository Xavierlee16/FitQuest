import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { QueryRunner } from 'typeorm';
import { Activity } from './activity.entity';
import { ActivityType, Exercise } from './activity.types';
import { validateActivityMetrics } from './activity.validation';
import { CreateActivityDto } from './dto/create-activity.dto';
import { deriveActivityRecords } from './activity-records';
import { deriveActivityAchievements } from './activity-achievements';
import { summarizeActivities } from './activity-summary';
import { goalsWithProgress } from '../goals/goal-progress';
import { Goal } from '../goals/goal.entity';
import { GoalCategory, GoalFocus, GoalMetric } from '../goals/goal.types';
import { selectRecommendation } from '../recommendations/recommendation-rules';
import { challengeHarness, catalogue } from '../../test/challenge-fixtures';
import { weeklyScore } from '../leaderboards/weekly-score';
import { WorkoutSessions1791245200000 } from '../database/migrations/1791245200000-workout-sessions';

const now = new Date(2026, 8, 23, 12);
const gym: CreateActivityDto = {
  activityType: ActivityType.GYM,
  date: '2026-09-22',
  exercises: [
    {
      exercise: Exercise.BENCH_PRESS,
      setGroups: [{ setCount: 3, reps: 10, weightKg: 40 }],
    },
    {
      exercise: Exercise.SQUAT,
      setGroups: [{ setCount: 2, reps: 8, weightKg: 80 }],
    },
  ],
};
const goal: Goal = {
  id: 1,
  category: GoalCategory.GYM,
  exercise: Exercise.BENCH_PRESS,
  focus: GoalFocus.REPS_AT_WEIGHT,
  metric: GoalMetric.REPS_AT_WEIGHT,
  weightKg: 40,
  target: 50,
  isActive: true,
  startDate: '2026-09-21',
  endDate: '2026-09-27',
};

describe('workout sessions', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
  });
  afterEach(() => jest.useRealTimers());
  it('counts one parent for XP, summary, leaderboard and category challenges, while preserving every exercise record', async () => {
    const h = challengeHarness();
    const saved = await h.activities.create(gym, 1);
    expect(h.state.rows).toHaveLength(1);
    expect((await h.activities.progression(1)).activityXp).toBe(20);
    expect(weeklyScore(h.state.rows, catalogue, [], now)).toBe(20);
    const summary = await h.activities.summary(1);
    expect(summary.totalActivities).toBe(1);
    expect(summary.categories[2].activityCount).toBe(1);
    expect(
      summary.categories[2].exercises
        .filter((row) => row.activityCount === 1)
        .map((row) => row.exercise),
    ).toEqual([Exercise.SQUAT, Exercise.BENCH_PRESS]);
    const joined = await h.challenges.join('gym-2', 1);
    expect(joined.challenges.find((row) => row.key === 'gym-2')).toMatchObject({
      currentValue: 1,
      status: 'JOINED',
    });
    const records = await h.activities.records(1);
    expect(
      records.gym.find((row) => row.exercise === Exercise.SQUAT)
        ?.heaviestWeightKg,
    ).toBe(80);
    expect(
      records.gym.find((row) => row.exercise === Exercise.BENCH_PRESS)
        ?.heaviestWeightKg,
    ).toBe(40);
    const achievements = await h.activities.achievements(1);
    expect(
      achievements.achievements.find(
        (row) => row.key === 'GENERAL_activities_5',
      )?.unlocked,
    ).toBe(false);
    expect(
      achievements.achievements.find((row) => row.key === 'GYM_SQUAT_80')
        ?.unlocked,
    ).toBe(true);
    await h.activities.create(gym, 1);
    expect(
      weeklyScore(h.state.rows, catalogue, [...h.store.joins.values()], now),
    ).toBe(90);
    await h.activities.remove(saved.id, 1);
    expect(
      weeklyScore(h.state.rows, catalogue, [...h.store.joins.values()], now),
    ).toBe(20);
  });
  it('filters goal windows, preserves per-exercise session totals and feeds recommendations', async () => {
    const h = challengeHarness();
    await h.activities.create(gym, 1);
    const progress = goalsWithProgress([goal], h.state.rows, now);
    expect(progress[0].currentValue).toBe(30);
    expect(
      selectRecommendation(summarizeActivities(h.state.rows, now), progress)
        ?.recommendation?.exercise,
    ).toBe(Exercise.BENCH_PRESS);
    const frequency = {
      ...goal,
      focus: GoalFocus.SESSION_FREQUENCY,
      metric: GoalMetric.ACTIVITY_COUNT,
      weightKg: null,
    };
    expect(
      goalsWithProgress([frequency], h.state.rows, now)[0].currentValue,
    ).toBe(1);
    expect(
      goalsWithProgress(
        [{ ...goal, startDate: '2026-09-23' }],
        h.state.rows,
        now,
      )[0].currentValue,
    ).toBe(0);
    expect(
      goalsWithProgress(
        [
          {
            ...goal,
            focus: GoalFocus.TARGET_WEIGHT,
            metric: GoalMetric.WEIGHT,
            weightKg: null,
          },
        ],
        h.state.rows,
        now,
      )[0].currentValue,
    ).toBe(40);
    await h.activities.update(
      h.state.rows[0].id,
      { exercises: [gym.exercises![1]] },
      1,
    );
    expect(goalsWithProgress([goal], h.state.rows, now)[0].currentValue).toBe(
      0,
    );
    expect((await h.activities.progression(1)).activityXp).toBe(15);
  });
  it('bodyweight exercises contribute distinct records and volume, never combined across exercises', () => {
    const row = {
      ...gym,
      activityType: ActivityType.BODYWEIGHT,
      exercise: null,
      setGroups: null,
      exercises: [
        { exercise: Exercise.PUSH_UP, setGroups: [{ setCount: 3, reps: 10 }] },
        { exercise: Exercise.PULL_UP, setGroups: [{ setCount: 2, reps: 5 }] },
      ],
    } as Activity;
    const records = deriveActivityRecords([row]);
    expect(
      records.bodyweight.find((item) => item.exercise === Exercise.PUSH_UP)
        ?.highestTotalRepsInSession,
    ).toBe(30);
    expect(
      records.bodyweight.find((item) => item.exercise === Exercise.PULL_UP)
        ?.highestTotalRepsInSession,
    ).toBe(10);
    const repGoal = {
      ...goal,
      category: GoalCategory.BODYWEIGHT,
      exercise: Exercise.PULL_UP,
      focus: GoalFocus.REP_VOLUME,
      metric: GoalMetric.REPS,
      weightKg: null,
    };
    expect(goalsWithProgress([repGoal], [row], now)[0].currentValue).toBe(10);
    expect(
      deriveActivityAchievements([row]).achievements.find(
        (item) => item.key === 'BODYWEIGHT_PULL_UP_25',
      )?.unlocked,
    ).toBe(false);
  });
  it('rejects empty, duplicate, wrong-category, mixed old/new and invalid nested metrics', async () => {
    expect(() => validateActivityMetrics(gym)).not.toThrow();
    for (const input of [
      { ...gym, exercises: [] },
      { ...gym, exercises: [gym.exercises![0], gym.exercises![0]] },
      { ...gym, exercise: Exercise.SQUAT },
      { ...gym, durationSeconds: 10 },
      {
        ...gym,
        exercises: [
          {
            exercise: Exercise.PUSH_UP,
            setGroups: [{ setCount: 1, reps: 10 }],
          },
        ],
      },
      { ...gym, exercises: [{ exercise: Exercise.SQUAT, setGroups: [] }] },
      { ...gym, activityType: ActivityType.CARDIO },
      {
        ...gym,
        activityType: ActivityType.BODYWEIGHT,
        exercises: [
          {
            exercise: Exercise.PUSH_UP,
            setGroups: [{ setCount: 1, reps: 5, weightKg: 0 }],
          },
        ],
      },
    ])
      expect(() => validateActivityMetrics(input)).toThrow();
    const errors = await validate(
      plainToInstance(CreateActivityDto, {
        ...gym,
        exercises: [{ ...gym.exercises![0], userId: 99 }],
      }),
      { whitelist: true, forbidNonWhitelisted: true },
    );
    expect(errors.length).toBeGreaterThan(0);
  });
  it('migration only adds a nullable field; legacy rows retain separate session identity', async () => {
    const query = jest.fn().mockResolvedValue([]);
    await new WorkoutSessions1791245200000().up({
      query,
    } as unknown as QueryRunner);
    expect(query.mock.calls.flat().join(' ')).not.toMatch(/UPDATE|DELETE|DROP/);
    const legacy = {
      activityType: ActivityType.GYM,
      exercise: Exercise.SQUAT,
      setGroups: [{ setCount: 1, reps: 8, weightKg: 50 }],
      date: '2026-09-22',
    } as Activity;
    expect(summarizeActivities([legacy, legacy], now).totalActivities).toBe(2);
    expect(
      deriveActivityRecords([legacy]).gym.find(
        (row) => row.exercise === Exercise.SQUAT,
      )?.heaviestWeightKg,
    ).toBe(50);
  });
});
