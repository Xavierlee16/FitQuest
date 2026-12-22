import { useTestUser } from './test-user.stub';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { ActivitiesModule } from '../src/activities/activities.module';
import { ChallengesModule } from '../src/challenges/challenges.module';
import { Activity } from '../src/activities/activity.entity';
import { challengeHarness, running } from './challenge-fixtures';

describe('Challenges HTTP (synthetic repositories)', () => {
  let app: INestApplication<App>;
  beforeEach(async () => {
    const { repository } = challengeHarness();
    const module = await Test.createTestingModule({
      imports: [ActivitiesModule, ChallengesModule],
    })
      .overrideProvider(getRepositoryToken(Activity))
      .useValue(repository)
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
  it('browses, joins, tracks and completes once, without accepting client XP or week overrides', async () => {
    const server = app.getHttpServer();
    await request(server)
      .get('/challenges')
      .expect(200)
      .expect((response) => {
        expect((response.body as { challenges: unknown[] }).challenges).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ key: 'run-10km', status: 'AVAILABLE' }),
          ]),
        );
      });
    await request(server)
      .post('/challenges/run-10km/join')
      .send({ xp: 1000, weekStart: '2000-01-01' })
      .expect(400);
    await request(server).post('/challenges/unknown/join').send({}).expect(404);
    for (let i = 0; i < 2; i++)
      await request(server)
        .post('/challenges/run-10km/join')
        .send({})
        .expect(201);
    await request(server)
      .post('/activities')
      .send({ ...running, date: new Date().toISOString(), distanceKm: 10 })
      .expect(201);
    await request(server)
      .get('/challenges')
      .expect(200)
      .expect((response) => {
        expect((response.body as { challenges: unknown[] }).challenges).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              key: 'run-10km',
              status: 'COMPLETED',
              rewardXp: 50,
            }),
          ]),
        );
      });
    await request(server)
      .get('/activities/progression')
      .expect(200)
      .expect((response) => {
        expect(response.body).toMatchObject({ totalXp: 70, challengeXp: 50 });
      });
    await request(server)
      .patch('/activities/100')
      .send({ distanceKm: 1 })
      .expect(200);
    await request(server)
      .get('/activities/progression')
      .expect(200)
      .expect((response) => {
        expect(response.body).toMatchObject({ totalXp: 15, challengeXp: 0 });
        expect(response.body).not.toHaveProperty('achievementXp');
      });
    await request(server)
      .get('/challenges')
      .expect(200)
      .expect((response) => {
        const data = response.body as {
          challenges: { key: string; status: string }[];
        };
        expect(
          data.challenges.find((item) => item.key === 'run-10km')?.status,
        ).toBe('JOINED');
      });
    await request(server)
      .patch('/activities/100')
      .send({ distanceKm: 10 })
      .expect(200);
    await request(server)
      .get('/activities/progression')
      .expect(200)
      .expect((response) => {
        expect(response.body).toMatchObject({ totalXp: 70, challengeXp: 50 });
      });
    await request(server).delete('/activities/100').expect(200);
    await request(server)
      .get('/activities/progression')
      .expect(200)
      .expect((response) => {
        expect(response.body).toMatchObject({
          totalXp: 0,
          challengeXp: 0,
          activityXp: 0,
        });
      });
  });
});
