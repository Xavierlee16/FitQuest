import { useTestUser } from './test-user.stub';
import { attachChallengeStore } from './challenge-store.stub';
import { GoalsModule } from '../src/goals/goals.module';
import { RecommendationsModule } from '../src/recommendations/recommendations.module';
import { Goal } from '../src/goals/goal.entity';
import { GoalCategory, GoalFocus, GoalMetric } from '../src/goals/goal.types';
import type { ActivityRecords } from '../src/activities/activity-records';
import type { deriveActivityAchievements } from '../src/activities/activity-achievements';
import type { deriveActivityProgression } from '../src/activities/activity-progression';
import type { goalsWithProgress } from '../src/goals/goal-progress';
import type { selectRecommendation } from '../src/recommendations/recommendation-rules';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ActivitiesModule } from '../src/activities/activities.module';
import { Activity } from '../src/activities/activity.entity';
import { ActivityType, Exercise } from '../src/activities/activity.types';
import { AppController } from '../src/app.controller';
import { AppService } from '../src/app.service';

describe('HTTP API (mocked repository)', () => {
  let app: INestApplication<App>;
  const input = {
    activityType: ActivityType.CARDIO,
    exercise: Exercise.RUNNING,
    date: '2020-01-01',
    durationSeconds: 1800,
    distanceKm: 5,
  };
  it('saves and edits nested workouts, rejects invalid nested data and keeps one activity identity', async () => {
    const server = app.getHttpServer();
    const session = {
      activityType: 'GYM',
      date: '2020-01-01',
      exercises: [
        {
          exercise: 'SQUAT',
          setGroups: [{ setCount: 3, reps: 8, weightKg: 60 }],
        },
        {
          exercise: 'BENCH_PRESS',
          setGroups: [{ setCount: 2, reps: 10, weightKg: 40 }],
        },
      ],
    };
    const created = await request(server)
      .post('/activities')
      .send(session)
      .expect(201);
    const id = (created.body as Activity).id;
    expect((created.body as Activity).exercises).toHaveLength(2);
    await request(server)
      .patch('/activities/' + id)
      .send({ exercises: [] })
      .expect(400);
    await request(server)
      .post('/activities')
      .send({ ...session, exercises: [{ ...session.exercises[0], userId: 2 }] })
      .expect(400);
    await request(server)
      .post('/activities')
      .send({
        ...session,
        exercises: [
          {
            exercise: 'SQUAT',
            setGroups: [{ setCount: 0, reps: 2, weightKg: 1 }],
          },
        ],
      })
      .expect(400);
    await request(server)
      .patch('/activities/' + id)
      .send({ exercises: [session.exercises[1]] })
      .expect(200);
    const history = await request(server).get('/activities').expect(200);
    expect(history.body as Activity[]).toHaveLength(1);
    const progression = await request(server)
      .get('/activities/progression')
      .expect(200);
    expect(progression.body as object).toMatchObject({ activityXp: 15 });
    // Changing category explicitly clears all incompatible session metrics.
    await request(server)
      .patch('/activities/' + id)
      .send({
        activityType: 'CARDIO',
        exercise: 'WALKING',
        exercises: null,
        setGroups: null,
        steps: 100,
      })
      .expect(200);
    await request(server)
      .delete('/activities/' + id)
      .expect(200);
  });
  it('rejects client-controlled scoring timestamps and preserves logging time on date edits', async () => {
    const server = app.getHttpServer();
    for (const field of ['loggedAt', 'legacyScoringDate']) {
      await request(server)
        .post('/activities')
        .send({ ...input, [field]: '2020-01-01' })
        .expect(400);
    }
    const created = await request(server)
      .post('/activities')
      .send(input)
      .expect(201);
    const row = created.body as { id: number; loggedAt: string };
    for (const field of ['loggedAt', 'legacyScoringDate']) {
      await request(server)
        .patch('/activities/' + row.id)
        .send({ [field]: '2020-01-01' })
        .expect(400);
    }
    const edited = await request(server)
      .patch('/activities/' + row.id)
      .send({ date: '2020-01-02' })
      .expect(200);
    expect((edited.body as { loggedAt: string }).loggedAt).toBe(row.loggedAt);
  });
  it('rejects unsafe metrics and out-of-range PostgreSQL IDs with 400 responses', async () => {
    const server = app.getHttpServer();
    await request(server)
      .post('/activities')
      .send({ ...input, durationSeconds: Number.MAX_SAFE_INTEGER + 1 })
      .expect(400);
    await request(server)
      .post('/activities')
      .send({
        activityType: 'CARDIO',
        exercise: 'WALKING',
        date: input.date,
        steps: 2147483648,
      })
      .expect(400);
    const saved = await request(server)
      .post('/activities')
      .send(input)
      .expect(201);
    await request(server)
      .patch('/activities/' + (saved.body as Activity).id)
      .send({ durationSeconds: Number.MAX_SAFE_INTEGER + 1 })
      .expect(400);
    await request(server)
      .patch('/activities/2147483648')
      .send({ notes: 'synthetic' })
      .expect(400);
    await request(server).delete('/activities/9007199254740992').expect(400);
    await request(server).get('/goals/2147483648').expect(400);
    await request(server).post('/goals/2147483648/finish').expect(400);
  });
  beforeEach(async () => {
    let rows: Activity[] = [];
    let nextId = 1;
    const repository = {
      find: () => Promise.resolve(rows),
      count: () => Promise.resolve(rows.length),
      findOneBy: ({ id }: { id: number }) =>
        Promise.resolve(rows.find((row) => row.id === id) ?? null),
      create: (activity: Activity) => activity,
      save: (activity: Activity) => {
        const saved = { ...activity, id: nextId++ };
        rows.push(saved);
        return Promise.resolve(saved);
      },
      update: (
        { id }: { id: number; userId: number },
        patch: Partial<Activity>,
      ) => {
        const row = rows.find((row) => row.id === id);
        if (row) Object.assign(row, patch);
        return Promise.resolve({ affected: row ? 1 : 0 });
      },
      delete: ({ id }: { id: number; userId: number }) => {
        const affected = rows.filter((row) => row.id === id).length;
        rows = rows.filter((row) => row.id !== id);
        return Promise.resolve({ affected });
      },
    };
    attachChallengeStore(repository);
    const module = await Test.createTestingModule({
      imports: [ActivitiesModule, GoalsModule, RecommendationsModule],
      controllers: [AppController],
      providers: [AppService],
    })
      .overrideProvider(getRepositoryToken(Activity))
      .useValue(repository)
      .overrideProvider(getRepositoryToken(Goal))
      .useValue({
        find: () =>
          Promise.resolve([
            {
              id: 1,
              startDate: '2026-01-01',
              endDate: '2999-01-01',
              category: GoalCategory.GENERAL,
              exercise: null,
              focus: GoalFocus.CONSISTENCY,
              metric: GoalMetric.ACTIVITY_COUNT,
              target: 1,
              weightKg: null,
              isActive: true,
            },
          ]),
      })
      .compile();
    app = module.createNestApplication();
    useTestUser(app);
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

  it('propagates create, metric/date edits and deletion through every derived endpoint', async () => {
    const server = app.getHttpServer();
    async function verify(
      count: number,
      weekly: number,
      distance: number | null,
    ) {
      const history = await request(server).get('/activities').expect(200);
      expect(history.body).toHaveLength(count);
      await request(server)
        .get('/activities/summary')
        .expect(200)
        .expect((response) => {
          expect(response.body).toEqual(
            expect.objectContaining({ totalActivities: weekly }),
          );
        });
      const records = (
        await request(server).get('/activities/records').expect(200)
      ).body as ActivityRecords;
      expect(
        records.cardio[0].milestones
          .filter((value) => value.completionCount > 0)
          .map((value) => value.distanceKm),
      ).toEqual(distance === null ? [] : [distance]);
      const goals = (await request(server).get('/goals').expect(200))
        .body as ReturnType<typeof goalsWithProgress>;
      expect(goals[0].currentValue).toBe(weekly);
      const advice = (await request(server).get('/recommendations').expect(200))
        .body as ReturnType<typeof selectRecommendation>;
      expect(advice.recommendation?.key ?? null).toBe(
        weekly ? null : 'general_weekly_consistency_behind',
      );
      const progression = (
        await request(server).get('/activities/progression').expect(200)
      ).body as ReturnType<typeof deriveActivityProgression>;
      expect(progression.totalXp).toBe(count * 20);
      expect(progression.activityXp).toBe(count * 20);
      expect(progression).not.toHaveProperty('achievementXp');
      const achievements = (
        await request(server).get('/activities/achievements').expect(200)
      ).body as ReturnType<typeof deriveActivityAchievements>;
      expect(
        achievements.achievements
          .filter((value) => value.unlocked)
          .map((value) => value.key),
      ).toEqual(
        count ? ['GENERAL_activities_1', `CARDIO_RUNNING_${distance}`] : [],
      );
    }
    await verify(0, 0, null);
    await request(server)
      .post('/activities')
      .send({ ...input, date: new Date().toISOString() })
      .expect(201);
    await verify(1, 1, 5);
    await request(server)
      .patch('/activities/1')
      .send({ distanceKm: 10, date: '2000-01-01' })
      .expect(200);
    await verify(1, 0, 10);
    await request(server).delete('/activities/1').expect(200);
    await verify(0, 0, null);
  });

  it('rejects client reward fields and derives stable XP through repeated reads', async () => {
    const server = app.getHttpServer();
    await request(server)
      .post('/activities')
      .send({ ...input, xp: 999, sourceKey: 'fake', sourceType: 'ACHIEVEMENT' })
      .expect(400);
    await request(server)
      .get('/activities/progression')
      .expect(200)
      .expect((response) => {
        expect(response.body).toMatchObject({ totalXp: 0, challengeXp: 0 });
      });
    await request(server).post('/activities').send(input).expect(201);
    await request(server).patch('/activities/1').send({ xp: 999 }).expect(400);
    for (let i = 0; i < 3; i++) {
      await request(server)
        .get('/activities/progression')
        .expect(200)
        .expect((response) => {
          expect(response.body).toMatchObject({
            totalXp: 20,
            activityXp: 20,
            challengeXp: 0,
          });
        });
    }
    await request(server)
      .patch('/activities/1')
      .send({ distanceKm: 1 })
      .expect(200);
    await request(server)
      .get('/activities/progression')
      .expect(200)
      .expect((response) => {
        expect(response.body).toMatchObject({ totalXp: 15, challengeXp: 0 });
      });
    await request(server).delete('/activities/1').expect(200);
    await request(server)
      .get('/activities/progression')
      .expect(200)
      .expect((response) => {
        expect(response.body).toMatchObject({ totalXp: 0, challengeXp: 0 });
      });
    await request(server).post('/activities').send(input).expect(201);
    await request(server)
      .get('/activities/progression')
      .expect(200)
      .expect((response) => {
        expect(response.body).toMatchObject({
          totalXp: 20,
          challengeXp: 0,
        });
      });
  });

  it('preserves CRUD and derives pace after partial updates', async () => {
    const server = app.getHttpServer();
    await request(server).get('/').expect(200).expect('Hello World!');
    await request(server)
      .post('/activities')
      .send(input)
      .expect(201)
      .expect((response) => {
        expect(response.body).toMatchObject({
          userId: 1,
          id: 1,
          ...input,
          steps: null,
          setGroups: null,
          exercises: null,
          notes: '',
          legacyActivityType: null,
          legacyDuration: null,
          legacyDistance: null,
          pace: 6,
          legacyScoringDate: null,
        });
        expect((response.body as Activity).loggedAt).toEqual(
          expect.any(String),
        );
      });
    await request(server)
      .patch('/activities/1')
      .send({ durationSeconds: 2400 })
      .expect(200)
      .expect((response) => {
        expect(response.body).toEqual(
          expect.objectContaining({
            durationSeconds: 2400,
            distanceKm: 5,
            pace: 8,
          }),
        );
      });
    await request(server).patch('/activities/1').send({}).expect(200);
    await request(server)
      .get('/activities')
      .expect(200)
      .expect((response) => {
        expect(response.body).toHaveLength(1);
      });
    await request(server)
      .delete('/activities/1')
      .expect(200)
      .expect((response) => {
        expect(response.body).toEqual(
          expect.objectContaining({ id: 1, pace: 8 }),
        );
      });
    await request(server).get('/activities').expect(200).expect([]);
    await request(server).delete('/activities/1').expect(404);
    await request(server)
      .patch('/activities/99')
      .send({ notes: 'Missing' })
      .expect(404);
    await request(server).delete('/activities/invalid').expect(400);
    await request(server)
      .post('/activities')
      .send(input)
      .expect(201)
      .expect((response) => {
        expect(response.body).toEqual(expect.objectContaining({ id: 2 }));
      });
  });

  it('accepts walking, bodyweight and gym setGroups and replaces the whole setGroups array', async () => {
    const server = app.getHttpServer();
    await request(server)
      .post('/activities')
      .send({
        activityType: 'CARDIO',
        exercise: 'WALKING',
        date: input.date,
        steps: 500,
      })
      .expect(201);
    await request(server)
      .post('/activities')
      .send({
        activityType: 'BODYWEIGHT',
        exercise: 'PUSH_UP',
        date: input.date,
        setGroups: [
          { setCount: 3, reps: 10 },
          { setCount: 2, reps: 8 },
        ],
      })
      .expect(201);
    await request(server)
      .post('/activities')
      .send({
        activityType: 'GYM',
        exercise: 'SQUAT',
        date: input.date,
        setGroups: [
          { setCount: 3, reps: 10, weightKg: 40 },
          { setCount: 1, reps: 3, weightKg: 50 },
        ],
      })
      .expect(201);
    await request(server)
      .patch('/activities/3')
      .send({ setGroups: [{ setCount: 1, reps: 8, weightKg: 30 }] })
      .expect(200)
      .expect((response) => {
        expect(response.body).toEqual(
          expect.objectContaining({
            setGroups: [{ setCount: 1, reps: 8, weightKg: 30 }],
            pace: null,
          }),
        );
      });
  });

  it('enforces final units and precision on POST and PATCH', async () => {
    const server = app.getHttpServer();
    await request(server)
      .post('/activities')
      .send({ ...input, distanceKm: 1.005 })
      .expect(400);
    await request(server)
      .post('/activities')
      .send({ ...input, duration: 30 })
      .expect(400);
    await request(server)
      .post('/activities')
      .send({ ...input, distanceKm: 1.15 })
      .expect(201)
      .expect((response) => {
        expect(response.body).toEqual(
          expect.objectContaining({
            durationSeconds: 1800,
            distanceKm: 1.15,
            pace: 1800 / 60 / 1.15,
          }),
        );
      });
    await request(server)
      .patch('/activities/1')
      .send({ distanceKm: 1.005 })
      .expect(400);
    const gym = {
      activityType: 'GYM',
      exercise: 'SQUAT',
      date: input.date,
      setGroups: [{ setCount: 1, reps: 5, weightKg: 0 }],
    };
    await request(server).post('/activities').send(gym).expect(201);
    await request(server)
      .patch('/activities/2')
      .send({ setGroups: [{ setCount: 1, reps: 5, weightKg: -1 }] })
      .expect(400);
    await request(server)
      .patch('/activities/2')
      .send({ setGroups: [{ setCount: 1, reps: 5, weight: 10 }] })
      .expect(400);
    await request(server)
      .patch('/activities/2')
      .send({ setGroups: [] })
      .expect(400);
    await request(server)
      .post('/activities')
      .send({ ...gym, activityType: 'BODYWEIGHT', exercise: 'PUSH_UP' })
      .expect(400);
  });

  it('requires whole seconds while retaining decimal distance and weight', async () => {
    const server = app.getHttpServer();
    await request(server)
      .post('/activities')
      .send({ ...input, durationSeconds: 60.5 })
      .expect(400);
    await request(server)
      .post('/activities')
      .send({ ...input, durationSeconds: 61, distanceKm: 1.25 })
      .expect(201);
    await request(server)
      .patch('/activities/1')
      .send({ durationSeconds: 61.5 })
      .expect(400);
    await request(server)
      .patch('/activities/1')
      .send({ durationSeconds: 120 })
      .expect(200)
      .expect((response) => {
        expect(response.body).toEqual(
          expect.objectContaining({ durationSeconds: 120, distanceKm: 1.25 }),
        );
      });
    await request(server)
      .post('/activities')
      .send({
        activityType: 'GYM',
        exercise: 'SQUAT',
        date: input.date,
        setGroups: [{ setCount: 3, reps: 5, weightKg: 20.125 }],
      })
      .expect(201);
  });

  it('serves a derived summary and reflects CRUD changes', async () => {
    const server = app.getHttpServer();
    await request(server)
      .get('/activities/summary')
      .expect(200)
      .expect((response) => {
        expect(response.body).toEqual(
          expect.objectContaining({ totalActivities: 0 }),
        );
      });
    await request(server)
      .post('/activities')
      .send({ ...input, date: new Date().toISOString() })
      .expect(201);
    await request(server)
      .get('/activities/summary')
      .expect(200)
      .expect((response) => {
        expect(response.body).toEqual(
          expect.objectContaining({ totalActivities: 1 }),
        );
      });
    await request(server).delete('/activities/1').expect(200);
    await request(server)
      .get('/activities/summary')
      .expect(200)
      .expect((response) => {
        expect(response.body).toEqual(
          expect.objectContaining({ totalActivities: 0 }),
        );
      });
  });

  it('rejects missing, incompatible, nested and unknown fields', async () => {
    const server = app.getHttpServer();
    for (const patch of [
      { exercise: null },
      { exercise: 'SQUAT' },
      { distanceKm: null },
      { distanceKm: 0 },
      { steps: 1 },
      { pace: 6 },
      { legacyActivityType: 'STRENGTH' },
      { date: '2999-01-01' },
    ])
      await request(server)
        .post('/activities')
        .send({ ...input, ...patch })
        .expect(400);
    await request(server)
      .post('/activities')
      .send({
        activityType: 'GYM',
        exercise: 'SQUAT',
        date: input.date,
        setGroups: [{ setCount: 1, reps: 3, weightKg: 30, extra: true }],
      })
      .expect(400);
    await request(server).post('/activities').send(input).expect(201);
    await request(server)
      .patch('/activities/1')
      .send({ distanceKm: null })
      .expect(400);
    await request(server)
      .patch('/activities/1')
      .send({ activityType: 'GYM' })
      .expect(400);
    await request(server)
      .patch('/activities/1')
      .send({
        exercise: 'WALKING',
        steps: 500,
        durationSeconds: null,
        distanceKm: null,
      })
      .expect(200);
  });
});
