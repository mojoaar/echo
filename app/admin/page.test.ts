import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import type { ReactNode } from 'react';

const { cookies, noStore, notFound, queryActivity, verifyAdminSession } = vi.hoisted(() => ({
  cookies: vi.fn(),
  noStore: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_HTTP_ERROR_FALLBACK;404');
  }),
  queryActivity: vi.fn(),
  verifyAdminSession: vi.fn(() => ({ valid: false, expiresAt: 0 })),
}));

vi.mock('next/headers', () => ({ cookies }));
vi.mock('next/cache', () => ({ unstable_noStore: noStore }));
vi.mock('next/navigation', () => ({ notFound }));
vi.mock('@/lib/activity', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/activity')>()),
  queryActivity,
}));
vi.mock('@/lib/admin-auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin-auth')>()),
  verifyAdminSession,
}));

import Page, { metadata } from '@/app/admin/page';
import AdminControls, { dateRangeForPreset, sameOriginAdminPath } from '@/components/admin/AdminControls';
import ActivityTable from '@/components/admin/ActivityTable';
import ResourceCards from '@/components/admin/ResourceCards';
import ResourceCharts from '@/components/admin/ResourceCharts';
import AdminLogin from '@/components/admin/AdminLogin';

const emptyActivity = {
  totalSuccessfulEvents: 0,
  uniqueIps: 0,
  countries: [],
  types: [],
  outcomes: [],
  channels: [],
  actors: [],
  partials: [],
  events: [],
  trend: [],
};

const emptyResources = {
  current: null,
  sampler: { enabled: false, running: false, lastSuccessTs: null, lastError: null },
  history: [],
  storage: null,
  volumeFreeBytes: null,
};

afterEach(() => {
  delete process.env.ADMIN_TOKEN;
  cookies.mockReset();
  noStore.mockReset();
  notFound.mockClear();
  verifyAdminSession.mockReset();
  verifyAdminSession.mockReturnValue({ valid: false, expiresAt: 0 });
  queryActivity.mockReset();
  queryActivity.mockReturnValue(emptyActivity);
});

function pageCookies(value?: string) {
  cookies.mockResolvedValue({ get: () => (value ? { value } : undefined) });
}

function hasText(node: ReactNode, text: string): boolean {
  if (typeof node === 'string') return node.includes(text);
  if (!node || typeof node !== 'object') return false;
  if (Array.isArray(node)) return node.some((child) => hasText(child, text));
  const element = node as { props?: { children?: ReactNode } };
  return hasText(element.props?.children, text);
}

describe('admin page', () => {
  it('returns a not-found response when admin is disabled', async () => {
    pageCookies();

    await expect(Page()).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
    expect(notFound).toHaveBeenCalledOnce();
  });

  it('renders the compact login state without exposing the configured token', async () => {
    process.env.ADMIN_TOKEN = 'do-not-render-this';
    pageCookies();

    const page = await Page();
    const html = renderToStaticMarkup(page);

    expect(html).toContain('Admin access');
    expect(html).toContain('name="token"');
    expect(html).not.toContain('do-not-render-this');
    expect(noStore).toHaveBeenCalledOnce();
  });

  it('renders the authenticated dashboard shell without token data', async () => {
    process.env.ADMIN_TOKEN = 'do-not-render-this';
    pageCookies('valid-session');
    verifyAdminSession.mockReturnValue({ valid: true, expiresAt: Date.now() + 1_000 });

    const page = await Page();
    const html = renderToStaticMarkup(page);

    expect(html).toContain('Admin dashboard');
    expect(html).toContain('unique IPs');
    expect(html).toContain('Daily / 24h');
    expect(html).not.toContain('do-not-render-this');
  });

  it('falls back to UTC for an invalid configured timezone', async () => {
    process.env.ADMIN_TOKEN = 'do-not-render-this';
    process.env.TZ = 'Invalid/Timezone';
    pageCookies('valid-session');
    verifyAdminSession.mockReturnValue({ valid: true, expiresAt: Date.now() + 1_000 });
    queryActivity.mockReturnValue({
      ...emptyActivity,
      events: [{ id: 1, source: 'activity', ip: '203.0.113.10', iso: 'US', ts: Date.parse('2026-08-20T10:00:00Z'), lookupType: 'ip', channel: 'api', actor: 'browser', target: null, outcome: 'success', partial: false }],
    });

    const page = await Page();
    const html = renderToStaticMarkup(page);

    expect(html).toContain('Container timezone: UTC');
    expect(html).toContain('2026-08-20 10:00:00');
  });

  it('renders an admin error state when initial activity loading fails', async () => {
    process.env.ADMIN_TOKEN = 'do-not-render-this';
    pageCookies('valid-session');
    verifyAdminSession.mockReturnValue({ valid: true, expiresAt: Date.now() + 1_000 });
    queryActivity.mockImplementation(() => {
      throw new Error('database unavailable');
    });

    const page = await Page();
    const html = renderToStaticMarkup(page);

    expect(html).toContain('Unable to load admin activity.');
    expect(html).toContain('role="alert"');
  });

  it('marks the page as non-indexable', () => {
    expect(metadata).toMatchObject({ robots: { index: false, follow: false } });
  });
});

