import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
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

/** The documented `MeProfile` keys (apps/api/src/users/profile.service.ts); nothing else. */
const PROFILE_KEYS = [
  'birthDate',
  'countryCode',
  'email',
  'emailVerified',
  'gender',
  'id',
  'interests',
  'locale',
  'onboarded',
  'profileVisibility',
  'regionCode',
  'role',
  'timezone',
  'username',
  'votesPublicByDefault',
];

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

interface Profile {
  id: string;
  email: string;
  username: string;
  onboarded: boolean;
  countryCode: string;
  regionCode: string | null;
  locale: string;
  timezone: string;
  interests: string[];
  [key: string]: unknown;
}

const CATEGORIES = [
  { slug: 'sport', names: { nl: 'Sport', en: 'Sport' }, icon: 'trophy', sortOrder: 2 },
  { slug: 'eten', names: { nl: 'Eten', en: 'Food' }, icon: 'utensils', sortOrder: 1 },
  { slug: 'film', names: { nl: 'Film', en: 'Film' }, icon: 'film', sortOrder: 2 },
] as const;

let counter = 0;

// GET /me and PATCH /me (task 2.12) inside the full api, against the test database.
describe('GET/PATCH /me (task 2.12)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let redis: Redis;

  /** Signs up a fresh, not-onboarded user (country NL) and returns its session cookie and id. */
  async function newUser(): Promise<{ cookie: string; email: string; userId: string }> {
    counter += 1;
    const email = `me${String(counter)}@guesshive.test`;
    const res = await request(app.getHttpServer())
      .post('/api/auth/sign-up/email')
      .set({ Origin: TRUSTED_ORIGIN, ...TURNSTILE_OK })
      .send({ email, password: PASSWORD, name: 'Test' });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const user = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
    return { cookie: sessionCookieOf(res.headers['set-cookie']), email, userId: user.id };
  }

  function getMe(cookie?: string): request.Test {
    const req = request(app.getHttpServer()).get('/me');
    return cookie === undefined ? req : req.set('Cookie', cookie);
  }

  function patchMe(cookie: string | undefined, body: unknown): request.Test {
    const req = request(app.getHttpServer()).patch('/me').set('Origin', TRUSTED_ORIGIN);
    return (cookie === undefined ? req : req.set('Cookie', cookie)).send(body as object);
  }

  function onboard(cookie: string, username: string, countryCode = 'NL'): request.Test {
    return request(app.getHttpServer())
      .post('/me/onboarding')
      .set('Origin', TRUSTED_ORIGIN)
      .set('Cookie', cookie)
      .send({ username, countryCode, interests: ['film'], acceptTerms: true, confirmAge: true });
  }

  async function snapshot(userId: string) {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { interests: { include: { category: true } } },
    });
    return {
      locale: user.locale,
      timezone: user.timezone,
      regionCode: user.regionCode,
      countryCode: user.countryCode,
      interests: user.interests.map((i) => i.category.slug).sort(),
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
    await prisma.region.createMany({
      data: [
        { code: 'NL-UT', countryCode: 'NL', names: { nl: 'Utrecht', en: 'Utrecht' } },
        { code: 'NL-NH', countryCode: 'NL', names: { nl: 'Noord-Holland', en: 'North Holland' } },
        { code: 'BE-VAN', countryCode: 'BE', names: { nl: 'Antwerpen', en: 'Antwerp' } },
      ],
    });
    await prisma.category.createMany({ data: [...CATEGORIES] });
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
    it('answers GET /me with 401 UNAUTHORIZED', async () => {
      const res = await getMe().expect(401);
      expect((res.body as ErrorBody).code).toBe('UNAUTHORIZED');
    });

    it('answers PATCH /me with 401 UNAUTHORIZED', async () => {
      const res = await patchMe(undefined, { locale: 'en' }).expect(401);
      expect((res.body as ErrorBody).code).toBe('UNAUTHORIZED');
    });

    it('answers a forged session cookie with 401', async () => {
      const res = await getMe('guesshive.session_token=forged.value').expect(401);
      expect((res.body as ErrorBody).code).toBe('UNAUTHORIZED');
    });

    it('answers a BANNED user with 403 ACCOUNT_BANNED', async () => {
      const { cookie, userId } = await newUser();
      await prisma.user.update({ where: { id: userId }, data: { status: 'BANNED' } });
      const res = await getMe(cookie).expect(403);
      expect((res.body as ErrorBody).code).toBe('ACCOUNT_BANNED');
      const patched = await patchMe(cookie, { locale: 'en' }).expect(403);
      expect((patched.body as ErrorBody).code).toBe('ACCOUNT_BANNED');
    });
  });

  describe('GET /me', () => {
    it('marks GET and PATCH responses as private, never cached', async () => {
      const { cookie } = await newUser();
      const get = await getMe(cookie).expect(200);
      expect(get.headers['cache-control']).toBe('private, no-store');
      const patch = await patchMe(cookie, { locale: 'en' }).expect(200);
      expect(patch.headers['cache-control']).toBe('private, no-store');
    });

    it('works before onboarding, with onboarded false and exactly the documented fields', async () => {
      const { cookie, email, userId } = await newUser();
      const res = await getMe(cookie).expect(200);
      const body = res.body as Profile;
      expect(Object.keys(body).sort()).toEqual(PROFILE_KEYS);
      const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      expect(body).toEqual({
        id: userId,
        email,
        emailVerified: false,
        username: user.displayUsername,
        onboarded: false,
        countryCode: user.countryCode,
        regionCode: null,
        birthDate: null,
        gender: null,
        locale: user.locale,
        timezone: user.timezone,
        role: 'USER',
        votesPublicByDefault: false,
        profileVisibility: 'PUBLIC',
        interests: [],
      });
    });

    it('never leaks secrets or internal columns', async () => {
      const { cookie } = await newUser();
      const res = await getMe(cookie).expect(200);
      const raw = JSON.stringify(res.body);
      for (const forbidden of [
        'password',
        'hash',
        'token',
        'session',
        'trustScore',
        'deletedAt',
        'status',
        'plan',
        'darkCorner',
        'termsVersion',
        'ageConfirmedAt',
        'fraud',
      ]) {
        expect(raw).not.toContain(forbidden);
      }
      expect(raw).not.toContain(PASSWORD);
    });

    it('shows onboarded true, the chosen username and sorted interests after onboarding', async () => {
      const { cookie, userId } = await newUser();
      await onboard(cookie, 'ProfileBee', 'BE').expect(200);
      await prisma.user.update({
        where: { id: userId },
        data: { birthDate: new Date('2000-02-29T00:00:00Z'), gender: 'f' },
      });
      // Interests come back in category order (sortOrder, then slug), not insertion order.
      await patchMe(cookie, { interests: ['sport', 'film', 'eten'] }).expect(200);
      const res = await getMe(cookie).expect(200);
      const body = res.body as Profile;
      expect(body.onboarded).toBe(true);
      expect(body.username).toBe('ProfileBee');
      expect(body.countryCode).toBe('BE');
      expect(body.birthDate).toBe('2000-02-29');
      expect(body.gender).toBe('f');
      expect(body.interests).toEqual(['eten', 'film', 'sport']);
    });
  });

  describe('PATCH /me', () => {
    it('changes locale, timezone, region and interests together and returns the profile', async () => {
      const { cookie, userId } = await newUser();
      const res = await patchMe(cookie, {
        locale: 'en',
        timezone: 'europe/brussels',
        regionCode: 'NL-UT',
        interests: ['sport', 'eten'],
      }).expect(200);
      const body = res.body as Profile;
      expect(Object.keys(body).sort()).toEqual(PROFILE_KEYS);
      expect(body.id).toBe(userId);
      expect(body.locale).toBe('en');
      expect(body.timezone).toBe('Europe/Brussels');
      expect(body.regionCode).toBe('NL-UT');
      expect(body.interests).toEqual(['eten', 'sport']);
      expect(await snapshot(userId)).toMatchObject({
        locale: 'en',
        timezone: 'Europe/Brussels',
        regionCode: 'NL-UT',
        interests: ['eten', 'sport'],
      });
    });

    it.each([
      ['locale', { locale: 'en' }],
      ['timezone', { timezone: 'America/New_York' }],
      ['regionCode', { regionCode: 'NL-NH' }],
    ])('changes only %s and leaves the rest alone', async (_label, patch) => {
      const { cookie, userId } = await newUser();
      await patchMe(cookie, { interests: ['film'] }).expect(200);
      const before = await snapshot(userId);
      await patchMe(cookie, patch).expect(200);
      expect(await snapshot(userId)).toEqual({ ...before, ...patch });
    });

    it('works for an onboarded user too', async () => {
      const { cookie, userId } = await newUser();
      await onboard(cookie, 'OnboardedPatchBee').expect(200);
      const res = await patchMe(cookie, { locale: 'en' }).expect(200);
      expect((res.body as Profile).onboarded).toBe(true);
      expect((await snapshot(userId)).locale).toBe('en');
    });

    describe('interests', () => {
      it('replaces the interests on an interests-only PATCH', async () => {
        const { cookie, userId } = await newUser();
        const before = await snapshot(userId);
        await patchMe(cookie, { interests: ['sport', 'film'] }).expect(200);
        const res = await patchMe(cookie, { interests: ['eten'] }).expect(200);
        expect((res.body as Profile).interests).toEqual(['eten']);
        expect(await snapshot(userId)).toEqual({ ...before, interests: ['eten'] });
      });

      it('serialises concurrent interests-only PATCHes (no key clash, one consistent set)', async () => {
        const { cookie, userId } = await newUser();
        const sets = [['sport', 'film'], ['eten'], ['film', 'eten'], ['sport']];
        const results = await Promise.all(sets.map((interests) => patchMe(cookie, { interests })));
        for (const res of results) {
          expect(res.status, JSON.stringify(res.body)).toBe(200);
        }
        const stored = await prisma.userInterest.findMany({
          where: { userId },
          select: { category: { select: { slug: true } } },
        });
        const slugs = stored.map((row) => row.category.slug).sort();
        expect(sets.map((set) => [...set].sort())).toContainEqual(slugs);
      });

      it('clears all interests with an empty list', async () => {
        const { cookie, userId } = await newUser();
        await patchMe(cookie, { interests: ['sport'] }).expect(200);
        const res = await patchMe(cookie, { interests: [] }).expect(200);
        expect((res.body as Profile).interests).toEqual([]);
        expect(await prisma.userInterest.count({ where: { userId } })).toBe(0);
      });

      it('answers an unknown category with 400 UNKNOWN_CATEGORY and rolls back the whole update', async () => {
        const { cookie, userId } = await newUser();
        await patchMe(cookie, { interests: ['film'], locale: 'nl' }).expect(200);
        const before = await snapshot(userId);
        const res = await patchMe(cookie, {
          locale: 'en',
          timezone: 'Asia/Tokyo',
          regionCode: 'NL-UT',
          interests: ['sport', 'bestaat-niet'],
        }).expect(400);
        expect(res.body).toEqual({
          code: 'UNKNOWN_CATEGORY',
          message: expect.any(String) as unknown,
        });
        // The user row was written before the categories were checked: the transaction undoes it.
        expect(await snapshot(userId)).toEqual(before);
      });
    });

    describe('regions', () => {
      it('answers a region of another country with 400 UNKNOWN_REGION and changes nothing', async () => {
        const { cookie, userId } = await newUser();
        await patchMe(cookie, { regionCode: 'NL-UT' }).expect(200);
        const before = await snapshot(userId);
        expect(before.countryCode).toBe('NL');
        const res = await patchMe(cookie, {
          regionCode: 'BE-VAN',
          locale: 'en',
          interests: ['sport'],
        }).expect(400);
        expect(res.body).toEqual({
          code: 'UNKNOWN_REGION',
          message: expect.any(String) as unknown,
        });
        expect(await snapshot(userId)).toEqual(before);
      });

      it('accepts a region of the user’s own country after onboarding in BE', async () => {
        const { cookie, userId } = await newUser();
        await onboard(cookie, 'BelgianBee', 'BE').expect(200);
        await patchMe(cookie, { regionCode: 'NL-UT' }).expect(400);
        const res = await patchMe(cookie, { regionCode: 'BE-VAN' }).expect(200);
        expect((res.body as Profile).regionCode).toBe('BE-VAN');
        expect((await snapshot(userId)).regionCode).toBe('BE-VAN');
      });

      it('answers a well-formed but nonexistent region with 400 UNKNOWN_REGION', async () => {
        const { cookie, userId } = await newUser();
        const before = await snapshot(userId);
        const res = await patchMe(cookie, { regionCode: 'NL-ZZ', locale: 'en' }).expect(400);
        expect((res.body as ErrorBody).code).toBe('UNKNOWN_REGION');
        expect(await snapshot(userId)).toEqual(before);
      });

      it('clears the region with regionCode null', async () => {
        const { cookie, userId } = await newUser();
        await patchMe(cookie, { regionCode: 'NL-UT' }).expect(200);
        const res = await patchMe(cookie, { regionCode: null }).expect(200);
        expect((res.body as Profile).regionCode).toBeNull();
        expect((await snapshot(userId)).regionCode).toBeNull();
      });

      it('keeps the region when regionCode is left out', async () => {
        const { cookie, userId } = await newUser();
        await patchMe(cookie, { regionCode: 'NL-UT' }).expect(200);
        await patchMe(cookie, { locale: 'en' }).expect(200);
        expect((await snapshot(userId)).regionCode).toBe('NL-UT');
      });
    });

    describe('invalid input', () => {
      it('answers an empty body with 400 VALIDATION_FAILED', async () => {
        const { cookie } = await newUser();
        const res = await patchMe(cookie, {}).expect(400);
        expect((res.body as ErrorBody).code).toBe('VALIDATION_FAILED');
      });

      it('answers an invalid body with 400 VALIDATION_FAILED without echoing the submitted values', async () => {
        const { cookie, userId } = await newUser();
        const before = await snapshot(userId);
        const res = await patchMe(cookie, {
          locale: 'xx-leaky',
          timezone: 'Mars/Olympus_Mons',
          regionCode: 'leaky-region',
          interests: ['Leaky!'],
        }).expect(400);
        const body = res.body as ErrorBody;
        expect(body.code).toBe('VALIDATION_FAILED');
        for (const issue of body.issues ?? []) {
          expect(issue.location).toBe('body');
          expect(Object.keys(issue).sort()).toEqual(['code', 'location', 'path']);
        }
        expect((body.issues ?? []).map((issue) => issue.path[0])).toEqual(
          expect.arrayContaining(['locale', 'timezone', 'regionCode', 'interests']),
        );
        const raw = JSON.stringify(body);
        for (const value of ['xx-leaky', 'Mars/Olympus_Mons', 'leaky-region', 'Leaky!']) {
          expect(raw).not.toContain(value);
        }
        expect(await snapshot(userId)).toEqual(before);
      });

      it.each([
        ['an unknown key', { locale: 'en', role: 'ADMIN' }],
        ['a country change', { countryCode: 'BE' }],
        ['a username change', { username: 'Hijacker' }],
        ['an offset timezone', { timezone: '+01:00' }],
        ['11 interests', { interests: Array.from({ length: 11 }, (_, i) => `c${String(i)}`) }],
        ['duplicate interests', { interests: ['sport', 'sport'] }],
        ['an unsupported locale', { locale: 'de' }],
      ])('answers %s with 400 VALIDATION_FAILED and changes nothing', async (_label, body) => {
        const { cookie, userId } = await newUser();
        const before = await snapshot(userId);
        const res = await patchMe(cookie, body).expect(400);
        expect((res.body as ErrorBody).code).toBe('VALIDATION_FAILED');
        expect(await snapshot(userId)).toEqual(before);
        const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
        expect(user.role).toBe('USER');
      });
    });

    it('only ever changes the signed-in user', async () => {
      const a = await newUser();
      const b = await newUser();
      await patchMe(b.cookie, { interests: ['film'], regionCode: 'NL-NH' }).expect(200);
      const bBefore = await snapshot(b.userId);

      const res = await patchMe(a.cookie, {
        locale: 'en',
        timezone: 'Asia/Tokyo',
        regionCode: 'NL-UT',
        interests: ['sport', 'eten'],
      }).expect(200);
      expect((res.body as Profile).id).toBe(a.userId);
      expect(await snapshot(b.userId)).toEqual(bBefore);

      // Each session reads its own account.
      expect(((await getMe(b.cookie).expect(200)).body as Profile).id).toBe(b.userId);
      expect(((await getMe(a.cookie).expect(200)).body as Profile).id).toBe(a.userId);

      // A failed update by A leaves B alone as well.
      await patchMe(a.cookie, { interests: ['bestaat-niet'] }).expect(400);
      expect(await snapshot(b.userId)).toEqual(bBefore);
    });
  });
});
