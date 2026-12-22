import { useTestUser } from './test-user.stub';
import type { selectRecommendation } from '../src/recommendations/recommendation-rules';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { Activity } from '../src/activities/activity.entity';
import { Goal } from '../src/goals/goal.entity';
import { GoalCategory, GoalFocus, GoalMetric } from '../src/goals/goal.types';
import { RecommendationsModule } from '../src/recommendations/recommendations.module';

describe('Recommendations HTTP (mocked repositories)', () => {
  let app: INestApplication<App>;
  const activities = { find: jest.fn() };
  const goals = { find: jest.fn() };
  beforeEach(async () => {
    activities.find.mockResolvedValue([]);
    goals.find.mockResolvedValue([]);
    const module = await Test.createTestingModule({
      imports: [RecommendationsModule],
    })
      .overrideProvider(getRepositoryToken(Activity))
      .useValue(activities)
      .overrideProvider(getRepositoryToken(Goal))
      .useValue(goals)
      .compile();
    app = module.createNestApplication();
    useTestUser(app);
    await app.init();
  });
  afterEach(async () => {
    await app.close();
  });

  it('returns one predefined recommendation with matching goal context', async () => {
    goals.find.mockResolvedValue([
      {
        id: 5,
        startDate: '2000-01-01',
        endDate: '2999-01-01',
        category: GoalCategory.GENERAL,
        focus: GoalFocus.CONSISTENCY,
        exercise: null,
        metric: GoalMetric.ACTIVITY_COUNT,
        target: 3,
        isActive: true,
      },
    ]);
    await request(app.getHttpServer())
      .get('/recommendations')
      .expect(200)
      .expect((response) => {
        const body = response.body as ReturnType<typeof selectRecommendation>;
        expect(Object.keys(body).sort()).toEqual(['recommendation', 'week']);
        expect(body.week.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(body.week.endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(typeof body.week.timeZone).toBe('string');
        expect(body.recommendation).toEqual({
          key: 'general_weekly_consistency_behind',
          title: 'Activity target · Consistency: Make time for another session',
          message:
            'Activity target: You are below your goal activity target. Plan another session before your deadline. Choose a manageable session that fits your regular routine.',
          category: 'GENERAL',
          focus: 'CONSISTENCY',
          priority: 80,
          goalId: 5,
          exercise: null,
        });
      });
  });

  it('prefers unmet weekly advice over an old completed gym target without changing goal progress', async () => {
    activities.find.mockResolvedValue([
      {
        activityType: 'GYM',
        exercise: 'BENCH_PRESS',
        date: '2000-01-01',
        setGroups: [{ setCount: 1, reps: 5, weightKg: 60 }],
      },
    ]);
    const completed = {
      id: 1,
      startDate: '2000-01-01',
      endDate: '2999-01-01',
      category: GoalCategory.GYM,
      exercise: 'BENCH_PRESS',
      focus: GoalFocus.TARGET_WEIGHT,
      metric: GoalMetric.WEIGHT,
      target: 40,
      weightKg: null,
      isActive: true,
    };
    const weekly = {
      id: 2,
      startDate: '2026-01-01',
      endDate: '2999-01-01',
      category: GoalCategory.GENERAL,
      exercise: null,
      focus: GoalFocus.CONSISTENCY,
      metric: GoalMetric.ACTIVITY_COUNT,
      target: 3,
      weightKg: null,
      isActive: true,
    };
    goals.find.mockResolvedValue([completed, weekly]);
    await request(app.getHttpServer())
      .get('/recommendations')
      .expect(200)
      .expect((response) => {
        const body = response.body as ReturnType<typeof selectRecommendation>;
        expect(body.recommendation?.goalId).toBe(2);
      });
    goals.find.mockResolvedValue([completed]);
    await request(app.getHttpServer())
      .get('/recommendations')
      .expect(200)
      .expect((response) => {
        const body = response.body as ReturnType<typeof selectRecommendation>;
        expect(body.recommendation).toBeNull();
      });
  });

  it('returns null when no active goal matches', async () => {
    await request(app.getHttpServer())
      .get('/recommendations')
      .expect(200)
      .expect((response) => {
        expect(response.body).toEqual(
          expect.objectContaining({ recommendation: null }),
        );
      });
  });
});
