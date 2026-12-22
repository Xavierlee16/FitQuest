import {
  createParamDecorator,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import type { FitQuestUser } from './user.entity';

export type AuthenticatedRequest = Request & { fitquestUser?: FitQuestUser };

// Fail closed: TypeORM otherwise ignores undefined/null WHERE values by default.
export function ownedBy(userId: number): { userId: number } {
  if (!Number.isSafeInteger(userId) || userId <= 0)
    throw new UnauthorizedException();
  return { userId };
}

export const CurrentUserId = createParamDecorator(
  (_data: unknown, context: ExecutionContext): number => {
    const userId = context.switchToHttp().getRequest<AuthenticatedRequest>()
      .fitquestUser?.id;
    return ownedBy(userId!).userId;
  },
);
