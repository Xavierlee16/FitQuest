import { CurrentUserId } from '../auth/current-user';
import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ChallengesService } from './challenges.service';

// No client-defined dates, targets, completion values or XP amounts are accepted.
export class JoinChallengeDto {}

@Controller('challenges')
export class ChallengesController {
  constructor(private readonly challenges: ChallengesService) {}
  @Get() findAll(@CurrentUserId() userId: number) {
    return this.challenges.findAll(userId);
  }
  @Post(':key/join') join(
    @CurrentUserId() userId: number,
    @Param('key') key: string,
    @Body() _body: JoinChallengeDto,
  ) {
    void _body; // ValidationPipe rejects fields; the join accepts only the route key.
    return this.challenges.join(key, userId);
  }
}
