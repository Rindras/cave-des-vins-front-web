import { expect, test } from '@playwright/test';
import { openAs } from './support';

test('chooses a day, a month and a period in the calendar', async ({ page }) => {
  await openAs(page, 'manager', '/finance/expenses/new');
  const date = page.getByRole('textbox', { name: 'Expense date' });
  await date.click();
  await expect(page.getByRole('dialog', { name: 'Expense date' })).toBeVisible();
  await expect(page.getByText('This field is required.')).toHaveCount(0);
  // The key is ignored while the calendar is still opening.
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 500 });
  }).toPass();
  await date.blur();
  await expect(page.getByText('This field is required.')).toBeVisible();
  await date.fill('01/03/2026');
  await date.click();
  await page.getByRole('button', { name: /15 March 2026/ }).click();
  await expect(date).toHaveValue('15/03/2026');
  await date.fill('31/02/2026');
  await date.blur();
  await expect(page.getByText('Enter a date that exists')).toBeVisible();

  await openAs(page, 'admin', '/partnership/new');
  const month = page.getByRole('textbox', { name: 'Financial period' });
  await month.click();
  await page.getByRole('button', { name: 'January' }).click();
  await expect(month).toHaveValue(/^01\/\d{4}$/);

  await openAs(page, 'manager', '/reports');
  await page.getByRole('radio', { name: 'Custom' }).click();
  await page.getByRole('textbox', { name: 'From', exact: true }).click();
  await page.getByRole('button', { name: 'Previous month' }).click();
  await page.locator('.mat-calendar-body-cell').getByText('10', { exact: true }).click();
  await page.locator('.mat-calendar-body-cell').getByText('20', { exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'From', exact: true })).toHaveValue(/^10\//);
  await expect(page.getByRole('textbox', { name: 'To', exact: true })).toHaveValue(/^20\//);
});
