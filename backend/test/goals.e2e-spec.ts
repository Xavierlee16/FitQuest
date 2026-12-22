import { attachGoalTransaction } from './goal-transaction.stub';
import { useTestUser } from './test-user.stub';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { GoalsModule } from '../src/goals/goals.module';
import { Goal } from '../src/goals/goal.entity';
import { Activity } from '../src/activities/activity.entity';

const dates = { startDate: '2000-01-01', endDate: '2999-01-01' };

describe('Goals HTTP API (mocked repositories)', () => {
  let app: INestApplication<App>;
  let activityRows: Activity[];
  beforeEach(async () => {
    activityRows = [];
    let rows: Goal[] = [];
    let nextId = 1;
    function check(candidate: Goal) {
      if (
        candidate.isActive &&
        rows.some(
          (row) =>
            row.id !== candidate.id &&
            row.isActive &&
            row.category === candidate.category &&
            row.exercise === candidate.exercise &&
            row.metric === candidate.metric &&
            row.focus === candidate.focus &&
            row.weightKg === candidate.weightKg,
        )
      ) {
        throw new QueryFailedError(
          'mock unique index',
          [],
          Object.assign(new Error('duplicate'), {
            code: '23505',
            constraint: 'UQ_active_goal_definition',
          }),
        );
      }
    }
    const repository = {
      find: () => Promise.resolve(rows),
      findOneBy: ({ id }: { id: number }) =>
        Promise.resolve(rows.find((row) => row.id === id) ?? null),
      create: (value: Goal) => value,
      save: (value: Goal) => {
        const row = { ...value, id: nextId++ };
        check(row);
        rows.push(row);
        return Promise.resolve(row);
      },
      update: (
        { id }: { id: number; userId: number },
        patch: Partial<Goal>,
      ) => {
        const row = rows.find((value) => value.id === id);
        if (row) {
          check({ ...row, ...patch });
          Object.assign(row, patch);
        }
        return Promise.resolve({ affected: row ? 1 : 0 });
      },
      delete: (criteria: number | { id: number }) => {
        const id = typeof criteria === 'number' ? criteria : criteria.id;
        const affected = rows.filter((row) => row.id === id).length;
        rows = rows.filter((row) => row.id !== id);
        return Promise.resolve({ affected });
      },
    };
    const activities = { find: () => Promise.resolve(activityRows) };
    attachGoalTransaction(repository, activities);
    const module = await Test.createTestingModule({ imports: [GoalsModule] })
      .overrideProvider(getRepositoryToken(Goal))
      .useValue(repository)
      .overrideProvider(getRepositoryToken(Activity))
      .useValue(activities)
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
  it('returns completion/expiration once and deletes only the goal', async () => {
    activityRows = [
      {
        id: 1,
        activityType: 'CARDIO',
        exercise: 'RUNNING',
        date: '2000-01-01',
        distanceKm: 5,
        durationSeconds: 600,
        steps: null,
        setGroups: null,
      },
    ] as Activity[];
    const server = app.getHttpServer();
    const input = {
      category: 'GENERAL',
      metric: 'activityCount',
      startDate: '2000-01-01',
      endDate: '2000-01-01',
      target: 1,
    };
    await request(server).post('/goals').send(input).expect(201);
    await request(server)
      .post('/goals/1/finish')
      .send({})
      .expect(201)
      .expect((response) => {
        expect(response.body).toMatchObject({
          result: { status: 'COMPLETED', currentValue: 1, percentage: 100 },
        });
      });
    await request(server)
      .post('/goals/1/finish')
      .expect(201)
      .expect({ result: null });
    await request(server).get('/goals').expect(200).expect([]);
    await request(server)
      .post('/goals')
      .send({ ...input, target: 3 })
      .expect(201);
    await request(server)
      .post('/goals/2/finish')
      .expect(201)
      .expect((response) => {
        expect(response.body).toMatchObject({
          result: { status: 'EXPIRED', currentValue: 1, percentage: 33 },
        });
      });
    await request(server)
      .post('/goals')
      .send({ ...input, endDate: '2999-01-01', target: 3 })
      .expect(201);
    await request(server)
      .post('/goals/3/finish')
      .send({ status: 'COMPLETED', currentValue: 999 })
      .expect(201)
      .expect({ result: null });
    await request(server).delete('/goals/3').expect(200);
    expect(activityRows).toHaveLength(1);
    await request(server).get('/goals').expect(200).expect([]);
  });

  it('requires valid windows and rejects future starts and invalid PATCH windows', async () => {
    const server = app.getHttpServer();
    const input = { category: 'GENERAL', metric: 'activityCount', target: 5 };
    for (const window of [
      {},
      { startDate: '2998-01-01', endDate: '2999-01-01' },
      { startDate: '2026-02-30', endDate: '2026-03-01' },
      { startDate: '2000-01-02', endDate: '2000-01-01' },
    ])
      await request(server)
        .post('/goals')
        .send({ ...input, ...window })
        .expect(400);
    await request(server)
      .post('/goals')
      .send({ ...dates, ...input })
      .expect(201);
    await request(server)
      .patch('/goals/1')
      .send({ startDate: null })
      .expect(400);
    await request(server)
      .patch('/goals/1')
      .send({ endDate: '1999-12-31' })
      .expect(400);
    await request(server)
      .patch('/goals/1')
      .send({ endDate: '2000-01-01' })
      .expect(200);
  });

  it('handles CRUD, active uniqueness, inactive duplicates, reactivation and computed output', async () => {
    const server = app.getHttpServer();
    const input = { category: 'GENERAL', metric: 'activityCount', target: 5 };
    await request(server)
      .post('/goals')
      .send({ ...dates, ...dates, ...input })
      .expect(201)
      .expect((response) => {
        expect(response.body).toEqual(
          expect.objectContaining({
            id: 1,
            currentValue: 0,
            percentage: 0,
            isActive: true,
            exercise: null,
            focus: 'CONSISTENCY',
          }),
        );
      });
    await request(server)
      .post('/goals')
      .send({ ...dates, ...input, target: 10 })
      .expect(409);
    await request(server)
      .post('/goals')
      .send({ ...dates, ...input, isActive: false })
      .expect(201);
    await request(server)
      .patch('/goals/3')
      .send({ isActive: true })
      .expect(409);
    await request(server)
      .patch('/goals/1')
      .send({ isActive: false })
      .expect(200);
    await request(server)
      .patch('/goals/3')
      .send({ isActive: true, target: 10 })
      .expect(200);
    await request(server).get('/goals/3').expect(200);
    await request(server)
      .get('/goals')
      .expect(200)
      .expect((response) => {
        expect(response.body).toHaveLength(2);
      });
    await request(server).delete('/goals/3').expect(200);
    await request(server).delete('/goals/3').expect(404);
    await request(server).patch('/goals/99').send({ target: 3 }).expect(404);
    await request(server).get('/goals/99').expect(404);
  });
  it('rejects invalid combinations, targets and persisted progress input', async () => {
    const server = app.getHttpServer();
    for (const input of [
      { category: 'GENERAL', metric: 'activityCount', target: 0 },
      {
        category: 'GENERAL',
        metric: 'activityCount',
        target: 5,
        percentage: 10,
      },
      {
        category: 'GYM',
        exercise: 'RUNNING',
        metric: 'activityCount',
        target: 5,
      },
      {
        category: 'BODYWEIGHT',
        exercise: 'PUSH_UP',
        focus: 'REP_VOLUME',
        metric: 'activityCount',
        target: 5,
      },
      {
        category: 'CARDIO',
        exercise: 'WALKING',
        metric: 'distanceKm',
        target: 5,
      },
      {
        category: 'CARDIO',
        exercise: 'RUNNING',
        metric: 'durationSeconds',
        target: 1.5,
      },
      {
        category: 'CARDIO',
        exercise: 'RUNNING',
        metric: 'distanceKm',
        target: 1.005,
      },
    ])
      await request(server)
        .post('/goals')
        .send({ ...dates, ...dates, ...input })
        .expect(400);
    await request(server)
      .post('/goals')
      .send({
        ...dates,
        category: 'CARDIO',
        exercise: 'RUNNING',
        metric: 'distanceKm',
        target: 1.25,
      })
      .expect(201);
    await request(server)
      .post('/goals')
      .send({
        ...dates,
        category: 'CARDIO',
        exercise: 'RUNNING',
        metric: 'durationSeconds',
        target: 600,
      })
      .expect(201);
    await request(server).get('/goals/invalid').expect(400);
  });
  it('includes focus in uniqueness and validates merged PATCH definitions', async () => {
    const server = app.getHttpServer();
    const input = {
      category: 'CARDIO',
      exercise: 'RUNNING',
      metric: 'distanceKm',
      target: 10,
    };
    await request(server)
      .post('/goals')
      .send({ ...dates, ...dates, ...input })
      .expect(201)
      .expect((response) => {
        expect((response.body as Goal).focus).toBe('DISTANCE');
      });
    await request(server)
      .post('/goals')
      .send({
        ...dates,
        ...input,
        focus: 'DURATION',
        metric: 'durationSeconds',
      })
      .expect(201);
    await request(server)
      .post('/goals')
      .send({ ...dates, ...input, focus: 'DISTANCE', target: 20 })
      .expect(409);
    await request(server)
      .patch('/goals/2')
      .send({ focus: 'DISTANCE', metric: 'distanceKm' })
      .expect(409);
    await request(server)
      .patch('/goals/2')
      .send({ focus: 'SESSION_FREQUENCY', metric: 'activityCount' })
      .expect(200);
    await request(server)
      .patch('/goals/2')
      .send({ target: 20 })
      .expect(200)
      .expect((response) => {
        expect((response.body as Goal).focus).toBe('SESSION_FREQUENCY');
      });
    for (const focus of [
      'ENDURANCE',
      'CONSISTENCY',
      'STEPS',
      'REP_VOLUME',
      'free text',
      null,
    ]) {
      await request(server)
        .post('/goals')
        .send({ ...dates, ...input, focus })
        .expect(400);
      await request(server).patch('/goals/2').send({ focus }).expect(400);
    }
    await request(server)
      .patch('/goals/2')
      .send({ exercise: 'WALKING', metric: 'steps' })
      .expect(400);
    await request(server)
      .patch('/goals/2')
      .send({ exercise: 'WALKING', metric: 'steps', focus: 'STEPS' })
      .expect(200);
    await request(server)
      .post('/goals')
      .send({ ...dates, ...input, focus: 'DISTANCE', isActive: false })
      .expect(201);
    await request(server)
      .patch('/goals/4')
      .send({ isActive: true })
      .expect(409);
  });
  it('supports gym types, exact-weight uniqueness and explicit weight clearing on PATCH', async () => {
    const server = app.getHttpServer();
    const input = {
      category: 'GYM',
      exercise: 'BENCH_PRESS',
      focus: 'REPS_AT_WEIGHT',
      metric: 'repsAtWeight',
      target: 30,
      weightKg: 40.125,
    };
    await request(server)
      .post('/goals')
      .send({ ...dates, ...dates, ...input })
      .expect(201)
      .expect((response) => {
        expect(response.body).toEqual(
          expect.objectContaining({
            weightKg: 40.125,
            target: 30,
            needsReview: false,
            currentValue: 0,
          }),
        );
      });
    await request(server)
      .post('/goals')
      .send({ ...dates, ...input, weightKg: 40.12 })
      .expect(201);
    await request(server)
      .post('/goals')
      .send({ ...dates, ...input, target: 50 })
      .expect(409);
    await request(server)
      .patch('/goals/2')
      .send({ weightKg: 40.125 })
      .expect(409);
    await request(server)
      .patch('/goals/1')
      .send({ target: 40 })
      .expect(200)
      .expect((response) => {
        expect((response.body as Goal).weightKg).toBe(40.125);
      });
    await request(server)
      .patch('/goals/1')
      .send({ weightKg: null })
      .expect(400);
    await request(server)
      .patch('/goals/1')
      .send({ focus: 'TARGET_WEIGHT', metric: 'weightKg', target: 60.125 })
      .expect(400);
    await request(server)
      .patch('/goals/1')
      .send({
        focus: 'TARGET_WEIGHT',
        metric: 'weightKg',
        target: 60.125,
        weightKg: null,
      })
      .expect(200);
    await request(server)
      .post('/goals')
      .send({
        ...dates,
        ...input,
        focus: 'SESSION_FREQUENCY',
        metric: 'activityCount',
        target: 3,
        weightKg: null,
      })
      .expect(201);
    for (const patch of [
      { focus: 'REP_VOLUME' },
      { focus: 'CONSISTENCY' },
      { weightKg: null },
      { weightKg: -1 },
      { weightKg: '40' },
      { metric: 'totalReps' },
    ])
      await request(server)
        .post('/goals')
        .send({ ...dates, ...input, ...patch })
        .expect(400);
    await request(server)
      .post('/goals')
      .send({ ...dates, ...input, weightKg: 0 })
      .expect(201);
  });
});
