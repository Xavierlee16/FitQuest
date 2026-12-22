import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Activity } from '../activities/activity.entity';
import { Goal } from './goal.entity';
import { GoalsController } from './goals.controller';
import { GoalsService } from './goals.service';
@Module({
  imports: [TypeOrmModule.forFeature([Goal, Activity])],
  controllers: [GoalsController],
  providers: [GoalsService],
})
export class GoalsModule {}
