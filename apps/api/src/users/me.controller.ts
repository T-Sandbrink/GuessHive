import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  type OnboardingRequest,
  type UpdateMeRequest,
  onboardingRequestSchema,
  updateMeRequestSchema,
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
import { type MeProfile, ProfileService } from './profile.service.js';

/**
 * The signed-in user's own account (`/me`): the onboarding (task 2.11) and `GET/PATCH /me`
 * (task 2.12). Everything here may be used before the onboarding is finished, so the web app can
 * read the account and set its language first.
 */
@SkipOnboarding()
@Controller('me')
export class MeController {
  constructor(
    private readonly onboarding: OnboardingService,
    private readonly profile: ProfileService,
  ) {}

  /** The signed-in user's own account. Personal data, so never cached by a proxy. */
  @Get()
  @Header('Cache-Control', 'private, no-store')
  me(@CurrentUser() user: RequestUser): Promise<MeProfile> {
    return this.profile.get(user.id);
  }

  /** Changes the account settings in the body; answers with the whole account. */
  @Patch()
  @Header('Cache-Control', 'private, no-store')
  @RateLimit({ limit: 30, ttlMs: 60_000 })
  updateMe(
    @CurrentUser() user: RequestUser,
    @Body({ schema: updateMeRequestSchema }) body: UpdateMeRequest,
  ): Promise<MeProfile> {
    return this.profile.update(user.id, body);
  }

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
