import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FitQuestUser } from './user.entity';
import { UsersService } from './users.service';
import { SupabaseTokenService } from './supabase-token.service';
import { AuthGuard } from './auth.guard';
import { ProfileController } from './profile.controller';

@Module({
  imports: [TypeOrmModule.forFeature([FitQuestUser])],
  providers: [
    UsersService,
    SupabaseTokenService,
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
  controllers: [ProfileController],
})
export class AuthModule {}
