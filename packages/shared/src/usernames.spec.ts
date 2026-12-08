import { describe, expect, it } from 'vitest';
import {
  isReservedUsername,
  normalizeUsername,
  PLACEHOLDER_USERNAME_PREFIX,
  USERNAME_LENGTH,
  USERNAME_PATTERN,
  usernameSchema,
} from './usernames.js';

describe('USERNAME_PATTERN', () => {
  it.each([
    'SamDeBij',
    'jan_de.vries',
    'Bee2026',
    '2bee',
    'a',
    'sam_',
    'sam.',
    'sam..bij',
    'a._b',
    '9',
  ])('accepts %s', (name) => {
    expect(USERNAME_PATTERN.test(name)).toBe(true);
  });

  it.each([
    '',
    '_',
    '.',
    '..',
    '_sam',
    '.sam',
    'Renée',
    'Çağla',
    'Σαμ',
    'İsmail',
    'sam bij',
    'sam-bij',
    'sam@bij',
    'sam\n',
  ])('rejects %j', (name) => {
    expect(USERNAME_PATTERN.test(name)).toBe(false);
  });
});

describe('normalizeUsername', () => {
  it('lowercases ASCII so different casings collide', () => {
    expect(normalizeUsername('SamDeBij')).toBe('samdebij');
    expect(normalizeUsername('SAMDEBIJ')).toBe(normalizeUsername('samdebij'));
  });

  it('keeps digits, underscores and dots', () => {
    expect(normalizeUsername('Jan_De.Vries2026')).toBe('jan_de.vries2026');
  });
});

describe('USERNAME_LENGTH (task 2.11)', () => {
  it('is 3 to 20 characters, within the 32-character column', () => {
    expect(USERNAME_LENGTH).toEqual({ min: 3, max: 20 });
    expect(USERNAME_LENGTH.max).toBeLessThanOrEqual(32);
  });
});

describe('usernameSchema (task 2.11)', () => {
  it.each(['Sam', 'SamDeBij', 'jan_de.vries', 'a'.repeat(20), '2bee', 'a._b'])(
    'accepts %s',
    (name) => {
      expect(usernameSchema.safeParse(name).success).toBe(true);
    },
  );

  it.each([
    ['too short (2)', 'ab'],
    ['empty', ''],
    ['too long (21)', 'a'.repeat(21)],
    ['a leading underscore', '_sam'],
    ['a leading dot', '.sam'],
    ['a space', 'sam bij'],
    ['a hyphen', 'sam-bij'],
    ['non-ASCII', 'Renée'],
    ['a trailing newline', 'sam\n'],
  ])('rejects %s', (_label, name) => {
    expect(usernameSchema.safeParse(name).success).toBe(false);
  });

  it.each([42, null, undefined, ['sam']])('rejects the non-string %j', (value) => {
    expect(usernameSchema.safeParse(value).success).toBe(false);
  });

  it('does not reject reserved names itself (the api answers USERNAME_UNAVAILABLE)', () => {
    expect(usernameSchema.safeParse('admin').success).toBe(true);
  });
});

describe('isReservedUsername (task 2.11)', () => {
  it.each([
    'admin',
    'Admin',
    'ADMIN',
    'ad.min',
    'Ad_Min',
    'a.d.m.i.n',
    'administrator',
    'moderator',
    'support',
    'system',
    'official',
    'wachtbij',
    'Wacht_Bij',
    'zwerm',
    'hive',
    'api',
    'null',
    'undefined',
    'deleted',
    'anonymous',
  ])('reserves %s', (name) => {
    expect(isReservedUsername(name)).toBe(true);
  });

  it.each([
    'guesshive',
    'GuessHive',
    'guesshive_nl',
    'Guess.Hive',
    'guess_hive_team',
    'GUESSHIVE2026',
  ])('reserves %s (starts with guesshive)', (name) => {
    expect(isReservedUsername(name)).toBe(true);
  });

  it('reserves the placeholder prefix in any casing', () => {
    expect(PLACEHOLDER_USERNAME_PREFIX).toBe('bij_');
    for (const name of ['bij_abcdefghjk', 'BIJ_sam', 'Bij_x', 'bij.sam', 'BIJ.k3x9mavq2p']) {
      expect(isReservedUsername(name)).toBe(true);
    }
  });

  it.each([
    'SamDeBij',
    'bijsam',
    'bijsam.x',
    'admins',
    'theadmin',
    'myguesshive',
    'hivemind',
    'supporter',
    'jan_de.vries',
  ])('allows %s', (name) => {
    expect(isReservedUsername(name)).toBe(false);
  });
});
