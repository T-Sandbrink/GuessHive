import { Module } from '@nestjs/common';
import { MeController } from './me.controller.js';
import { OnboardingService } from './onboarding.service.js';
import { ProfileService } from './profile.service.js';

/** The user's own account: onboarding (task 2.11), `GET/PATCH /me` (2.12), later avatars. */
@Module({
  controllers: [MeController],
  providers: [OnboardingService, ProfileService],
})
export class UsersModule {}
