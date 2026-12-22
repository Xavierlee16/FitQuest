import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { SupabaseTokenService } from './supabase-token.service';
import { UsersService } from './users.service';
import type { AuthenticatedRequest } from './current-user';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly tokens: SupabaseTokenService,
    private readonly users: UsersService,
  ) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const match = /^Bearer ([^\s]+)$/i.exec(
      request.headers.authorization ?? '',
    );
    if (!match)
      throw new UnauthorizedException('A bearer access token is required');
    const identity = await this.tokens.verify(match[1]);
    request.fitquestUser = await this.users.resolve(identity);
    return true;
  }
}
