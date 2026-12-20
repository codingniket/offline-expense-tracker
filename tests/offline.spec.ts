import { test, expect } from '@playwright/test';

test('reopen offline, record expenses and export a backup', async ({ page, context }) => {
  test.skip(process.env.SPLITLY_PRODUCTION !== '1', 'Offline caching runs on production builds.');
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('Goa Trip');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const url = page.url();
  await page.close();
  await context.setOffline(true);
  const offline = await context.newPage();
  await offline.goto(url);
  await offline.getByRole('button', { name: 'Add expense' }).click();
  await offline.getByLabel('Description').fill('Offline purchase');
  await offline.getByLabel('Amount (INR)').fill('225');
  await offline.getByRole('dialog').getByRole('button', { name: 'Add expense' }).click();
  await expect(offline.getByText('Offline purchase')).toBeVisible();
  await offline.reload();
  await expect(offline.getByText('Offline purchase')).toBeVisible();
  await offline.getByRole('button', { name: 'Data & backup' }).click();
  const [download] = await Promise.all([
    offline.waitForEvent('download'),
    offline.getByRole('button', { name: /Export backup/ }).click(),
  ]);
  expect(await download.failure()).toBeNull();
});
