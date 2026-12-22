import { expect, test } from '@playwright/test';
import { openAs } from './support';

test.describe('on a French device', () => {
  test.use({ locale: 'fr-MG' });

  test('starts in French, and remembers another choice', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await page.getByRole('button', { name: 'English' }).click();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});

test('changes to French without a connection, then sells', async ({ page, context }) => {
  await openAs(page, 'cashier', '/sales/pos');
  await expect(page.getByRole('button', { name: 'Rosé des Essais' })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await openAs(page, 'cashier', '/sales/pos');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await expect(page.getByRole('button', { name: 'Rosé des Essais' })).toBeVisible();

  await page.getByRole('button', { name: 'Rosé des Essais' }).click();
  await context.setOffline(true);
  await page.getByRole('button', { name: 'cashier' }).click();
  await page.getByRole('menuitem', { name: 'Français' }).click();

  // Same page, still signed in, with the product already in the cart.
  await page.getByRole('button', { name: /^Encaisser/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Espèces');
  await page.getByRole('button', { name: 'Montant exact' }).click();
  await page.getByRole('button', { name: 'Valider la vente' }).click();
  await expect(page.getByText('Vente enregistrée sur cet appareil')).toBeVisible();
  await expect(page.locator('cdv-header cdv-sync-status')).toContainText('Hors ligne');

  // The session is complete: the sale is sent without asking for the password.
  await context.setOffline(false);
  await expect(page.locator('cdv-header cdv-sync-status')).toContainText('À jour');
});

test('stays signed in when the language changes, but not after an ordinary reload', async ({ page }) => {
  await openAs(page, 'manager', '/finance/expenses/new');
  await page.getByLabel('Description').fill('Unsaved');
  await page.getByRole('button', { name: 'manager' }).click();
  await page.getByRole('menuitem', { name: 'Français' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Change language' }).click();
  await expect(page.getByLabel('Date de la dépense')).toBeVisible();
  await page.getByRole('button', { name: 'manager' }).click();
  await page.getByRole('menuitem', { name: 'English' }).click();
  await expect(page.getByLabel('Expense date')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});
