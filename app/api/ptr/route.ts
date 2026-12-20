import { extractVisitorIp, isPublicIp, normalizeIp } from '@/lib/ip';
import { resolvePtr } from '@/lib/dns';
import { getRateLimiter } from '@/lib/ratelimit';
import { apiError, withRateHeaders } from '@/lib/api';
import { classifyActivityActor, isActivityPathExcluded, recordActivityEvent, resolveActivityChannel } from '@/lib/activity';

export const dynamic = 'force-dynamic';

const corsHeaders: Record<string, string> = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, OPTIONS',
  'access-control-allow-headers': 'content-type',
  'cache-control': 'no-store',
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const key = extractVisitorIp(request.headers) ?? 'anonymous';
  const rate = getRateLimiter('ptr').allow(key);
  if (!rate.allowed) {
    return apiError(
      429,
      'rate limit exceeded',
      'rate_limited',
      withRateHeaders(corsHeaders, rate),
    );
  }
  if (url.searchParams.getAll('ip').length > 1) {
    return apiError(400, 'invalid ip address', 'invalid_input', corsHeaders);
  }
  const raw = url.searchParams.get('ip')?.trim() ?? null;
  if (!raw) {
    return apiError(400, 'invalid ip address', 'invalid_input', corsHeaders);
  }
  const ip = normalizeIp(raw);
  if (!isPublicIp(ip)) {
    return apiError(400, 'invalid ip address', 'invalid_input', corsHeaders);
  }
  try {
    const result = await resolvePtr(ip);
    if (!isActivityPathExcluded(request)) try {
      recordActivityEvent({
        ip: extractVisitorIp(request.headers) ?? 'unknown',
        iso: null,
        ts: Date.now(),
        lookupType: 'ptr',
        channel: resolveActivityChannel(request),
        actor: classifyActivityActor(request.headers.get('user-agent')),
        target: ip,
        outcome: 'success',
        partial: false,
      });
    } catch {}
    return Response.json({ ip, ...result }, {
      headers: withRateHeaders(corsHeaders, rate),
    });
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
    if (code === 'invalid_input') {
      return apiError(400, 'invalid ip address', 'invalid_input', corsHeaders);
    }
    if (code === 'upstream_timeout') {
      return apiError(504, 'ptr lookup timed out', 'upstream_timeout', withRateHeaders(corsHeaders, rate));
    }
    if (code === 'upstream_unavailable') {
      return apiError(502, 'dns resolver unavailable', 'upstream_unavailable', withRateHeaders(corsHeaders, rate));
    }
    return apiError(500, 'ptr lookup failed', 'internal_error', withRateHeaders(corsHeaders, rate));
  }
}
