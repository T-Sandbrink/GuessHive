import { hashIp } from './ip-hash.js';

/** The signed-in user's id, once SessionMiddleware has put a user on the request. */
function userIdOf(req: Record<string, unknown>): string | undefined {
  const user = req['user'];
  if (typeof user === 'object' && user !== null && 'id' in user && typeof user.id === 'string') {
    return user.id;
  }
  return undefined;
}

/**
 * Who a rate limit counts (task 1.9): signed-in users by user id, guests by a keyed hash of
 * their IP (never the raw IP, AGENTS.md §9). Shared by RateLimitGuard and the auth limits
 * (task 2.10), so both count the same client the same way.
 */
export function clientTracker(req: Record<string, unknown>, ipHashSecret: string): string {
  const userId = userIdOf(req);
  if (userId !== undefined) {
    return `user:${userId}`;
  }
  return ipTracker(req, ipHashSecret);
}

/**
 * The guest form of clientTracker: always the keyed IP hash. The auth limits (task 2.10) use
 * it: SessionMiddleware never puts a user on `/api/auth/*` requests.
 */
export function ipTracker(req: { ip?: unknown }, ipHashSecret: string): string {
  // Express sets `req.ip` to the socket address (no `trust proxy` yet; see PLAN.md 3.4).
  const ip = typeof req.ip === 'string' && req.ip !== '' ? req.ip : 'unknown';
  return `ip:${hashIp(ipHashSecret, ip)}`;
}
