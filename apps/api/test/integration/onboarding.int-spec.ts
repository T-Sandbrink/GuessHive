import { Controller, Get } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { TERMS_VERSION } from '@guesshive/shared';
import { Redis } from 'ioredis';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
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
const PASSWORD = 'correct-horse-battery-staple';

/** A plain protected route: signed in, ACTIVE and onboarded (default deny). */
@Controller('test-onboarding')
class ProtectedController {
  @Get('protected')
  protectedRoute(): { ok: true } {
    return { ok: true };
  }
}

/** The session cookie (name=value) from a Set-Cookie list. */
function sessionCookieOf(setCookie: string[] | string | undefined): string {
  const list = Array.isArray(setCookie) ? setCookie : setCookie === undefined ? [] : [setCookie];
  const header = list.find((c) => c.startsWith('guesshive.session_token='));
  if (header === undefined) {
    throw new Error('no guesshive.session_token cookie set');
  }
  return header.split(';', 1)[0] ?? '';
}

interface ErrorBody {
  code: string;
  message: string;
  issues?: { location: string; path: (string | number)[]; code: string }[];
}

const CATEGORIES = [
  { slug: 'sport', names: { nl: 'Sport', en: 'Sport' }, icon: 'trophy', sortOrder: 2 },
  { slug: 'eten', names: { nl: 'Eten', en: 'Food' }, icon: 'utensils', sortOrder: 1 },
  { slug: 'film', names: { nl: 'Film', en: 'Film' }, icon: 'film', sortOrder: 2 },
  {
    slug: 'politiek',
    names: { nl: 'Politiek', en: 'Politics' },
    icon: 'landmark',
    sortOrder: 3,
    sensitive: true,
  },
] as const;

let counter = 0;

