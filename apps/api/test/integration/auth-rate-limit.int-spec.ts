import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { AUTH_RATE_LIMITS } from '../../src/auth/auth-rate-limit.js';
import { createAuth } from '../../src/auth/auth.config.js';
import { AUTH } from '../../src/auth/auth.constants.js';
import { API_ENV } from '../../src/config/config.module.js';
import type { ApiEnv } from '../../src/env.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { RATE_LIMIT_KEY_PREFIX } from '../../src/rate-limit/rate-limit.constants.js';
import { testRedisUrl } from './test-db-url.js';
import { createTestPrisma, resetDatabase } from './test-db.js';
import { PASS_TURNSTILE, TURNSTILE_OK } from './turnstile-fake.js';

/** The web origin Better Auth trusts in tests (the BETTER_AUTH_URL default). */
const TRUSTED_ORIGIN = 'http://localhost:5173';
const SIGN_IN = '/api/auth/sign-in/email';
const SIGN_IN_LIMIT = AUTH_RATE_LIMITS['/sign-in/email'].client.limit;
const SIGN_UP_LIMIT = AUTH_RATE_LIMITS['/sign-up/email'].client.limit;

let counter = 0;
function uniqueEmail(): string {
  counter += 1;
  return `ratelimit${String(counter)}@guesshive.test`;
}

async function rateLimitKeys(redis: Redis): Promise<string[]> {
  return redis.keys(`${RATE_LIMIT_KEY_PREFIX}:*`);
}

async function clearRateLimits(redis: Redis, part = ''): Promise<void> {
  const keys = (await rateLimitKeys(redis)).filter((key) => key.includes(part));
  if (keys.length > 0) {
    await redis.del(...keys);
  }
}

