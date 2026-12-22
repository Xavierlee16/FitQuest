import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { JWTVerifyGetKey } from 'jose';

@Injectable()
export class SupabaseTokenService {
  private keys?: JWTVerifyGetKey;

  async verify(token: string): Promise<string> {
    const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
    if (!url) throw new Error('SUPABASE_URL is required');
    const issuer = `${url}/auth/v1`;
    const { createRemoteJWKSet, jwtVerify } = await import('jose');
    this.keys ??= createRemoteJWKSet(
      new URL(`${issuer}/.well-known/jwks.json`),
    );
    try {
      const { payload } = await jwtVerify(token, this.keys, {
        issuer,
        audience: 'authenticated',
        algorithms: ['ES256', 'RS256'],
        requiredClaims: ['sub', 'exp', 'iat'],
      });
      if (
        payload.role !== 'authenticated' ||
        payload.is_anonymous === true ||
        !payload.sub ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          payload.sub,
        )
      ) {
        throw new UnauthorizedException();
      }
      return payload.sub;
    } catch {
      // Never log tokens or include verification internals in responses.
      throw new UnauthorizedException('Invalid or expired access token');
    }
  }
}
