import { databaseOptions } from './database.config';

describe('databaseOptions', () => {
  const env = {
    DB_HOST: 'localhost',
    DB_USERNAME: 'test',
    DB_PASSWORD: 'test-only',
    DB_DATABASE: 'test',
  };

  it('uses supplied configuration with automatic schema changes disabled', () => {
    expect(databaseOptions(env)).toMatchObject({
      type: 'postgres',
      host: 'localhost',
      port: 5432,
      username: 'test',
      password: 'test-only',
      database: 'test',
      synchronize: false,
      migrationsRun: false,
      ssl: false,
    });
    expect(
      databaseOptions({ ...env, DB_PORT: '5433', DB_SSL: 'true' }),
    ).toMatchObject({
      port: 5433,
      ssl: { rejectUnauthorized: true },
    });
  });

  it('rejects missing settings and invalid port or SSL values without exposing values', () => {
    for (const key of Object.keys(env)) {
      expect(() => databaseOptions({ ...env, [key]: '' })).toThrow(
        `${key} is required`,
      );
    }
    for (const port of ['bad', '0', '65536', '1.5']) {
      expect(() => databaseOptions({ ...env, DB_PORT: port })).toThrow(
        'DB_PORT',
      );
    }
    expect(() => databaseOptions({ ...env, DB_SSL: 'invalid' })).toThrow(
      'DB_SSL',
    );
  });
});
