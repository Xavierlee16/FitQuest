import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { CurrentUserId } from '../auth/current-user';
import { FollowsService } from './follows.service';

export class SearchUsersDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  @Matches(/^[a-z0-9_]+$/)
  q: string;
}
export class FollowDto {}

@Controller()
export class FollowsController {
  constructor(private readonly follows: FollowsService) {}
  @Get('users/search') search(
    @CurrentUserId() userId: number,
    @Query() dto: SearchUsersDto,
  ) {
    return this.follows.search(userId, dto.q);
  }
  @Get('follows') connections(@CurrentUserId() userId: number) {
    return this.follows.connections(userId);
  }
  @Post('users/:id/follow')
  @HttpCode(200)
  follow(
    @CurrentUserId() userId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: FollowDto,
  ) {
    void body;
    return this.follows.follow(userId, id);
  }
  @Delete('users/:id/follow')
  @HttpCode(204)
  unfollow(
    @CurrentUserId() userId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: FollowDto,
  ) {
    void body;
    return this.follows.unfollow(userId, id);
  }
}
