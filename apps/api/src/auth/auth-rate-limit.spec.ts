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
  mailboxKey,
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
const TOKEN = { [TURNSTILE_HEADER]: 'turnstile-token' };

const PASS: TurnstileVerifier = () => Promise.resolve({ ok: true });
const REJECT: TurnstileVerifier = () => Promise.resolve({ ok: false, reason: 'rejected' });

function setup(answer: TurnstileVerifier = REJECT) {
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
  answer: (key: string, limit: AuthLimit) => AuthLimitOutcome = () => ({ allowed: true }),
) {
  const count = vi.fn<AuthLimitCounter>((key, limit) => Promise.resolve(answer(key, limit)));
  const context: AuthRequestContext = {
    ipTracker: TRACKER,
    hashEmail: (email, perMailbox) => hashEmail(SECRET, email, perMailbox),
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
/** Blocks only keys of `bucket`, so the request stops there (before the database). */
const blockBucket = (bucket: string) => (key: string) =>
  key.startsWith(`${bucket}:`) ? blockAll() : ({ allowed: true } as const);
const accountKey = (email = EMAIL) => `sign-in-account:email:${hashEmail(SECRET, email)}`;
const mailKey = (email = EMAIL) => `mail:email:${hashEmail(SECRET, email, true)}`;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('authLimitsFor (task 2.10)', () => {
  it('returns the limits of every listed Better Auth endpoint', () => {
    for (const [path, limits] of Object.entries(AUTH_RATE_LIMITS)) {
      expect(authLimitsFor(path)).toBe(limits);
    }
  });

  it('limits /verify-password per client to 5 in 15 minutes', () => {
    expect(authLimitsFor('/verify-password')).toEqual({
      client: { bucket: 'verify-password', limit: 5, ttlMs: 900_000, blockMs: 900_000 },
    });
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

  it('lets only the mail-sending endpoints share the per-mailbox mail bucket', () => {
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
    for (const path of mailPaths) {
      expect(authLimitsFor(path)?.email?.perMailbox).toBe(true);
    }
    // The account limit is per address, not per mailbox: a+1@x and a+2@x are two accounts.
    expect(authLimitsFor('/sign-in/email')?.email?.perMailbox).not.toBe(true);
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

describe('normalizeEmail, mailboxKey and hashEmail (task 2.10)', () => {
  it('normalises case and surrounding whitespace', () => {
    expect(normalizeEmail('  Jan@GuessHive.TEST\t')).toBe(EMAIL);
  });

  it.each([
    ['Jan+news@GuessHive.test', 'jan@guesshive.test'],
    ['jan+1+2@guesshive.test', 'jan@guesshive.test'],
    ['j.an@guesshive.test', 'j.an@guesshive.test'],
    ['J.an@GoogleMail.com', 'jan@gmail.com'],
    ['j.a.n+promo@gmail.com', 'jan@gmail.com'],
    // Fullwidth letters and the fullwidth @ fold to ASCII under NFKC.
    ['ｊａｎ＠ｇｍａｉｌ．ｃｏｍ', 'jan@gmail.com'],
    ['  JAN@gmail.com  ', 'jan@gmail.com'],
    // A leading + is not a tag: nothing would be left of the local part.
    ['+tag@guesshive.test', '+tag@guesshive.test'],
    ['jan+@guesshive.test', 'jan@guesshive.test'],
    // No (usable) @: only the plain normalisation.
    ['Not An Address', 'not an address'],
    ['@guesshive.test', '@guesshive.test'],
    ['a@b@Gmail.com', 'a@b@gmail.com'],
  ])('maps %j to the mailbox %j', (email, mailbox) => {
    expect(mailboxKey(email)).toBe(mailbox);
  });

  it('hashes variants of one address to the same key, and never contains the address', () => {
    const hash = hashEmail(SECRET, EMAIL);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashEmail(SECRET, ' JAN@guesshive.test ')).toBe(hash);
    expect(hash).not.toContain('jan');
  });

  it('shares one per-mailbox hash for +tags and Gmail dots, but not one account hash', () => {
    expect(hashEmail(SECRET, 'a+1@x.test', true)).toBe(hashEmail(SECRET, 'a+2@x.test', true));
    expect(hashEmail(SECRET, 'a+1@x.test')).not.toBe(hashEmail(SECRET, 'a+2@x.test'));
    expect(hashEmail(SECRET, 'J.an@GoogleMail.com', true)).toBe(
      hashEmail(SECRET, 'jan@gmail.com', true),
    );
    expect(hashEmail(SECRET, 'J.an@GoogleMail.com')).not.toBe(hashEmail(SECRET, 'jan@gmail.com'));
  });

  it('keeps per-mailbox and per-address hashes of one address apart', () => {
    expect(hashEmail(SECRET, EMAIL, true)).not.toBe(hashEmail(SECRET, EMAIL));
  });

  it('depends on the secret and on the address', () => {
    const hash = hashEmail(SECRET, EMAIL);
    expect(hashEmail(`${SECRET}x`, EMAIL)).not.toBe(hash);
    expect(hashEmail(SECRET, 'piet@guesshive.test')).not.toBe(hash);
  });
});

describe('auth rate-limit plugins (task 2.10)', () => {
  it('counts sign-in per IP and then per account, with bucket-prefixed keys', async () => {
    const { auth } = setup();
    const { context, count, keys } = fakeContext(blockBucket('sign-in-account'));
    const res = await authRequestContext.run(context, () =>
      auth.handler(post('/sign-in/email', { email: EMAIL, password: 'whatever-password' })),
    );
    expect(res.status).toBe(429);
    expect(keys()).toEqual([`sign-in-email:${TRACKER}`, accountKey()]);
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

  it('answers 429 with Retry-After when the email counter blocks', async () => {
    const { auth, sendMagicLink } = setup(PASS);
    const { context } = fakeContext(blockBucket('mail'));
    const res = await authRequestContext.run(context, () =>
      auth.handler(post('/sign-in/magic-link', { email: EMAIL }, TOKEN)),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('42');
    expect(await codeOf(res)).toBe('RATE_LIMITED');
    expect(sendMagicLink).not.toHaveBeenCalled();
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

  it.each([
    ['client', '/sign-in/magic-link', 'magic-link'],
    ['email', '/sign-in/magic-link', 'mail'],
    ['client', '/sign-in/email', 'sign-in-email'],
    ['email', '/sign-in/email', 'sign-in-account'],
  ])(
    'fails closed with 503 SERVICE_UNAVAILABLE when the %s counter of %s is down',
    async (_which, path, bucket) => {
      const { auth, sendMagicLink } = setup(PASS);
      const { context } = fakeContext((key) =>
        key.startsWith(`${bucket}:`) ? { unavailable: true } : { allowed: true },
      );
      const res = await authRequestContext.run(context, () =>
        auth.handler(post(path, { email: EMAIL, password: 'x' }, TOKEN)),
      );
      expect(res.status).toBe(503);
      expect(await codeOf(res)).toBe('SERVICE_UNAVAILABLE');
      expect(res.headers.get('retry-after')).toBeNull();
      expect(sendMagicLink).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['/sign-in/magic-link', { email: EMAIL }],
    ['/sign-up/email', { email: EMAIL, password: 'correct-horse-battery', name: 'Jan' }],
  ])('does not count the mail bucket on %s without a valid Turnstile token', async (path, body) => {
    for (const headers of [{}, { [TURNSTILE_HEADER]: '   ' }, TOKEN]) {
      const { auth, verify } = setup(REJECT);
      const { context, keys } = fakeContext();
      const res = await authRequestContext.run(context, () =>
        auth.handler(post(path, body, headers)),
      );
      expect([400, 403]).toContain(res.status);
      expect(keys().filter((key) => key.startsWith('mail:'))).toEqual([]);
      expect(keys()).toHaveLength(1);
      expect(verify.mock.calls.length).toBeLessThanOrEqual(1);
    }
  });

  it('does not count the mail bucket when Turnstile is unavailable', async () => {
    const { auth } = setup(() => Promise.resolve({ ok: false, reason: 'unavailable' }));
    const { context, keys } = fakeContext();
    const res = await authRequestContext.run(context, () =>
      auth.handler(post('/sign-in/magic-link', { email: EMAIL }, TOKEN)),
    );
    expect(res.status).toBe(503);
    expect(keys()).toEqual([`magic-link:${TRACKER}`]);
  });

  it('counts the mail bucket only after Turnstile passed', async () => {
    const order: string[] = [];
    const { auth } = setup(() => {
      order.push('turnstile');
      return Promise.resolve({ ok: true });
    });
    const { context } = fakeContext((key) => {
      order.push(key.split(':')[0] ?? key);
      return blockBucket('mail')(key);
    });
    await authRequestContext.run(context, () =>
      auth.handler(post('/sign-in/magic-link', { email: EMAIL }, TOKEN)),
    );
    expect(order).toEqual(['magic-link', 'turnstile', 'mail']);
  });

  it('gives every mailbox variant the same mail key', async () => {
    const { auth } = setup(PASS);
    const { context, keys } = fakeContext(blockBucket('mail'));
    for (const email of [
      'jan@gmail.com',
      'JAN@GMAIL.COM',
      '  jan@gmail.com  ',
      'j.a.n@googlemail.com',
      'jan+promo@gmail.com',
      'ｊａｎ＠ｇｍａｉｌ．ｃｏｍ',
    ]) {
      await authRequestContext.run(context, () =>
        auth.handler(post('/sign-in/magic-link', { email }, TOKEN)),
      );
    }
    const mailKeys = keys().filter((key) => key.startsWith('mail:'));
    expect(mailKeys).toHaveLength(6);
    expect(new Set(mailKeys)).toEqual(new Set([mailKey('jan@gmail.com')]));
    expect(keys().join()).not.toMatch(/jan|gmail/i);
  });

  it('counts sign-in for +tag variants on separate account keys', async () => {
    const { auth } = setup();
    const { context, keys } = fakeContext(blockBucket('sign-in-account'));
    for (const email of ['a+1@guesshive.test', 'a+2@guesshive.test']) {
      await authRequestContext.run(context, () =>
        auth.handler(post('/sign-in/email', { email, password: 'x' })),
      );
    }
    const accountKeys = keys().filter((key) => key.startsWith('sign-in-account:'));
    expect(accountKeys).toEqual([
      accountKey('a+1@guesshive.test'),
      accountKey('a+2@guesshive.test'),
    ]);
    expect(accountKeys[0]).not.toBe(accountKeys[1]);
  });

  it('counts sign-up and magic link for one mailbox on the shared mail bucket', async () => {
    const { auth, verify } = setup(PASS);
    const { context, keys } = fakeContext(blockBucket('mail'));
    const signUp = await authRequestContext.run(context, () =>
      auth.handler(
        post(
          '/sign-up/email',
          { email: 'jan+x@guesshive.test', password: 'correct-horse-battery', name: 'Jan' },
          TOKEN,
        ),
      ),
    );
    const magic = await authRequestContext.run(context, () =>
      auth.handler(post('/sign-in/magic-link', { email: ' Jan@GuessHive.test' }, TOKEN)),
    );
    expect([signUp.status, magic.status]).toEqual([429, 429]);
    expect(keys()).toEqual([
      `sign-up-email:${TRACKER}`,
      mailKey(),
      `magic-link:${TRACKER}`,
      mailKey(),
    ]);
    expect(verify).toHaveBeenCalledTimes(2);
  });

  it.each<[string, unknown]>([
    ['no email', { password: 'x' }],
    ['an empty email', { email: '', password: 'x' }],
    ['a blank email', { email: '   ', password: 'x' }],
    ['a number', { email: 42, password: 'x' }],
    ['an array', { email: [EMAIL], password: 'x' }],
    ['an object', { email: { toString: EMAIL }, password: 'x' }],
    ['null', { email: null, password: 'x' }],
  ])('skips the email counter for a body with %s', async (_label, body) => {
    const { auth } = setup(PASS);
    const { context, keys } = fakeContext();
    for (const path of ['/sign-in/email', '/sign-in/magic-link']) {
      // Better Auth's own body validation refuses these after the hooks, before the database.
      const res = await authRequestContext.run(context, () =>
        auth.handler(post(path, body, TOKEN)),
      );
      expect(res.status).toBe(400);
    }
    expect(keys()).toEqual([`sign-in-email:${TRACKER}`, `magic-link:${TRACKER}`]);
  });

  it('skips the email counter on a non-JSON body', async () => {
    const { auth } = setup(PASS);
    const { context, keys } = fakeContext();
    await authRequestContext.run(context, () =>
      auth.handler(
        new Request(`${ORIGIN}/api/auth/sign-in/magic-link`, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain', Origin: ORIGIN, ...TOKEN },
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

  it('never asks Turnstile about a request blocked per client (client limits run first)', async () => {
    const { auth, verify, sendMagicLink } = setup(PASS);
    const { context, keys } = fakeContext(blockAll);
    for (const req of [
      post('/sign-up/email', { email: EMAIL, password: 'x', name: 'J' }, TOKEN),
      post('/sign-in/magic-link', { email: EMAIL }, TOKEN),
    ]) {
      const res = await authRequestContext.run(context, () => auth.handler(req));
      expect(res.status).toBe(429);
    }
    expect(verify).not.toHaveBeenCalled();
    expect(sendMagicLink).not.toHaveBeenCalled();
    expect(keys()).toEqual([`sign-up-email:${TRACKER}`, `magic-link:${TRACKER}`]);
  });

  it('lets an allowed request continue to the Turnstile check', async () => {
    const { auth, verify } = setup();
    const { context, count } = fakeContext();
    const res = await authRequestContext.run(context, () =>
      auth.handler(post('/sign-in/magic-link', { email: EMAIL }, { [TURNSTILE_HEADER]: 'tok' })),
    );
    expect(res.status).toBe(403);
    expect(await codeOf(res)).toBe('TURNSTILE_FAILED');
    expect(count).toHaveBeenCalledOnce();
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

  it('does not count the email limit outside a request context, even after Turnstile', async () => {
    const { auth, sendMagicLink } = setup(PASS);
    const { count } = fakeContext(blockAll);
    // The request passes every hook and reaches the endpoint (the database proxy then throws).
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await auth.handler(post('/sign-in/magic-link', { email: EMAIL }, TOKEN)).catch(() => undefined);
    expect(count).not.toHaveBeenCalled();
    expect(sendMagicLink).not.toHaveBeenCalled();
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
