import { expect, test, type Page } from '@playwright/test';

async function stubWhoisByIp(page: Page) {
  await page.route('**/api/whois**', async (route) => {
    const ip = new URL(route.request().url()).searchParams.get('ip');
    const organization = ip === '1.1.1.1' ? 'Cloudflare, Inc.' : 'Google LLC';
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        ip: {
          handle: ip === '1.1.1.1' ? 'NET-1-1-1-0-1' : 'NET-8-8-8-0-1',
          name: null,
          startAddress: null,
          endAddress: null,
          country: 'US',
          cidr: null,
          organization,
          registrant: organization,
          abuse: null,
        },
        asn: null,
      }),
    });
  });
}

test('shows an explicit private lookup with its IP and copy actions', async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-real-ip': '192.168.1.10' });
  await page.goto('/?ip=10.0.0.1');

  await expect(page.getByRole('heading', { name: '10.0.0.1' })).toBeVisible();
  await expect(page.getByText('Private address — not publicly routable.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'You are on a private network' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Copy', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy as JSON', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy link', exact: true })).toBeVisible();
});

test('keeps the own-IP label for an invalid lookup', async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-real-ip': '192.168.1.10' });
  await page.goto('/?ip=not-an-ip');

  await expect(page.getByText('Your IP address')).toBeVisible();
  await expect(page.getByText('Lookup result')).toHaveCount(0);
});

test('prefills the lookup form and offers a way back to the visitor IP', async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-real-ip': '192.168.1.10' });
  await page.goto('/?ip=8.8.8.8');

  await expect(page.getByRole('textbox', { name: 'IP address to look up' })).toHaveValue('8.8.8.8');
  await page.getByRole('link', { name: 'Use my IP' }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe('/');
  await expect.poll(() => new URL(page.url()).search).toBe('');
});

test('resets WHOIS data when navigating to another IP', async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-real-ip': '192.168.1.10' });
  await stubWhoisByIp(page);
  await page.goto('/?ip=8.8.8.8');

  await page.getByRole('button', { name: 'Load WHOIS data' }).click();
  await expect(page.getByText('Google LLC').first()).toBeVisible();

  const input = page.getByRole('textbox', { name: 'IP address to look up' });
  await input.fill('1.1.1.1');
  await page.getByRole('button', { name: 'Lookup' }).click();
  await expect(page).toHaveURL(/\?ip=1\.1\.1\.1$/);
  await expect(page.getByText('Google LLC')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Load WHOIS data' })).toBeVisible();

  await page.getByRole('button', { name: 'Load WHOIS data' }).click();
  await expect(page.getByText('Cloudflare, Inc.').first()).toBeVisible();
});

test('renders DNSSEC details and clears stale DNS results on input change', async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-real-ip': '192.168.1.10' });
  await page.route('**/api/dns**', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        name: 'example.com',
        records: { a: ['93.184.216.34'], aaaa: [], cname: [], mx: [], ns: [], soa: [], srv: [], txt: [], caa: [] },
        cache: 'miss',
        resolvedAt: '2026-08-19T20:15:03.000Z',
        durationMs: 12,
        partial: false,
        dnssec: { status: 'secure', validated: true, ds: ['20326 8 2 abc'], dnskey: ['257 3 8 def'] },
      }),
    });
  });
  await page.goto('/?ip=8.8.8.8');

  const input = page.getByRole('textbox', { name: 'Hostname to resolve' });
  await input.fill('example.com');
  await page.getByRole('button', { name: 'Resolve' }).click();

  const dnssec = page.getByRole('region', { name: 'DNSSEC' });
  await expect(dnssec).toContainText('Secure');
  await expect(dnssec).toContainText('Validated');
  await dnssec.getByText('DS records').click();
  await expect(dnssec).toContainText('20326 8 2 abc');
  await dnssec.getByText('DNSKEY records').click();
  await expect(dnssec).toContainText('257 3 8 def');

  await input.fill('other.example.com');
  await expect(dnssec).toHaveCount(0);
});

test('loads PTR hostnames and shows the empty state', async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-real-ip': '192.168.1.10' });
  await page.route('**/api/ptr**', async (route) => {
    const ip = new URL(route.request().url()).searchParams.get('ip');
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        ip,
        hostnames: ip === '1.1.1.1' ? [] : ['dns.google'],
        cache: 'miss',
        resolvedAt: '2026-08-19T20:15:03.000Z',
        durationMs: 12,
      }),
    });
  });
  await page.goto('/?ip=8.8.8.8');

  const ptr = page.getByRole('region', { name: 'PTR records' });
  await page.getByRole('button', { name: 'Load PTR records' }).click();
  await expect(ptr.getByText('dns.google')).toBeVisible();
  await expect(ptr.getByText('Fresh result')).toBeVisible();

  await page.goto('/?ip=1.1.1.1');
  await page.getByRole('button', { name: 'Load PTR records' }).click();
  await expect(ptr.getByText('No PTR records found for 1.1.1.1.')).toBeVisible();
});
