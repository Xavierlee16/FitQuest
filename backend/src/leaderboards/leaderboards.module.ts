import { SnapshotScheduler } from './snapshot-scheduler';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FitQuestUser } from '../auth/user.entity';
import { LeaderboardsController } from './leaderboards.controller';
import { LeaderboardsService } from './leaderboards.service';

@Module({
  imports: [TypeOrmModule.forFeature([FitQuestUser])],
  controllers: [LeaderboardsController],
  providers: [LeaderboardsService, SnapshotScheduler],
})
export class LeaderboardsModule {}
