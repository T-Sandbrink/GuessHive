import { type Locale, localeSchema } from '@guesshive/shared';
import type { BetterAuthPlugin } from 'better-auth';
import { createAuthMiddleware, isAPIError } from 'better-auth/api';
import type { AuthExtensions } from './auth.config.js';
import type { MailService } from '../mail/mail.service.js';
import {
  RESET_LINK_TTL_SECONDS,
  resetPasswordMessage,
  VERIFY_LINK_TTL_SECONDS,
  verifyEmailMessage,
} from '../mail/templates.js';
import { PLACEHOLDER_LOCALE } from './placeholder-profile.js';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH_FLOOR } from './password-policy.js';

/**
 * Signing in with email + password waits for a confirmed address (owner decision 2026-12-03):
 * nobody can hold an account on someone else's address, and sign-up does not reveal whether an
 * address already has an account. Google and Apple sign-in do not need this.
 */
export const REQUIRE_EMAIL_VERIFICATION = true;

/** The one answer `/sign-up/email` gives on success, for a new and an existing address alike. */
export const SIGN_UP_RESPONSE = { status: true } as const;

/**
 * Replaces every successful `/sign-up/email` answer with SIGN_UP_RESPONSE. With
 * `requireEmailVerification` Better Auth answers an existing address with a made-up user, but
 * that one differs from a real new account (id format, temporary username, role and status), so
 * the answer itself would still reveal the address. Errors (validation, Turnstile) pass unchanged.
 */
export function neutralSignUpResponse() {
  return {
    id: 'guesshive-neutral-sign-up',
    hooks: {
      after: [
        {
          matcher: (ctx: { path?: string }) => ctx.path === '/sign-up/email',
          handler: createAuthMiddleware(async (ctx) => {
            // An error the endpoint threw (e.g. PASSWORD_TOO_LONG) passes unchanged.
            if (isAPIError(ctx.context.returned)) {
              return undefined;
            }
            return ctx.json(SIGN_UP_RESPONSE);
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}

/** The recipient's UI language from their profile, else the fallback. */
function localeOf(user: Record<string, unknown>): Locale {
  const parsed = localeSchema.safeParse(user['locale']);
  return parsed.success ? parsed.data : PLACEHOLDER_LOCALE;
}

/**
 * Email + password sign-in (task 2.2): sign-up, email verification, sign-in and password reset.
 * Sign-up never signs in; the confirmation link does (`autoSignInAfterVerification`), and until
 * then sign-in answers 403 `EMAIL_NOT_VERIFIED` (only after a correct password). Mails go out in
 * the background, so sign-up and a reset request answer alike for known and unknown addresses.
 */
export function emailPasswordMethod(mail: Pick<MailService, 'sendInBackground'>): AuthExtensions {
  return {
    plugins: [neutralSignUpResponse()],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: PASSWORD_MIN_LENGTH_FLOOR,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
      requireEmailVerification: REQUIRE_EMAIL_VERIFICATION,
      // Ignored while verification is required; explicit so it stays off if that ever changes.
      autoSignIn: false,
      // A reset signs out every other device, in case the password was stolen.
      revokeSessionsOnPasswordReset: true,
      // The reset mail promises this lifetime.
      resetPasswordTokenExpiresIn: RESET_LINK_TTL_SECONDS,
      sendResetPassword: ({ user, url }) => {
        mail.sendInBackground(resetPasswordMessage(user.email, localeOf(user), url));
        return Promise.resolve();
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      expiresIn: VERIFY_LINK_TTL_SECONDS,
      autoSignInAfterVerification: true,
      sendVerificationEmail: ({ user, url }) => {
        mail.sendInBackground(verifyEmailMessage(user.email, localeOf(user), url));
        return Promise.resolve();
      },
    },
  };
}
