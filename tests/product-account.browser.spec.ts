import { expect, test } from '@playwright/test';

test('an active guest can open and close account sign-in without locking the reader', async ({ page }) => {
  await page.route('**/api/account', route => route.fulfill({
    json: { step: 'guest', remainingMs: 240000, trialAvailable: false },
  }));
  await page.goto('#/read/GEN/1');
  const account = page.getByRole('button', { name: 'Account', exact: true });
  const dialog = page.getByRole('dialog', { name: 'AdigunAiBible account' });
  await expect(dialog).toBeHidden();
  await account.click();
  await expect(dialog.getByLabel('Email', { exact: true })).toBeVisible();
  await expect(dialog.getByLabel('Password', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(account).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Genesis 1', exact: true })).toBeVisible();
});
