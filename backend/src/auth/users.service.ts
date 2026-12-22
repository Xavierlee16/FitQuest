import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { FitQuestUser } from './user.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(FitQuestUser)
    private readonly users: Repository<FitQuestUser>,
  ) {}

  async resolve(supabaseAuthUserId: string): Promise<FitQuestUser> {
    const existing = await this.users.findOneBy({ supabaseAuthUserId });
    if (existing) return existing;
    // Provision only after token verification. Concurrent first requests resolve to one row.
    await this.users
      .createQueryBuilder()
      .insert()
      .values({
        supabaseAuthUserId,
        username: `member_${randomUUID().replaceAll('-', '')}`,
      })
      .onConflict('("supabaseAuthUserId") DO NOTHING')
      .execute();
    return this.users.findOneByOrFail({ supabaseAuthUserId });
  }

  async profile(id: number) {
    const { username, createdAt } = await this.users.findOneByOrFail({ id });
    return { id, username, createdAt };
  }

  async rename(id: number, username: string) {
    try {
      await this.users.update({ id }, { username });
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === '23505'
      )
        throw new ConflictException('That username is already taken');
      throw error;
    }
    return this.profile(id);
  }
}
