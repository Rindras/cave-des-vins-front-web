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
  await expect(page.getByText(/3\s000 Ar/).first()).toBeVisible();
});

test('registers a sale online, then cancels it with a reason', async ({ page }) => {
  await openAs(page, 'manager', '/sales/pos');
  await sell(page, 'Bière Blonde Type');
  await page.getByRole('button', { name: 'New sale' }).click();
  await expect(page.locator('cdv-header cdv-sync-status')).toContainText('Up to date');
  await page.getByRole('link', { name: 'Sales', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search' }).fill('Bière');
  await page
    .getByRole('cell', { name: /^SALE-/ })
    .first()
    .click();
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
  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByLabel('Amount').fill('90000');
  await page.getByRole('button', { name: 'Save' }).click();
  const remaining = page.locator('dl > div', { hasText: 'Remaining' });
  await expect(remaining).toContainText(/90\s000 Ar/);
  const bill = page.getByLabel('Bill or receipt');
  await bill.setInputFiles({ name: 'page.html', mimeType: 'text/html', buffer: Buffer.from('<p>') });
  await expect(page.getByText('Choose a photo (JPG, PNG, WebP) or a PDF.')).toBeVisible();
  await bill.setInputFiles('apps/web/public/icons/icon-192.png');
  await page.getByRole('button', { name: 'Open the document' }).click();
  const photo = page.getByRole('dialog').getByRole('img');
  await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(192);
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('button', { name: 'Replace the bill' })).toBeVisible();
  await page.getByRole('button', { name: 'Record payment' }).click();
  const dialog = page.getByRole('dialog');
  await choose(page, 'Payment method', 'Mobile money');
  await dialog.getByLabel('Amount paid').fill('90001');
  await dialog.getByRole('button', { name: 'Record payment' }).click();
  await expect(dialog.getByText('The maximum is 90000.')).toBeVisible();
  await dialog.getByLabel('Amount paid').fill('30000');
  await dialog.getByRole('button', { name: 'Record payment' }).click();
  await expect(page.getByText('Partly paid', { exact: true })).toBeVisible();
  await expect(remaining).toContainText(/60\s000 Ar/);
  await expect(page.getByRole('button', { name: 'Replace the bill' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Edit' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Record payment' }).click();
  await choose(page, 'Payment method', 'Mobile money');
  await page.getByRole('textbox', { name: 'Payment date' }).fill('02/03/2026');
  await page.getByRole('dialog').getByRole('button', { name: 'Record payment' }).click();
  await expect(page.getByText('Paid', { exact: true })).toBeVisible();
  await expect(page.locator('dl > div', { hasText: 'Last payment on' })).toContainText('02/03/2026');
  await expect(page.getByRole('button', { name: 'Cancel expense' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Edit' })).toHaveCount(0);
});

test('changes a recurring expense', async ({ page }) => {
  const description = unique('Internet');
  await openAs(page, 'manager', '/finance/recurring/new');
  await page.getByLabel('Description').fill(description);
  await choose(page, 'Category', 'Water');
  await page.getByLabel('Amount').fill('50000');
  await choose(page, 'Frequency', 'Monthly');
  await page.getByRole('textbox', { name: 'First occurrence' }).fill('01/01/2030');
  await page.getByRole('textbox', { name: 'First payment deadline' }).fill('15/01/2030');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('dl > div', { hasText: 'Days to pay' })).toContainText('14');
  const bill = { name: 'Facture.PDF', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') };
  await page.getByLabel('Bill or receipt').setInputFiles(bill);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Open the document' }).click();
  expect((await download).suggestedFilename()).toBe(`${description}.pdf`);
  await page.getByLabel('Bill or receipt').setInputFiles(bill);
  await page.getByRole('dialog').getByRole('button', { name: 'Replace' }).click();
  await expect(page.getByText('Saved')).toBeVisible();
  await page.getByRole('link', { name: 'Edit' }).click();
  await expect(page.getByRole('textbox', { name: 'First occurrence' })).toBeDisabled();
  await page.getByLabel('Amount').fill('60000');
  const deadline = page.getByRole('textbox', { name: 'First payment deadline' });
  await deadline.fill('31/12/2029');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert')).toContainText('must not be before “First occurrence”');
  await deadline.fill('11/01/2030');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(/60\s000 Ar/)).toBeVisible();
  await expect(page.locator('dl > div', { hasText: 'Pay by' })).toContainText('11/01/2030');
});

test('pays a recurring expense from its page and from the finance page', async ({ page }) => {
  const description = unique('Rent');
  const today = new Date().toLocaleDateString('en-GB', { timeZone: 'Indian/Antananarivo' });
  await openAs(page, 'manager', '/finance/recurring/new');
  await page.getByLabel('Description').fill(description);
  await choose(page, 'Category', 'Water');
  await page.getByLabel('Amount').fill('50000');
  await choose(page, 'Frequency', 'Monthly');
  await page.getByRole('textbox', { name: 'First occurrence' }).fill(today);
  await page.getByRole('textbox', { name: 'First payment deadline' }).fill(today);
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Mark as paid' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(`Expense of ${today}.`)).toBeVisible();
  await dialog.getByLabel('Amount paid').fill('20000');
  await choose(page, 'Payment method', 'Mobile money');
  await dialog.getByRole('button', { name: 'Mark as paid' }).click();
  await expect(page.getByText('Partly paid', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Finance' }).click();
  const row = page.getByRole('row', { name: description });
  await expect(row).toContainText(/30\s000 Ar/);
  await row.getByRole('button', { name: 'Mark as paid' }).click();
  await choose(page, 'Payment method', 'Mobile money');
  await dialog.getByRole('button', { name: 'Mark as paid' }).click();
  await expect(row).toHaveCount(0);

  await page.getByRole('link', { name: 'Recurring expenses' }).click();
  await page.getByRole('row', { name: description }).click();
  await page.getByRole('button', { name: 'Pay in advance' }).click();
  await expect(dialog.getByText(`Expense of ${today}.`)).toHaveCount(0);
  await choose(page, 'Payment method', 'Mobile money');
  await dialog.getByRole('button', { name: 'Pay in advance' }).click();
  await expect(page.getByRole('table').getByText('Paid', { exact: true })).toHaveCount(2);
});

test('pays a salary', async ({ page }) => {
  // Only administrators may read the list of employees.
  await openAs(page, 'admin', '/payroll/payments/new');
  await choose(page, 'Employee', 'Employee One');
  await choose(page, 'Payment method', 'Cash');
  await page.getByLabel('Bonuses').fill('50000');
  await expect(page.getByText(/450\s000 Ar/)).toBeVisible();
  await page.getByRole('button', { name: 'Review payment' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Prepare' }).click();
  await expect(page.getByRole('heading', { name: 'Payment receipt' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Employee One – \d{2}\/\d{4}$/ })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm payment' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm payment' }).click();
  await expect(page.getByText('Paid', { exact: true })).toBeVisible();
});

test('opens and closes a cash session', async ({ page }) => {
  await openAs(page, 'manager', '/cash');
  await page.getByRole('link', { name: 'Open a session' }).click();
  await choose(page, 'Cash register', 'Main register');
  await page.getByLabel('Opening balance').fill('200000');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: 'Close session' })).toBeVisible();
  const session = new URL(page.url()).pathname;

  // An expense paid in cash comes out of the open session.
  await openAs(page, 'manager', '/finance/expenses/new');
  await page.getByLabel('Description').fill('Late invoice');
  await choose(page, 'Category', 'Water');
  await page.getByLabel('Amount').fill('5000');
  await page.getByRole('textbox', { name: 'Expense date' }).fill('01/03/2026');
  await page.getByRole('textbox', { name: 'Due date' }).fill('05/03/2026');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Record payment' }).click();
  await choose(page, 'Payment method', 'Cash');
  await page.getByRole('dialog').getByRole('button', { name: 'Record payment' }).click();
  await expect(page.getByText('Paid', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Transactions' }).click();
  await expect(page.getByRole('row', { name: /Expense payment.*-5\s000 Ar/ })).toBeVisible();

  await openAs(page, 'manager', session);
  await page.getByRole('button', { name: 'Close session' }).click();
  await page.getByLabel('Closing balance').fill('195000');
  await page.getByRole('dialog').getByRole('button', { name: 'Close session' }).click();
  // Other scenarios may sell for cash at the same time, so the exact balance is not known here.
  await expect(page.getByText('Closed', { exact: true }).first()).toBeVisible();
});

test('orders products and receives part of them', async ({ page }) => {
  await openAs(page, 'manager', '/purchases/new');
  await choose(page, 'Supplier', 'Demo Supplier');
  await choose(page, 'Product', 'Whisky Specimen');
  await page.getByLabel('Quantity').fill('10');
  await expect(page.getByText(/900\s000 Ar/)).toBeVisible();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Confirm order' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm order' }).click();
  await page.getByRole('link', { name: 'Receive merchandise' }).click();
  await page.getByRole('spinbutton', { name: 'Whisky Specimen' }).fill('4');
  await page.getByRole('button', { name: 'Confirm reception' }).click();
  await expect(page.getByText('Partly received')).toBeVisible();
});

test('counts a sale in the dashboard and in the reports', async ({ page }) => {
  await openAs(page, 'manager', '/sales/pos');
  await sell(page, 'Whisky Specimen');
  await page.getByRole('button', { name: 'New sale' }).click();
  await expect(page.locator('cdv-header cdv-sync-status')).toContainText('Up to date');
  await page.getByRole('link', { name: 'Dashboard' }).click();
  const indicator = (label: string) => page.locator('cdv-stat-card').filter({ hasText: label });
  await expect(indicator('Revenue')).toContainText(/[1-9][\d\s]* Ar/);
  await expect(indicator('Number of sales')).toContainText(/[1-9]/);
  await expect(indicator('Cost of goods sold')).toContainText(/[1-9][\d\s]* Ar/);
  await page.getByRole('link', { name: 'Reports' }).click();
  await choose(page, 'Report', 'Sales by product');
  await expect(page.getByRole('row', { name: /Whisky Specimen.*[1-9][\d\s]*000 Ar/ })).toBeVisible();
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await choose(page, 'Report', 'Daily sales');
  await expect(page.getByRole('row', { name: /^\d{2}\/\d{2}\/\d{4}/ })).toBeVisible();
});

test('shows the dashboard, a report and its export', async ({ page }) => {
  await openAs(page, 'manager');
  await expect(page.getByText('Estimated operating result')).toBeVisible();
  await page.getByRole('heading', { name: 'Stock alerts' }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('heading', { name: 'Best-selling products' })).toBeVisible();
  await page.getByRole('link', { name: 'Reports' }).click();
  await choose(page, 'Report', 'Current stock');
  await expect(page.getByRole('cell', { name: 'Whisky Specimen' })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'CSV' }).click();
  expect((await download).suggestedFilename()).toMatch(
    /^stock-current_\d{2}-\d{2}-\d{4}_\d{2}-\d{2}-\d{4}\.csv$/,
  );
});

test('adjusts the stock of a product', async ({ page }) => {
  await openAs(page, 'manager', '/stock/movements');
  await page.getByRole('link', { name: 'Adjust stock' }).click();
  await choose(page, 'Product', 'Chardonnay Exemple');
  await choose(page, 'Adjustment type', 'Damaged');
  await page.getByLabel('Quantity').fill('1');
  await page.getByLabel('Reason').fill('Broken bottle');
  await page.getByRole('button', { name: 'Save' }).click();
  const row = page.getByRole('row').filter({ hasText: 'Broken bottle' }).first();
  await expect(row).toContainText('Chardonnay Exemple');
  await expect(row).toContainText('-1');
});

test('prepares, approves and pays a profit distribution', async ({ page }) => {
  await openAs(page, 'manager', '/partnership/new');
  await page.getByLabel('Net distributable profit').fill('1000000');
  await page.getByLabel('Net distributable profit').blur();
  await expect(page.getByRole('row', { name: /Partner A.*375\s000 Ar/ })).toBeVisible();
  await page.getByRole('button', { name: 'Submit for approval' }).click();
  for (const action of ['Approve', 'Confirm payment']) {
    await page.getByRole('button', { name: action }).click();
    await page.getByRole('dialog').getByRole('button', { name: action }).click();
  }
  await expect(page.getByText('Paid', { exact: true })).toBeVisible();
  await expect(page.getByText(/250\s000 Ar/)).toBeVisible();
});
