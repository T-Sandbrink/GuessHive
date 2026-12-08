import { AsyncLocalStorage } from 'node:async_hooks';
import { createHmac } from 'node:crypto';
import type { ApiErrorCode } from '@guesshive/shared';
import type { BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** One limit: at most `limit` requests per `ttlMs` window, then blocked for `blockMs`. */
export interface AuthLimit {
  /** Counter name. Endpoints that name the same bucket share one counter. */
  bucket: string;
  limit: number;
  ttlMs: number;
  blockMs: number;
  /**
   * Email limits only: count per mailbox rather than per account address, so `a+1@x`, `a+2@x`
   * and Gmail dot variants share one counter (they all reach the same inbox).
   */
  perMailbox?: boolean;
}

/** The limits of one Better Auth endpoint: per client (IP hash) and per email address. */
export interface AuthEndpointLimits {
  /** Counted per IP hash (SessionMiddleware never sets a user on `/api/auth/*`). */
  client: AuthLimit;
  /**
   * Counted per hashed email address from the body, when the body has one, after the Turnstile
   * check (security review 2.10): a request without a valid token must not use up someone
   * else's address budget.
   */
  email?: AuthLimit;
}

/**
 * Every message to an address (magic link, password reset, confirmation) counts against one
 * shared bucket, so nobody can mail-bomb an address or burn the Resend quota by switching
 * endpoints (reviews 2.2).
 */
const MAIL_PER_ADDRESS: AuthLimit = {
  bucket: 'mail',
  limit: 5,
  ttlMs: HOUR,
  blockMs: HOUR,
  perMailbox: true,
};

/**
 * The limits per Better Auth endpoint (task 2.10). PROPOSAL, awaiting the owner (PLAN.md open
 * question "Limieten op inloggen en registreren"). Matched on Better Auth's own endpoint path,
 * after its routing, so `..`, `%2e`, other casing or a trailing slash in the request path
 * cannot dodge a counter (security review 2.1). Routes that do not exist yet (they arrive with
 * 2.2–2.5) are listed already, so they are limited the moment they are switched on.
 */
export const AUTH_RATE_LIMITS = {
  // If `emailVerification.sendOnSignIn` is ever switched on, this endpoint sends mail too: give
  // it the MAIL_PER_ADDRESS limit then.
  '/sign-in/email': {
    client: { bucket: 'sign-in-email', limit: 10, ttlMs: 15 * MINUTE, blockMs: 15 * MINUTE },
    // Against credential stuffing on one account from many IPs.
    email: { bucket: 'sign-in-account', limit: 10, ttlMs: 15 * MINUTE, blockMs: 15 * MINUTE },
  },
  '/sign-up/email': {
    client: { bucket: 'sign-up-email', limit: 5, ttlMs: HOUR, blockMs: HOUR },
    email: MAIL_PER_ADDRESS,
  },
  '/sign-in/magic-link': {
    client: { bucket: 'magic-link', limit: 5, ttlMs: 15 * MINUTE, blockMs: 15 * MINUTE },
    email: MAIL_PER_ADDRESS,
  },
  '/magic-link/verify': {
    client: { bucket: 'magic-link-verify', limit: 20, ttlMs: 15 * MINUTE, blockMs: 15 * MINUTE },
  },
  '/request-password-reset': {
    client: { bucket: 'password-reset-request', limit: 5, ttlMs: HOUR, blockMs: HOUR },
    email: MAIL_PER_ADDRESS,
  },
  '/send-verification-email': {
    client: { bucket: 'verification-email', limit: 5, ttlMs: HOUR, blockMs: HOUR },
    email: MAIL_PER_ADDRESS,
  },
  '/reset-password': {
    client: { bucket: 'reset-password', limit: 10, ttlMs: 15 * MINUTE, blockMs: 15 * MINUTE },
  },
  '/change-password': {
    client: { bucket: 'change-password', limit: 5, ttlMs: 15 * MINUTE, blockMs: 15 * MINUTE },
  },
  // A password oracle for anyone holding a session (code review 2.10); unused by the app, see
  // the open question on switching it off.
  '/verify-password': {
    client: { bucket: 'verify-password', limit: 5, ttlMs: 15 * MINUTE, blockMs: 15 * MINUTE },
  },
  '/sign-in/social': {
    client: { bucket: 'sign-in-social', limit: 20, ttlMs: 15 * MINUTE, blockMs: 15 * MINUTE },
  },
} as const satisfies Record<string, AuthEndpointLimits>;

/** The limits of a Better Auth endpoint path, or undefined when it has none of its own. */
export function authLimitsFor(path: string | undefined): AuthEndpointLimits | undefined {
  if (path === undefined || !Object.hasOwn(AUTH_RATE_LIMITS, path)) {
    return undefined;
  }
  return AUTH_RATE_LIMITS[path as keyof typeof AUTH_RATE_LIMITS];
}

/** Outcome of one counter: allowed, blocked (retry after N seconds) or storage down. */
export type AuthLimitOutcome =
  { allowed: true } | { allowed: false; retryAfterSeconds: number } | { unavailable: true };

/** Counts one hit on `key` (already namespaced by bucket) against `limit`. */
export type AuthLimitCounter = (key: string, limit: AuthLimit) => Promise<AuthLimitOutcome>;

/** What AuthController hands each Better Auth request through AsyncLocalStorage. */
export interface AuthRequestContext {
  /** `ip:<hash>` (ipTracker), never a raw IP. */
  ipTracker: string;
  /**
   * Keyed hash of a normalised email address (never stored or logged in clear); `perMailbox`
   * normalises with mailboxKey first.
   */
  hashEmail: (email: string, perMailbox: boolean) => string;
  count: AuthLimitCounter;
}

/**
 * Set by AuthController around every HTTP request it hands to Better Auth. Server-side calls
 * (`auth.api.getSession()` in SessionMiddleware) run without it and are never limited: they are
 * not client requests. A Nest endpoint that ever calls `auth.api.*` with user input (say
 * `changePassword` from a settings controller) is not covered and needs its own `@RateLimit()`.
 */
export const authRequestContext = new AsyncLocalStorage<AuthRequestContext>();

/** Emails are compared case-insensitively and without surrounding spaces, like Better Auth. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Providers that ignore dots in the local part (`j.an@gmail.com` reaches `jan@gmail.com`). */
const DOTLESS_DOMAINS = new Set(['gmail.com', 'googlemail.com']);

/**
 * The inbox an address reaches, for the per-mailbox mail limit only (security review 2.10):
 * Unicode NFKC, lower case, the `+tag` dropped, and for Gmail the dots dropped too. Never used
 * to identify an account: `a+1@x` and `a@x` can be two different accounts.
 */
export function mailboxKey(email: string): string {
  const normalized = normalizeEmail(email.normalize('NFKC'));
  const at = normalized.lastIndexOf('@');
  if (at <= 0) {
    return normalized;
  }
  let local = normalized.slice(0, at);
  let domain = normalized.slice(at + 1);
  const plus = local.indexOf('+');
  if (plus > 0) {
    local = local.slice(0, plus);
  }
  if (domain === 'googlemail.com') {
    domain = 'gmail.com';
  }
  if (DOTLESS_DOMAINS.has(domain)) {
    local = local.replaceAll('.', '');
  }
  return `${local}@${domain}`;
}

/** Keyed hash of an email address for a rate-limit key (HMAC-SHA256, hex). */
export function hashEmail(secret: string, email: string, perMailbox = false): string {
  const key = perMailbox ? `mailbox:${mailboxKey(email)}` : `email:${normalizeEmail(email)}`;
  return createHmac('sha256', secret).update(key).digest('hex');
}

function rateLimited(retryAfterSeconds: number): APIError {
  return new APIError(
    'TOO_MANY_REQUESTS',
    { code: 'RATE_LIMITED' satisfies ApiErrorCode, message: 'Too many requests' },
    { 'Retry-After': String(Math.max(retryAfterSeconds, 1)) },
  );
}

function unavailable(): APIError {
  return new APIError('SERVICE_UNAVAILABLE', {
    code: 'SERVICE_UNAVAILABLE' satisfies ApiErrorCode,
    message: 'Service unavailable',
  });
}

async function enforce(context: AuthRequestContext, key: string, limit: AuthLimit): Promise<void> {
  const outcome = await context.count(`${limit.bucket}:${key}`, limit);
  if ('unavailable' in outcome) {
    // Fail closed on every auth endpoint (owner decision 2026-11-24 for sign-in, sign-up and
    // magic link; the mail-sending endpoints follow, see the open question).
    throw unavailable();
  }
  if (!outcome.allowed) {
    throw rateLimited(outcome.retryAfterSeconds);
  }
}

function emailOf(body: unknown): string | undefined {
  const email =
    typeof body === 'object' && body !== null && 'email' in body ? body.email : undefined;
  return typeof email === 'string' && email.trim() !== '' ? email : undefined;
}

/**
 * Better Auth plugin (task 2.10): stricter per-client limits on the sign-in, sign-up,
 * magic-link and password endpoints, on top of the global 120 a minute. Always the first
 * plugin, so a limited request never costs a Turnstile call to Cloudflare (task 2.9) or a
 * database query. Over the limit: 429 `RATE_LIMITED` with `Retry-After`. Redis down: 503
 * `SERVICE_UNAVAILABLE`.
 */
export function authRateLimitPlugin() {
  return {
    id: 'guesshive-auth-rate-limit',
    hooks: {
      before: [
        {
          matcher: (ctx: { path?: string }) => authLimitsFor(ctx.path) !== undefined,
          handler: createAuthMiddleware(async (ctx) => {
            const limits = authLimitsFor(ctx.path);
            const context = authRequestContext.getStore();
            if (limits === undefined || context === undefined) {
              return;
            }
            await enforce(context, context.ipTracker, limits.client);
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}

/**
 * Better Auth plugin (task 2.10): the per-address limits (credential stuffing on one account,
 * mail bombing one inbox). Placed after the Turnstile plugin, so only a request that passed
 * the bot check counts against an address: otherwise anyone could use up a victim's budget
 * without a token and lock them out (security review 2.10).
 */
export function authEmailRateLimitPlugin() {
  return {
    id: 'guesshive-auth-email-rate-limit',
    hooks: {
      before: [
        {
          matcher: (ctx: { path?: string }) => authLimitsFor(ctx.path)?.email !== undefined,
          handler: createAuthMiddleware(async (ctx) => {
            const limit = authLimitsFor(ctx.path)?.email;
            const context = authRequestContext.getStore();
            const email = emailOf(ctx.body);
            if (limit === undefined || context === undefined || email === undefined) {
              return;
            }
            const hash = context.hashEmail(email, limit.perMailbox === true);
            await enforce(context, `email:${hash}`, limit);
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
