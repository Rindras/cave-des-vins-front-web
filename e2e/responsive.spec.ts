import { expect, test } from '@playwright/test';
import { openAs } from './support';

test('shows the manager dashboard without sideways scrolling', async ({ page }) => {
  await openAs(page, 'manager');
  await expect(page.getByText('Estimated operating result')).toBeVisible();
  // The layout scrolls inside its own container, so the elements themselves are measured.
  const outside = await page.evaluate(() =>
    [...document.querySelectorAll('main .card, main h1')]
      .filter((element) => element.getBoundingClientRect().right > document.documentElement.clientWidth)
      .map((element) => element.textContent),
  );
  expect(outside).toEqual([]);
});

test('fits a phone screen, where a sale can be completed', async ({ page }) => {
  await openAs(page, 'cashier', '/sales/pos');
  await page.getByRole('button', { name: 'Rosé des Essais' }).click();
  await page.getByRole('button', { name: /Cart \(1\)/ }).click();
  await expect(page.getByRole('button', { name: /^Pay/ })).toBeVisible();
  await page.getByRole('button', { name: 'Back to products' }).click();
  for (const path of ['/products', '/dashboard', '/sales/pos']) {
    await openAs(page, 'cashier', path);
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
  await page.getByRole('button', { name: 'Rosé des Essais' }).click();
  await page.getByRole('button', { name: /Cart \(1\)/ }).click();
  await page.getByRole('button', { name: /^Pay/ }).click();
  await page.getByRole('button', { name: 'Exact amount' }).click();
  await page.getByRole('button', { name: 'Confirm sale' }).click();
  await expect(page.getByText('Sale saved on this device')).toBeVisible();
});
