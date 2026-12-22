import { type Page, expect } from '@playwright/test';

/** Demonstration password of the mock API. */
export const PASSWORD = 'demo-password';

export async function signIn(page: Page, username: string, password = PASSWORD): Promise<void> {
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

/** Loads the page from scratch. A browser keeps no session, so this always includes signing in. */
export async function openAs(page: Page, username: string, path = '/dashboard'): Promise<void> {
  await page.goto(path);
  await signIn(page, username);
  await expect(page).toHaveURL(new RegExp(`${path.replaceAll('/', '\\/')}$`));
}

export async function choose(page: Page, field: string, option: string): Promise<void> {
  await page.getByRole('combobox', { name: field, exact: true }).click();
  await page.getByRole('option', { name: option }).click();
}

/** Registers a cash sale of one product; the page must be the point of sale. */
export async function sell(page: Page, product: string): Promise<void> {
  await page.getByRole('button', { name: product }).click();
  await page.getByRole('button', { name: /^Pay/ }).click();
  await page.getByRole('button', { name: 'Exact amount' }).click();
  await page.getByRole('button', { name: 'Confirm sale' }).click();
  await expect(page.getByText('Sale saved on this device')).toBeVisible();
}

export const unique = (prefix: string) =>
  `${prefix} ${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
