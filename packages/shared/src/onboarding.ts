import { z } from 'zod';
import { COUNTRY_CODES } from './countries.js';
import { usernameSchema } from './usernames.js';

/**
 * Version of the terms and privacy policy a user accepts in onboarding (`User.termsVersion`).
 * A placeholder until the owner's legal texts exist (phase 11); bump it when they change.
 */
export const TERMS_VERSION = 'draft-2026-12';

/** At most this many interests (categories) can be picked in onboarding. */
export const MAX_INTERESTS = 10;

/** A category slug as stored in `Category.slug`. */
const categorySlugSchema = z
  .string()
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

/** An IANA zone name (`Area/Location`, e.g. `Europe/Amsterdam`) or `UTC`; never an offset. */
const IANA_TIME_ZONE_PATTERN = /^(?:UTC|[A-Za-z]+(?:\/[A-Za-z0-9_+-]+)+)$/;

/**
 * True for an IANA time zone this runtime knows, such as `Europe/Amsterdam` (any casing for
 * `Area/Location` names; the bare `UTC` must be upper case). Offsets
 * such as `+01:00` are refused: Postgres reads them with the opposite sign (POSIX), which would
 * silently shift every day boundary (code review 2.11).
 */
export function isValidTimeZone(timeZone: string): boolean {
  if (!IANA_TIME_ZONE_PATTERN.test(timeZone)) {
    return false;
  }
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/**
 * The runtime's canonical spelling of a valid zone (`europe/amsterdam` → `Europe/Amsterdam`,
 * `US/Pacific` → `America/Los_Angeles`). It normalises casing and some aliases; older names such
 * as `Asia/Calcutta` may stay as they are, so one zone can still be stored under two names.
 */
export function canonicalTimeZone(timeZone: string): string {
  return new Intl.DateTimeFormat('en', { timeZone }).resolvedOptions().timeZone;
}

/** A time zone as the api stores it: a valid IANA zone, in the runtime's canonical spelling. */
export const timeZoneSchema = z
  .string()
  .min(1)
  .max(64)
  .refine(isValidTimeZone)
  .transform(canonicalTimeZone);

/** The interests (category slugs) a user picks: at most `MAX_INTERESTS`, no duplicates. */
export const interestsSchema = z
  .array(categorySlugSchema)
  .max(MAX_INTERESTS)
  .refine((slugs) => new Set(slugs).size === slugs.length, { error: 'Duplicate interest' });

/**
 * `POST /me/onboarding` (task 2.11): the short, mandatory onboarding. The username, the country
 * (the api suggests one, the user confirms it) and interests; the terms and the 16+ confirmation
 * must both be `true`. `timezone` is not asked: the web app sends the browser's time zone, and
 * without it the account keeps `Europe/Amsterdam`. Region, birth date and gender come later
 * through `PATCH /me` (task 2.12, 6.9).
 */
export const onboardingRequestSchema = z.strictObject({
  username: usernameSchema,
  countryCode: z.enum(COUNTRY_CODES),
  interests: interestsSchema,
  acceptTerms: z.literal(true),
  confirmAge: z.literal(true),
  timezone: timeZoneSchema.optional(),
});

export type OnboardingRequest = z.infer<typeof onboardingRequestSchema>;

/** `GET /me/username-availability?username=…` */
export const usernameAvailabilityQuerySchema = z.strictObject({ username: usernameSchema });
