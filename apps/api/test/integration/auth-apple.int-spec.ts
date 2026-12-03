import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { symmetricDecrypt } from 'better-auth/crypto';
import { Redis } from 'ioredis';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { API_ENV } from '../../src/config/config.module.js';
import { type ApiEnv, loadEnv } from '../../src/env.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { RATE_LIMIT_KEY_PREFIX } from '../../src/rate-limit/rate-limit.constants.js';
import { testRedisUrl } from './test-db-url.js';
import { createTestPrisma, resetDatabase } from './test-db.js';

/** The web origin Better Auth trusts in tests (the BETTER_AUTH_URL default). */
const TRUSTED_ORIGIN = 'http://localhost:5173';
const APPLE_ORIGIN = 'https://appleid.apple.com';
const CLIENT_ID = 'com.guesshive.test.signin';
// Shaped like the ES256 JWT Apple expects as client secret; never checked here.
const CLIENT_SECRET = 'eyJhbGciOiJFUzI1NiJ9.eyJpc3MiOiJURUFNSUQifQ.c2lnbmF0dXJl';
const TOKEN_ENDPOINT = 'https://appleid.apple.com/auth/token';
const KEYS_ENDPOINT = 'https://appleid.apple.com/auth/keys';
const PLACEHOLDER = /^bij_[abcdefghjkmnpqrstuvwxyz23456789]{10}$/;
const REAL_FIRST = 'Realfirst';
const REAL_LAST = 'Reallast';

/** The environment the api would load, with or without an Apple client (never the dev .env). */
function testEnv(apple: boolean): ApiEnv {
  const {
    APPLE_CLIENT_ID: _id,
    APPLE_CLIENT_SECRET: _secret,
    GOOGLE_CLIENT_ID: _gid,
    GOOGLE_CLIENT_SECRET: _gsecret,
    ...rest
  } = process.env;
  return loadEnv(
    apple ? { ...rest, APPLE_CLIENT_ID: CLIENT_ID, APPLE_CLIENT_SECRET: CLIENT_SECRET } : rest,
  );
}

