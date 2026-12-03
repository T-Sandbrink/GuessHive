import { APIError } from 'better-auth/api';
import { describe, expect, it, vi } from 'vitest';
import type { MailMessage, MailService } from '../mail/mail.service.js';
import {
  RESET_LINK_TTL_SECONDS,
  VERIFY_LINK_TTL_SECONDS,
  resetPasswordMessage,
  verifyEmailMessage,
} from '../mail/templates.js';
import {
  REQUIRE_EMAIL_VERIFICATION,
  emailPasswordMethod,
  neutralSignUpResponse,
} from './email-password.js';

const URL = 'http://localhost:5173/api/auth/verify-email?token=abc';

function setup() {
  const sendInBackground = vi.fn<(message: MailMessage) => void>();
  const mail = { sendInBackground } as unknown as Pick<MailService, 'sendInBackground'>;
  return { sendInBackground, method: emailPasswordMethod(mail) };
}

/** A Better Auth user as the callbacks receive it. */
function user(extra: Record<string, unknown> = {}) {
  return {
    id: 'u1',
    email: 'jan@example.test',
    emailVerified: false,
    name: 'bij_abcdefghjk',
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...extra,
  };
}

type Callback = (data: { user: ReturnType<typeof user>; url: string; token: string }) => unknown;

describe('emailPasswordMethod (task 2.2)', () => {
  it('enables email + password with the agreed options', () => {
    const { emailAndPassword, emailVerification } = setup().method;
    expect(emailAndPassword).toMatchObject({
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      requireEmailVerification: true,
      autoSignIn: false,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: RESET_LINK_TTL_SECONDS,
    });
    expect(REQUIRE_EMAIL_VERIFICATION).toBe(true);
    expect(emailVerification).toMatchObject({
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: VERIFY_LINK_TTL_SECONDS,
    });
    expect(RESET_LINK_TTL_SECONDS).toBe(3600);
    expect(VERIFY_LINK_TTL_SECONDS).toBe(24 * 3600);
  });

  it('sets only its sign-in keys and the neutral sign-up plugin, no providers', () => {
    const { method } = setup();
    expect(Object.keys(method).sort()).toEqual([
      'emailAndPassword',
      'emailVerification',
      'plugins',
    ]);
    expect(method.plugins?.map((p) => p.id)).toEqual(['guesshive-neutral-sign-up']);
  });

  it.each([
    ['nl', 'nl'],
    ['en', 'en'],
    ['an unsupported locale', 'de', 'nl'],
    ['a missing locale', undefined, 'nl'],
    ['a non-string locale', 42, 'nl'],
  ] as const)(
    'sends the verification mail in the user locale (%s)',
    async (_label, locale, expected = locale) => {
      const { sendInBackground, method } = setup();
      const send = method.emailVerification?.sendVerificationEmail as unknown as Callback;
      await send({ user: user({ locale }), url: URL, token: 'abc' });
      expect(sendInBackground).toHaveBeenCalledTimes(1);
      expect(sendInBackground).toHaveBeenCalledWith(
        verifyEmailMessage('jan@example.test', expected as 'nl' | 'en', URL),
      );
    },
  );

  it.each([
    ['nl', 'nl'],
    ['en', 'en'],
    ['an unsupported locale', 'fr', 'nl'],
    ['a missing locale', undefined, 'nl'],
  ] as const)(
    'sends the reset mail in the user locale (%s)',
    async (_label, locale, expected = locale) => {
      const { sendInBackground, method } = setup();
      const send = method.emailAndPassword?.sendResetPassword as unknown as Callback;
      await send({ user: user({ locale }), url: URL, token: 'abc' });
      expect(sendInBackground).toHaveBeenCalledTimes(1);
      expect(sendInBackground).toHaveBeenCalledWith(
        resetPasswordMessage('jan@example.test', expected as 'nl' | 'en', URL),
      );
    },
  );

  it('resolves at once, without waiting for the mail', async () => {
    const { sendInBackground, method } = setup();
    sendInBackground.mockImplementation(() => {
      // A provider that never answers must not hold up the request.
    });
    const verify = method.emailVerification?.sendVerificationEmail as unknown as Callback;
    const reset = method.emailAndPassword?.sendResetPassword as unknown as Callback;
    await expect(verify({ user: user(), url: URL, token: 't' })).resolves.toBeUndefined();
    await expect(reset({ user: user(), url: URL, token: 't' })).resolves.toBeUndefined();
  });
});

describe('neutralSignUpResponse (task 2.2)', () => {
  type AfterHook = (ctx: { path: string; context: { returned: unknown } }) => Promise<unknown>;
  const [hook] = neutralSignUpResponse().hooks.after;
  const handler = hook?.handler as unknown as AfterHook;

  it('only matches sign-up', () => {
    expect(hook?.matcher({ path: '/sign-up/email' })).toBe(true);
    expect(hook?.matcher({ path: '/sign-in/email' })).toBe(false);
    expect(hook?.matcher({})).toBe(false);
  });

  it('replaces a successful answer with SIGN_UP_RESPONSE', async () => {
    const result = await handler({
      path: '/sign-up/email',
      context: { returned: { token: null, user: { id: 'u1', email: 'jan@example.test' } } },
    });
    expect(JSON.stringify(result)).toContain('"status":true');
    expect(JSON.stringify(result)).not.toContain('jan@example.test');
  });

  it('lets an error the endpoint threw pass unchanged', async () => {
    const error = new APIError('BAD_REQUEST', { code: 'PASSWORD_TOO_LONG', message: 'too long' });
    await expect(
      handler({ path: '/sign-up/email', context: { returned: error } }),
    ).resolves.toBeUndefined();
  });
});
