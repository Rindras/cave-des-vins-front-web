import { expect, test } from '@playwright/test';
import { openAs, signIn } from './support';

test('signs in, keeps the session after a reload, and signs out', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'manager', 'wrong');
  await expect(page.getByRole('alert')).toContainText('Wrong username or password');
  await signIn(page, 'manager');
  await expect(page.getByRole('heading', { name: 'Hello Demo Manager' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Hello Demo Manager' })).toBeVisible();
  await page.getByRole('button', { name: 'Demo Manager' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('adapts the menu to permissions and refuses direct links', async ({ page }) => {
  await openAs(page, 'cashier');
  const menu = page.getByRole('navigation', { name: 'Main menu' });
  await expect(menu.getByRole('link', { name: 'Point of sale' })).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Payroll' })).toHaveCount(0);
  await menu.getByRole('link', { name: 'Products' }).click();
  await expect(page.getByText('Merlot Démonstration')).toBeVisible();
  await expect(page.getByText('Purchase price')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'New product' })).toHaveCount(0);
  await page.goto('/payroll');
  await expect(page.getByText('You do not have access to this page.')).toBeVisible();
});

test('signs a revoked device out', async ({ browser }) => {
  const revoked = await (await browser.newContext()).newPage();
  await openAs(revoked, 'cashier');
  const deviceId = await revoked.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const open = indexedDB.open('cave-des-vins');
        open.onsuccess = () => {
          const read = open.result.transaction('metadata').objectStore('metadata').get('device-id');
          read.onsuccess = () => resolve((read.result as { value: string }).value);
        };
      }),
  );
  const admin = await (await browser.newContext()).newPage();
  await openAs(admin, 'admin', '/users/devices');
  await admin.getByText(`Device ${deviceId.slice(0, 8)}`).click();
  await admin.getByRole('button', { name: 'Revoke access' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Revoke access' }).click();
  await expect(admin.getByText('Done')).toBeVisible();

  await revoked.goto('/products');
  await expect(revoked).toHaveURL(/\/login/);
  await signIn(revoked, 'cashier');
  await expect(revoked.getByRole('alert')).toBeVisible();
});
