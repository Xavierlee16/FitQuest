import { attachArchiveStore } from './archive-store.stub';
import {
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { FindOperator } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { AuthModule } from '../src/auth/auth.module';
import { SupabaseTokenService } from '../src/auth/supabase-token.service';
import { UsersService } from '../src/auth/users.service';
import { FitQuestUser } from '../src/auth/user.entity';
import { Follow } from '../src/follows/follow.entity';
import { Activity } from '../src/activities/activity.entity';
import {
  ChallengeDefinition,
  ChallengeParticipation,
} from '../src/challenges/challenge.entity';
import { ScoreClock } from '../src/leaderboards/score-clock.entity';
import { LeaderboardsModule } from '../src/leaderboards/leaderboards.module';
import { scoringWeek } from '../src/leaderboards/scoring-week';
import { catalogue, running } from './challenge-fixtures';

describe('Leaderboard HTTP API (synthetic repository snapshot)', () => {
  let app: INestApplication<App>;
  const week = scoringWeek(new Date()).description.startDate;
  let archive: ReturnType<typeof attachArchiveStore>;
  const users = Array.from({ length: 22 }, (_, i) => ({
    id: i + 1,
    username: `user_${i + 1}`,
    createdAt: new Date(2026, 0, 1),
    supabaseUserId: 'private',
  }));
  const edges = [
    { followerId: 22, followedId: 1 },
    { followerId: 1, followedId: 22 },
    { followerId: 22, followedId: 2 },
    { followerId: 3, followedId: 22 },
  ];
  let rows: object[];
  const find =
    (data: object[]) =>
    (options?: {
      where?: Record<string, unknown> | Record<string, unknown>[];
    }) => {
      const clauses = options?.where
        ? Array.isArray(options.where)
          ? options.where
          : [options.where]
        : [{}];
      return Promise.resolve(
        data.filter((row) =>
          clauses.some((clause) =>
            Object.entries(clause).every(([key, value]) =>
              value instanceof FindOperator
                ? (value.value as unknown[]).includes(row[key])
                : row[key] === value,
            ),
          ),
        ),
      );
    };
  beforeEach(async () => {
    rows = users
      .slice(0, 21)
      .map((user) => ({ ...running, userId: user.id, date: week }));
    const manager = {
      query: () => Promise.resolve([]),
      transaction: (
        callback: (value: unknown) => Promise<unknown>,
      ): Promise<unknown> => callback(manager),
      getRepository: (entity: unknown) => ({
        find: find(
          entity === FitQuestUser
            ? users
            : entity === Follow
              ? edges
              : entity === Activity
                ? rows
                : entity === ChallengeDefinition
                  ? catalogue
                  : entity === ChallengeParticipation
                    ? [{ userId: 1, challengeKey: 'run-10km', weekStart: week }]
                    : entity === ScoreClock
                      ? []
                      : [],
        ),
      }),
    };
    archive = attachArchiveStore(manager);
    const module = await Test.createTestingModule({
      imports: [AuthModule, LeaderboardsModule],
    })
      .overrideProvider(SupabaseTokenService)
      .useValue({
        verify: (token: string) => {
          if (!users.some((user) => String(user.id) === token))
            throw new UnauthorizedException();
          return Promise.resolve(token);
        },
      })
      .overrideProvider(UsersService)
      .useValue({
        resolve: (id: string) => Promise.resolve(users[Number(id) - 1]),
      })
      .overrideProvider(getRepositoryToken(FitQuestUser))
      .useValue({ manager })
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
  it('requires identity and rejects supplied scores, users, history and invalid scopes', async () => {
    await request(app.getHttpServer()).get('/leaderboards').expect(401);
    await request(app.getHttpServer())
      .get('/leaderboards')
      .set('Authorization', 'Bearer invalid')
      .expect(401);
    for (const query of [
      'scope=all',
      'userId=1',
      'score=900',
      'week=2026-01-01',
    ]) {
      await request(app.getHttpServer())
        .get('/leaderboards?' + query)
        .set('Authorization', 'Bearer 22')
        .expect(400);
    }
  });
  it('returns top20 and separate authenticated rank with only public fields', async () => {
    const response = await request(app.getHttpServer())
      .get('/leaderboards')
      .set('Authorization', 'Bearer 22')
      .expect(200);
    const body = response.body as {
      entries: object[];
      currentUser: { id: number; rank: number };
      cutoffScore: number;
    };
    expect(body.entries).toHaveLength(20);
    expect(body.currentUser).toMatchObject({
      id: 22,
      rank: 22,
      score: 0,
      isCurrentUser: true,
    });
    expect(body.cutoffScore).toBe(20);
    expect(Object.keys(body.entries[0]).sort()).toEqual([
      'id',
      'isCurrentUser',
      'rank',
      'score',
      'username',
    ]);
    expect(JSON.stringify(body)).not.toMatch(/supabase|reachedAt|createdAt/);
  });
  it('friends includes self and mutual follows only, never one-way follows', async () => {
    const response = await request(app.getHttpServer())
      .get('/leaderboards?scope=friends')
      .set('Authorization', 'Bearer 22')
      .expect(200);
    expect(
      (response.body as { entries: { id: number }[] }).entries.map(
        (row) => row.id,
      ),
    ).toEqual([1, 22]);
    expect(response.body).toMatchObject({ totalUsers: 2, cutoffScore: null });
  });
  it('serves immutable historical Global/Friends views and authenticated week options without leaking internal data', async () => {
    const past = '2026-01-05';
    archive.snapshots.set(past, {
      weekStart: past,
      finalizedAt: new Date('2026-01-12T00:00:00+08:00'),
      entries: users.map((user, index) => ({
        id: user.id,
        username: user.username,
        rank: index + 1,
        score: 100 - index,
      })),
      friends: { '22': [2] },
    });
    await request(app.getHttpServer()).get('/leaderboards/weeks').expect(401);
    const weeks = await request(app.getHttpServer())
      .get('/leaderboards/weeks')
      .set('Authorization', 'Bearer 22')
      .expect(200);
    expect(weeks.body).toEqual({ currentWeek: week, finalizedWeeks: [past] });
    const history = await request(app.getHttpServer())
      .get('/leaderboards?week=' + past)
      .set('Authorization', 'Bearer 22')
      .expect(200);
    expect(history.body).toMatchObject({
      finalized: true,
      currentUser: { id: 22, rank: 22, score: 79 },
      cutoffScore: 81,
    });
    const friends = await request(app.getHttpServer())
      .get('/leaderboards?scope=friends&week=' + past)
      .set('Authorization', 'Bearer 22')
      .expect(200);
    expect(
      (friends.body as { entries: { id: number; rank: number }[] }).entries.map(
        (row) => [row.id, row.rank],
      ),
    ).toEqual([
      [2, 1],
      [22, 2],
    ]);
    expect(JSON.stringify(friends.body)).not.toMatch(
      /friends":|finalizedAt|supabase|reachedAt/,
    );
    await request(app.getHttpServer())
      .get('/leaderboards?week=2026-01-12')
      .set('Authorization', 'Bearer 22')
      .expect(404);
    await request(app.getHttpServer())
      .get('/leaderboards?week=2099-01-05')
      .set('Authorization', 'Bearer 22')
      .expect(400);
  });
  it('recomputes live challenge and activity points after edits/deletion', async () => {
    rows.push({ ...running, userId: 1, date: week });
    const first = await request(app.getHttpServer())
      .get('/leaderboards')
      .set('Authorization', 'Bearer 1')
      .expect(200);
    expect(
      (first.body as { currentUser: { score: number } }).currentUser.score,
    ).toBe(90);
    rows.pop();
    const second = await request(app.getHttpServer())
      .get('/leaderboards')
      .set('Authorization', 'Bearer 1')
      .expect(200);
    expect(
      (second.body as { currentUser: { score: number } }).currentUser.score,
    ).toBe(20);
  });
});
