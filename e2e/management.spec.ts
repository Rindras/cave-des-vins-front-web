import { expect, test } from '@playwright/test';
import { choose, openAs, sell, unique } from './support';

test('creates and edits a product', async ({ page }) => {
  const sku = unique('SKU');
  await openAs(page, 'manager', '/products');
  await page.getByRole('link', { name: 'New product' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('This field is required.').first()).toBeVisible();
  await page.getByLabel('Name', { exact: true }).fill('Test wine');
  await page.getByLabel('SKU').fill('SKU-001');
  await choose(page, 'Category', 'Red wine');
  await page.getByLabel('Purchase price').fill('1000');
  await page.getByLabel('Selling price').fill('2500');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('This SKU is already used.')).toBeVisible();
  await page.getByLabel('SKU').fill(sku);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Test wine' })).toBeVisible();
  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByLabel('Selling price').fill('3000');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(/3\s000 Ar/)).toBeVisible();
});

test('registers a sale online, then cancels it with a reason', async ({ page }) => {
  await openAs(page, 'manager', '/sales/pos');
  await sell(page, 'Bière Blonde Type');
  await page.getByRole('button', { name: 'New sale' }).click();
  await expect(page.locator('cdv-header cdv-sync-status')).toContainText('Up to date');
  await page.getByRole('link', { name: 'Sales', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search' }).fill('Bière');
  await page.getByRole('cell', { name: /^S-/ }).first().click();
  await page.getByRole('button', { name: 'Cancel sale' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Cancel sale' }).click();
  await expect(dialog.getByText('This field is required.')).toBeVisible();
  await dialog.getByLabel('Reason').fill('Customer changed their mind');
  await dialog.getByRole('button', { name: 'Cancel sale' }).click();
  await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
});

test('records an expense and its payment', async ({ page }) => {
  const description = unique('Electricity bill');
  await openAs(page, 'manager', '/finance/expenses/new');
  await page.getByLabel('Description').fill(description);
  await choose(page, 'Category', 'Electricity');
  await page.getByLabel('Amount').fill('85000');
  await page.getByLabel('Expense date').fill('2026-03-01');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(description)).toBeVisible();
  await page.getByRole('button', { name: 'Record payment' }).click();
  await choose(page, 'Payment method', 'Cash');
  await page.getByRole('dialog').getByRole('button', { name: 'Record payment' }).click();
  await expect(page.getByText('Paid', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Edit' })).toHaveCount(0);
});

test('pays a salary', async ({ page }) => {
  await openAs(page, 'manager', '/payroll/payments/new');
  await choose(page, 'Employee', 'Employee One');
  await page.getByLabel('Bonuses').fill('50000');
  await expect(page.getByText(/450\s000 Ar/)).toBeVisible();
  await page.getByRole('button', { name: 'Review payment' }).click();
  await page.getByRole('button', { name: 'Pay', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Payment receipt' })).toBeVisible();
});

test('opens and closes a cash session', async ({ page }) => {
  await openAs(page, 'manager', '/cash');
  await page.getByRole('link', { name: 'Open a session' }).click();
  await choose(page, 'Cash register', 'Main register');
  await page.getByLabel('Opening balance').fill('200000');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Close session' }).click();
  await page.getByLabel('Actual balance').fill('195000');
  await page.getByRole('dialog').getByRole('button', { name: 'Close session' }).click();
  await expect(page.getByText(/-5\s000 Ar/)).toBeVisible();
});

test('orders products and receives part of them', async ({ page }) => {
  await openAs(page, 'manager', '/purchases/new');
  await choose(page, 'Supplier', 'Demo Supplier');
  await choose(page, 'Product', 'Whisky Specimen');
  await page.getByLabel('Quantity').fill('10');
  await expect(page.getByText(/900\s000 Ar/)).toBeVisible();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('link', { name: 'Receive merchandise' }).click();
  await page.getByRole('spinbutton', { name: 'Whisky Specimen' }).fill('4');
  await page.getByRole('button', { name: 'Confirm reception' }).click();
  await expect(page.getByText('Partly received')).toBeVisible();
});

test('shows the dashboard, a report and its export', async ({ page }) => {
  await openAs(page, 'manager');
  await expect(page.getByText("Today's revenue")).toBeVisible();
  await page.getByRole('heading', { name: 'Stock alerts' }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('heading', { name: 'Best-selling products' })).toBeVisible();
  await page.goto('/reports');
  await choose(page, 'Report', 'Current stock');
  await expect(page.getByRole('cell', { name: 'Whisky Specimen' })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'CSV' }).click();
  expect((await download).suggestedFilename()).toMatch(/^stock-current_.*\.csv$/);
});
