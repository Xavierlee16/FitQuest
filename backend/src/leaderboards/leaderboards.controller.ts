import { Controller, Get, Query } from '@nestjs/common';
import { IsIn, IsOptional, Matches } from 'class-validator';
import { CurrentUserId } from '../auth/current-user';
import { LeaderboardsService } from './leaderboards.service';
import type { LeaderboardScope } from './leaderboard-ranking';

export class LeaderboardQueryDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  week?: string;

  @IsIn(['global', 'friends']) scope: LeaderboardScope = 'global';
}
@Controller('leaderboards')
export class LeaderboardsController {
  constructor(private readonly leaderboards: LeaderboardsService) {}
  @Get('weeks') weeks(@CurrentUserId() userId: number) {
    return this.leaderboards.weeks(userId);
  }
  @Get() current(
    @CurrentUserId() userId: number,
    @Query() query: LeaderboardQueryDto,
  ) {
    return this.leaderboards.current(userId, query.scope, query.week);
  }
}
