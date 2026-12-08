import { magicLink } from 'better-auth/plugins';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiEnv } from '../env.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import {
  AUTH_RATE_LIMITS,
  type AuthLimit,
  type AuthLimitCounter,
  type AuthLimitOutcome,
  type AuthRequestContext,
  authLimitsFor,
  authRequestContext,
  hashEmail,
  normalizeEmail,
} from './auth-rate-limit.js';
import { createAuth } from './auth.config.js';
import { TURNSTILE_HEADER, type TurnstileVerifier } from './turnstile.js';

const ORIGIN = 'http://localhost:5173';
const env = {
  NODE_ENV: 'development',
  BETTER_AUTH_SECRET: 'development-only-better-auth-secret-not-for-production',
  BETTER_AUTH_URL: ORIGIN,
  TURNSTILE_SECRET_KEY: '0x4AAAAAAAproductionTurnstileSecret',
} as ApiEnv;

/** Any query fails loudly: a limited request must be stopped before Better Auth reads a table. */
const MODEL_DELEGATES = new Set(['user', 'account', 'session', 'verification', '$transaction']);
const prisma = new Proxy({} as PrismaClient, {
  get: (_target, prop) => {
    if (typeof prop === 'string' && MODEL_DELEGATES.has(prop)) {
      throw new Error(`database touched: ${prop}`);
    }
    return undefined;
  },
});

const SECRET = 'test-only-email-hash-secret-0123456789abcdef';
const TRACKER = 'ip:client-hash';
const EMAIL = 'jan@guesshive.test';

function setup(
  answer: TurnstileVerifier = () => Promise.resolve({ ok: false, reason: 'rejected' }),
) {
  const verify = vi.fn<TurnstileVerifier>(answer);
  const sendMagicLink = vi.fn(() => Promise.resolve());
  const auth = createAuth(
    prisma,
    env,
    { emailAndPassword: { enabled: true }, plugins: [magicLink({ sendMagicLink })] },
    verify,
  );
  return { auth, verify, sendMagicLink };
}

