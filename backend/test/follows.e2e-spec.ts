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
import { UsersService } from '../src/auth/users.service';
import { FitQuestUser } from '../src/auth/user.entity';
import { Follow } from '../src/follows/follow.entity';
import { FollowsModule } from '../src/follows/follows.module';
import { followStore, publicUsers } from './follows-store.stub';

describe('Follow HTTP API (synthetic users and repositories)', () => {
  let app: INestApplication<App>;
  let store: ReturnType<typeof followStore>;
  beforeEach(async () => {
    store = followStore();
    const module = await Test.createTestingModule({
      imports: [AuthModule, FollowsModule],
    })
      .overrideProvider(SupabaseTokenService)
      .useValue({
        verify: (token: string) => {
          if (!['1', '2', '3'].includes(token))
            throw new UnauthorizedException();
          return Promise.resolve(token);
        },
      })
      .overrideProvider(UsersService)
      .useValue({
        resolve: (id: string) => Promise.resolve(publicUsers[Number(id) - 1]),
      })
      .overrideProvider(getRepositoryToken(FitQuestUser))
      .useValue(store.users)
      .overrideProvider(getRepositoryToken(Follow))
      .useValue(store.follows)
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
  it('protects every route and rejects forged actor fields', async () => {
    const server = app.getHttpServer();
    await request(server).get('/users/search?q=bo').expect(401);
    await request(server).get('/follows').expect(401);
    await request(server).post('/users/2/follow').send({}).expect(401);
    await request(server).delete('/users/2/follow').expect(401);
    await request(server)
      .get('/follows')
      .set('Authorization', 'Bearer invalid')
      .expect(401);
    for (const body of [{ userId: 2 }, { followerId: 2 }, { followedId: 3 }]) {
      await request(server)
        .post('/users/2/follow')
        .set('Authorization', 'Bearer 1')
        .send(body)
        .expect(400);
      await request(server)
        .delete('/users/2/follow')
        .set('Authorization', 'Bearer 1')
        .send(body)
        .expect(400);
    }
    expect(store.edges.size).toBe(0);
  });
  it('validates searches and targets, normalizes usernames and exposes minimal results', async () => {
    const server = app.getHttpServer();
    for (const path of [
      '/users/search',
      '/users/search?q=b',
      '/users/search?q=bo&q=al',
      '/users/search?q=bo&userId=2',
    ])
      await request(server)
        .get(path)
        .set('Authorization', 'Bearer 1')
        .expect(400);
    await request(server)
      .get('/users/search')
      .query({ q: '  BOB_ ' })
      .set('Authorization', 'Bearer 1')
      .expect(200)
      .expect([
        {
          id: 3,
          username: 'bob_runner',
          isFollowing: false,
          followsYou: false,
          isFriend: false,
        },
      ]);
    for (const id of ['0', '-1', 'abc', '1.5', '1', '2147483648'])
      await request(server)
        .post(`/users/${id}/follow`)
        .set('Authorization', 'Bearer 1')
        .send({})
        .expect(400);
    await request(server)
      .post('/users/99/follow')
      .set('Authorization', 'Bearer 1')
      .send({})
      .expect(404);
  });
  it('derives friendship from two follows; retries cannot duplicate and one user cannot delete another edge', async () => {
    const server = app.getHttpServer();
    for (let i = 0; i < 2; i++)
      await request(server)
        .post('/users/2/follow')
        .set('Authorization', 'Bearer 1')
        .send({})
        .expect(200);
    expect(store.edges.size).toBe(1);
    await request(server)
      .post('/users/1/follow')
      .set('Authorization', 'Bearer 2')
      .send({})
      .expect(200);
    await request(server)
      .get('/follows')
      .set('Authorization', 'Bearer 1')
      .expect(200)
      .expect([
        {
          id: 2,
          username: 'bob',
          isFollowing: true,
          followsYou: true,
          isFriend: true,
        },
      ]);
    await request(server)
      .delete('/users/2/follow?userId=1')
      .set('Authorization', 'Bearer 3')
      .expect(204);
    expect(store.edges.size).toBe(2);
    await request(server)
      .get('/follows')
      .set('Authorization', 'Bearer 3')
      .expect(200)
      .expect([]);
    for (let i = 0; i < 2; i++)
      await request(server)
        .delete('/users/2/follow')
        .set('Authorization', 'Bearer 1')
        .expect(204);
    expect(store.edges).toEqual(new Set(['2:1']));
    await request(server)
      .get('/follows')
      .set('Authorization', 'Bearer 2')
      .expect(200)
      .expect([
        {
          id: 1,
          username: 'alice',
          isFollowing: true,
          followsYou: false,
          isFriend: false,
        },
      ]);
  });
});
