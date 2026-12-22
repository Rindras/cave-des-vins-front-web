import { expect, test } from '@playwright/test';
import { PASSWORD, choose, openAs, signIn, unique } from './support';

test('signs in, asks for the password again after a reload, and signs out', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'manager', 'wrong');
  await expect(page.getByRole('alert')).toContainText('Wrong username or password');
  await signIn(page, 'manager');
  await expect(page.getByRole('heading', { name: 'Hello manager' })).toBeVisible();
  // The backend offers no protected cookie, and its token is not kept where scripts could read it.
  await page.reload();
  await signIn(page, 'manager');
  await expect(page.getByRole('heading', { name: 'Hello manager' })).toBeVisible();
  await page.getByRole('button', { name: 'manager' }).click();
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
  await signIn(page, 'cashier');
  await expect(page.getByText('You do not have access to this page.')).toBeVisible();
});

test('creates an account that can sign in with its role only', async ({ page }) => {
  const username = unique('seller').replace(' ', '-');
  await openAs(page, 'admin', '/users/new');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await choose(page, 'Roles', 'Cashier');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: username })).toBeVisible();
  await openAs(page, username);
  await expect(page.getByRole('link', { name: 'Start a sale' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Users' })).toHaveCount(0);
});

test.describe('with a server that never answers', () => {
  // Otherwise the service worker sends the requests itself, past the simulation.
  test.use({ serviceWorkers: 'block' });

  test('explains that it cannot be reached', async ({ page }) => {
    await page.route('**/api/**', () => undefined);
    await page.goto('/');
    await signIn(page, 'cashier');
    await expect(page.getByRole('alert')).toContainText('cannot be reached', { timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });
});
