import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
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
const CLIENT_ID = '1234567890-test.apps.googleusercontent.com';
const CLIENT_SECRET = 'GOCSPX-integration-test-secret';
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const CERTS_ENDPOINT = 'https://www.googleapis.com/oauth2/v3/certs';
const PLACEHOLDER = /^bij_[abcdefghjkmnpqrstuvwxyz23456789]{10}$/;
const REAL_NAME = 'Real Name';
const PICTURE = 'https://lh3.googleusercontent.com/a/real-photo';

/** The environment the api would load, with or without a Google client (never the dev .env). */
function testEnv(google: boolean): ApiEnv {
  const { GOOGLE_CLIENT_ID: _id, GOOGLE_CLIENT_SECRET: _secret, ...rest } = process.env;
  return loadEnv(
    google ? { ...rest, GOOGLE_CLIENT_ID: CLIENT_ID, GOOGLE_CLIENT_SECRET: CLIENT_SECRET } : rest,
  );
}

function base64url(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/**
 * An ID token as Google's token endpoint returns it. Better Auth only decodes the one it gets
 * from the token endpoint (server-to-server over TLS, authenticated with the client secret), so
 * the signature here is never checked.
 */
function fakeIdToken(claims: Record<string, unknown>): string {
  const now = Math.floor(Date.now() / 1000);
  return [
    base64url({ alg: 'RS256', kid: 'test-kid', typ: 'JWT' }),
    base64url({
      iss: 'https://accounts.google.com',
      aud: CLIENT_ID,
      iat: now,
      exp: now + 3600,
      name: REAL_NAME,
      given_name: 'Real',
      family_name: 'Name',
      picture: PICTURE,
      ...claims,
    }),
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
function uniqueGoogleUser(): { sub: string; email: string } {
  counter += 1;
  return { sub: `10987654321${String(counter)}`, email: `google${String(counter)}@guesshive.test` };
}

async function clearRateLimits(redis: Redis): Promise<void> {
  const keys = await redis.keys(`${RATE_LIMIT_KEY_PREFIX}:*`);
  if (keys.length > 0) {
    await redis.del(...keys);
  }
}

// Google sign-in (task 2.4) inside the full api, wired through AuthModule from an env with a
// Google client. Google itself is never contacted: the token endpoint is stubbed on fetch.
describe('Google sign-in (task 2.4)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let redis: Redis;
  const realFetch = globalThis.fetch.bind(globalThis);
  /** What the stubbed token endpoint answers next. */
  let tokenResponse: () => Response;
  const tokenRequests: URLSearchParams[] = [];

  function tokenJson(idToken: string, extra: Record<string, unknown> = {}): Response {
    return Response.json({
      access_token: 'ya29.test-access-token',
      refresh_token: '1//test-refresh-token',
      id_token: idToken,
      expires_in: 3599,
      refresh_token_expires_in: 604_800,
      scope: 'openid https://www.googleapis.com/auth/userinfo.email',
      token_type: 'Bearer',
      ...extra,
    });
  }

  function respondWith(claims: Record<string, unknown>): void {
    tokenResponse = () => tokenJson(fakeIdToken(claims));
  }

  /** Starts Google sign-in; returns the authorization URL and the state cookies. */
  async function start(body: Record<string, unknown> = {}) {
    const res = await request(app.getHttpServer())
      .post('/api/auth/sign-in/social')
      .set({ Origin: TRUSTED_ORIGIN, 'Accept-Language': 'en-GB,en;q=0.9' })
      .send({ provider: 'google', callbackURL: '/nl', ...body });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const { url, redirect } = res.body as { url: string; redirect: boolean };
    expect(redirect).toBe(true);
    return { url: new URL(url), cookies: cookiesOf(res.headers['set-cookie']) };
  }

  /** Google sending the browser back with a code. */
  function callback(query: Record<string, string>, cookies: string) {
    return request(app.getHttpServer())
      .get('/api/auth/callback/google')
      .query(query)
      .set({ 'Accept-Language': 'en-GB,en;q=0.9', ...(cookies ? { Cookie: cookies } : {}) });
  }

  /** The whole round trip for one Google user; returns the callback response. */
  async function signInWithGoogle(claims: Record<string, unknown>) {
    respondWith(claims);
    const { url, cookies } = await start();
    const state = url.searchParams.get('state') ?? '';
    return callback({ code: 'test-code', state }, cookies);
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
      .overrideProvider(API_ENV)
      .useValue(testEnv(true))
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.useLogger(false);
    await app.init();
  });

  beforeEach(async () => {
    await clearRateLimits(redis);
    tokenRequests.length = 0;
    tokenResponse = () => Response.json({ error: 'invalid_grant' }, { status: 400 });
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.startsWith(TOKEN_ENDPOINT)) {
        const body = init?.body;
        tokenRequests.push(
          body instanceof URLSearchParams
            ? body
            : new URLSearchParams(typeof body === 'string' ? body : ''),
        );
        return tokenResponse();
      }
      if (url.startsWith(CERTS_ENDPOINT)) {
        // No key matches any forged token.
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

  describe('POST /api/auth/sign-in/social', () => {
    it('returns a Google authorization URL with only openid and email, PKCE and state', async () => {
      const { url, cookies } = await start();
      expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
      expect(url.searchParams.get('client_id')).toBe(CLIENT_ID);
      expect(url.searchParams.get('response_type')).toBe('code');
      expect(url.searchParams.get('redirect_uri')).toBe(
        `${TRUSTED_ORIGIN}/api/auth/callback/google`,
      );
      expect(url.searchParams.get('scope')?.split(' ').sort()).toEqual(['email', 'openid']);
      expect(url.searchParams.get('code_challenge_method')).toBe('S256');
      expect(url.searchParams.get('code_challenge')).toBeTruthy();
      expect(url.searchParams.get('state')).toBeTruthy();
      // The client secret never leaves the api.
      expect(url.toString()).not.toContain(CLIENT_SECRET);
      expect(cookies).not.toBe('');
    });

    it('needs no Turnstile token for Google (owner decision 2026-12-03)', async () => {
      // `start` sends no x-turnstile-token header and expects 200.
      await start();
    });

    it('refuses a callbackURL on another origin', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/sign-in/social')
        .set({ Origin: TRUSTED_ORIGIN })
        .send({ provider: 'google', callbackURL: 'https://evil.example/steal' });
      expect(res.status).toBe(403);
      expect(JSON.stringify(res.body)).not.toContain('accounts.google.com');
    });

    it('refuses a provider that is not configured', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/sign-in/social')
        .set({ Origin: TRUSTED_ORIGIN })
        .send({ provider: 'github', callbackURL: '/nl' });
      expect(res.status).toBe(404);
    });

    it('has no direct ID-token sign-in: 404 ID_TOKEN_NOT_SUPPORTED, no user, no cookie', async () => {
      const { sub, email } = uniqueGoogleUser();
      const res = await request(app.getHttpServer())
        .post('/api/auth/sign-in/social')
        .set({ Origin: TRUSTED_ORIGIN })
        .send({
          provider: 'google',
          callbackURL: '/nl',
          idToken: { token: fakeIdToken({ sub, email, email_verified: true }) },
        });
      expect(res.status).toBe(404);
      expect((res.body as { code: string }).code).toBe('ID_TOKEN_NOT_SUPPORTED');
      expect(setCookieList(res).some((c) => c.startsWith('guesshive.session_token='))).toBe(false);
      expect(await prisma.user.count({ where: { email } })).toBe(0);
    });
  });

  describe('POST /api/auth/sign-in/social: request policy', () => {
    it.each([
      ['scopes', { scopes: ['profile'] }],
      ['additionalParams', { additionalParams: { prompt: 'none' } }],
      ['loginHint', { loginHint: 'someone@example.test' }],
      ['additionalData', { additionalData: { x: 1 } }],
      ['requestSignUp', { requestSignUp: true }],
    ])(
      'refuses a client-set %s with 400 SOCIAL_SIGN_IN_FIELD_NOT_ALLOWED',
      async (_field, extra) => {
        const res = await request(app.getHttpServer())
          .post('/api/auth/sign-in/social')
          .set({ Origin: TRUSTED_ORIGIN })
          .send({ provider: 'google', callbackURL: '/nl', ...extra });
        expect(res.status).toBe(400);
        expect((res.body as { code: string }).code).toBe('SOCIAL_SIGN_IN_FIELD_NOT_ALLOWED');
      },
    );

    it.each(['errorCallbackURL', 'newUserCallbackURL'])(
      'refuses a %s on another origin with 403',
      async (field) => {
        const res = await request(app.getHttpServer())
          .post('/api/auth/sign-in/social')
          .set({ Origin: TRUSTED_ORIGIN })
          .send({ provider: 'google', callbackURL: '/nl', [field]: 'https://evil.example/x' });
        expect(res.status).toBe(403);
      },
    );
  });

  describe('GET /api/auth/callback/google', () => {
    it('creates a user with a placeholder profile and no token, and signs them in', async () => {
      const { sub, email } = uniqueGoogleUser();
      const res = await signInWithGoogle({ sub, email, email_verified: true });

      expect(res.status).toBe(302);
      expect(res.headers['location']).toBe('/nl');
      const session = setCookieList(res).find((c) => c.startsWith('guesshive.session_token='));
      expect(session).toBeDefined();
      expect(session).toMatch(/;\s*HttpOnly/i);
      expect(session).toMatch(/;\s*SameSite=Lax/i);

      // The code was exchanged once, server-side, with PKCE and our redirect URI.
      expect(tokenRequests).toHaveLength(1);
      expect(tokenRequests[0]?.get('code')).toBe('test-code');
      expect(tokenRequests[0]?.get('code_verifier')).toBeTruthy();
      expect(tokenRequests[0]?.get('redirect_uri')).toBe(
        `${TRUSTED_ORIGIN}/api/auth/callback/google`,
      );

      const user = await prisma.user.findUniqueOrThrow({ where: { email } });
      expect(user.displayUsername).toMatch(PLACEHOLDER);
      expect(user.displayUsername).not.toBe(REAL_NAME);
      expect(user.username).toBe(user.displayUsername.toLowerCase());
      expect(user.avatarUrl).toBeNull();
      expect(user.emailVerified).toBe(true);
      expect(user.countryCode).toBe('NL');
      expect(user.locale).toBe('en');
      expect(user.timezone).toBe('Europe/Amsterdam');
      expect(JSON.stringify(user)).not.toContain(REAL_NAME);
      expect(JSON.stringify(user)).not.toContain(PICTURE);

      const accounts = await prisma.account.findMany({ where: { userId: user.id } });
      expect(accounts).toHaveLength(1);
      expect(accounts[0]).toMatchObject({
        providerId: 'google',
        accountId: sub,
        password: null,
        accessToken: null,
        refreshToken: null,
        idToken: null,
        accessTokenExpiresAt: null,
        refreshTokenExpiresAt: null,
      });
      // Nothing from the token response or the ID token is stored anywhere on the account.
      expect(JSON.stringify(accounts[0])).not.toMatch(/ya29|1\/\/test|eyJ|Real Name/);

      // The session cookie works.
      const me = await request(app.getHttpServer())
        .get('/api/auth/get-session')
        .set({ Cookie: cookiesOf(res.headers['set-cookie']) });
      expect(me.status).toBe(200);
      expect((me.body as { user: { id: string } }).user.id).toBe(user.id);
    });

    it('signs the same Google user in again without a second user or any stored token', async () => {
      const { sub, email } = uniqueGoogleUser();
      const first = await signInWithGoogle({ sub, email, email_verified: true });
      expect(first.status).toBe(302);
      const user = await prisma.user.findUniqueOrThrow({ where: { email } });

      const second = await signInWithGoogle({
        sub,
        email,
        email_verified: true,
        name: 'Another Real Name',
        picture: 'https://lh3.googleusercontent.com/a/new-photo',
      });
      expect(second.status).toBe(302);
      expect(second.headers['location']).toBe('/nl');
      expect(setCookieList(second).some((c) => c.startsWith('guesshive.session_token='))).toBe(
        true,
      );

      expect(await prisma.user.count({ where: { email } })).toBe(1);
      const after = await prisma.user.findUniqueOrThrow({ where: { email } });
      expect(after.displayUsername).toBe(user.displayUsername);
      expect(after.username).toBe(user.username);
      expect(after.avatarUrl).toBeNull();
      const accounts = await prisma.account.findMany({ where: { userId: user.id } });
      expect(accounts).toHaveLength(1);
      expect(accounts[0]).toMatchObject({
        accountId: sub,
        accessToken: null,
        refreshToken: null,
        idToken: null,
        accessTokenExpiresAt: null,
        refreshTokenExpiresAt: null,
      });
      expect(await prisma.session.count({ where: { userId: user.id } })).toBe(2);
    });

    it('matches on the Google subject, not the email: a changed address is the same user', async () => {
      const { sub, email } = uniqueGoogleUser();
      await signInWithGoogle({ sub, email, email_verified: true });
      const user = await prisma.user.findUniqueOrThrow({ where: { email } });
      const res = await signInWithGoogle({
        sub,
        email: `renamed-${email}`,
        email_verified: true,
      });
      expect(res.status).toBe(302);
      expect(await prisma.user.count({ where: { email: `renamed-${email}` } })).toBe(0);
      const sessions = await prisma.session.findMany({ where: { userId: user.id } });
      expect(sessions).toHaveLength(2);
    });

    // Documents current behaviour: Better Auth creates the account and signs it in, but leaves
    // emailVerified false when Google says the address is not verified. Google normally only
    // sends email_verified=false for non-Gmail addresses whose ownership it never checked.
    it('signs in a Google user whose email Google has not verified, unverified', async () => {
      const { sub, email } = uniqueGoogleUser();
      const res = await signInWithGoogle({ sub, email, email_verified: false });
      expect(res.status).toBe(302);
      expect(res.headers['location']).toBe('/nl');
      expect(setCookieList(res).some((c) => c.startsWith('guesshive.session_token='))).toBe(true);
      const user = await prisma.user.findUniqueOrThrow({ where: { email } });
      expect(user.emailVerified).toBe(false);
      expect(user.displayUsername).toMatch(PLACEHOLDER);
    });

    it('lower-cases the email Google sends', async () => {
      const { sub, email } = uniqueGoogleUser();
      await signInWithGoogle({ sub, email: email.toUpperCase(), email_verified: true });
      expect(await prisma.user.count({ where: { email } })).toBe(1);
    });

    it('links Google to an existing verified account without touching its profile', async () => {
      const { sub, email } = uniqueGoogleUser();
      const existing = await prisma.user.create({
        data: {
          email,
          emailVerified: true,
          username: `bestaand${String(counter)}`,
          displayUsername: `Bestaand${String(counter)}`,
          countryCode: 'NL',
          locale: 'nl',
          timezone: 'Europe/Amsterdam',
        },
      });
      const res = await signInWithGoogle({ sub, email, email_verified: true });
      expect(res.status).toBe(302);
      expect(res.headers['location']).toBe('/nl');

      expect(await prisma.user.count({ where: { email } })).toBe(1);
      const after = await prisma.user.findUniqueOrThrow({ where: { id: existing.id } });
      expect(after.displayUsername).toBe(existing.displayUsername);
      expect(after.avatarUrl).toBeNull();
      expect(after.locale).toBe('nl');
      const accounts = await prisma.account.findMany({ where: { userId: existing.id } });
      expect(accounts).toHaveLength(1);
      expect(accounts[0]).toMatchObject({
        providerId: 'google',
        accountId: sub,
        accessToken: null,
        refreshToken: null,
        idToken: null,
        accessTokenExpiresAt: null,
        refreshTokenExpiresAt: null,
      });
    });

    it('does not link Google to an existing account whose email is not verified', async () => {
      const { sub, email } = uniqueGoogleUser();
      const existing = await prisma.user.create({
        data: {
          email,
          emailVerified: false,
          username: `onbevestigd${String(counter)}`,
          displayUsername: `onbevestigd${String(counter)}`,
          countryCode: 'NL',
          locale: 'nl',
          timezone: 'Europe/Amsterdam',
        },
      });
      const res = await signInWithGoogle({ sub, email, email_verified: true });
      expect(res.status).toBe(302);
      expect(res.headers['location']).toMatch(/[?&]error=account_not_linked/);
      expect(setCookieList(res).some((c) => c.startsWith('guesshive.session_token='))).toBe(false);
      expect(await prisma.account.count({ where: { userId: existing.id } })).toBe(0);
      expect(await prisma.session.count({ where: { userId: existing.id } })).toBe(0);
    });

    it('refuses a callback without the state cookie (login CSRF)', async () => {
      const { sub, email } = uniqueGoogleUser();
      respondWith({ sub, email, email_verified: true });
      const { url } = await start();
      const res = await callback(
        { code: 'test-code', state: url.searchParams.get('state') ?? '' },
        '',
      );
      expect(res.status).toBe(302);
      expect(res.headers['location']).toMatch(/[?&]error=/);
      expect(res.headers['location']).not.toBe('/nl');
      expect(setCookieList(res).some((c) => c.startsWith('guesshive.session_token='))).toBe(false);
      expect(tokenRequests).toHaveLength(0);
      expect(await prisma.user.count({ where: { email } })).toBe(0);
    });

    it("refuses a callback with another sign-in attempt's state", async () => {
      const { sub, email } = uniqueGoogleUser();
      respondWith({ sub, email, email_verified: true });
      const first = await start();
      const second = await start();
      const res = await callback(
        { code: 'test-code', state: second.url.searchParams.get('state') ?? '' },
        first.cookies,
      );
      expect(res.status).toBe(302);
      expect(res.headers['location']).toMatch(/[?&]error=/);
      expect(await prisma.user.count({ where: { email } })).toBe(0);
    });

    it('refuses a callback without state or with a made-up state', async () => {
      const { cookies } = await start();
      const queries: Record<string, string>[] = [
        { code: 'test-code' },
        { code: 'test-code', state: 'made-up' },
      ];
      for (const query of queries) {
        const res = await callback(query, cookies);
        expect(res.status).toBe(302);
        expect(res.headers['location']).toMatch(/[?&]error=/);
      }
      expect(tokenRequests).toHaveLength(0);
    });

    it('cannot reuse a state after a completed sign-in', async () => {
      const { sub, email } = uniqueGoogleUser();
      respondWith({ sub, email, email_verified: true });
      const { url, cookies } = await start();
      const state = url.searchParams.get('state') ?? '';
      expect((await callback({ code: 'test-code', state }, cookies)).headers['location']).toBe(
        '/nl',
      );
      const replay = await callback({ code: 'test-code', state }, cookies);
      expect(replay.status).toBe(302);
      expect(replay.headers['location']).toMatch(/[?&]error=/);
    });

    it('redirects to an error and creates nothing when Google refuses the code', async () => {
      const accountsBefore = await prisma.account.count();
      const usersBefore = await prisma.user.count();
      const { url, cookies } = await start();
      // tokenResponse defaults to 400 invalid_grant.
      const res = await callback(
        { code: 'bad-code', state: url.searchParams.get('state') ?? '' },
        cookies,
      );
      expect(res.status).toBe(302);
      expect(res.headers['location']).toMatch(/[?&]error=invalid_code/);
      expect(setCookieList(res).some((c) => c.startsWith('guesshive.session_token='))).toBe(false);
      expect(await prisma.account.count()).toBe(accountsBefore);
      expect(await prisma.user.count()).toBe(usersBefore);
    });

    it('redirects to an error when the user cancels at Google', async () => {
      const { url, cookies } = await start();
      const res = await callback(
        { error: 'access_denied', state: url.searchParams.get('state') ?? '' },
        cookies,
      );
      expect(res.status).toBe(302);
      expect(res.headers['location']).toMatch(/[?&]error=access_denied/);
      expect(tokenRequests).toHaveLength(0);
    });

    it('refuses an ID token without an email', async () => {
      const { sub } = uniqueGoogleUser();
      const before = await prisma.user.count();
      const res = await signInWithGoogle({ sub, email_verified: true });
      expect(res.status).toBe(302);
      expect(res.headers['location']).toMatch(/[?&]error=/);
      expect(await prisma.user.count()).toBe(before);
      expect(await prisma.account.count({ where: { accountId: sub } })).toBe(0);
    });
  });
});

// Without GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET, AuthModule configures no provider.
describe('Google sign-in switched off (task 2.4)', () => {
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

  it('refuses POST /sign-in/social for google with 404', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/sign-in/social')
      .set({ Origin: TRUSTED_ORIGIN })
      .send({ provider: 'google', callbackURL: '/nl' });
    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toContain('accounts.google.com');
  });

  it('refuses a Google callback', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/auth/callback/google')
      .query({ code: 'test-code', state: 'anything' });
    expect(res.status).toBe(302);
    expect(res.headers['location']).toMatch(/[?&]error=/);
    expect(setCookieList(res).some((c) => c.startsWith('guesshive.session_token='))).toBe(false);
    expect(await prisma.account.count({ where: { providerId: 'google' } })).toBe(0);
  });
});
