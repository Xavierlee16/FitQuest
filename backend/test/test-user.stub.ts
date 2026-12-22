import { INestApplication } from '@nestjs/common';
import type { AuthenticatedRequest } from '../src/auth/current-user';
import { FitQuestUser } from '../src/auth/user.entity';

// Existing fitness HTTP tests focus on calculations/validation. Auth isolation has a separate suite.
export function useTestUser(app: INestApplication) {
  app.useGlobalGuards({
    canActivate(context) {
      context.switchToHttp().getRequest<AuthenticatedRequest>().fitquestUser = {
        id: 1,
      } as FitQuestUser;
      return true;
    },
  });
}
