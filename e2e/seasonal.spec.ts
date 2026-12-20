import { expect, test } from '@playwright/test';

test('shows snow on the own-IP view in December', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-15T12:00:00') });
  await page.setExtraHTTPHeaders({ 'x-real-ip': '8.8.8.8' });
  await page.goto('/');

  await expect(page.locator('canvas.seasonal-fx[data-effect="snow"]')).toBeVisible({
    timeout: 10_000,
  });
  await expect(page.getByRole('button', { name: 'Turn December effects off' })).toBeVisible();
});

test('shows fireworks on December 31', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-31T12:00:00') });
  await page.setExtraHTTPHeaders({ 'x-real-ip': '8.8.8.8' });
  await page.goto('/');

  await expect(page.locator('canvas.seasonal-fx[data-effect="fireworks"]')).toBeVisible({
    timeout: 10_000,
  });
});

test('shows the seasonal effect on an explicit lookup in December', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-15T12:00:00') });
  await page.setExtraHTTPHeaders({ 'x-real-ip': '192.168.1.10' });
  await page.goto('/?ip=8.8.8.8');

  await expect(page.locator('canvas.seasonal-fx[data-effect="snow"]')).toBeVisible({
    timeout: 10_000,
  });
});

test('shows no effect outside December', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-15T12:00:00') });
  await page.setExtraHTTPHeaders({ 'x-real-ip': '8.8.8.8' });
  await page.goto('/');

  await page.waitForTimeout(1000);
  await expect(page.locator('canvas.seasonal-fx')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /December effects/ })).toHaveCount(0);
});

test('skips the effect when reduced motion is preferred', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install({ time: new Date('2026-12-15T12:00:00') });
  await page.setExtraHTTPHeaders({ 'x-real-ip': '8.8.8.8' });
  await page.goto('/');

  await page.waitForTimeout(500);
  await expect(page.locator('canvas.seasonal-fx')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /December effects/ })).toHaveCount(0);
});

test('toggles December effects off and persists the preference', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-15T12:00:00') });
  await page.setExtraHTTPHeaders({ 'x-real-ip': '8.8.8.8' });
  await page.goto('/');

  const toggle = page.getByRole('button', { name: 'Turn December effects off' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('canvas.seasonal-fx[data-effect="snow"]')).toBeVisible({
    timeout: 10_000,
  });

  await toggle.click();
  await expect(page.locator('canvas.seasonal-fx')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Turn December effects on' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );

  await page.reload();
  await expect(page.getByRole('button', { name: 'Turn December effects on' })).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(page.locator('canvas.seasonal-fx')).toHaveCount(0);

  await page.getByRole('button', { name: 'Turn December effects on' }).click();
  await expect(page.locator('canvas.seasonal-fx[data-effect="snow"]')).toBeVisible({
    timeout: 10_000,
  });
});
