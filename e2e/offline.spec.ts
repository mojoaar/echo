import { expect, test } from '@playwright/test';

test('serves the offline page when the network is unavailable', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true });
      });
    }
  });

  const cachedOffline = await page.evaluate(async () => {
    const cache = await caches.open('echo-v2');
    return Boolean(await cache.match('/offline.html'));
  });
  expect(cachedOffline).toBe(true);

  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.getByRole('heading', { name: "You're offline" })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Reload Echo' })).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});
