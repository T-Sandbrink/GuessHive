import { describe, expect, it } from 'vitest';
import {
  isValidTimeZone,
  MAX_INTERESTS,
  onboardingRequestSchema,
  TERMS_VERSION,
  usernameAvailabilityQuerySchema,
} from './onboarding.js';

const valid = {
  username: 'SamDeBij',
  countryCode: 'NL',
  interests: ['sport', 'eten-en-drinken'],
  acceptTerms: true,
  confirmAge: true,
} as const;

function issuesOf(input: unknown): { path: PropertyKey[]; code: string }[] {
  const result = onboardingRequestSchema.safeParse(input);
  expect(result.success).toBe(false);
  return result.success ? [] : result.error.issues.map(({ path, code }) => ({ path, code }));
}

describe('onboarding constants (task 2.11)', () => {
  it('has a non-empty terms version that fits User.termsVersion (32)', () => {
    expect(TERMS_VERSION.length).toBeGreaterThan(0);
    expect(TERMS_VERSION.length).toBeLessThanOrEqual(32);
  });

  it('allows at most 10 interests', () => {
    expect(MAX_INTERESTS).toBe(10);
  });
});

describe('isValidTimeZone (task 2.11)', () => {
  it.each(['Europe/Amsterdam', 'Europe/Brussels', 'America/New_York', 'UTC', 'Asia/Kolkata'])(
    'accepts %s',
    (tz) => {
      expect(isValidTimeZone(tz)).toBe(true);
    },
  );

  it.each([
    'Mars/Olympus_Mons',
    'Europe/Atlantis',
    'not a zone',
    'Europe/',
    '+01:00',
    '-0500',
    'EST5EDT',
    'GMT+1',
  ])('rejects %j', (tz) => {
    expect(isValidTimeZone(tz)).toBe(false);
  });
});

describe('onboardingRequestSchema (task 2.11)', () => {
  it('accepts a complete request without a timezone', () => {
    expect(onboardingRequestSchema.parse(valid)).toEqual(valid);
  });

  it('accepts a valid IANA timezone', () => {
    expect(onboardingRequestSchema.parse({ ...valid, timezone: 'Europe/Brussels' }).timezone).toBe(
      'Europe/Brussels',
    );
  });

  it.each([
    ['europe/amsterdam', 'Europe/Amsterdam'],
    ['EUROPE/BRUSSELS', 'Europe/Brussels'],
  ])('stores %s in canonical form', (timezone, canonical) => {
    expect(onboardingRequestSchema.parse({ ...valid, timezone }).timezone).toBe(canonical);
  });

  it('accepts no interests at all', () => {
    expect(onboardingRequestSchema.safeParse({ ...valid, interests: [] }).success).toBe(true);
  });

  it('accepts exactly MAX_INTERESTS interests', () => {
    const interests = Array.from({ length: MAX_INTERESTS }, (_, i) => `cat-${String(i)}`);
    expect(onboardingRequestSchema.safeParse({ ...valid, interests }).success).toBe(true);
  });

  it('rejects more than MAX_INTERESTS interests', () => {
    const interests = Array.from({ length: MAX_INTERESTS + 1 }, (_, i) => `cat-${String(i)}`);
    expect(issuesOf({ ...valid, interests })).toEqual([{ path: ['interests'], code: 'too_big' }]);
  });

  it('rejects duplicate interests', () => {
    expect(issuesOf({ ...valid, interests: ['sport', 'film', 'sport'] })).toEqual([
      { path: ['interests'], code: 'custom' },
    ]);
  });

  it.each(['Sport', 'sport ', '-sport', 'sport-', 'sp--ort', 'sp_ort', '', 'a'.repeat(65)])(
    'rejects the malformed category slug %j',
    (slug) => {
      expect(onboardingRequestSchema.safeParse({ ...valid, interests: [slug] }).success).toBe(
        false,
      );
    },
  );

  it.each([false, 'true', 1, null])('rejects acceptTerms = %j', (acceptTerms) => {
    expect(issuesOf({ ...valid, acceptTerms })).toEqual([
      { path: ['acceptTerms'], code: 'invalid_value' },
    ]);
  });

  it.each([false, 'true', 1, null])('rejects confirmAge = %j', (confirmAge) => {
    expect(issuesOf({ ...valid, confirmAge })).toEqual([
      { path: ['confirmAge'], code: 'invalid_value' },
    ]);
  });

  it.each(['acceptTerms', 'confirmAge', 'username', 'countryCode', 'interests'] as const)(
    'requires %s',
    (key) => {
      const { [key]: _omitted, ...rest } = valid;
      expect(issuesOf(rest).map((issue) => issue.path)).toEqual([[key]]);
    },
  );

  it.each(['nl', 'XX', 'NLD', 'UK', ''])('rejects the country code %j', (countryCode) => {
    expect(issuesOf({ ...valid, countryCode }).map((issue) => issue.path)).toEqual([
      ['countryCode'],
    ]);
  });

  it('accepts a non-launch country (any ISO 3166-1 code)', () => {
    expect(onboardingRequestSchema.safeParse({ ...valid, countryCode: 'DE' }).success).toBe(true);
  });

  it.each(['Mars/Olympus_Mons', '', 'x'.repeat(65), 42])('rejects the timezone %j', (timezone) => {
    const paths = issuesOf({ ...valid, timezone }).map((issue) => issue.path);
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.every((path) => path.length === 1 && path[0] === 'timezone')).toBe(true);
  });

  it.each(['ab', 'a'.repeat(21), '_sam', 'sam bij'])('rejects the username %j', (username) => {
    expect(issuesOf({ ...valid, username }).map((issue) => issue.path)).toEqual([['username']]);
  });

  it.each([
    ['role', 'ADMIN'],
    ['termsAcceptedAt', '2026-12-01T00:00:00Z'],
    ['regionCode', 'NL-UT'],
    ['birthDate', '2000-01-01'],
  ])('rejects the unknown key %s', (key, value) => {
    expect(issuesOf({ ...valid, [key]: value })).toEqual([{ path: [], code: 'unrecognized_keys' }]);
  });

  it.each([null, [], 'x', 42])('rejects the non-object body %j', (body) => {
    expect(onboardingRequestSchema.safeParse(body).success).toBe(false);
  });
});

describe('usernameAvailabilityQuerySchema (task 2.11)', () => {
  it('accepts a username', () => {
    expect(usernameAvailabilityQuerySchema.parse({ username: 'Sam' })).toEqual({ username: 'Sam' });
  });

  it('rejects an invalid username, a missing one and unknown keys', () => {
    expect(usernameAvailabilityQuerySchema.safeParse({ username: 'ab' }).success).toBe(false);
    expect(usernameAvailabilityQuerySchema.safeParse({}).success).toBe(false);
    expect(usernameAvailabilityQuerySchema.safeParse({ username: 'Sam', x: '1' }).success).toBe(
      false,
    );
  });

  it('rejects a repeated query parameter (array)', () => {
    expect(usernameAvailabilityQuerySchema.safeParse({ username: ['Sam', 'Bee'] }).success).toBe(
      false,
    );
  });
});
