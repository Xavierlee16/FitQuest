import { withFinalizedWeeks } from '../leaderboards/snapshot-store';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { ownedBy } from '../auth/current-user';
import { FitQuestUser } from '../auth/user.entity';
import { Follow } from './follow.entity';

interface PublicConnection {
  id: number;
  username: string;
  isFollowing: boolean;
  followsYou: boolean;
}

// Both directions are evaluated in the same query/snapshot. No friendship is stored.
const outgoing =
  'EXISTS (SELECT 1 FROM "user_follows" f WHERE f."followerId" = :userId AND f."followedId" = u.id)';
const incoming =
  'EXISTS (SELECT 1 FROM "user_follows" f WHERE f."followedId" = :userId AND f."followerId" = u.id)';

@Injectable()
export class FollowsService {
  constructor(
    @InjectRepository(FitQuestUser)
    private readonly users: Repository<FitQuestUser>,
    @InjectRepository(Follow) private readonly follows: Repository<Follow>,
  ) {}

  private people(userId: number) {
    ownedBy(userId);
    return this.users
      .createQueryBuilder('u')
      .select('u.id', 'id')
      .addSelect('u.username', 'username')
      .addSelect(outgoing, 'isFollowing')
      .addSelect(incoming, 'followsYou')
      .where('u.id <> :userId', { userId })
      .orderBy('u.username', 'ASC')
      .addOrderBy('u.id', 'ASC');
  }

  private publicResults(rows: PublicConnection[]) {
    return rows.map(({ id, username, isFollowing, followsYou }) => ({
      id,
      username,
      isFollowing,
      followsYou,
      isFriend: isFollowing && followsYou,
    }));
  }

  async search(userId: number, query: string) {
    const rows = await this.people(userId)
      // Literal substring matching: underscores in usernames are not SQL wildcards.
      .andWhere('strpos(u.username, :query) > 0', { query })
      .limit(20)
      .getRawMany<PublicConnection>();
    return this.publicResults(rows);
  }

  async connections(userId: number) {
    const rows = await this.people(userId)
      .andWhere(`(${outgoing} OR ${incoming})`)
      .getRawMany<PublicConnection>();
    return this.publicResults(rows);
  }

  private async target(userId: number, targetId: number) {
    ownedBy(userId);
    if (
      !Number.isSafeInteger(targetId) ||
      targetId <= 0 ||
      targetId > 2147483647
    )
      throw new BadRequestException('Invalid user ID');
    if (userId === targetId)
      throw new BadRequestException('You cannot follow yourself');
    if (!(await this.users.existsBy({ id: targetId })))
      throw new NotFoundException('User not found');
  }

  async follow(userId: number, targetId: number) {
    await this.target(userId, targetId);
    try {
      await withFinalizedWeeks(this.follows.manager, (manager) =>
        manager
          .getRepository(Follow)
          .createQueryBuilder()
          .insert()
          .values({ followerId: userId, followedId: targetId })
          .onConflict('("followerId", "followedId") DO NOTHING')
          .execute(),
      );
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === '23503'
      )
        throw new NotFoundException('User not found');
      throw error;
    }
    return { isFollowing: true };
  }

  async unfollow(userId: number, targetId: number) {
    await this.target(userId, targetId);
    // Only the authenticated user's outgoing edge can be deleted; retries are harmless.
    await withFinalizedWeeks(this.follows.manager, (manager) =>
      manager
        .getRepository(Follow)
        .delete({ followerId: userId, followedId: targetId }),
    );
  }
}
