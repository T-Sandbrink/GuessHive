import { describe, expect, it } from 'vitest';
import { MAX_INTERESTS } from './onboarding.js';
import { regionCodeSchema, updateMeRequestSchema } from './profile.js';

function issuesOf(input: unknown): { path: PropertyKey[]; code: string }[] {
  const result = updateMeRequestSchema.safeParse(input);
  expect(result.success).toBe(false);
  return result.success ? [] : result.error.issues.map(({ path, code }) => ({ path, code }));
}

describe('regionCodeSchema (task 2.12)', () => {
  it.each(['NL-UT', 'BE-VAN', 'NL-NH', 'BE-BRU', 'FR-75', 'DE-A1B'])('accepts %s', (code) => {
    expect(regionCodeSchema.parse(code)).toBe(code);
  });

  it.each([
    'nl-ut',
    'NL-ut',
    'NL',
    'NL-',
    'NLUT',
    'NL_UT',
    'NLD-UT',
    'N-UT',
    'NL-UTRE',
    ' NL-UT',
    'NL-UT ',
    'NL-U-T',
    '',
  ])('rejects %j', (code) => {
    expect(regionCodeSchema.safeParse(code).success).toBe(false);
  });

  it('never accepts more than User.regionCode can store (VarChar 6)', () => {
    expect(regionCodeSchema.safeParse('NL-ABCD').success).toBe(false);
    expect(regionCodeSchema.safeParse('NL-ABC').success).toBe(true);
  });
});

describe('updateMeRequestSchema (task 2.12)', () => {
  describe('single fields', () => {
    it.each([
      ['locale', 'en'],
      ['locale', 'nl'],
      ['timezone', 'Europe/Brussels'],
      ['regionCode', 'NL-UT'],
      ['regionCode', null],
      ['interests', ['sport']],
      ['interests', []],
    ] as const)('accepts only %s = %j', (key, value) => {
      expect(updateMeRequestSchema.parse({ [key]: value })).toEqual({ [key]: value });
    });

    it('accepts all fields together', () => {
      const body = {
        locale: 'en',
        timezone: 'Europe/Amsterdam',
        regionCode: 'BE-VAN',
        interests: ['sport', 'film'],
      };
      expect(updateMeRequestSchema.parse(body)).toEqual(body);
    });
  });

  describe('empty and unknown', () => {
    it('rejects an empty body', () => {
      expect(issuesOf({})).toEqual([{ path: [], code: 'custom' }]);
    });

    it.each([null, [], 'x', 42, undefined])('rejects the non-object body %j', (body) => {
      expect(updateMeRequestSchema.safeParse(body).success).toBe(false);
    });

    it.each([
      ['role', 'ADMIN'],
      ['username', 'SamDeBij'],
      ['countryCode', 'BE'],
      ['birthDate', '2000-01-01'],
      ['gender', 'x'],
      ['email', 'a@b.test'],
      ['emailVerified', true],
      ['votesPublicByDefault', true],
      ['profileVisibility', 'PRIVATE'],
      ['termsAcceptedAt', '2026-12-01T00:00:00Z'],
      ['darkCornerEnabled', true],
      ['plan', 'PREMIUM'],
    ])('rejects the unknown key %s, also next to a valid field', (key, value) => {
      expect(
        issuesOf({ locale: 'en', [key]: value }).some(
          (issue) => issue.code === 'unrecognized_keys',
        ),
      ).toBe(true);
    });

    it('rejects an unknown key on its own (no empty-looking pass)', () => {
      expect(updateMeRequestSchema.safeParse({ role: 'ADMIN' }).success).toBe(false);
    });
  });

  describe('locale', () => {
    it.each(['de', 'NL', 'EN', 'nl-NL', 'en-GB', '', null, 1])('rejects %j', (locale) => {
      expect(issuesOf({ locale }).map((issue) => issue.path)).toEqual([['locale']]);
    });
  });

  describe('regionCode', () => {
    it('keeps null (clearing the region) distinct from leaving it out', () => {
      expect(updateMeRequestSchema.parse({ regionCode: null })).toEqual({ regionCode: null });
      expect('regionCode' in updateMeRequestSchema.parse({ locale: 'nl' })).toBe(false);
    });

    it.each(['nl-ut', 'NLUT', 'NL-UTRE', '', 42])('rejects %j', (regionCode) => {
      expect(issuesOf({ regionCode }).map((issue) => issue.path)).toEqual([['regionCode']]);
    });
  });

  describe('timezone', () => {
    it.each([
      ['europe/amsterdam', 'Europe/Amsterdam'],
      ['EUROPE/BRUSSELS', 'Europe/Brussels'],
      ['UTC', 'UTC'],
    ])('canonicalises %s to %s', (timezone, canonical) => {
      expect(updateMeRequestSchema.parse({ timezone }).timezone).toBe(canonical);
    });

    it.each(['+01:00', '-0500', 'GMT+1', 'EST5EDT', 'Mars/Olympus_Mons', '', 'x'.repeat(65), null])(
      'rejects %j',
      (timezone) => {
        const paths = issuesOf({ timezone }).map((issue) => issue.path);
        expect(paths.length).toBeGreaterThan(0);
        expect(paths.every((path) => path.length === 1 && path[0] === 'timezone')).toBe(true);
      },
    );
  });

  describe('interests', () => {
    it('accepts exactly MAX_INTERESTS interests', () => {
      const interests = Array.from({ length: MAX_INTERESTS }, (_, i) => `cat-${String(i)}`);
      expect(updateMeRequestSchema.safeParse({ interests }).success).toBe(true);
    });

    it('rejects more than MAX_INTERESTS interests', () => {
      const interests = Array.from({ length: MAX_INTERESTS + 1 }, (_, i) => `cat-${String(i)}`);
      expect(issuesOf({ interests })).toEqual([{ path: ['interests'], code: 'too_big' }]);
    });

    it('rejects duplicates', () => {
      expect(issuesOf({ interests: ['sport', 'film', 'sport'] })).toEqual([
        { path: ['interests'], code: 'custom' },
      ]);
    });

    it.each(['Sport', 'sp_ort', '', 'a'.repeat(65)])('rejects the malformed slug %j', (slug) => {
      expect(updateMeRequestSchema.safeParse({ interests: [slug] }).success).toBe(false);
    });

    it.each([null, 'sport'])('rejects the non-array %j', (interests) => {
      expect(updateMeRequestSchema.safeParse({ interests }).success).toBe(false);
    });
  });
});
