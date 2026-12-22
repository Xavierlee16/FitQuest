import { WeeklyLeaderboardSnapshots1791504000000 } from './migrations/1791504000000-weekly-leaderboard-snapshots';
import {
  WeeklySnapshot,
  ArchiveState,
} from '../leaderboards/weekly-snapshot.entity';
import { WorkoutScoreTiming1791245300000 } from './migrations/1791245300000-workout-score-timing';
import { WorkoutSessions1791245200000 } from './migrations/1791245200000-workout-sessions';
import { ScoreClock } from '../leaderboards/score-clock.entity';
import { WeeklyScoreClocks1791245100000 } from './migrations/1791245100000-weekly-score-clocks';
import { Follow } from '../follows/follow.entity';
import { UserFollows1791245000000 } from './migrations/1791245000000-user-follows';
import { FitQuestUser } from '../auth/user.entity';
import { UserOwnership1791244900000 } from './migrations/1791244900000-user-ownership';
import { DeriveChallengeCompletion1791244800000 } from './migrations/1791244800000-derive-challenge-completion';
import {
  ChallengeDefinition,
  ChallengeParticipation,
} from '../challenges/challenge.entity';
import { CreateWeeklyChallenges1791158400000 } from './migrations/1791158400000-create-weekly-challenges';
import { RemoveXpRewardEvents1791072000000 } from './migrations/1791072000000-remove-xp-reward-events';
import { CreateXpRewardEvents1790985600000 } from './migrations/1790985600000-create-xp-reward-events';
import { DateGoals1790899200000 } from './migrations/1790899200000-date-goals';
import { SimplifyWeeklyGoals1790294400000 } from './migrations/1790294400000-simplify-weekly-goals';
import { RefineGymGoals1789862400000 } from './migrations/1789862400000-refine-gym-goals';
import { AddGoalFocus1789776000000 } from './migrations/1789776000000-add-goal-focus';
import { Goal } from '../goals/goal.entity';
import { CreateGoals1789689600000 } from './migrations/1789689600000-create-goals';
import { DataSourceOptions } from 'typeorm';
import { Activity } from '../activities/activity.entity';
import { CreateActivities1789084800000 } from './migrations/1789084800000-create-activities';

import { AddActivityExercises1789516800000 } from './migrations/1789516800000-add-activity-exercises';

import { GroupActivitySets1789603200000 } from './migrations/1789603200000-group-activity-sets';

export function databaseOptions(
  env: NodeJS.ProcessEnv = process.env,
): DataSourceOptions {
  const required = (name: string): string => {
    const value = env[name];
    if (!value) throw new Error(`${name} is required`);
    return value;
  };
  const port = Number(env.DB_PORT ?? '5432');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('DB_PORT must be an integer between 1 and 65535');
  }
  if (env.DB_SSL && !['true', 'false'].includes(env.DB_SSL)) {
    throw new Error('DB_SSL must be true or false');
  }

  return {
    type: 'postgres',
    host: required('DB_HOST'),
    port,
    username: required('DB_USERNAME'),
    password: required('DB_PASSWORD'),
    database: required('DB_DATABASE'),
    ssl: env.DB_SSL === 'true' ? { rejectUnauthorized: true } : false,
    entities: [
      Activity,
      Goal,
      ChallengeDefinition,
      ChallengeParticipation,
      FitQuestUser,
      Follow,
      ScoreClock,
      WeeklySnapshot,
      ArchiveState,
    ],
    migrations: [
      CreateActivities1789084800000,
      AddActivityExercises1789516800000,
      GroupActivitySets1789603200000,
      CreateGoals1789689600000,
      AddGoalFocus1789776000000,
      RefineGymGoals1789862400000,
      SimplifyWeeklyGoals1790294400000,
      DateGoals1790899200000,
      CreateXpRewardEvents1790985600000,
      RemoveXpRewardEvents1791072000000,
      CreateWeeklyChallenges1791158400000,
      DeriveChallengeCompletion1791244800000,
      UserOwnership1791244900000,
      UserFollows1791245000000,
      WeeklyScoreClocks1791245100000,
      WorkoutSessions1791245200000,
      WorkoutScoreTiming1791245300000,
      WeeklyLeaderboardSnapshots1791504000000,
    ],
    synchronize: false,
    migrationsRun: false,
  };
}
