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
import { CreateGoalDto, UpdateGoalDto } from './goal.dto';
import { GoalsService } from './goals.service';

@Controller('goals')
export class GoalsController {
  constructor(private readonly goals: GoalsService) {}
  @Get() findAll(@CurrentUserId() userId: number) {
    return this.goals.findAll(userId);
  }
  @Get(':id') findOne(
    @CurrentUserId() userId: number,
    @Param('id', DatabaseIdPipe) id: number,
  ) {
    return this.goals.findOne(id, userId);
  }
  @Post() create(@CurrentUserId() userId: number, @Body() dto: CreateGoalDto) {
    return this.goals.create(dto, userId);
  }
  @Patch(':id') update(
    @CurrentUserId() userId: number,
    @Param('id', DatabaseIdPipe) id: number,
    @Body() dto: UpdateGoalDto,
  ) {
    return this.goals.update(id, dto, userId);
  }
  @Post(':id/finish') finish(
    @CurrentUserId() userId: number,
    @Param('id', DatabaseIdPipe) id: number,
  ) {
    return this.goals.finish(id, userId);
  }
  @Delete(':id') remove(
    @CurrentUserId() userId: number,
    @Param('id', DatabaseIdPipe) id: number,
  ) {
    return this.goals.remove(id, userId);
  }
}
