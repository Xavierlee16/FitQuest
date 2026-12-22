import { CurrentUserId } from '../auth/current-user';
import { Controller, Get } from '@nestjs/common';
import { RecommendationsService } from './recommendations.service';

@Controller('recommendations')
export class RecommendationsController {
  constructor(private readonly recommendations: RecommendationsService) {}

  @Get()
  current(@CurrentUserId() userId: number) {
    return this.recommendations.current(userId);
  }
}
