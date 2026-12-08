import {
  type ExecutionContext,
  HttpStatus,
  SetMetadata,
  createParamDecorator,
} from '@nestjs/common';
import { ApiException } from '../common/api.exception.js';
import type { AuthenticatedRequest, RequestUser, UserRole } from './request-user.js';

/** Metadata key of `@Public()`. */
export const IS_PUBLIC_KEY = 'auth:isPublic';
/** Metadata key of `@AllowRestricted()`. */
export const ALLOW_RESTRICTED_KEY = 'auth:allowRestricted';
/** Metadata key of `@SkipOnboarding()`. */
export const SKIP_ONBOARDING_KEY = 'auth:skipOnboarding';
/** Metadata key of `@Roles()`. */
export const ROLES_KEY = 'auth:roles';

/**
 * Opts a controller or handler out of the global AuthGuard (task 2.8): guests may call it.
 * Every other route needs a signed-in, active user (default deny, AGENTS.md §8). On a controller
 * it covers every handler and cannot be undone per handler: put protected routes elsewhere.
 * The onboarding guard lets everyone through here too (task 2.11): a public route that acts on
 * `req.user` must check `user.onboarded` itself.
 */
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Lets suspended and banned users (still signed in) call this route (task 2.8), for what they
 * keep a right to: their moderation notices and appeal (DSA), data export and account deletion
 * (GDPR), and their own status. Which routes, and whether banned users may sign in at all, is an
 * open owner question ("Geschorste en verbannen gebruikers", PLAN.md); no route uses it yet.
 */
export const AllowRestricted = (): MethodDecorator & ClassDecorator =>
  SetMetadata(ALLOW_RESTRICTED_KEY, true);

/**
 * Limits a controller or handler to the listed roles (task 2.8), e.g. `@Roles('ADMIN')`. There is
 * no implied hierarchy: list every role that may call it (`@Roles('MODERATOR', 'ADMIN')`). A
 * handler's `@Roles` replaces its controller's.
 */
export const Roles = (...roles: [UserRole, ...UserRole[]]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);

/**
 * Lets a signed-in user who has not finished the mandatory onboarding call this route (task
 * 2.11). Every other non-public route answers 403 `ONBOARDING_REQUIRED` until then (owner,
 * 2026-11-27). Use it only for what the onboarding itself needs and for what a user always keeps
 * a right to (later: data export and account deletion, phase 11).
 */
export const SkipOnboarding = (): MethodDecorator & ClassDecorator =>
  SetMetadata(SKIP_ONBOARDING_KEY, true);

/**
 * The signed-in user of a non-public route (`req.user`), e.g. `me(@CurrentUser() user:
 * RequestUser)`. The global AuthGuard has already refused guests, so a missing user here is a
 * bug (a `@Public()` route using it) and answers 401 rather than continuing without one.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): RequestUser => {
    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (user === undefined) {
      throw new ApiException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Sign in required');
    }
    return user;
  },
);
