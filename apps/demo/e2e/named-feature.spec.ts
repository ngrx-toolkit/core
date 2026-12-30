import { expect, test } from '@playwright/test';

test.describe('named feature', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('');
    await page.getByRole('link', { name: 'withNamedFeature' }).click();
  });

  test('updates both features independently', async ({ page }) => {
    await expect(page.getByText('Result: 0 : 0')).toBeVisible();

    await page.getByRole('button', { name: 'Home scores' }).click();
    await page.getByRole('button', { name: 'Home scores' }).click();
    await page.getByRole('button', { name: 'Guest scores' }).click();
    await expect(page.getByText('Result: 2 : 1')).toBeVisible();

    await page.getByRole('button', { name: 'Home scores' }).click();
    await expect(page.getByText('Home wins')).toBeVisible();
  });

  test('resets both features from the store', async ({ page }) => {
    await page.getByRole('button', { name: 'Home scores' }).click();
    await page.getByRole('button', { name: 'Guest scores' }).click();
    await page.getByRole('button', { name: 'Restart' }).click();

    await expect(page.getByText('Result: 0 : 0')).toBeVisible();
  });
});
