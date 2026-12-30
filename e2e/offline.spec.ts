import { type Page, expect, test } from '@playwright/test';
import { choose, openAs, sell, signIn, unique } from './support';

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

test('records and pays an expense offline, then sends each once', async ({ page, context }) => {
  const description = unique('Taxi');
  await openAs(page, 'manager', '/finance');
  await expect(syncBadge(page)).toContainText('Up to date');
  await context.setOffline(true);
  await page.getByRole('link', { name: 'Expenses', exact: true }).click();
  await page.getByRole('link', { name: 'New expense' }).click();
  await page.getByLabel('Description').fill(description);
  await choose(page, 'Category', 'Water');
  await page.getByLabel('Amount').fill('50000');
  await page.getByRole('textbox', { name: 'Expense date' }).fill('01/03/2026');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: /^TMP-/ })).toBeVisible();
  await page.getByRole('button', { name: 'Record payment' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Amount paid').fill('20000');
  await choose(page, 'Payment method', 'Mobile money');
  await dialog.getByRole('button', { name: 'Record payment' }).click();
  await expect(page.getByText('Partly paid', { exact: true })).toBeVisible();
  await expect(syncBadge(page)).toContainText('2');

  // The server records the expense, but its answer is lost.
  let created = 0;
  await context.route('**/api/v1/expenses', async (route) => {
    if (route.request().method() === 'POST' && ++created === 1) {
      await route.fetch();
      await route.abort();
    } else {
      await route.continue();
    }
  });
  await context.setOffline(false);
  await expect.poll(() => created).toBe(1);
  await expect(syncBadge(page)).toContainText('Sync error');
  await syncBadge(page).click();
  await expect(page.getByText(description).first()).toBeVisible();
  await page.getByRole('button', { name: 'Synchronize now' }).click();
  await expect(syncBadge(page)).toContainText('Up to date');
  expect(created).toBe(1);
  await page.getByRole('link', { name: 'Finance' }).click();
  await page.getByRole('link', { name: 'Expenses', exact: true }).click();
  await page.getByRole('searchbox').last().fill(description);
  const row = page.getByRole('row', { name: description });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(/EXP-.*30\s000 Ar/);
});

test('receives a delivery offline, then adds the bottles once', async ({ page, context }) => {
  await openAs(page, 'manager', '/purchases/new');
  await choose(page, 'Supplier', 'Demo Supplier');
  await choose(page, 'Product', 'Whisky Specimen');
  await page.getByLabel('Quantity').fill('10');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Confirm order' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm order' }).click();
  await expect(page.getByRole('link', { name: 'Receive merchandise' })).toBeVisible();
  const number = (await page.getByRole('heading', { name: /^PO-/ }).textContent())!.trim();
  // Signing in again copies the orders to the device.
  await openAs(page, 'manager', '/purchases');
  await expect(syncBadge(page)).toContainText('Up to date');

  await context.setOffline(true);
  await expect(syncBadge(page)).toContainText('Offline');
  await page.getByRole('cell', { name: number }).click();
  await page.getByRole('link', { name: 'Receive merchandise' }).click();
  await page.getByRole('spinbutton', { name: 'Whisky Specimen' }).fill('4');
  await page.getByRole('button', { name: 'Confirm reception' }).click();
  await expect(page.getByText('Reception saved on this device')).toBeVisible();
  await expect(page.getByText('Partly received')).toBeVisible();
  await expect(syncBadge(page)).toContainText('1');

  // The server records the reception, but its answer is lost.
  let sent = 0;
  await context.route('**/api/v1/purchases/*/receive', async (route) => {
    if (++sent === 1) {
      await route.fetch();
      await route.abort();
    } else {
      await route.continue();
    }
  });
  await context.setOffline(false);
  await expect.poll(() => sent).toBe(1);
  await expect(syncBadge(page)).toContainText('Sync error');
  await syncBadge(page).click();
  await expect(page.getByText('4 × Whisky Specimen')).toBeVisible();
  await page.getByRole('button', { name: 'Synchronize now' }).click();
  await expect(syncBadge(page)).toContainText('Up to date');
  expect(sent).toBe(1);
  await openAs(page, 'manager', '/purchases');
  await page.getByRole('cell', { name: number }).click();
  await page.getByRole('link', { name: 'Receive merchandise' }).click();
  await expect(page.getByRole('spinbutton', { name: 'Whisky Specimen' })).toHaveValue('6');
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