function base64url(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/**
 * An ID token as Apple's token endpoint returns it. Better Auth only decodes the one it gets from
 * the token endpoint (server-to-server over TLS, authenticated with the client secret), so the
 * signature here is never checked.
 */
function fakeIdToken(claims: Record<string, unknown>): string {
  const now = Math.floor(Date.now() / 1000);
  return [
    base64url({ alg: 'RS256', kid: 'test-kid' }),
    base64url({ iss: APPLE_ORIGIN, aud: CLIENT_ID, iat: now, exp: now + 3600, ...claims }),
    'c2lnbmF0dXJl',
  ].join('.');
}

/** All cookies (name=value) a response sets, joined for a Cookie header. */
function cookiesOf(setCookie: string[] | string | undefined): string {
  return ([] as string[])
    .concat(setCookie ?? [])
    .map((c) => c.split(';', 1)[0] ?? '')
    .join('; ');
}

function setCookieList(res: request.Response): string[] {
  return ([] as string[]).concat(res.headers['set-cookie'] ?? []);
}

let counter = 0;
function uniqueAppleUser(): { sub: string; email: string } {
  counter += 1;
  return {
    sub: `000123.apple${String(counter)}.0456`,
    email: `apple${String(counter)}@privaterelay.appleid.com`,
  };
}

async function clearRateLimits(redis: Redis): Promise<void> {
  const keys = await redis.keys(`${RATE_LIMIT_KEY_PREFIX}:*`);
  if (keys.length > 0) {
    await redis.del(...keys);
  }
}

// Sign in with Apple (task 2.5) inside the full api, wired through AuthModule from an env with an
// Apple client. Apple itself is never contacted: the token endpoint is stubbed on fetch.
describe('Sign in with Apple (task 2.5)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let redis: Redis;
  let env: ApiEnv;
  const realFetch = globalThis.fetch.bind(globalThis);
  /** The refresh token the stubbed token endpoint hands out next. */
  let refreshToken = 'r.apple-refresh-1';
  let idToken = '';
  const tokenRequests: URLSearchParams[] = [];

  /** Starts Apple sign-in; returns the authorization URL and the state cookies. */
  async function start() {
    const res = await request(app.getHttpServer())
      .post('/api/auth/sign-in/social')
      .set({ Origin: TRUSTED_ORIGIN, 'Accept-Language': 'en-GB,en;q=0.9' })
      .send({ provider: 'apple', callbackURL: '/nl' });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const { url } = res.body as { url: string };
    return { url: new URL(url), cookies: cookiesOf(res.headers['set-cookie']) };
  }

  /**
   * Apple's form_post back to us: a cross-site POST from appleid.apple.com. The browser sends no
   * SameSite=Lax cookie with it, so none is set here.
   */
  function applePost(form: Record<string, string>) {
    return request(app.getHttpServer())
      .post('/api/auth/callback/apple')
      .type('form')
      .set({ Origin: APPLE_ORIGIN, 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'navigate' })
      .send(form);
  }

  /** The whole round trip: authorize, Apple's POST, then the GET it redirects to. */
  async function signInWithApple(claims: Record<string, unknown>, user?: unknown) {
    idToken = fakeIdToken(claims);
    const { url, cookies } = await start();
    const state = url.searchParams.get('state') ?? '';
    const post = await applePost({
      code: 'test-code',
      state,
      ...(user === undefined ? {} : { user: JSON.stringify(user) }),
    });
    expect(post.status, JSON.stringify(post.body)).toBe(302);
    const location = new URL(String(post.headers['location']));
    const res = await request(app.getHttpServer())
      .get(location.pathname + location.search)
      .set({ 'Accept-Language': 'en-GB,en;q=0.9', Cookie: cookies });
    return { post, location, res };
  }

  beforeAll(async () => {
    prisma = createTestPrisma();
    redis = new Redis(testRedisUrl(), { lazyConnect: true });
    await redis.connect();
    await resetDatabase(prisma);
    await prisma.country.create({
      data: { code: 'NL', names: { nl: 'Nederland', en: 'Netherlands' } },
    });
    env = testEnv(true);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(API_ENV)
      .useValue(env)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.useLogger(false);
    await app.init();
  });

  beforeEach(async () => {
    await clearRateLimits(redis);
    tokenRequests.length = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.startsWith(TOKEN_ENDPOINT)) {
        const body = init?.body;
        tokenRequests.push(
          body instanceof URLSearchParams
            ? body
            : new URLSearchParams(typeof body === 'string' ? body : ''),
        );
        return Response.json({
          access_token: 'a.apple-access-token',
          refresh_token: refreshToken,
          id_token: idToken,
          expires_in: 3600,
          token_type: 'Bearer',
        });
      }
      if (url.startsWith(KEYS_ENDPOINT)) {
        return Response.json({ keys: [] });
      }
      if (url.startsWith('https://')) {
        throw new Error(`unexpected network call in a test: ${url}`);
      }
      return realFetch(input, init);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
    await resetDatabase(prisma);
    await prisma.$disconnect();
    await redis.quit();
  });

  it('returns an Apple authorization URL with only the email scope, form_post, PKCE and state', async () => {
    const { url, cookies } = await start();
    expect(url.origin + url.pathname).toBe('https://appleid.apple.com/auth/authorize');
    expect(url.searchParams.get('client_id')).toBe(CLIENT_ID);
    expect(url.searchParams.get('scope')).toBe('email');
    expect(url.searchParams.get('response_mode')).toBe('form_post');
    expect(url.searchParams.get('redirect_uri')).toBe(`${TRUSTED_ORIGIN}/api/auth/callback/apple`);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('state')).toBeTruthy();
    expect(url.toString()).not.toContain(CLIENT_SECRET);
    expect(cookies).not.toBe('');
  });

  it('has no direct ID-token sign-in for Apple', async () => {
    const { sub, email } = uniqueAppleUser();
    const res = await request(app.getHttpServer())
      .post('/api/auth/sign-in/social')
      .set({ Origin: TRUSTED_ORIGIN })
      .send({
        provider: 'apple',
        callbackURL: '/nl',
        idToken: { token: fakeIdToken({ sub, email, email_verified: 'true' }) },
      });
    expect(res.status).toBe(404);
    expect(await prisma.user.count({ where: { email } })).toBe(0);
  });

  it('turns Apple’s cross-site POST into a GET redirect without the name in the URL', async () => {
    const { sub, email } = uniqueAppleUser();
    const { post, location } = await signInWithApple(
      { sub, email, email_verified: 'true' },
      { name: { firstName: REAL_FIRST, lastName: REAL_LAST }, email },
    );
    expect(location.pathname).toBe('/api/auth/callback/apple');
    expect(location.searchParams.get('code')).toBe('test-code');
    expect(location.searchParams.get('state')).toBeTruthy();
    expect(location.searchParams.has('user')).toBe(false);
    expect(String(post.headers['location'])).not.toContain(REAL_FIRST);
    expect(String(post.headers['location'])).not.toContain(encodeURIComponent(email));
    expect(setCookieList(post).some((c) => c.startsWith('guesshive.session_token='))).toBe(false);
  });

  it('creates a user with a placeholder profile, keeps only the encrypted refresh token, and signs in', async () => {
    const { sub, email } = uniqueAppleUser();
    refreshToken = 'r.apple-refresh-first';
    const { res } = await signInWithApple(
      { sub, email, email_verified: 'true', is_private_email: 'true' },
      { name: { firstName: REAL_FIRST, lastName: REAL_LAST }, email },
    );
    expect(res.status).toBe(302);
    expect(res.headers['location']).toBe('/nl');
    const session = setCookieList(res).find((c) => c.startsWith('guesshive.session_token='));
    expect(session).toMatch(/;\s*HttpOnly/i);

    expect(tokenRequests).toHaveLength(1);
    expect(tokenRequests[0]?.get('client_secret')).toBe(CLIENT_SECRET);

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.displayUsername).toMatch(PLACEHOLDER);
    expect(user.emailVerified).toBe(true);
    expect(user.avatarUrl).toBeNull();
    expect(JSON.stringify(user)).not.toContain(REAL_FIRST);

    const accounts = await prisma.account.findMany({ where: { userId: user.id } });
    expect(accounts).toHaveLength(1);
    const account = accounts[0];
    expect(account).toMatchObject({
      providerId: 'apple',
      accountId: sub,
      accessToken: null,
      idToken: null,
      accessTokenExpiresAt: null,
      refreshTokenExpiresAt: null,
    });
    // Stored encrypted, readable only with BETTER_AUTH_SECRET.
    expect(account?.refreshToken).toBeTruthy();
    expect(account?.refreshToken).not.toContain('r.apple-refresh');
    expect(
      await symmetricDecrypt({ key: env.BETTER_AUTH_SECRET, data: account?.refreshToken ?? '' }),
    ).toBe('r.apple-refresh-first');
    expect(JSON.stringify(account)).not.toMatch(/a\.apple-access|eyJ|Realfirst/);
  });

  it('replaces the stored refresh token on the next sign-in, still encrypted', async () => {
    const { sub, email } = uniqueAppleUser();
    refreshToken = 'r.apple-refresh-old';
    await signInWithApple({ sub, email, email_verified: 'true' });
    refreshToken = 'r.apple-refresh-new';
    const { res } = await signInWithApple({ sub, email, email_verified: 'true' });
    expect(res.status).toBe(302);
    const account = await prisma.account.findFirstOrThrow({ where: { accountId: sub } });
    expect(account.accessToken).toBeNull();
    expect(account.idToken).toBeNull();
    expect(
      await symmetricDecrypt({ key: env.BETTER_AUTH_SECRET, data: account.refreshToken ?? '' }),
    ).toBe('r.apple-refresh-new');
    expect(await prisma.account.count({ where: { accountId: sub } })).toBe(1);
  });

  function existingUser(email: string, emailVerified: boolean) {
    counter += 1;
    return prisma.user.create({
      data: {
        email,
        emailVerified,
        username: `bestaand${String(counter)}`,
        displayUsername: `Bestaand${String(counter)}`,
        countryCode: 'NL',
        locale: 'nl',
        timezone: 'Europe/Amsterdam',
      },
    });
  }

  it.each([
    ['the string "true"', 'true'],
    ['a boolean true', true],
  ])(
    'links Apple to an existing verified account (email_verified as %s), keeping only the encrypted refresh token',
    async (_label, verified) => {
      const { sub, email } = uniqueAppleUser();
      const existing = await existingUser(email, true);
      refreshToken = 'r.apple-refresh-linked';
      const usersBefore = await prisma.user.count();
      const { res } = await signInWithApple({ sub, email, email_verified: verified });
      expect(res.status).toBe(302);
      expect(res.headers['location']).toBe('/nl');
      expect(await prisma.user.count()).toBe(usersBefore);
      const account = await prisma.account.findFirstOrThrow({ where: { accountId: sub } });
      expect(account).toMatchObject({
        userId: existing.id,
        providerId: 'apple',
        accessToken: null,
        idToken: null,
        accessTokenExpiresAt: null,
        refreshTokenExpiresAt: null,
      });
      expect(
        await symmetricDecrypt({ key: env.BETTER_AUTH_SECRET, data: account.refreshToken ?? '' }),
      ).toBe('r.apple-refresh-linked');
    },
  );

  it.each([
    ['the local address is unverified', false, 'true'],
    ['Apple says the address is unverified', true, 'false'],
  ])('does not link when %s (account_not_linked, no account)', async (_label, local, apple) => {
    const { sub, email } = uniqueAppleUser();
    await existingUser(email, local);
    const { res } = await signInWithApple({ sub, email, email_verified: apple });
    expect(res.status).toBe(302);
    expect(res.headers['location']).toMatch(/[?&]error=account_not_linked/);
    expect(setCookieList(res).some((c) => c.startsWith('guesshive.session_token='))).toBe(false);
    expect(await prisma.account.count({ where: { accountId: sub } })).toBe(0);
  });

  it('ignores a user field sent on the GET callback (no error, name stored nowhere)', async () => {
    const { sub, email } = uniqueAppleUser();
    idToken = fakeIdToken({ sub, email, email_verified: 'true' });
    const { url, cookies } = await start();
    const res = await request(app.getHttpServer())
      .get('/api/auth/callback/apple')
      .query({
        code: 'test-code',
        state: url.searchParams.get('state') ?? '',
        user: JSON.stringify({ name: { firstName: REAL_FIRST, lastName: REAL_LAST }, email }),
      })
      .set({ Cookie: cookies });
    expect(res.status).toBe(302);
    expect(res.headers['location']).toBe('/nl');
    const user = await prisma.user.findUniqueOrThrow({
      where: { email },
      include: { accounts: true },
    });
    expect(JSON.stringify(user)).not.toContain(REAL_FIRST);
    expect(JSON.stringify(user)).not.toContain(REAL_LAST);
  });

  it('refuses a callback without the state cookie (no session, no account)', async () => {
    const { sub, email } = uniqueAppleUser();
    idToken = fakeIdToken({ sub, email, email_verified: 'true' });
    const { url } = await start();
    const post = await applePost({ code: 'test-code', state: url.searchParams.get('state') ?? '' });
    const location = new URL(String(post.headers['location']));
    const res = await request(app.getHttpServer()).get(location.pathname + location.search);
    expect(res.status).toBe(302);
    expect(res.headers['location']).toMatch(/[?&]error=/);
    expect(setCookieList(res).some((c) => c.startsWith('guesshive.session_token='))).toBe(false);
    expect(await prisma.account.count({ where: { accountId: sub } })).toBe(0);
  });
});

// Without APPLE_CLIENT_ID / APPLE_CLIENT_SECRET, AuthModule configures no Apple provider.
describe('Sign in with Apple switched off (task 2.5)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let redis: Redis;

  beforeAll(async () => {
    prisma = createTestPrisma();
    redis = new Redis(testRedisUrl(), { lazyConnect: true });
    await redis.connect();
    await clearRateLimits(redis);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(API_ENV)
      .useValue(testEnv(false))
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.useLogger(false);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await resetDatabase(prisma);
    await prisma.$disconnect();
    await redis.quit();
  });

  it('refuses POST /sign-in/social for apple with 404', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/sign-in/social')
      .set({ Origin: TRUSTED_ORIGIN })
      .send({ provider: 'apple', callbackURL: '/nl' });
    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toContain('appleid.apple.com');
  });
});
