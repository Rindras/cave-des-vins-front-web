import { type Page, expect, test } from '@playwright/test';
import { openAs, sell, signIn } from './support';

const syncBadge = (page: Page) => page.locator('cdv-header cdv-sync-status');

test('sells offline, survives a restart without network, then synchronizes once', async ({
  page,
  context,
}) => {
  await openAs(page, 'cashier', '/sales/pos');
  await expect(page.getByRole('button', { name: 'Château Demo Rouge' })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await openAs(page, 'cashier', '/sales/pos');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await expect(page.getByRole('button', { name: 'Château Demo Rouge' })).toBeVisible();

  await context.setOffline(true);
  await expect(syncBadge(page)).toContainText('Offline');
  await sell(page, 'Château Demo Rouge');
  await expect(page.getByText('It will be sent to the server when the connection is back.')).toBeVisible();

  // The application shell, the catalogue and the sale all come from the device.
  await page.goto('/sales/device');
  await signIn(page, 'cashier', 'wrong');
  await expect(page.getByRole('alert')).toContainText('Offline sign-in is not possible');
  await signIn(page, 'cashier');
  await expect(page.getByRole('cell', { name: /^TMP-/ })).toBeVisible();
  await expect(syncBadge(page)).toContainText('1');

  // Loses the first answer: the server has recorded the sale, but the device does not know.
  let sales = 0;
  await context.route('**/api/v1/sales', async (route) => {
    if (route.request().method() === 'POST' && ++sales === 1) {
      await route.fetch();
      await route.abort();
    } else {
      await route.continue();
    }
  });
  await context.setOffline(false);
  await expect.poll(() => sales).toBeGreaterThan(0);
  await expect(syncBadge(page)).toContainText('Sync error');
  await syncBadge(page).click();
  await page.getByRole('button', { name: 'Synchronize now' }).click();
  await expect(syncBadge(page)).toContainText('Up to date');
  expect(sales).toBe(2);
  await openAs(page, 'cashier', '/sales/device');
  await expect(page.getByRole('cell', { name: /^SALE-/ })).toHaveCount(1);
  await expect(page.getByRole('cell', { name: 'Synchronized' })).toHaveCount(1);
});

test('keeps a refused sale and lets a manager retry or give it up', async ({ page }) => {
  await openAs(page, 'manager', '/sales/pos');
  // Out of stock on the server; the device warns, but does not block the cashier.
  await sell(page, 'Sauvignon Test');
  await expect(syncBadge(page)).toContainText('Needs attention');
  await page.getByRole('button', { name: 'New sale' }).click();
  await syncBadge(page).click();
  await expect(page.getByText('Not enough stock of Sauvignon Test.')).toBeVisible();
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(syncBadge(page)).toContainText('Needs attention');
  await page.getByRole('button', { name: 'Give up' }).click();
  await page.getByLabel('Reason').fill('Counted again: no bottle left');
  await page.getByRole('dialog').getByRole('button', { name: 'Give up' }).click();
  await expect(page.getByText('Everything has been sent.')).toBeVisible();
});

test('counts an inventory offline, then a manager validates it', async ({ page, context }) => {
  await openAs(page, 'manager', '/inventory');
  // The products to count come from the first synchronization.
  await expect(syncBadge(page)).toContainText('Up to date');
  await context.setOffline(true);
  await page.getByRole('button', { name: 'New inventory' }).click();
  await page.getByRole('spinbutton', { name: 'Rhum Échantillon' }).fill('10');
  await page.getByRole('spinbutton', { name: 'Rhum Échantillon' }).blur();
  await page.getByRole('link', { name: 'Inventory', exact: true }).click();
  await page.getByRole('cell', { name: /^TMP-/ }).click();
  await expect(page.getByRole('spinbutton', { name: 'Rhum Échantillon' })).toHaveValue('10');
  await page.getByRole('button', { name: 'Submit for validation' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByRole('cell', { name: 'Submitted' })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole('cell', { name: /^INV-/ })).toBeVisible();
  await page.getByRole('link', { name: 'Submitted inventories' }).click();
  await page.getByRole('cell', { name: /^INV-/ }).click();
  await page.getByRole('button', { name: 'Validate inventory' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Validate inventory' }).click();
  await expect(page.getByText('Validated')).toBeVisible();
});
