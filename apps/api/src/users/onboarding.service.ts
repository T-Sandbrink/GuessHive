import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type OnboardingRequest,
  TERMS_VERSION,
  isReservedUsername,
  normalizeUsername,
} from '@guesshive/shared';
import { ApiException } from '../common/api.exception.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** A category a user can pick as an interest, in both UI languages. */
export interface OnboardingCategory {
  slug: string;
  names: unknown;
  icon: string;
  /** A special-category topic such as politics (AGENTS.md §9). */
  sensitive: boolean;
}

/** `GET /me/onboarding`. */
export interface OnboardingStatus {
  completed: boolean;
  /** The country to suggest: the account's current one (from the IP country once task 3.4 forwards it). */
  suggestedCountryCode: string;
  termsVersion: string;
  categories: OnboardingCategory[];
}

/** `POST /me/onboarding` result: what the user chose. */
export interface OnboardingResult {
  username: string;
  countryCode: string;
  interests: string[];
}

const USERNAME_UNAVAILABLE = (): ApiException =>
  new ApiException(HttpStatus.CONFLICT, 'USERNAME_UNAVAILABLE', 'Username not available');

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/**
 * The short, mandatory onboarding (task 2.11; owner, 2026-11-27): replaces the temporary
 * profile (`bij_…`, NL) with the user's own username and country, stores the interests, and
 * records the accepted terms and the 16+ confirmation. Finishing it is what lifts the
 * OnboardingGuard (`User.termsAcceptedAt` set). It can only be done once; later changes go
 * through `PATCH /me` (task 2.12).
 */
@Injectable()
export class OnboardingService {
  constructor(private readonly prisma: PrismaService) {}

  async status(userId: string): Promise<OnboardingStatus> {
    const [user, categories] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { countryCode: true, termsAcceptedAt: true },
      }),
      this.prisma.category.findMany({
        select: { slug: true, names: true, icon: true, sensitive: true },
        orderBy: [{ sortOrder: 'asc' }, { slug: 'asc' }],
      }),
    ]);
    if (user === null) {
      // Deleted between the session lookup and now.
      throw new ApiException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Sign in required');
    }
    return {
      completed: user.termsAcceptedAt !== null,
      suggestedCountryCode: user.countryCode,
      termsVersion: TERMS_VERSION,
      categories,
    };
  }

  /** Whether `username` could be chosen now (not reserved, not taken, case-insensitive). */
  async isUsernameAvailable(username: string): Promise<boolean> {
    if (isReservedUsername(username)) {
      return false;
    }
    const taken = await this.prisma.user.findUnique({
      where: { username: normalizeUsername(username) },
      select: { id: true },
    });
    return taken === null;
  }

  async complete(userId: string, input: OnboardingRequest): Promise<OnboardingResult> {
    if (isReservedUsername(input.username)) {
      throw USERNAME_UNAVAILABLE();
    }
    try {
      await this.prisma.$transaction(async (tx) => {
        const categories = await tx.category.findMany({
          where: { slug: { in: input.interests } },
          select: { id: true },
        });
        if (categories.length !== input.interests.length) {
          throw new ApiException(HttpStatus.BAD_REQUEST, 'UNKNOWN_CATEGORY', 'Unknown category');
        }
        const country = await tx.country.findUnique({
          where: { code: input.countryCode },
          select: { code: true },
        });
        if (country === null) {
          throw new ApiException(HttpStatus.BAD_REQUEST, 'UNKNOWN_COUNTRY', 'Unknown country');
        }
        const now = new Date();
        // Only an account that has not finished onboarding yet: two concurrent requests cannot
        // both succeed, and a finished one is never overwritten here.
        const { count } = await tx.user.updateMany({
          where: { id: userId, termsAcceptedAt: null },
          data: {
            displayUsername: input.username,
            username: normalizeUsername(input.username),
            countryCode: input.countryCode,
            // A new country invalidates any region (none is set before onboarding today).
            regionCode: null,
            ...(input.timezone === undefined ? {} : { timezone: input.timezone }),
            termsAcceptedAt: now,
            termsVersion: TERMS_VERSION,
            ageConfirmedAt: now,
          },
        });
        if (count === 0) {
          throw new ApiException(
            HttpStatus.CONFLICT,
            'ONBOARDING_ALREADY_COMPLETED',
            'Onboarding already completed',
          );
        }
        await tx.userInterest.deleteMany({ where: { userId } });
        await tx.userInterest.createMany({
          data: categories.map((category) => ({ userId, categoryId: category.id })),
        });
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw USERNAME_UNAVAILABLE();
      }
      throw error;
    }
    return {
      username: input.username,
      countryCode: input.countryCode,
      interests: [...input.interests],
    };
  }
}
