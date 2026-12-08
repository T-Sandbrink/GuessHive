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

/** True for an IANA time zone this runtime knows, such as `Europe/Amsterdam`. */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return true;
  } catch {
    return false;
  }
}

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
  interests: z
    .array(categorySlugSchema)
    .max(MAX_INTERESTS)
    .refine((slugs) => new Set(slugs).size === slugs.length, { error: 'Duplicate interest' }),
  acceptTerms: z.literal(true),
  confirmAge: z.literal(true),
  timezone: z.string().min(1).max(64).refine(isValidTimeZone).optional(),
});

export type OnboardingRequest = z.infer<typeof onboardingRequestSchema>;

/** `GET /me/username-availability?username=…` */
export const usernameAvailabilityQuerySchema = z.strictObject({ username: usernameSchema });
