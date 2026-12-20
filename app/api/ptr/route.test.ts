import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, OPTIONS } from './route';
import { resetRateLimiter } from '@/lib/ratelimit';

const { resolvePtr, recordActivityEvent } = vi.hoisted(() => ({
  resolvePtr: vi.fn(),
  recordActivityEvent: vi.fn(),
}));

vi.mock('@/lib/dns', () => ({ resolvePtr }));

vi.mock('@/lib/activity', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/activity')>()),
  recordActivityEvent,
}));

beforeEach(() => {
  resolvePtr.mockReset();
  resolvePtr.mockResolvedValue({
    hostnames: ['dns.google'],
    cache: 'miss',
    resolvedAt: '2026-12-20T10:00:00.000Z',
    durationMs: 12,
  });
  recordActivityEvent.mockClear();
  resetRateLimiter();
});

afterEach(() => {
  delete process.env.RATE_LIMIT_PTR_MAX;
  resetRateLimiter();
});

describe('GET /api/ptr', () => {
  it('returns PTR hostnames for a public IP', async () => {
    const res = await GET(new Request('http://localhost/api/ptr?ip=8.8.8.8', {
      headers: { 'x-real-ip': '8.8.8.8', 'user-agent': 'Googlebot/2.1' },
    }));

    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(res.headers.get('x-ratelimit-limit')).toMatch(/^\d+$/);
    expect(await res.json()).toEqual({
      ip: '8.8.8.8',
      hostnames: ['dns.google'],
      cache: 'miss',
      resolvedAt: '2026-12-20T10:00:00.000Z',
      durationMs: 12,
    });
    expect(resolvePtr).toHaveBeenCalledWith('8.8.8.8');
    expect(recordActivityEvent).toHaveBeenCalledWith(expect.objectContaining({
      ip: '8.8.8.8',
      lookupType: 'ptr',
      channel: 'api',
      actor: 'bot',
      target: '8.8.8.8',
      outcome: 'success',
      partial: false,
    }));
  });

  it('rejects missing, invalid, private, and repeated IPs with 400', async () => {
    for (const url of [
      'http://localhost/api/ptr',
      'http://localhost/api/ptr?ip=not-an-ip',
      'http://localhost/api/ptr?ip=192.168.1.1',
      'http://localhost/api/ptr?ip=8.8.8.8&ip=1.1.1.1',
    ]) {
      const res = await GET(new Request(url));
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid ip address', code: 'invalid_input' });
    }
    expect(resolvePtr).not.toHaveBeenCalled();
    expect(recordActivityEvent).not.toHaveBeenCalled();
  });

  it('rate limits requests', async () => {
    process.env.RATE_LIMIT_PTR_MAX = '1';
    resetRateLimiter();
    const request = () => new Request('http://localhost/api/ptr?ip=8.8.8.8', {
      headers: { 'x-real-ip': '203.0.113.7' },
    });

    expect((await GET(request())).status).toBe(200);
    const limited = await GET(request());
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toMatch(/^\d+$/);
    expect(await limited.json()).toEqual({ error: 'rate limit exceeded', code: 'rate_limited' });
  });

  it('maps timeout and resolver failures to 504 and 502', async () => {
    resolvePtr.mockRejectedValueOnce(Object.assign(new Error('timeout'), { code: 'upstream_timeout' }));
    const timeout = await GET(new Request('http://localhost/api/ptr?ip=8.8.8.8', {
      headers: { 'x-real-ip': '203.0.113.8' },
    }));
    expect(timeout.status).toBe(504);
    expect(await timeout.json()).toEqual({ error: 'ptr lookup timed out', code: 'upstream_timeout' });

    resolvePtr.mockRejectedValueOnce(Object.assign(new Error('unavailable'), { code: 'upstream_unavailable' }));
    const unavailable = await GET(new Request('http://localhost/api/ptr?ip=8.8.8.8', {
      headers: { 'x-real-ip': '203.0.113.9' },
    }));
    expect(unavailable.status).toBe(502);
    expect(await unavailable.json()).toEqual({ error: 'dns resolver unavailable', code: 'upstream_unavailable' });
  });

  it('supports CORS preflight', async () => {
    const res = await OPTIONS();
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
  });
});
