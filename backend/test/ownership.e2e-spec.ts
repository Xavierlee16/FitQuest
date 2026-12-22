import { attachGoalTransaction } from './goal-transaction.stub';
import {
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { AuthModule } from '../src/auth/auth.module';
import { SupabaseTokenService } from '../src/auth/supabase-token.service';
import { FitQuestUser } from '../src/auth/user.entity';
import { ActivitiesModule } from '../src/activities/activities.module';
import { Activity } from '../src/activities/activity.entity';
import { GoalsModule } from '../src/goals/goals.module';
import { Goal } from '../src/goals/goal.entity';
import { ChallengesModule } from '../src/challenges/challenges.module';
import { RecommendationsModule } from '../src/recommendations/recommendations.module';
import { attachChallengeStore } from './challenge-store.stub';
import { catalogue } from './challenge-fixtures';
import { ownedRepository } from './owned-repository.stub';

// All identities and repositories are synthetic; the real global guard and controllers run.
describe('authenticated ownership HTTP', () => {
  let app: INestApplication<App>;
  let activities: ReturnType<typeof ownedRepository>;
  let goals: ReturnType<typeof ownedRepository>;
  let users: ReturnType<typeof ownedRepository>;
  let store: ReturnType<typeof attachChallengeStore>;
  const identities: Record<string, string> = {
    alice: '11111111-1111-4111-8111-111111111111',
    bob: '22222222-2222-4222-8222-222222222222',
  };
  const today = () => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };
  const activity = () => ({
    activityType: 'CARDIO',
    exercise: 'RUNNING',
    date: today(),
    distanceKm: 10,
    durationSeconds: 3600,
  });
  const goal = () => ({
    category: 'GENERAL',
    exercise: null,
    metric: 'activityCount',
    focus: 'CONSISTENCY',
    target: 2,
    startDate: today(),
    endDate: today(),
  });
  beforeEach(async () => {
    activities = ownedRepository([{ id: 90, userId: null, ...activity() }]);
    goals = ownedRepository();
    users = ownedRepository();
    store = attachChallengeStore(activities, catalogue);
    attachGoalTransaction(goals, activities);
    const module = await Test.createTestingModule({
      imports: [
        AuthModule,
        ActivitiesModule,
        GoalsModule,
        ChallengesModule,
        RecommendationsModule,
      ],
    })
      .overrideProvider(SupabaseTokenService)
      .useValue({
        verify: (token: string) => {
          if (!identities[token]) throw new UnauthorizedException();
          return Promise.resolve(identities[token]);
        },
      })
      .overrideProvider(getRepositoryToken(FitQuestUser))
      .useValue(users)
      .overrideProvider(getRepositoryToken(Activity))
      .useValue(activities)
      .overrideProvider(getRepositoryToken(Goal))
      .useValue(goals)
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });
  afterEach(async () => {
    await app.close();
  });

  it('rejects missing, invalid and malformed tokens before accessing data', async () => {
    for (const path of [
      '/activities',
      '/activities/summary',
      '/activities/records',
      '/activities/achievements',
      '/activities/streaks',
      '/activities/progression',
      '/goals',
      '/recommendations',
      '/challenges',
      '/profile',
    ]) {
      await request(app.getHttpServer()).get(path).expect(401);
      await request(app.getHttpServer())
        .get(path)
        .set('Authorization', 'Bearer invalid')
        .expect(401);
    }
    await request(app.getHttpServer())
      .post('/activities')
      .send(activity())
      .expect(401);
    expect(users.rows).toHaveLength(0);
    expect(activities.find).not.toHaveBeenCalled();
  });

  it('never accepts an owner from the client and hides unowned and other-user activities', async () => {
    const server = app.getHttpServer();
    for (const path of ['/activities', '/goals', '/challenges/run-10km/join']) {
      await request(server)
        .post(path)
        .set('Authorization', 'Bearer alice')
        .send({
          ...(path === '/activities'
            ? activity()
            : path === '/goals'
              ? goal()
              : {}),
          userId: 2,
        })
        .expect(400);
    }
    const saved = await request(server)
      .post('/activities')
      .set('Authorization', 'Bearer alice')
      .send(activity())
      .expect(201);
    const id = (saved.body as Activity).id;
    await request(server)
      .get('/activities')
      .set('Authorization', 'Bearer bob')
      .expect(200)
      .expect([]);
    for (const foreignId of [id, 90]) {
      await request(server)
        .patch(`/activities/${foreignId}`)
        .set('Authorization', 'Bearer bob')
        .send({ notes: 'stolen' })
        .expect(404);
      await request(server)
        .delete(`/activities/${foreignId}`)
        .set('Authorization', 'Bearer bob')
        .expect(404);
    }
    await request(server)
      .patch(`/activities/${id}`)
      .set('Authorization', 'Bearer alice')
      .send({ userId: 2 })
      .expect(400);
    await request(server)
      .get('/activities')
      .set('Authorization', 'Bearer alice')
      .expect(200)
      .expect((res) => expect(res.body).toHaveLength(1));
    await request(server)
      .delete(`/activities/${id}`)
      .set('Authorization', 'Bearer alice')
      .expect(200);
    expect(activities.rows).toHaveLength(1); // Legacy row is untouched.
  });

  it('isolates every derived view, challenge joins and goal progress between two users', async () => {
    const server = app.getHttpServer();
    await request(server)
      .post('/activities')
      .set('Authorization', 'Bearer alice')
      .send(activity())
      .expect(201);
    for (const user of ['alice', 'bob']) {
      await request(server)
        .post('/goals')
        .set('Authorization', `Bearer ${user}`)
        .send(goal())
        .expect(201);
      await Promise.all(
        [1, 2, 3].map(() =>
          request(server)
            .post('/challenges/run-10km/join')
            .set('Authorization', `Bearer ${user}`)
            .send({})
            .expect(201),
        ),
      );
    }
    expect(store.joins.size).toBe(2);
    for (const [user, count] of [
      ['alice', 1],
      ['bob', 0],
    ] as const) {
      const get = (path: string) =>
        request(server)
          .get(path)
          .set('Authorization', `Bearer ${user}`)
          .expect(200);
      await get('/activities/summary').expect((res) =>
        expect(res.body).toMatchObject({ totalActivities: count }),
      );
      await get('/activities/progression').expect((res) =>
        expect(res.body).toMatchObject({
          activityXp: count * 20,
          challengeXp: count * 50,
          totalXp: count * 70,
        }),
      );
      await get('/activities/streaks').expect((res) =>
        expect(res.body).toMatchObject({
          currentStreak: count,
          longestStreak: count,
        }),
      );
      await get('/activities/records').expect((res) =>
        expect(
          (
            res.body as {
              cardio: { milestones: { completionCount: number }[] }[];
            }
          ).cardio[0].milestones[1].completionCount,
        ).toBe(count),
      );
      await get('/activities/achievements').expect((res) =>
        expect(
          (
            res.body as { achievements: { key: string; unlocked: boolean }[] }
          ).achievements.find((item) => item.key === 'GENERAL_activities_1')
            ?.unlocked,
        ).toBe(Boolean(count)),
      );
      await get('/goals').expect((res) =>
        expect(res.body).toEqual([
          expect.objectContaining({ currentValue: count }),
        ]),
      );
      await get('/recommendations').expect((res) =>
        expect(
          (res.body as { recommendation: { goalId: number } }).recommendation
            .goalId,
        ).toBe(user === 'alice' ? 1 : 2),
      );
      await get('/challenges').expect((res) =>
        expect(
          (res.body as { challenges: { status: string }[] }).challenges[0]
            .status,
        ).toBe(count ? 'COMPLETED' : 'JOINED'),
      );
    }
  });

  it('prevents cross-user goal reads, edits, deletes and finishing', async () => {
    const server = app.getHttpServer();
    await request(server)
      .post('/goals')
      .set('Authorization', 'Bearer alice')
      .send(goal())
      .expect(201);
    await request(server)
      .get('/goals/1')
      .set('Authorization', 'Bearer bob')
      .expect(404);
    await request(server)
      .patch('/goals/1')
      .set('Authorization', 'Bearer bob')
      .send({ target: 99 })
      .expect(404);
    await request(server)
      .delete('/goals/1')
      .set('Authorization', 'Bearer bob')
      .expect(404);
    await request(server)
      .post('/goals/1/finish')
      .set('Authorization', 'Bearer bob')
      .send({})
      .expect(201)
      .expect({ result: null });
    expect(goals.rows).toHaveLength(1);
    await request(server)
      .delete('/goals/1')
      .set('Authorization', 'Bearer alice')
      .expect(200);
    expect(activities.rows).toHaveLength(1);
  });

  it('provisions one profile per identity and enforces unique normalized usernames', async () => {
    const server = app.getHttpServer();
    await Promise.all(
      [1, 2, 3].map(() =>
        request(server)
          .get('/profile')
          .set('Authorization', 'Bearer alice')
          .expect(200),
      ),
    );
    expect(users.rows).toHaveLength(1);
    await request(server)
      .patch('/profile')
      .set('Authorization', 'Bearer alice')
      .send({ username: '  Athlete_One  ' })
      .expect(200)
      .expect((res) =>
        expect(res.body).toMatchObject({ username: 'athlete_one' }),
      );
    await request(server)
      .patch('/profile')
      .set('Authorization', 'Bearer bob')
      .send({ username: 'ATHLETE_ONE' })
      .expect(409);
    await request(server)
      .patch('/profile')
      .set('Authorization', 'Bearer bob')
      .send({ username: 'ok_name', userId: 1 })
      .expect(400);
    await request(server)
      .patch('/profile')
      .set('Authorization', 'Bearer bob')
      .send({ username: '<script>' })
      .expect(400);
    await request(server)
      .get('/profile')
      .set('Authorization', 'Bearer alice')
      .expect(200)
      .expect((res) => {
        expect(res.body).toMatchObject({ username: 'athlete_one' });
        expect(res.body).not.toHaveProperty('supabaseAuthUserId');
      });
  });
});
