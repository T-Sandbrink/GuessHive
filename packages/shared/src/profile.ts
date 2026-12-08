import { z } from 'zod';
import { localeSchema } from './locales.js';
import { interestsSchema, timeZoneSchema } from './onboarding.js';

/** An ISO 3166-2 subdivision code as stored in `Region.code` (e.g. `NL-UT`, `BE-VAN`). */
export const regionCodeSchema = z.string().regex(/^[A-Z]{2}-[A-Z0-9]{1,3}$/);

/**
 * `PATCH /me` (task 2.12): the account settings a user can change today. Every field is optional,
 * but at least one must be sent. `regionCode: null` clears the region; a region must belong to the
 * user's own country. Username, country, birth date, gender and the privacy switches follow once
 * the owner has decided their rules (PLAN.md "Open vragen").
 */
export const updateMeRequestSchema = z
  .strictObject({
    locale: localeSchema.optional(),
    timezone: timeZoneSchema.optional(),
    regionCode: regionCodeSchema.nullable().optional(),
    interests: interestsSchema.optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    error: 'Nothing to update',
  });

export type UpdateMeRequest = z.infer<typeof updateMeRequestSchema>;
