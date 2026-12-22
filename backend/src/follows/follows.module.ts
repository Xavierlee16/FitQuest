import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FitQuestUser } from '../auth/user.entity';
import { Follow } from './follow.entity';
import { FollowsController } from './follows.controller';
import { FollowsService } from './follows.service';

@Module({
  imports: [TypeOrmModule.forFeature([FitQuestUser, Follow])],
  controllers: [FollowsController],
  providers: [FollowsService],
})
export class FollowsModule {}
