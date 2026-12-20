import { expect, test } from '@playwright/test';

test('renders the Swagger UI from the OpenAPI spec', async ({ page }) => {
  await page.goto('/docs/api');
  await expect(page.getByRole('heading', { name: 'API reference' })).toBeVisible();
  await expect(page.locator('.swagger-ui .opblock').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.swagger-ui').getByText('/api/ip', { exact: true }).first()).toBeVisible();
});
