import { SupabaseTokenService } from './supabase-token.service';
import type { JWTPayload } from 'jose';

// Sign synthetic tokens locally. No Supabase project, network, or database is used.
describe('Supabase bearer verification', () => {
  let service: SupabaseTokenService;
  let sign: (claims?: JWTPayload) => Promise<string>;
  const issuer = 'https://fitquest-auth.example.test/auth/v1';
  beforeAll(async () => {
    process.env.SUPABASE_URL = 'https://fitquest-auth.example.test';
    const { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT } =
      await import('jose');
    const { publicKey, privateKey } = await generateKeyPair('ES256');
    service = new SupabaseTokenService();
    Object.assign(service, {
      keys: createLocalJWKSet({
        keys: [
          { ...(await exportJWK(publicKey)), kid: 'synthetic', alg: 'ES256' },
        ],
      }),
    });
    sign = (claims: JWTPayload = {}) =>
      new SignJWT({ role: 'authenticated', ...claims })
        .setProtectedHeader({ alg: 'ES256', kid: 'synthetic' })
        .setIssuer(typeof claims.iss === 'string' ? claims.iss : issuer)
        .setAudience(
          typeof claims.aud === 'string' ? claims.aud : 'authenticated',
        )
        .setSubject(
          typeof claims.sub === 'string'
            ? claims.sub
            : '11111111-1111-4111-8111-111111111111',
        )
        .setIssuedAt()
        .setExpirationTime(claims.exp ?? '5m')
        .sign(privateKey);
  });
  afterAll(() => {
    delete process.env.SUPABASE_URL;
  });
  it('accepts a signed, unexpired authenticated identity', async () => {
    expect(await service.verify(await sign())).toBe(
      '11111111-1111-4111-8111-111111111111',
    );
  });
  it.each([
    { iss: 'https://another-project.example.test/auth/v1' },
    { aud: 'service_role' },
    { role: 'service_role' },
    { role: 'anon' },
    { is_anonymous: true },
    { sub: 'not-a-user-uuid' },
    { exp: 1 },
  ])('rejects invalid identity claims %j', async (claims) => {
    await expect(service.verify(await sign(claims))).rejects.toThrow(
      'Invalid or expired access token',
    );
  });
  it('rejects malformed and forged tokens', async () => {
    await expect(service.verify('not.a.token')).rejects.toThrow(
      'Invalid or expired access token',
    );
    const token = await sign();
    const parts = token.split('.');
    parts[1] = Buffer.from(
      JSON.stringify({
        sub: '22222222-2222-4222-8222-222222222222',
        role: 'authenticated',
      }),
    ).toString('base64url');
    await expect(service.verify(parts.join('.'))).rejects.toThrow(
      'Invalid or expired access token',
    );
  });
});
