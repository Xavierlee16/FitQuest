import { DatabaseIdPipe } from '../common/database-id.pipe';
import { CurrentUserId } from '../auth/current-user';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ActivitiesService } from './activities.service';
import { CreateActivityDto } from './dto/create-activity.dto';
import { UpdateActivityDto } from './dto/update-activity.dto';

@Controller('activities')
export class ActivitiesController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Get()
  findAll(@CurrentUserId() userId: number) {
    return this.activitiesService.findAll(userId);
  }

  @Get('summary')
  summary(@CurrentUserId() userId: number) {
    return this.activitiesService.summary(userId);
  }

  @Get('streaks')
  streaks(@CurrentUserId() userId: number) {
    return this.activitiesService.streaks(userId);
  }

  @Get('progression')
  progression(@CurrentUserId() userId: number) {
    return this.activitiesService.progression(userId);
  }

  @Get('achievements')
  achievements(@CurrentUserId() userId: number) {
    return this.activitiesService.achievements(userId);
  }

  @Get('records')
  records(@CurrentUserId() userId: number) {
    return this.activitiesService.records(userId);
  }

  @Post()
  create(
    @CurrentUserId() userId: number,
    @Body() createActivityDto: CreateActivityDto,
  ) {
    return this.activitiesService.create(createActivityDto, userId);
  }

  @Patch(':id')
  update(
    @CurrentUserId() userId: number,
    @Param('id', DatabaseIdPipe) id: number,
    @Body() updateActivityDto: UpdateActivityDto,
  ) {
    return this.activitiesService.update(id, updateActivityDto, userId);
  }

  @Delete(':id')
  remove(
    @CurrentUserId() userId: number,
    @Param('id', DatabaseIdPipe) id: number,
  ) {
    return this.activitiesService.remove(id, userId);
  }
}
