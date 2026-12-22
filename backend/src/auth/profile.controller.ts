import { Body, Controller, Get, Patch } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { CurrentUserId } from './current-user';
import { UsersService } from './users.service';

export class UpdateProfileDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  @Matches(/^[a-z0-9_]+$/, {
    message: 'Username may contain lowercase letters, numbers and underscores',
  })
  username: string;
}
@Controller('profile')
export class ProfileController {
  constructor(private readonly users: UsersService) {}
  @Get() get(@CurrentUserId() userId: number) {
    return this.users.profile(userId);
  }
  @Patch() update(
    @CurrentUserId() userId: number,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.users.rename(userId, dto.username);
  }
}
