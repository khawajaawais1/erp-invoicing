import { expect, test, type Page } from '@playwright/test';

/** The owner can delete posted entries; other roles never see the button. Needs a FRESH seed. */
const PASSWORD = 'Password123!';

async function signIn(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

async function onHand(page: Page, sku: string): Promise<string> {
  await page.goto(`/demo/inventory?q=${sku}`);
  const row = page.getByRole('row').filter({ hasText: sku }).first();
  await expect(row).toBeVisible();
  return (await row.innerText()).replace(/\s+/g, ' ');
}

test('the owner deletes a posted sale and its stock comes back', async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page, 'owner@demo.test');
  const before = await onHand(page, 'XYL-001');

  await page.goto('/demo/sales/new');
  await page.getByRole('combobox', { name: 'Customer' }).click();
  await page.getByPlaceholder('Search name, code or NTN…').fill('Model Town Fuel');
  await page.getByRole('option').filter({ hasText: 'Model Town Fuel' }).click();
  await page.getByRole('combobox', { name: 'Line 1 product' }).click();
  await page.getByPlaceholder('Search name, SKU or barcode…').fill('XYL-001');
  await page.getByRole('option').filter({ hasText: 'XYL-001' }).click();
  await page.getByLabel('Line 1 quantity').fill('1');
  await page.getByRole('button', { name: 'Save & post' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Post' }).click();
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveText(/^INV-/);
  const number = (await heading.innerText()).trim();
  const url = page.url();
  expect(await onHand(page, 'XYL-001')).not.toBe(before);

  // other roles never see Delete on a posted invoice
  await signIn(page, 'admin@demo.test');
  await page.goto(url);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(number);
  await expect(page.getByRole('button', { name: 'Cancel invoice' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);

  await signIn(page, 'owner@demo.test');
  await page.goto(url);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dlg = page.getByRole('alertdialog');
  await expect(dlg).toContainText(`Delete ${number} permanently?`);
  await dlg.getByRole('button', { name: 'Delete permanently' }).click();
  await page.waitForURL(/\/demo\/sales(\?|$)/);
  await expect(page.getByText(`${number} deleted`)).toBeVisible();

  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  expect(await onHand(page, 'XYL-001')).toBe(before);
});

test('a product still in use cannot be deleted, and says why', async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page, 'owner@demo.test');
  await page.goto('/demo/products?q=ACE-001');
  await page
    .getByRole('link', { name: /Acetone/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete permanently' }).click();
  await expect(page.getByRole('alertdialog').getByRole('alert')).toContainText('still used');
});

test('only the owner sees "Clear all records", and it needs the organization name', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await signIn(page, 'admin@demo.test');
  await page.goto('/demo/settings');
  await expect(page.getByRole('heading', { name: 'Organization' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Clear all records…' })).toHaveCount(0);

  await signIn(page, 'owner@demo.test');
  await page.goto('/demo/settings');
  await page.getByRole('button', { name: 'Clear all records…' }).click();
  const dlg = page.getByRole('dialog');
  const go = dlg.getByRole('button', { name: 'Clear all records' });
  await expect(go).toBeDisabled();
  await dlg.getByLabel(/to confirm/).fill('Some other name');
  await expect(go).toBeDisabled();
  await dlg.getByRole('button', { name: 'Keep everything' }).click();
  await expect(dlg).toBeHidden();
});

test('the owner deletes an invoice straight from the list', async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page, 'owner@demo.test');
  await page.goto('/demo/purchases/new');
  await page.getByRole('combobox', { name: 'Supplier' }).click();
  await page.getByPlaceholder('Search name, code or NTN…').fill('Karachi Chemical');
  await page.getByRole('option').filter({ hasText: 'Karachi Chemical' }).click();
  await page.getByLabel('Supplier invoice no.').fill('DEL-TEST-1');
  await page.getByRole('combobox', { name: 'Line 1 product' }).click();
  await page.getByPlaceholder('Search name, SKU or barcode…').fill('XYL-001');
  await page.getByRole('option').filter({ hasText: 'XYL-001' }).click();
  await page.getByLabel('Line 1 quantity').fill('1');
  await page.getByLabel('Line 1 rate').fill('100');
  await page.getByRole('button', { name: 'Save & post' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Post' }).click();
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveText(/^PUR-/);
  const number = (await heading.innerText()).trim();

  await page.goto(`/demo/purchases?q=${encodeURIComponent(number)}`);
  await page.getByRole('button', { name: `Delete ${number}` }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete permanently' }).click();
  await expect(page.getByText(`${number} deleted`)).toBeVisible();
  await expect(page.getByRole('link', { name: number })).toHaveCount(0);
});
