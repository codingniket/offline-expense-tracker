import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const openData = async (page: Page) => {
  await page.getByRole('banner').getByRole('button', { name: 'Data & backup' }).click();
};
const click = (page: Page, name: string) =>
  page.getByRole('dialog').getByRole('button', { name }).click();
async function download(page: Page, name: string) {
  const [file] = await Promise.all([page.waitForEvent('download'), click(page, name)]);
  return readFile(await file.path(), 'utf8');
}
async function upload(page: Page, contents: string) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    click(page, 'Import backup'),
  ]);
  await chooser.setFiles({
    name: 'splitly.json',
    mimeType: 'application/json',
    buffer: Buffer.from(contents),
  });
}

test('export, reset, restore and verify the actual downloaded files', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Your profile' }).click();
  await page.getByLabel('Display name').fill('Test User');
  await click(page, 'Save changes');
  await page.getByRole('button', { name: 'Add expense' }).click();
  await page.getByLabel('Description').fill('=Lunch, "café"');
  await page.getByLabel('Amount (INR)').fill('300.05');
  await page.locator('#split-toggle').click();
  await page.getByRole('checkbox', { name: 'Priya' }).uncheck();
  await click(page, 'Add expense');
  await page.getByRole('button', { name: 'Simplify' }).click();
  await page.getByRole('button', { name: 'Mark as done' }).first().click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
  await click(page, 'Close');
  const summary = await page.locator('.stats').innerText();
  await openData(page);
  const original = await download(page, 'Export backup');
  const before = JSON.parse(original);
  expect(before.data.profile).toBe('Test User');
  expect(before.data.ledgers.goa.expenses[0].participants).toEqual(['me', 'a', 'r']);
  expect(before.data.ledgers.goa.payments).toHaveLength(1);
  const csv = await download(page, 'Export CSV');
  expect(csv).toContain('"\'=Lunch, ""café"""');
  expect(csv).toContain('"300.05","You","You; Arjun; Rohan"');
  expect(csv).toContain('"Payment"');
  expect(csv.trim().split('\r\n')).toHaveLength(8);
  await click(page, 'Reset data');
  await expect(page.getByRole('button', { name: 'Reset data', exact: true })).toBeDisabled();
  await click(page, 'Cancel');
  await click(page, 'Reset data');
  await page.getByLabel('Type RESET').fill('RESET');
  await click(page, 'Reset data');
  await expect(page.locator('h1')).toHaveText('Start a group');
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Start a group');
  await openData(page);
  await upload(page, original);
  await click(page, 'Cancel');
  await expect(page.locator('.data-counts b')).toHaveText(['0', '0', '0']);
  await upload(page, original);
  await click(page, 'Restore backup');
  await expect(page.locator('h1')).toHaveText('Goa Trip');
  await page.reload();
  await expect(page.locator('.stats')).toBeVisible();
  expect(await page.locator('.stats').innerText()).toBe(summary);
  await openData(page);
  expect(JSON.parse(await download(page, 'Export backup')).data).toEqual(before.data);
});

test('invalid restores leave the current group and ledger intact', async ({ page }) => {
  await page.goto('/');
  await openData(page);
  const original = JSON.parse(await download(page, 'Export backup'));
  const bad = structuredClone(original);
  bad.data.ledgers.goa.expenses[0].participants = ['missing'];
  for (const contents of [
    '{',
    JSON.stringify(bad),
    JSON.stringify({ ...original, version: 22 }),
    JSON.stringify({ ...original, data: { ...original.data, groups: [] } }),
  ]) {
    await upload(page, contents);
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('unchanged');
    await expect(page.getByRole('button', { name: 'Restore backup' })).toHaveCount(0);
  }
  await page.reload();
  await openData(page);
  expect(JSON.parse(await download(page, 'Export backup')).data).toEqual(original.data);
});

test('migrate saved groups once and reject writes from an outdated tab', async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', 'yes');
    localStorage.setItem(
      'splitly.groups.v1',
      JSON.stringify({
        profile: 'My name',
        active: 'friends',
        groups: [
          {
            id: 'friends',
            name: 'Old group',
            currency: 'INR',
            icon: 'Home',
            members: [{ id: 'me', name: 'You' }],
          },
        ],
      }),
    );
    localStorage.setItem('unrelated', 'preserve');
  });
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('Old group');
  expect(await page.evaluate(() => localStorage.getItem('splitly.groups.v1'))).toBeNull();
  const second = await context.newPage();
  await second.goto(page.url());
  await expect(second.locator('h1')).toHaveText('Old group');
  await openData(page);
  await click(page, 'Reset data');
  await page.getByLabel('Type RESET').fill('RESET');
  await click(page, 'Reset data');
  await expect(page.locator('h1')).toHaveText('Start a group');
  await second.getByRole('button', { name: 'Group settings' }).click();
  await click(second, 'Save changes');
  await expect(second.getByRole('dialog').getByRole('alert')).toContainText('another tab');
  await second.reload();
  await expect(second.locator('h1')).toHaveText('Start a group');
  expect(await second.evaluate(() => localStorage.getItem('unrelated'))).toBe('preserve');
});