/** A fake context whose counter answers per key prefix (bucket), and records every key. */
function fakeContext(
  answer: (key: string, limit: AuthLimit) => AuthLimitOutcome = () => ({
    allowed: true,
  }),
) {
  const count = vi.fn<AuthLimitCounter>((key, limit) => Promise.resolve(answer(key, limit)));
  const context: AuthRequestContext = {
    tracker: TRACKER,
    hashEmail: (email) => hashEmail(SECRET, email),
    count,
  };
  const keys = () => count.mock.calls.map(([key]) => key);
  return { context, count, keys };
}

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(`${ORIGIN}/api/auth${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, ...headers },
    body: JSON.stringify(body),
  });
}

async function codeOf(res: Response): Promise<unknown> {
  const body = (await res.json()) as { code?: unknown };
  return body.code;
}

const blockAll = () => ({ allowed: false, retryAfterSeconds: 42 }) as const;
const emailKey = (bucket: string, email = EMAIL) => `${bucket}:email:${hashEmail(SECRET, email)}`;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('authLimitsFor (task 2.10)', () => {
  it('returns the limits of every listed Better Auth endpoint', () => {
    for (const [path, limits] of Object.entries(AUTH_RATE_LIMITS)) {
      expect(authLimitsFor(path)).toBe(limits);
    }
  });

  it.each([
    undefined,
    '',
    '/get-session',
    '/sign-out',
    '/Sign-In/email',
    '/sign-in/email/',
    'sign-in/email',
    '__proto__',
    'constructor',
    'toString',
    'hasOwnProperty',
  ])('has no limits of its own for %j', (path) => {
    expect(authLimitsFor(path)).toBeUndefined();
  });

  it('lets only the mail-sending endpoints share a bucket, the per-address mail bucket', () => {
    const mailPaths = Object.entries(AUTH_RATE_LIMITS)
      .filter(([, limits]) => 'email' in limits && limits.email.bucket === 'mail')
      .map(([path]) => path)
      .sort();
    expect(mailPaths).toEqual([
      '/request-password-reset',
      '/send-verification-email',
      '/sign-in/magic-link',
      '/sign-up/email',
    ]);
    const clientBuckets = Object.values(AUTH_RATE_LIMITS).map((limits) => limits.client.bucket);
    expect(new Set(clientBuckets).size).toBe(clientBuckets.length);
    expect(clientBuckets).not.toContain('mail');
  });

  it('only has positive limits, windows and blocks', () => {
    for (const limits of Object.values(AUTH_RATE_LIMITS)) {
      const all: AuthLimit[] = 'email' in limits ? [limits.client, limits.email] : [limits.client];
      for (const limit of all) {
        expect(Number.isInteger(limit.limit) && limit.limit > 0).toBe(true);
        expect(limit.ttlMs).toBeGreaterThan(0);
        expect(limit.blockMs).toBeGreaterThan(0);
      }
    }
  });
});

describe('normalizeEmail and hashEmail (task 2.10)', () => {
  it('normalises case and surrounding whitespace', () => {
    expect(normalizeEmail('  Jan@GuessHive.TEST\t')).toBe(EMAIL);
  });

  it('hashes variants of one address to the same key, and never contains the address', () => {
    const hash = hashEmail(SECRET, EMAIL);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashEmail(SECRET, ' JAN@guesshive.test ')).toBe(hash);
    expect(hash).not.toContain('jan');
  });

  it('depends on the secret and on the address', () => {
    const hash = hashEmail(SECRET, EMAIL);
    expect(hashEmail(`${SECRET}x`, EMAIL)).not.toBe(hash);
    expect(hashEmail(SECRET, 'piet@guesshive.test')).not.toBe(hash);
  });
});

describe('auth rate-limit plugin (task 2.10)', () => {
  it('counts sign-in per client and then per account, with bucket-prefixed keys', async () => {
    const { auth } = setup();
    const { context, count, keys } = fakeContext((key) =>
      // Let the client through, block the account, so no database is reached.
      key.startsWith('sign-in-account:') ? blockAll() : { allowed: true },
    );
    const res = await authRequestContext.run(context, () =>
      auth.handler(post('/sign-in/email', { email: EMAIL, password: 'whatever-password' })),
    );
    expect(res.status).toBe(429);
    expect(keys()).toEqual([`sign-in-email:${TRACKER}`, emailKey('sign-in-account')]);
    expect(count.mock.calls[0]?.[1]).toBe(AUTH_RATE_LIMITS['/sign-in/email'].client);
    expect(count.mock.calls[1]?.[1]).toBe(AUTH_RATE_LIMITS['/sign-in/email'].email);
  });

  it('answers 429 RATE_LIMITED with Retry-After, and skips the email counter once the client is blocked', async () => {
    const { auth } = setup();
    const { context, keys } = fakeContext(blockAll);
    const res = await authRequestContext.run(context, () =>
      auth.handler(post('/sign-in/email', { email: EMAIL, password: 'whatever-password' })),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('42');
    expect(await res.json()).toEqual({ code: 'RATE_LIMITED', message: 'Too many requests' });
    expect(keys()).toEqual([`sign-in-email:${TRACKER}`]);
  });

  it.each([0, -3])('sends Retry-After of at least 1 second (counter said %i)', async (seconds) => {
    const { auth } = setup();
    const { context } = fakeContext(() => ({ allowed: false, retryAfterSeconds: seconds }));
    const res = await authRequestContext.run(context, () =>
      auth.handler(post('/sign-in/email', { email: EMAIL, password: 'x' })),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('1');
  });

  it.each(['client', 'email'] as const)(
    'fails closed with 503 SERVICE_UNAVAILABLE when the %s counter storage is down',
    async (which) => {
      const { auth, sendMagicLink } = setup();
      const { context } = fakeContext((key) =>
        (which === 'client') === key.startsWith('magic-link:')
          ? { unavailable: true }
          : { allowed: true },
      );
      const res = await authRequestContext.run(context, () =>
        auth.handler(post('/sign-in/magic-link', { email: EMAIL })),
      );
      expect(res.status).toBe(503);
      expect(await codeOf(res)).toBe('SERVICE_UNAVAILABLE');
      expect(res.headers.get('retry-after')).toBeNull();
      expect(sendMagicLink).not.toHaveBeenCalled();
    },
  );

  it('gives every address variant the same email key', async () => {
    const { auth } = setup();
    const { context, keys } = fakeContext((key) =>
      key.startsWith('mail:') ? blockAll() : { allowed: true },
    );
    for (const email of [EMAIL, 'JAN@GuessHive.test', '  jan@guesshive.test  ']) {
      await authRequestContext.run(context, () =>
        auth.handler(post('/sign-in/magic-link', { email })),
      );
    }
    const mailKeys = keys().filter((key) => key.startsWith('mail:'));
    expect(mailKeys).toEqual([emailKey('mail'), emailKey('mail'), emailKey('mail')]);
    expect(keys().join()).not.toMatch(/jan|guesshive/i);
  });

  it('counts sign-up and magic link for one address on the shared mail bucket', async () => {
    const { auth, verify } = setup();
    const { context, keys } = fakeContext((key) =>
      key.startsWith('mail:') ? blockAll() : { allowed: true },
    );
    const signUp = await authRequestContext.run(context, () =>
      auth.handler(
        post('/sign-up/email', { email: EMAIL, password: 'correct-horse-battery', name: 'Jan' }),
      ),
    );
    const magic = await authRequestContext.run(context, () =>
      auth.handler(post('/sign-in/magic-link', { email: ' Jan@GuessHive.test' })),
    );
    expect([signUp.status, magic.status]).toEqual([429, 429]);
    expect(keys()).toEqual([
      `sign-up-email:${TRACKER}`,
      emailKey('mail'),
      `magic-link:${TRACKER}`,
      emailKey('mail'),
    ]);
    expect(verify).not.toHaveBeenCalled();
  });

  it.each<[string, unknown]>([
    ['no email', { password: 'x' }],
    ['an empty email', { email: '' }],
    ['a blank email', { email: '   ' }],
    ['a number', { email: 42 }],
    ['an array', { email: [EMAIL] }],
    ['an object', { email: { toString: EMAIL } }],
    ['null', { email: null }],
  ])('skips the email counter for a body with %s', async (_label, body) => {
    const { auth } = setup();
    const { context, keys } = fakeContext((key) =>
      // Block the client after counting, so the request never reaches Turnstile or the database.
      key.startsWith('magic-link:') ? blockAll() : { allowed: true },
    );
    await authRequestContext.run(context, () => auth.handler(post('/sign-in/magic-link', body)));
    expect(keys()).toEqual([`magic-link:${TRACKER}`]);
  });

  it('skips the email counter on a non-JSON body', async () => {
    const { auth } = setup();
    const { context, keys } = fakeContext(blockAll);
    await authRequestContext.run(context, () =>
      auth.handler(
        new Request(`${ORIGIN}/api/auth/sign-in/magic-link`, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain', Origin: ORIGIN },
          body: EMAIL,
        }),
      ),
    );
    expect(keys().filter((key) => key.includes('email:'))).toEqual([]);
  });

  it('counts only the client on an endpoint without an email limit', async () => {
    const { auth } = setup();
    const { context, keys } = fakeContext(blockAll);
    const res = await authRequestContext.run(context, () =>
      auth.handler(
        new Request(`${ORIGIN}/api/auth/magic-link/verify?token=nope`, {
          headers: { Origin: ORIGIN },
        }),
      ),
    );
    expect(res.status).toBe(429);
    expect(keys()).toEqual([`magic-link-verify:${TRACKER}`]);
  });

  it('never asks Turnstile about a limited request (rate limits run first)', async () => {
    const { auth, verify, sendMagicLink } = setup(() => Promise.resolve({ ok: true }));
    const { context } = fakeContext(blockAll);
    for (const req of [
      post(
        '/sign-up/email',
        { email: EMAIL, password: 'x', name: 'J' },
        { [TURNSTILE_HEADER]: 't' },
      ),
      post('/sign-in/magic-link', { email: EMAIL }, { [TURNSTILE_HEADER]: 't' }),
    ]) {
      const res = await authRequestContext.run(context, () => auth.handler(req));
      expect(res.status).toBe(429);
    }
    expect(verify).not.toHaveBeenCalled();
    expect(sendMagicLink).not.toHaveBeenCalled();
  });

  it('lets an allowed request continue to the Turnstile check', async () => {
    const { auth, verify } = setup();
    const { context, count } = fakeContext();
    const res = await authRequestContext.run(context, () =>
      auth.handler(post('/sign-in/magic-link', { email: EMAIL }, { [TURNSTILE_HEADER]: 'tok' })),
    );
    expect(res.status).toBe(403);
    expect(await codeOf(res)).toBe('TURNSTILE_FAILED');
    expect(count).toHaveBeenCalledTimes(2);
    expect(verify).toHaveBeenCalledExactlyOnceWith('tok', 'magic-link');
  });

  it('does not count endpoints that have no limits of their own', async () => {
    const { auth } = setup();
    const { context, count } = fakeContext(blockAll);
    const res = await authRequestContext.run(context, () =>
      auth.handler(new Request(`${ORIGIN}/api/auth/ok`, { headers: { Origin: ORIGIN } })),
    );
    expect(res.status).toBe(200);
    expect(count).not.toHaveBeenCalled();
  });

  it('does not limit requests outside an AuthController request context', async () => {
    const { auth, verify } = setup();
    const { count } = fakeContext(blockAll);
    // Without a context the request goes on to Turnstile (no token: 400), not to a 429.
    const res = await auth.handler(post('/sign-up/email', { email: EMAIL, password: 'x' }));
    expect(res.status).toBe(400);
    expect(await codeOf(res)).toBe('TURNSTILE_REQUIRED');
    expect(count).not.toHaveBeenCalled();
    expect(verify).not.toHaveBeenCalled();
  });

  // Better Auth matches the endpoint after the WHATWG URL parser has resolved dot segments, so
  // `..`/`%2e%2e` variants reach the real endpoint (and its counter); other variants are not
  // routed at all (404), so they cannot reach the endpoint around the counter.
  it.each([
    '/x/../sign-in/email',
    '/x/%2e%2e/sign-in/email',
    '/x/%2E%2E/sign-in/email',
    '/%2e%2e/auth/sign-in/email',
    '/sign-in/./email',
    '/sign-in/email?email=other@guesshive.test',
  ])('counts the dot-segment variant %s on the sign-in bucket', async (path) => {
    const { auth } = setup();
    const { context, keys } = fakeContext(blockAll);
    const res = await authRequestContext.run(context, () =>
      auth.handler(post(path, { email: EMAIL, password: 'x' })),
    );
    expect(res.status).toBe(429);
    expect(keys()).toEqual([`sign-in-email:${TRACKER}`]);
  });

  it.each([
    '/Sign-In/email',
    '/SIGN-IN/EMAIL',
    '/sign-in/email/',
    '//sign-in/email',
    '/sign-in%2Femail',
    '/sign-in/email%20',
    '/sign-in/email.',
    '/sign-in/email;x',
  ])('does not serve the variant %s at all (404, never the endpoint)', async (path) => {
    const { auth } = setup();
    const { context, count } = fakeContext();
    // Nothing is counted, but the endpoint is not reached either (the database proxy would throw).
    const res = await authRequestContext.run(context, () =>
      auth.handler(post(path, { email: EMAIL, password: 'x' })),
    );
    expect(res.status).toBe(404);
    expect(count).not.toHaveBeenCalled();
  });
});
