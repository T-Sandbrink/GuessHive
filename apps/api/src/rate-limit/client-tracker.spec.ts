import { describe, expect, it } from 'vitest';
import { clientTracker, ipTracker } from './client-tracker.js';
import { hashIp } from './ip-hash.js';

const SECRET = 'test-only-ip-hash-secret-0123456789abcdef';

describe('clientTracker (tasks 1.9, 2.10)', () => {
  it('uses the user id when a user is on the request, whatever the IP', () => {
    expect(clientTracker({ user: { id: 'u-1' }, ip: '203.0.113.7' }, SECRET)).toBe('user:u-1');
  });

  it('hashes the IP of a guest and never returns it raw', () => {
    const tracker = clientTracker({ ip: '203.0.113.7' }, SECRET);
    expect(tracker).toBe(`ip:${hashIp(SECRET, '203.0.113.7')}`);
    expect(tracker).toMatch(/^ip:[0-9a-f]{64}$/);
    expect(tracker).not.toContain('203.0.113.7');
  });

  it('hashes IPv6 and IPv4-mapped addresses without exposing them', () => {
    for (const ip of ['2001:db8:1:2::1', '::ffff:127.0.0.1', '::1']) {
      const tracker = clientTracker({ ip }, SECRET);
      expect(tracker).toMatch(/^ip:[0-9a-f]{64}$/);
      expect(tracker).not.toContain(ip);
    }
  });

  it('depends on the secret', () => {
    expect(clientTracker({ ip: '203.0.113.7' }, SECRET)).not.toBe(
      clientTracker({ ip: '203.0.113.7' }, `${SECRET}x`),
    );
  });

  it.each<[string, Record<string, unknown>]>([
    ['no ip', {}],
    ['an empty ip', { ip: '' }],
    ['a non-string ip', { ip: 42 }],
  ])('hashes "unknown" for a request with %s', (_label, req) => {
    expect(clientTracker(req, SECRET)).toBe(`ip:${hashIp(SECRET, 'unknown')}`);
  });

  it.each<[string, unknown]>([
    ['null', null],
    ['a string', 'u-1'],
    ['an object without id', {}],
    ['a numeric id', { id: 1 }],
  ])('falls back to the IP hash when user is %s', (_label, user) => {
    expect(clientTracker({ user, ip: '203.0.113.7' }, SECRET)).toBe(
      `ip:${hashIp(SECRET, '203.0.113.7')}`,
    );
  });
});

describe('ipTracker (task 2.10)', () => {
  it('always hashes the IP, ignoring any user on the request', () => {
    const req = { ip: '203.0.113.7', user: { id: 'u-1' } };
    expect(ipTracker(req, SECRET)).toBe(`ip:${hashIp(SECRET, '203.0.113.7')}`);
    expect(ipTracker(req, SECRET)).not.toContain('203.0.113.7');
  });

  it('matches clientTracker for guests', () => {
    for (const req of [{ ip: '203.0.113.7' }, { ip: '2001:db8:1:2::1' }, {}]) {
      expect(ipTracker(req, SECRET)).toBe(clientTracker(req, SECRET));
    }
  });

  it.each<[string, { ip?: unknown }]>([
    ['no ip', {}],
    ['an empty ip', { ip: '' }],
    ['a non-string ip', { ip: ['203.0.113.7'] }],
  ])('hashes "unknown" for a request with %s', (_label, req) => {
    expect(ipTracker(req, SECRET)).toBe(`ip:${hashIp(SECRET, 'unknown')}`);
  });
});