// The auth rate limits (task 2.10) inside the full api, on the real Redis rate-limit storage.
// email + password is switched on only here (production enables it in 2.2).
describe('Auth rate limits (task 2.10)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let redis: Redis;

  function signIn(path: string, email = uniqueEmail()) {
    return request(app.getHttpServer())
      .post(path)
      .set('Origin', TRUSTED_ORIGIN)
      .send({ email, password: 'wrong-password-for-sure' });
  }

  beforeAll(async () => {
    prisma = createTestPrisma();
    redis = new Redis(testRedisUrl(), { lazyConnect: true });
    await redis.connect();
    await resetDatabase(prisma);
    await prisma.country.create({
      data: { code: 'NL', names: { nl: 'Nederland', en: 'Netherlands' } },
    });
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AUTH)
      .useFactory({
        inject: [PrismaService, API_ENV],
        factory: (client: PrismaService, env: ApiEnv) =>
          createAuth(client, env, { emailAndPassword: { enabled: true } }, PASS_TURNSTILE),
      })
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.useLogger(false);
    await app.init();
  });

  beforeEach(async () => {
    await clearRateLimits(redis);
  });

  afterAll(async () => {
    await clearRateLimits(redis);
    await app.close();
    await resetDatabase(prisma);
    await prisma.$disconnect();
    await redis.quit();
  });

  it('refuses the 11th sign-in from one client with 429 RATE_LIMITED and Retry-After', async () => {
    for (let i = 0; i < SIGN_IN_LIMIT; i += 1) {
      const res = await signIn(SIGN_IN);
      expect(res.status, JSON.stringify(res.body)).toBe(401);
    }
    const res = await signIn(SIGN_IN);
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ code: 'RATE_LIMITED', message: 'Too many requests' });
    const retryAfter = Number(res.headers['retry-after']);
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(15 * 60);
  });

  it('counts dot-segment path variants against the same sign-in counter', async () => {
    const paths = [SIGN_IN, '/api/auth/x/../sign-in/email', '/api/auth/x/%2e%2e/sign-in/email'];
    for (let i = 0; i < SIGN_IN_LIMIT; i += 1) {
      const path = paths[i % paths.length] ?? SIGN_IN;
      const res = await signIn(path);
      expect(res.status, path).toBe(401);
    }
    for (const path of paths) {
      const res = await signIn(path);
      expect(res.status, path).toBe(429);
      expect(res.body).toMatchObject({ code: 'RATE_LIMITED' });
    }
  });

  it.each(['/api/auth/Sign-In/email', '/api/auth/SIGN-IN/EMAIL', '/api/auth/sign-in/email/'])(
    'does not serve %s, so it cannot reach sign-in around the counter',
    async (path) => {
      for (let i = 0; i < SIGN_IN_LIMIT + 1; i += 1) {
        const res = await signIn(path);
        expect(res.status).toBe(404);
      }
      // Nothing of those counted against sign-in: the real endpoint still answers.
      const res = await signIn(SIGN_IN);
      expect(res.status).toBe(401);
    },
  );

  it('limits one account across clients with a case-insensitive email key', async () => {
    const email = uniqueEmail();
    const variants = [email, email.toUpperCase(), `  ${email}  `];
    for (let i = 0; i < SIGN_IN_LIMIT; i += 1) {
      // Each request comes from another signed-out client: drop the client counter in between,
      // so only the per-account counter can grow.
      await clearRateLimits(redis, '{auth:sign-in-email:');
      await signIn(SIGN_IN, variants[i % variants.length]);
    }
    await clearRateLimits(redis, '{auth:sign-in-email:');
    const res = await signIn(SIGN_IN, email);
    expect(res.status).toBe(429);
    expect(res.body).toMatchObject({ code: 'RATE_LIMITED' });
    // Another address is not affected.
    await clearRateLimits(redis, '{auth:sign-in-email:');
    const other = await signIn(SIGN_IN);
    expect(other.status).toBe(401);
  });

  it('refuses the 6th sign-up from one client, counting each address on the mail bucket', async () => {
    for (let i = 0; i < SIGN_UP_LIMIT; i += 1) {
      const res = await request(app.getHttpServer())
        .post('/api/auth/sign-up/email')
        .set({ Origin: TRUSTED_ORIGIN, ...TURNSTILE_OK })
        .send({ email: uniqueEmail(), password: 'correct-horse-battery-staple', name: 'Jan' });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
    }
    const res = await request(app.getHttpServer())
      .post('/api/auth/sign-up/email')
      .set({ Origin: TRUSTED_ORIGIN, ...TURNSTILE_OK })
      .send({ email: uniqueEmail(), password: 'correct-horse-battery-staple', name: 'Jan' });
    expect(res.status).toBe(429);
    expect(res.body).toMatchObject({ code: 'RATE_LIMITED' });
    const keys = await rateLimitKeys(redis);
    expect(keys.some((key) => key.includes('{auth:mail:email:'))).toBe(true);
  });

  it('does not count the mail bucket for sign-ups without a Turnstile token', async () => {
    const email = uniqueEmail();
    for (let i = 0; i < SIGN_UP_LIMIT - 1; i += 1) {
      const res = await request(app.getHttpServer())
        .post('/api/auth/sign-up/email')
        .set('Origin', TRUSTED_ORIGIN)
        .send({ email, password: 'correct-horse-battery-staple', name: 'Jan' });
      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ code: 'TURNSTILE_REQUIRED' });
    }
    const keys = await rateLimitKeys(redis);
    expect(keys.some((key) => key.includes('{auth:sign-up-email:ip:'))).toBe(true);
    expect(keys.filter((key) => key.includes('{auth:mail:'))).toEqual([]);
  });

  it('counts +tag variants of one mailbox on one mail key', async () => {
    const local = uniqueEmail().split('@')[0] ?? 'mailbox';
    for (const tag of ['a', 'b']) {
      const res = await request(app.getHttpServer())
        .post('/api/auth/sign-up/email')
        .set({ Origin: TRUSTED_ORIGIN, ...TURNSTILE_OK })
        .send({
          email: `${local}+${tag}@guesshive.test`,
          password: 'correct-horse-battery-staple',
          name: 'Jan',
        });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
    }
    const mailKeys = (await rateLimitKeys(redis)).filter(
      (key) => key.includes('{auth:mail:') && !key.endsWith(':block'),
    );
    expect(mailKeys).toHaveLength(1);
    expect(await redis.get(mailKeys[0] ?? '')).toBe('2');
  });

  it('stores only hashed clients and emails in Redis keys', async () => {
    const email = 'Private.Person@guesshive.test';
    await signIn(SIGN_IN, email);
    const keys = await rateLimitKeys(redis);
    const authKeys = keys.filter((key) => key.includes('{auth:'));
    expect(authKeys).toEqual(
      expect.arrayContaining([
        expect.stringMatching(
          new RegExp(`^${RATE_LIMIT_KEY_PREFIX}:\\{auth:sign-in-email:ip:[0-9a-f]{64}\\}$`),
        ),
        expect.stringMatching(
          new RegExp(`^${RATE_LIMIT_KEY_PREFIX}:\\{auth:sign-in-account:email:[0-9a-f]{64}\\}$`),
        ),
      ]),
    );
    const joined = keys.join('\n').toLowerCase();
    expect(joined).not.toContain('private');
    expect(joined).not.toContain('guesshive.test');
    expect(joined).not.toMatch(/127\.0\.0\.1|::1|::ffff/);
  });
});
