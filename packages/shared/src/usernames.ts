import { z } from 'zod';

/**
 * Characters a username may contain: ASCII letters, digits, `_` and `.`, and it always starts
 * with a letter or digit, so never `.`, `..` or `_` first (owner decisions, 2026-11-20). ASCII
 * only, so lowercasing gives the same result in JavaScript and in every Postgres locale, and
 * look-alike duplicates cannot exist. The database enforces the same rule with a CHECK on
 * `User.displayUsername`.
 */
export const USERNAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.]*$/;

/**
 * Length limits of a username the user chooses (task 2.11; proposal, open owner question
 * "Regels voor gebruikersnamen"). The column allows 32, so the limit can grow without a migration.
 */
export const USERNAME_LENGTH = { min: 3, max: 20 } as const;

/** Prefix of the temporary usernames new accounts get until onboarding; users cannot choose it. */
export const PLACEHOLDER_USERNAME_PREFIX = 'bij_';

/**
 * Names nobody may choose, because they look official or clash with app routes (task 2.11;
 * proposal, see the open owner question). Compared after `reservedKey()`.
 */
const RESERVED_USERNAMES: ReadonlySet<string> = new Set([
  'admin',
  'administrator',
  'anonymous',
  'api',
  'deleted',
  'help',
  'me',
  'mod',
  'moderator',
  'null',
  'official',
  'root',
  'settings',
  'staff',
  'support',
  'system',
  'undefined',
  'wachtbij',
  'zwerm',
  'hive',
]);

/** Lowercase without `.` and `_`, so `Ad.min` and `ad_min` count as `admin`. */
function reservedKey(username: string): string {
  return username.toLowerCase().replace(/[._]/g, '');
}

/** The placeholder prefix with `_` or `.` as separator (`bij_`, `bij.`). */
const PLACEHOLDER_PREFIX_PATTERN = new RegExp(`^${PLACEHOLDER_USERNAME_PREFIX.slice(0, -1)}[._]`);

/**
 * True when nobody may choose this username: a reserved name, anything starting with
 * "guesshive", or the placeholder prefix `bij_` (also `bij.`, which looks the same).
 */
export function isReservedUsername(username: string): boolean {
  const key = reservedKey(username);
  return (
    RESERVED_USERNAMES.has(key) ||
    key.startsWith('guesshive') ||
    PLACEHOLDER_PREFIX_PATTERN.test(username.toLowerCase())
  );
}

/**
 * A username as the user types it (`User.displayUsername`). Whether it is reserved or taken is
 * checked by the api, which answers `USERNAME_UNAVAILABLE` for both.
 */
export const usernameSchema = z
  .string()
  .min(USERNAME_LENGTH.min)
  .max(USERNAME_LENGTH.max)
  .regex(USERNAME_PATTERN);

/**
 * The unique, case-insensitive form stored in `User.username`, derived from the spelling the
 * user chose (`User.displayUsername`). Always write both columns together through this function.
 */
export function normalizeUsername(displayUsername: string): string {
  return displayUsername.toLowerCase();
}