describe('admin controls and data states', () => {
  it('builds container-date ranges for daily, weekly, and monthly presets', () => {
    expect(dateRangeForPreset('daily', '2026-08-20')).toEqual({ from: '2026-08-20', to: '2026-08-20' });
    expect(dateRangeForPreset('weekly', '2026-08-20')).toEqual({ from: '2026-08-14', to: '2026-08-20' });
    expect(dateRangeForPreset('monthly', '2026-08-20')).toEqual({ from: '2026-07-22', to: '2026-08-20' });
  });

  it('keeps custom ranges and API paths same-origin', () => {
    expect(dateRangeForPreset('custom', '2026-08-20', '2026-08-01', '2026-08-03')).toEqual({
      from: '2026-08-01',
      to: '2026-08-03',
    });
    expect(sameOriginAdminPath('/api/admin/activity?from=2026-08-20')).toBe('/api/admin/activity?from=2026-08-20');
    expect(sameOriginAdminPath('https://example.test/api/admin/activity')).toBeNull();
  });

  it('renders empty activity and unavailable resource states', () => {
    const activityHtml = renderToStaticMarkup(
      createElement(ActivityTable, { result: emptyActivity }),
    );
    const resourceHtml = renderToStaticMarkup(
      createElement(ResourceCards, { resources: emptyResources, timezone: 'Europe/Copenhagen' }),
    );

    expect(activityHtml).toContain('No activity for this range.');
    expect(activityHtml).toContain('unique IPs');
    expect(resourceHtml).toContain('Resource data unavailable');
    expect(resourceHtml).toContain('CPU unavailable until the second sample');
    expect(resourceHtml).toContain('Europe/Copenhagen');
  });

  it('labels activity rows and heuristic bot classification clearly', () => {
    const html = renderToStaticMarkup(
      createElement(ActivityTable, {
        result: {
          ...emptyActivity,
          events: [{
            id: 1,
            source: 'activity',
            ip: '203.0.113.10',
            iso: 'US',
            ts: Date.parse('2026-08-20T10:00:00Z'),
            lookupType: 'dns',
            channel: 'api',
            actor: 'bot',
            target: 'example.com',
            outcome: 'success',
            partial: false,
          }],
        },
      }),
    );

    expect(html).toContain('203.0.113.10');
    expect(html).not.toContain('legacy/unclassified');
    expect(html).toContain('Bot labels are heuristic');
  });

  it('renders a visible trend point when the range has a single day of activity', () => {
    const html = renderToStaticMarkup(
      createElement(ActivityTable, {
        result: {
          ...emptyActivity,
          trend: [{ value: '2026-08-20', count: 36 }],
        },
      }),
    );

    expect(html).toContain('aria-label="Activity trend"');
    expect(html).toContain('admin-trend-dot');
    expect(html).toContain('<polyline');
    expect(html).not.toContain('No activity trend for this range.');
  });

  it('renders the trend line with points across multiple days', () => {
    const html = renderToStaticMarkup(
      createElement(ActivityTable, {
        result: {
          ...emptyActivity,
          trend: [
            { value: '2026-08-18', count: 1 },
            { value: '2026-08-19', count: 3 },
            { value: '2026-08-20', count: 2 },
          ],
        },
      }),
    );

    expect(html).toContain('<polyline');
    expect(html).toContain('admin-trend-dot');
  });

  it('shows the empty message when the range has no activity trend', () => {
    const html = renderToStaticMarkup(
      createElement(ActivityTable, {
        result: emptyActivity,
      }),
    );

    expect(html).toContain('No activity trend for this range.');
    expect(html).not.toContain('admin-trend-dot');
  });

  it('sorts activity rows chronologically within the events source', () => {
    const html = renderToStaticMarkup(
      createElement(ActivityTable, {
        result: {
          ...emptyActivity,
          events: [{
            id: 1,
            source: 'activity',
            ip: '203.0.113.10',
            iso: 'US',
            ts: Date.parse('2026-08-20T09:00:00Z'),
            lookupType: 'dns',
            channel: 'api',
            actor: 'browser',
            target: 'new.example.com',
            outcome: 'success',
            partial: false,
          }, {
            id: 2,
            source: 'activity',
            ip: '203.0.113.11',
            iso: null,
            ts: Date.parse('2026-08-20T10:00:00Z'),
            lookupType: 'ip',
            channel: 'api',
            actor: 'bot',
            target: null,
            outcome: 'success',
            partial: false,
          }],
        },
      }),
    );

    expect(html.indexOf('203.0.113.11')).toBeLessThan(html.indexOf('203.0.113.10'));
  });

  it('includes controls required for date, filters, refresh, theme, pagination, and logout', () => {
    const html = renderToStaticMarkup(
      createElement(AdminControls, {
        today: '2026-08-20',
        initialActivity: emptyActivity,
        initialResources: emptyResources,
        timezone: 'UTC',
      }),
    );

    expect(html).toContain('Daily / 24h');
    expect(html).toContain('Weekly / 7d');
    expect(html).toContain('Monthly / 30d');
    expect(html).toContain('Custom range');
    expect(html).toContain('Lookup type');
    expect(html).toContain('Previous page');
    expect(html).toContain('Refresh');
    expect(html).toContain('Toggle light and dark mode');
    expect(html).toContain('Log out');
    expect(html).not.toContain('legacy');
  });

  it('shows sampler status and the last sampler error', () => {
    const html = renderToStaticMarkup(
      createElement(ResourceCards, {
        resources: { ...emptyResources, sampler: { ...emptyResources.sampler, enabled: true, lastError: 'sample_failed' } },
        timezone: 'UTC',
      }),
    );

    expect(html).toContain('Sampler status: stopped');
    expect(html).toContain('Last sampler error: sample_failed');
  });

  it('formats private timestamps in the configured timezone and shows other data storage', () => {
    const activityHtml = renderToStaticMarkup(createElement(ActivityTable, {
      result: {
        ...emptyActivity,
        events: [{ id: 1, source: 'activity', ip: '203.0.113.10', iso: 'US', ts: Date.parse('2026-08-20T10:00:00Z'), lookupType: 'ip', channel: 'api', actor: 'browser', target: null, outcome: 'success', partial: false }],
      },
      timezone: 'Europe/Copenhagen',
    }));
    const resourceHtml = renderToStaticMarkup(createElement(ResourceCards, {
      resources: { ...emptyResources, current: { ts: 1, cpuPercent: null, memoryUsedBytes: null, memoryLimitBytes: null, dataUsedBytes: null, databaseBytes: null, walBytes: null, shmBytes: null, otherDataBytes: 2048, lookupRows: null, activityRows: null, uptimeSeconds: null, localTs: null, imageSizeBytes: null, networkIngressBps: null, networkEgressBps: null }, sampler: { ...emptyResources.sampler, lastSuccessTs: Date.parse('2026-08-20T10:00:00Z') } },
      timezone: 'Europe/Copenhagen',
    }));

    expect(activityHtml).toContain('2026-08-20 12:00:00');
    expect(resourceHtml).toContain('other /data 2.0 KB');
    expect(resourceHtml).toContain('2026-08-20 12:00:00');
  });

  it('renders resource API errors without hiding the error detail', () => {
    const html = renderToStaticMarkup(
      createElement(ResourceCards, {
        resources: { ...emptyResources, current: { ts: 1, cpuPercent: null, memoryUsedBytes: null, memoryLimitBytes: null, dataUsedBytes: null, databaseBytes: null, walBytes: null, shmBytes: null, otherDataBytes: null, lookupRows: null, activityRows: null, uptimeSeconds: null, localTs: 'stale resource', imageSizeBytes: null, networkIngressBps: null, networkEgressBps: null } },
        timezone: 'UTC',
        error: 'resource sampler unavailable',
      }),
    );

    expect(html).toContain('Resource data unavailable: resource sampler unavailable');
  });

  it('renders CPU, memory and data trend charts with axis value labels', () => {
    const history = [
      { ts: 1_700_000_000_000, cpuPercent: 1, memoryUsedBytes: 2048, memoryLimitBytes: null, dataUsedBytes: 4096, databaseBytes: null, walBytes: null, shmBytes: null, otherDataBytes: null, lookupRows: null, activityRows: null, uptimeSeconds: null, localTs: null, imageSizeBytes: null, networkIngressBps: 1024, networkEgressBps: 2048 },
      { ts: 1_700_000_300_000, cpuPercent: 5, memoryUsedBytes: 4096, memoryLimitBytes: null, dataUsedBytes: 8192, databaseBytes: null, walBytes: null, shmBytes: null, otherDataBytes: null, lookupRows: null, activityRows: null, uptimeSeconds: null, localTs: null, imageSizeBytes: null, networkIngressBps: 2048, networkEgressBps: 4096 },
    ];
    const html = renderToStaticMarkup(
      createElement(ResourceCharts, { history, timezone: 'UTC' }),
    );

    expect(html).toContain('aria-label="Memory history"');
    expect(html).toContain('aria-label="/data history"');
    expect(html).toContain('aria-label="CPU history"');
    expect(html).toContain('aria-label="Network ingress history"');
    expect(html).toContain('aria-label="Network egress history"');
    expect(html).toContain('now 4.0 KB · peak 4.0 KB · min 2.0 KB');
    expect(html).toContain('now 8.0 KB · peak 8.0 KB · min 4.0 KB');
    expect(html).toContain('now 5% · peak 5% · min 1%');
    expect(html).toContain('now 2.0 KB/s · peak 2.0 KB/s · min 1.0 KB/s');
    expect(html).toContain('now 4.0 KB/s · peak 4.0 KB/s · min 2.0 KB/s');
    expect(html).toContain('5%');
    expect(html).toContain('4.0 KB');
  });

  it('sorts descending history chronologically before charting', () => {
    const history = [
      { ts: 1_700_000_300_000, cpuPercent: 5, memoryUsedBytes: 4096, memoryLimitBytes: null, dataUsedBytes: 8192, databaseBytes: null, walBytes: null, shmBytes: null, otherDataBytes: null, lookupRows: null, activityRows: null, uptimeSeconds: null, localTs: null, imageSizeBytes: null, networkIngressBps: 2048, networkEgressBps: 4096 },
      { ts: 1_700_000_000_000, cpuPercent: 1, memoryUsedBytes: 2048, memoryLimitBytes: null, dataUsedBytes: 4096, databaseBytes: null, walBytes: null, shmBytes: null, otherDataBytes: null, lookupRows: null, activityRows: null, uptimeSeconds: null, localTs: null, imageSizeBytes: null, networkIngressBps: 1024, networkEgressBps: 2048 },
    ];
    const html = renderToStaticMarkup(
      createElement(ResourceCharts, { history, timezone: 'UTC' }),
    );

    expect(html).toContain('now 4.0 KB · peak 4.0 KB · min 2.0 KB');
    expect(html).toContain('now 5% · peak 5% · min 1%');
  });

  it('shows the empty sample message on trend charts without history', () => {
    const html = renderToStaticMarkup(
      createElement(ResourceCharts, { history: [], timezone: 'UTC' }),
    );

    expect(html).toContain('No samples available.');
  });

  it('renders a login form without pre-populating token errors', () => {
    const html = renderToStaticMarkup(createElement(AdminLogin));

    expect(html).toContain('name="token"');
    expect(html).not.toContain('Invalid admin token.');
    expect(html).not.toContain('Unable to sign in right now.');
  });
});
