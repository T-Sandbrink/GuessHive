import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import {
  type OnboardingRequest,
  onboardingRequestSchema,
  usernameAvailabilityQuerySchema,
} from '@guesshive/shared';
import type { z } from 'zod';
import { CurrentUser, SkipOnboarding } from '../auth/auth.decorators.js';
import type { RequestUser } from '../auth/request-user.js';
import { RateLimit } from '../rate-limit/rate-limit.decorator.js';
import {
  type OnboardingResult,
  OnboardingService,
  type OnboardingStatus,
} from './onboarding.service.js';

/**
 * The signed-in user's own account (`/me`). Task 2.11 adds the onboarding; `GET/PATCH /me`
 * follow in task 2.12. Everything here may be used before the onboarding is finished.
 */
@SkipOnboarding()
@Controller('me')
export class MeController {
  constructor(private readonly onboarding: OnboardingService) {}

  /** Whether onboarding is done, the suggested country and the categories to pick from. */
  @Get('onboarding')
  onboardingStatus(@CurrentUser() user: RequestUser): Promise<OnboardingStatus> {
    return this.onboarding.status(user.id);
  }

  /** Live check while typing a username. Usernames are public, but keep enumeration slow. */
  @Get('username-availability')
  @RateLimit({ limit: 30, ttlMs: 60_000 })
  async usernameAvailability(
    @Query({ schema: usernameAvailabilityQuerySchema })
    query: z.infer<typeof usernameAvailabilityQuerySchema>,
  ): Promise<{ available: boolean }> {
    return { available: await this.onboarding.isUsernameAvailable(query.username) };
  }

  /** Finishes the mandatory onboarding (once). */
  @Post('onboarding')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 10, ttlMs: 60_000 })
  completeOnboarding(
    @CurrentUser() user: RequestUser,
    @Body({ schema: onboardingRequestSchema }) body: OnboardingRequest,
  ): Promise<OnboardingResult> {
    return this.onboarding.complete(user.id, body);
  }
}
