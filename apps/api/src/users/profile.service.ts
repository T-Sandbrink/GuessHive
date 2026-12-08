import { HttpStatus, Injectable } from '@nestjs/common';
import type { UpdateMeRequest } from '@guesshive/shared';
import { ApiException } from '../common/api.exception.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** `GET /me` and `PATCH /me`: the signed-in user's own account (task 2.12). */
export interface MeProfile {
  id: string;
  email: string;
  emailVerified: boolean;
  /** The username as the user typed it (`User.displayUsername`). */
  username: string;
  /** The mandatory onboarding is done (task 2.11). */
  onboarded: boolean;
  countryCode: string;
  regionCode: string | null;
  /** `YYYY-MM-DD`; the user's own data, never shown to others (AGENTS.md §9). */
  birthDate: string | null;
  gender: string | null;
  locale: string;
  timezone: string;
  role: 'USER' | 'MODERATOR' | 'ADMIN';
  votesPublicByDefault: boolean;
  profileVisibility: 'PUBLIC' | 'PRIVATE';
  /** Category slugs, sorted like the onboarding list. */
  interests: string[];
}

const UNAUTHORIZED = (): ApiException =>
  new ApiException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Sign in required');

/**
 * Reads and changes the signed-in user's own account (task 2.12). Only the settings whose rules
 * are decided can change here; avatars, username, country, birth date, gender and the privacy
 * switches wait for the owner (PLAN.md "Open vragen").
 */
@Injectable()
export class ProfileService {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string): Promise<MeProfile> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        emailVerified: true,
        displayUsername: true,
        termsAcceptedAt: true,
        countryCode: true,
        regionCode: true,
        birthDate: true,
        gender: true,
        locale: true,
        timezone: true,
        role: true,
        votesPublicByDefault: true,
        profileVisibility: true,
        interests: {
          select: { category: { select: { slug: true } } },
          orderBy: [{ category: { sortOrder: 'asc' } }, { category: { slug: 'asc' } }],
        },
      },
    });
    if (user === null) {
      // Deleted between the session lookup and now.
      throw UNAUTHORIZED();
    }
    return {
      id: user.id,
      email: user.email,
      emailVerified: user.emailVerified,
      username: user.displayUsername,
      onboarded: user.termsAcceptedAt !== null,
      countryCode: user.countryCode,
      regionCode: user.regionCode,
      // A Postgres `date` comes back as midnight UTC, so the ISO date part is the stored day.
      birthDate: user.birthDate === null ? null : user.birthDate.toISOString().slice(0, 10),
      gender: user.gender,
      locale: user.locale,
      timezone: user.timezone,
      role: user.role,
      votesPublicByDefault: user.votesPublicByDefault,
      profileVisibility: user.profileVisibility,
      interests: user.interests.map((interest) => interest.category.slug),
    };
  }

  async update(userId: string, input: UpdateMeRequest): Promise<MeProfile> {
    await this.prisma.$transaction(async (tx) => {
      // Lock the user row first, so concurrent PATCHes (double tap, two tabs) and a concurrent
      // onboarding take turns: the interests delete + insert below would otherwise collide on
      // the (userId, categoryId) key. An interests-only update writes no user column, so the
      // update itself would not take this lock (code review 2.12).
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
      if (locked.length === 0) {
        throw UNAUTHORIZED();
      }

      let regionCountry: string | undefined;
      if (input.regionCode !== undefined && input.regionCode !== null) {
        const region = await tx.region.findUnique({
          where: { code: input.regionCode },
          select: { countryCode: true },
        });
        if (region === null) {
          throw new ApiException(HttpStatus.BAD_REQUEST, 'UNKNOWN_REGION', 'Unknown region');
        }
        regionCountry = region.countryCode;
      }

      // The region must be in the user's country at the moment of writing: the country check is
      // part of the update itself, so a concurrent onboarding that changes the country cannot
      // leave a region of the old country behind.
      const { count } = await tx.user.updateMany({
        where: {
          id: userId,
          ...(regionCountry === undefined ? {} : { countryCode: regionCountry }),
        },
        data: {
          ...(input.locale === undefined ? {} : { locale: input.locale }),
          ...(input.timezone === undefined ? {} : { timezone: input.timezone }),
          ...(input.regionCode === undefined ? {} : { regionCode: input.regionCode }),
        },
      });
      if (count === 0) {
        // The row is locked and exists, so only the country check can fail here.
        throw new ApiException(HttpStatus.BAD_REQUEST, 'UNKNOWN_REGION', 'Unknown region');
      }

      if (input.interests !== undefined) {
        const categories = await tx.category.findMany({
          where: { slug: { in: input.interests } },
          select: { id: true },
        });
        if (categories.length !== input.interests.length) {
          throw new ApiException(HttpStatus.BAD_REQUEST, 'UNKNOWN_CATEGORY', 'Unknown category');
        }
        await tx.userInterest.deleteMany({ where: { userId } });
        await tx.userInterest.createMany({
          data: categories.map((category) => ({ userId, categoryId: category.id })),
        });
      }
    });
    return this.get(userId);
  }
}
