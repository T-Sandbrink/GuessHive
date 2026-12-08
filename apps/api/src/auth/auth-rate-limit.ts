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
}

/** The limits of one Better Auth endpoint: per client (IP hash or user) and per email address. */
export interface AuthEndpointLimits {
  client: AuthLimit;
  /** Counted per hashed email address from the body, when the body has one. */
  email?: AuthLimit;
}

/**
 * Every message to an address (magic link, password reset, confirmation) counts against one
 * shared bucket, so nobody can mail-bomb an address or burn the Resend quota by switching
 * endpoints (reviews 2.2).
 */
const MAIL_PER_ADDRESS: AuthLimit = { bucket: 'mail', limit: 5, ttlMs: HOUR, blockMs: HOUR };

/**
 * The limits per Better Auth endpoint (task 2.10). PROPOSAL, awaiting the owner (PLAN.md open
 * question "Limieten op inloggen en registreren"). Matched on Better Auth's own endpoint path,
 * after its routing, so `..`, `%2e`, other casing or a trailing slash in the request path
 * cannot dodge a counter (security review 2.1). Routes that do not exist yet (they arrive with
 * 2.2–2.5) are listed already, so they are limited the moment they are switched on.
 */
export const AUTH_RATE_LIMITS = {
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
  /** `user:<id>` or `ip:<hash>` (clientTracker), never a raw IP. */
  tracker: string;
  /** Keyed hash of a normalised email address (never stored or logged in clear). */
  hashEmail: (email: string) => string;
  count: AuthLimitCounter;
}

/**
 * Set by AuthController around every HTTP request it hands to Better Auth. Server-side calls
 * (`auth.api.getSession()` in SessionMiddleware) run without it and are never limited: they are
 * not client requests.
 */
export const authRequestContext = new AsyncLocalStorage<AuthRequestContext>();

/** Emails are compared case-insensitively and without surrounding spaces, like Better Auth. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Keyed hash of an email address for a rate-limit key (HMAC-SHA256, hex). */
export function hashEmail(secret: string, email: string): string {
  return createHmac('sha256', secret)
    .update(`email:${normalizeEmail(email)}`)
    .digest('hex');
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

/**
 * Better Auth plugin (task 2.10): stricter limits on the sign-in, sign-up, magic-link and
 * password endpoints, per client and per email address, on top of the global 120 a minute.
 * Always the first plugin, so a limited request never costs a Turnstile call to Cloudflare
 * (task 2.9) or a database query. Over the limit: 429 `RATE_LIMITED` with `Retry-After`.
 * Redis down: 503 `SERVICE_UNAVAILABLE`.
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
            await enforce(context, context.tracker, limits.client);
            const body: unknown = ctx.body;
            const email =
              typeof body === 'object' && body !== null && 'email' in body ? body.email : undefined;
            if (limits.email !== undefined && typeof email === 'string' && email.trim() !== '') {
              await enforce(context, `email:${context.hashEmail(email)}`, limits.email);
            }
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