// The mandatory onboarding (task 2.11) inside the full api, against the test database: the
// OnboardingGuard, GET /me/onboarding, GET /me/username-availability and POST /me/onboarding.
describe('onboarding (task 2.11)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let redis: Redis;

  /** Signs up a fresh, not-onboarded user and returns its session cookie and id. */
  async function newUser(): Promise<{ cookie: string; email: string; userId: string }> {
    counter += 1;
    const email = `onboard${String(counter)}@guesshive.test`;
    const res = await request(app.getHttpServer())
      .post('/api/auth/sign-up/email')
      .set({ Origin: TRUSTED_ORIGIN, ...TURNSTILE_OK })
      .send({ email, password: PASSWORD, name: 'Test' });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const user = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
    return { cookie: sessionCookieOf(res.headers['set-cookie']), email, userId: user.id };
  }

  function get(path: string, cookie?: string): request.Test {
    const req = request(app.getHttpServer()).get(path);
    return cookie === undefined ? req : req.set('Cookie', cookie);
  }

  function complete(cookie: string | undefined, body: unknown): request.Test {
    const req = request(app.getHttpServer()).post('/me/onboarding').set('Origin', TRUSTED_ORIGIN);
    return (cookie === undefined ? req : req.set('Cookie', cookie)).send(body as object);
  }

  function validBody(username: string, extra: Record<string, unknown> = {}) {
    return {
      username,
      countryCode: 'BE',
      interests: ['sport', 'film'],
      acceptTerms: true,
      confirmAge: true,
      ...extra,
    };
  }

  beforeAll(async () => {
    prisma = createTestPrisma();
    redis = new Redis(testRedisUrl(), { lazyConnect: true });
    await redis.connect();
    await prisma.country.createMany({
      data: [
        { code: 'NL', names: { nl: 'Nederland', en: 'Netherlands' } },
        { code: 'BE', names: { nl: 'België', en: 'Belgium' } },
      ],
    });
    await prisma.region.create({
      data: { code: 'NL-UT', countryCode: 'NL', names: { nl: 'Utrecht', en: 'Utrecht' } },
    });
    await prisma.category.createMany({ data: [...CATEGORIES] });
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ProtectedController],
    })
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
    const keys = await redis.keys(`${RATE_LIMIT_KEY_PREFIX}:*`);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  });

  afterAll(async () => {
    await app.close();
    await resetDatabase(prisma);
    await prisma.$disconnect();
    await redis.quit();
  });

  describe('guests', () => {
    it.each(['/me/onboarding', '/me/username-availability?username=SamDeBij'])(
      'answers GET %s with 401 UNAUTHORIZED',
      async (path) => {
        const res = await get(path).expect(401);
        expect((res.body as ErrorBody).code).toBe('UNAUTHORIZED');
      },
    );

    it('answers POST /me/onboarding with 401 UNAUTHORIZED', async () => {
      const res = await complete(undefined, validBody('GuestBee')).expect(401);
      expect((res.body as ErrorBody).code).toBe('UNAUTHORIZED');
    });
  });

  describe('OnboardingGuard', () => {
    it('answers a not-onboarded user on a protected route with 403 ONBOARDING_REQUIRED', async () => {
      const { cookie } = await newUser();
      const res = await get('/test-onboarding/protected', cookie).expect(403);
      expect(res.body).toEqual({
        code: 'ONBOARDING_REQUIRED',
        message: expect.any(String) as unknown,
      });
    });

    it('lets a not-onboarded user use the /me onboarding endpoints', async () => {
      const { cookie } = await newUser();
      await get('/me/onboarding', cookie).expect(200);
      await get('/me/username-availability?username=SomeBee', cookie).expect(200);
    });

    it('lets a not-onboarded user reach public routes', async () => {
      const { cookie } = await newUser();
      await get('/health', cookie).expect(200);
    });

    it('answers a BANNED, not-onboarded user on /me/onboarding with ACCOUNT_BANNED', async () => {
      const { cookie, email } = await newUser();
      await prisma.user.update({ where: { email }, data: { status: 'BANNED' } });
      const res = await get('/me/onboarding', cookie).expect(403);
      expect((res.body as ErrorBody).code).toBe('ACCOUNT_BANNED');
    });
  });

  describe('happy path', () => {
    it('status → availability → complete → protected route 200, with the right columns', async () => {
      const { cookie, userId } = await newUser();
      // An interest from before onboarding is replaced, not kept.
      const eten = await prisma.category.findUniqueOrThrow({ where: { slug: 'eten' } });
      await prisma.userInterest.create({ data: { userId, categoryId: eten.id } });
      await prisma.user.update({ where: { id: userId }, data: { regionCode: 'NL-UT' } });

      const status = await get('/me/onboarding', cookie).expect(200);
      expect(status.body).toEqual({
        completed: false,
        suggestedCountryCode: 'NL',
        termsVersion: TERMS_VERSION,
        categories: [
          { slug: 'eten', names: { nl: 'Eten', en: 'Food' }, icon: 'utensils', sensitive: false },
          { slug: 'film', names: { nl: 'Film', en: 'Film' }, icon: 'film', sensitive: false },
          { slug: 'sport', names: { nl: 'Sport', en: 'Sport' }, icon: 'trophy', sensitive: false },
          {
            slug: 'politiek',
            names: { nl: 'Politiek', en: 'Politics' },
            icon: 'landmark',
            sensitive: true,
          },
        ],
      });

      const available = await get('/me/username-availability?username=Sam.DeBij', cookie).expect(
        200,
      );
      expect(available.body).toEqual({ available: true });

      const before = Date.now();
      const res = await complete(
        cookie,
        validBody('Sam.DeBij', { timezone: 'Europe/Brussels' }),
      ).expect(200);
      expect(res.body).toEqual({
        username: 'Sam.DeBij',
        countryCode: 'BE',
        interests: ['sport', 'film'],
      });

      const user = await prisma.user.findUniqueOrThrow({
        where: { id: userId },
        include: { interests: { include: { category: true } } },
      });
      expect(user.displayUsername).toBe('Sam.DeBij');
      expect(user.username).toBe('sam.debij');
      expect(user.countryCode).toBe('BE');
      expect(user.regionCode).toBeNull();
      expect(user.timezone).toBe('Europe/Brussels');
      expect(user.termsVersion).toBe(TERMS_VERSION);
      expect(user.termsAcceptedAt).toBeInstanceOf(Date);
      expect(user.ageConfirmedAt).toEqual(user.termsAcceptedAt);
      expect(user.termsAcceptedAt?.getTime()).toBeGreaterThanOrEqual(before - 1000);
      expect(user.interests.map((i) => i.category.slug).sort()).toEqual(['film', 'sport']);

      // The next request sees the user as onboarded.
      const ok = await get('/test-onboarding/protected', cookie).expect(200);
      expect(ok.body).toEqual({ ok: true });
      const after = await get('/me/onboarding', cookie).expect(200);
      expect((after.body as { completed: boolean }).completed).toBe(true);
      expect((after.body as { suggestedCountryCode: string }).suggestedCountryCode).toBe('BE');
      // The chosen name is now taken, for everyone and in any casing.
      const taken = await get('/me/username-availability?username=SAM.DEBIJ', cookie).expect(200);
      expect(taken.body).toEqual({ available: false });
    });

    it('keeps Europe/Amsterdam when no timezone is sent, and accepts no interests', async () => {
      const { cookie, userId } = await newUser();
      await complete(cookie, validBody('NoZoneBee', { interests: [] })).expect(200);
      const user = await prisma.user.findUniqueOrThrow({
        where: { id: userId },
        include: { interests: true },
      });
      expect(user.timezone).toBe('Europe/Amsterdam');
      expect(user.interests).toEqual([]);
      expect(user.termsAcceptedAt).not.toBeNull();
    });
  });

  describe('usernames', () => {
    it('answers 409 USERNAME_UNAVAILABLE for a name another user has, case-insensitively', async () => {
      const first = await newUser();
      await complete(first.cookie, validBody('HoningBij')).expect(200);
      const second = await newUser();
      const availability = await get(
        '/me/username-availability?username=honingbij',
        second.cookie,
      ).expect(200);
      expect(availability.body).toEqual({ available: false });
      const res = await complete(second.cookie, validBody('HONINGBIJ')).expect(409);
      expect(res.body).toEqual({
        code: 'USERNAME_UNAVAILABLE',
        message: expect.any(String) as unknown,
      });
      const user = await prisma.user.findUniqueOrThrow({ where: { id: second.userId } });
      expect(user.termsAcceptedAt).toBeNull();
      expect(user.displayUsername).toMatch(/^bij_/);
      await get('/test-onboarding/protected', second.cookie).expect(403);
    });

    it.each(['admin', 'Ad.Min', 'GuessHive_NL', 'BIJ_sam', 'wachtbij'])(
      'answers 409 USERNAME_UNAVAILABLE and available=false for the reserved %s',
      async (username) => {
        const { cookie, userId } = await newUser();
        const availability = await get(
          `/me/username-availability?username=${encodeURIComponent(username)}`,
          cookie,
        ).expect(200);
        expect(availability.body).toEqual({ available: false });
        const res = await complete(cookie, validBody(username)).expect(409);
        expect((res.body as ErrorBody).code).toBe('USERNAME_UNAVAILABLE');
        const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
        expect(user.termsAcceptedAt).toBeNull();
      },
    );

    it('cannot take another account’s placeholder username', async () => {
      const other = await newUser();
      const placeholder = (await prisma.user.findUniqueOrThrow({ where: { id: other.userId } }))
        .displayUsername;
      const { cookie } = await newUser();
      const res = await complete(cookie, validBody(placeholder)).expect(409);
      expect((res.body as ErrorBody).code).toBe('USERNAME_UNAVAILABLE');
    });

    it('answers the availability check with 400 VALIDATION_FAILED for an invalid name', async () => {
      const { cookie } = await newUser();
      const res = await get('/me/username-availability?username=ab', cookie).expect(400);
      const body = res.body as ErrorBody;
      expect(body.code).toBe('VALIDATION_FAILED');
      expect(body.issues).toEqual([{ location: 'query', path: ['username'], code: 'too_small' }]);
    });

    it('lets only one of two users finish concurrently with the same name', async () => {
      const a = await newUser();
      const b = await newUser();
      const results = await Promise.all([
        complete(a.cookie, validBody('RaceBee')),
        complete(b.cookie, validBody('racebee')),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      const loser = results.find((r) => r.status === 409);
      expect((loser?.body as ErrorBody).code).toBe('USERNAME_UNAVAILABLE');
      expect(await prisma.user.count({ where: { username: 'racebee' } })).toBe(1);
    });
  });

  describe('only once', () => {
    it('answers a second completion with 409 ONBOARDING_ALREADY_COMPLETED and changes nothing', async () => {
      const { cookie, userId } = await newUser();
      await complete(cookie, validBody('OnceBee')).expect(200);
      const first = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      const res = await complete(
        cookie,
        validBody('TwiceBee', { countryCode: 'NL', interests: ['eten'] }),
      ).expect(409);
      expect(res.body).toEqual({
        code: 'ONBOARDING_ALREADY_COMPLETED',
        message: expect.any(String) as unknown,
      });
      const user = await prisma.user.findUniqueOrThrow({
        where: { id: userId },
        include: { interests: { include: { category: true } } },
      });
      expect(user.displayUsername).toBe('OnceBee');
      expect(user.countryCode).toBe('BE');
      expect(user.termsAcceptedAt).toEqual(first.termsAcceptedAt);
      expect(user.interests.map((i) => i.category.slug).sort()).toEqual(['film', 'sport']);
    });

    it('lets only one of two concurrent completions by the same user succeed', async () => {
      const { cookie, userId } = await newUser();
      const results = await Promise.all([
        complete(cookie, validBody('ParallelA')),
        complete(cookie, validBody('ParallelB')),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      const loser = results.find((r) => r.status === 409);
      expect((loser?.body as ErrorBody).code).toBe('ONBOARDING_ALREADY_COMPLETED');
      const winner = results.find((r) => r.status === 200);
      const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      expect(user.displayUsername).toBe((winner?.body as { username: string }).username);
    });
  });

  describe('invalid input', () => {
    it('answers an unknown category with 400 UNKNOWN_CATEGORY and writes nothing', async () => {
      const { cookie, userId } = await newUser();
      const before = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      const res = await complete(
        cookie,
        validBody('CategoryBee', { interests: ['sport', 'bestaat-niet'] }),
      ).expect(400);
      expect(res.body).toEqual({
        code: 'UNKNOWN_CATEGORY',
        message: expect.any(String) as unknown,
      });
      const user = await prisma.user.findUniqueOrThrow({
        where: { id: userId },
        include: { interests: true },
      });
      expect(user.displayUsername).toBe(before.displayUsername);
      expect(user.countryCode).toBe('NL');
      expect(user.termsAcceptedAt).toBeNull();
      expect(user.termsVersion).toBeNull();
      expect(user.ageConfirmedAt).toBeNull();
      expect(user.interests).toEqual([]);
      // The username was not claimed either.
      const availability = await get(
        '/me/username-availability?username=CategoryBee',
        cookie,
      ).expect(200);
      expect(availability.body).toEqual({ available: true });
    });

    it('answers a valid ISO country without a Country row with 400 UNKNOWN_COUNTRY', async () => {
      const { cookie, userId } = await newUser();
      const res = await complete(cookie, validBody('GermanBee', { countryCode: 'DE' })).expect(400);
      expect((res.body as ErrorBody).code).toBe('UNKNOWN_COUNTRY');
      const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      expect(user.termsAcceptedAt).toBeNull();
      expect(user.countryCode).toBe('NL');
    });

    it('answers an invalid body with 400 VALIDATION_FAILED without echoing the submitted values', async () => {
      const { cookie, userId } = await newUser();
      const secretish = 'leaky.value@example';
      const res = await complete(cookie, {
        username: secretish,
        countryCode: 'ZZ',
        interests: ['Sport!'],
        acceptTerms: false,
        confirmAge: 'yes',
        timezone: 'Mars/Olympus_Mons',
      }).expect(400);
      const body = res.body as ErrorBody;
      expect(body.code).toBe('VALIDATION_FAILED');
      expect(body.issues?.length).toBeGreaterThan(0);
      for (const issue of body.issues ?? []) {
        expect(issue.location).toBe('body');
      }
      const paths = (body.issues ?? []).map((issue) => issue.path[0]);
      expect(paths).toEqual(
        expect.arrayContaining([
          'username',
          'countryCode',
          'interests',
          'acceptTerms',
          'confirmAge',
          'timezone',
        ]),
      );
      const raw = JSON.stringify(body);
      for (const value of [secretish, 'ZZ', 'Sport!', 'yes', 'Mars/Olympus_Mons']) {
        expect(raw).not.toContain(value);
      }
      const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      expect(user.termsAcceptedAt).toBeNull();
    });

    it.each([
      ['acceptTerms false', { acceptTerms: false }, 'acceptTerms'],
      ['confirmAge false', { confirmAge: false }, 'confirmAge'],
      [
        '11 interests',
        { interests: Array.from({ length: 11 }, (_, i) => `c${String(i)}`) },
        'interests',
      ],
      ['duplicate interests', { interests: ['sport', 'sport'] }, 'interests'],
      ['an unknown key', { role: 'ADMIN' }, undefined],
    ])('answers %s with 400 VALIDATION_FAILED', async (_label, patch, field) => {
      const { cookie, userId } = await newUser();
      const res = await complete(cookie, validBody('ValidBee', patch)).expect(400);
      const body = res.body as ErrorBody;
      expect(body.code).toBe('VALIDATION_FAILED');
      if (field !== undefined) {
        expect(body.issues?.some((issue) => issue.path[0] === field)).toBe(true);
      }
      const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      expect(user.termsAcceptedAt).toBeNull();
      expect(user.role).toBe('USER');
    });
  });
});
