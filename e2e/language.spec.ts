import { expect, test } from '@playwright/test';
import { PASSWORD, openAs } from './support';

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

  await context.setOffline(true);
  await page.getByRole('button', { name: 'cashier' }).click();
  await page.getByRole('menuitem', { name: 'Français' }).click();
  await page.getByRole('button', { name: 'Change language' }).click();

  await page.getByLabel('Nom d’utilisateur').fill('cashier');
  await page.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  // Back on the page where the language was changed.
  await page.getByRole('button', { name: 'Rosé des Essais' }).click();
  await page.getByRole('button', { name: /^Encaisser/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Espèces');
  await page.getByRole('button', { name: 'Montant exact' }).click();
  await page.getByRole('button', { name: 'Valider la vente' }).click();
  await expect(page.getByText('Vente enregistrée sur cet appareil')).toBeVisible();
  await expect(page.locator('cdv-header cdv-sync-status')).toContainText('Hors ligne');
});
