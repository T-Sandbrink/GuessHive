import { Module } from '@nestjs/common';
import { MeController } from './me.controller.js';
import { OnboardingService } from './onboarding.service.js';

/** The user's own account: onboarding (task 2.11), later `GET/PATCH /me` and avatars (2.12). */
@Module({
  controllers: [MeController],
  providers: [OnboardingService],
})
export class UsersModule {}
