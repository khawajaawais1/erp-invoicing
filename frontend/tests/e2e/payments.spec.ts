import { expect, test, type Page } from '@playwright/test';

/** Phase 4B: receipts, allocation, statements, aging, void. Needs a FRESH seed (`pnpm db:reset`). */
const PASSWORD = 'Password123!';

async function signIn(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

async function postSale(page: Page, customer: string, sku: string, qty: string) {
  await page.goto('/demo/sales/new');
  await page.getByRole('combobox', { name: 'Customer' }).click();
  await page.getByPlaceholder('Search name, code or NTN…').fill(customer);
  await page.getByRole('option').filter({ hasText: customer }).click();
  await page.getByRole('combobox', { name: 'Line 1 product' }).click();
  await page.getByPlaceholder('Search name, SKU or barcode…').fill(sku);
  await page.getByRole('option').filter({ hasText: sku }).click();
  await page.getByLabel('Line 1 quantity').fill(qty);
  await page.getByRole('button', { name: 'Save & post' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Post' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^INV-/);
  return (await page.getByRole('heading', { level: 1 }).textContent()) ?? '';
}

const totals = (page: Page) => page.getByLabel('Totals');

test('receipt from an invoice: partial payment, statement, aging, void', async ({ page }) => {
  await signIn(page, 'accountant@demo.test');
  const inv = await postSale(page, 'Crescent Textiles', 'GLY-001', '10'); // 3,800 + 18% = 4,484

  await page.getByRole('link', { name: 'Record receipt' }).click();
  await expect(page.getByLabel('Amount received')).toHaveValue('4484.00');
  await expect(page.getByLabel(`Allocate to ${inv}`)).toHaveValue('4484.00');
  await page.getByLabel('Amount received').fill('3,000');
  await page.getByLabel(`Allocate to ${inv}`).fill('3000');
  await page.getByLabel('Method').selectOption('cheque');
  await page.getByLabel('Cheque no.').fill('CHQ-5501');
  await page.getByRole('button', { name: 'Save receipt' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^RCT-\d{4}-\d{6}$/);
  const rct = (await page.getByRole('heading', { level: 1 }).textContent()) ?? '';
  await expect(page.getByText('Allocated', { exact: true }).first()).toBeVisible();

  await page.getByRole('link', { name: inv }).click();
  await expect(page.getByText('Partly paid').first()).toBeVisible();
  await expect(totals(page)).toContainText(/Balance\s*Rs\s*1,484\.00/);
  await expect(page.getByRole('link', { name: new RegExp(rct) })).toBeVisible();

  // statement
  await page.getByRole('link', { name: rct }).click();
  await page.getByRole('link', { name: 'Crescent Textiles' }).click();
  const st = page.getByRole('table', { name: 'Statement of account' });
  await expect(st).toContainText(inv);
  await expect(st).toContainText(rct);
  await expect(st).toContainText('CHQ-5501');
  await expect(st.locator('tfoot')).toContainText('1,484.00 Dr');

  // aging
  await page.goto('/demo/payments/aging');
  await expect(page.getByRole('row').filter({ hasText: 'Crescent Textiles' })).toContainText(
    '1,484.00',
  );

  // void
  await page.goto('/demo/payments');
  await page.goto((await page.getByRole('link', { name: rct }).getAttribute('href')) ?? '');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(rct);
  await page.getByRole('button', { name: 'Void' }).click();
  await page.getByLabel('Reason').fill('Cheque bounced');
  await page.getByRole('dialog').getByRole('button', { name: 'Void' }).click();
  await expect(page.getByText('Void', { exact: true }).first()).toBeVisible();
  await page.getByRole('link', { name: inv }).click();
  await expect(totals(page)).toContainText(/Balance\s*Rs\s*4,484\.00/);
});

test('on-account receipt is allocated later, oldest first', async ({ page }) => {
  await signIn(page, 'accountant@demo.test');
  const inv = await postSale(page, 'Ittehad Chemicals', 'SDA-001', '10'); // 950 + 171 = 1,121
  await page.goto('/demo/payments/new');
  await page.getByRole('combobox', { name: 'Received from' }).click();
  await page.getByPlaceholder('Search name, code or NTN…').fill('Ittehad');
  await page.getByRole('option').filter({ hasText: 'Ittehad' }).click();
  await expect(page.getByRole('table', { name: 'Open invoices' })).toContainText(inv);
  await page.getByLabel('Amount received').fill('500');
  await page.getByRole('button', { name: 'Save receipt' }).click();
  await expect(page.getByText('On account', { exact: true }).first()).toBeVisible();

  await page.getByRole('button', { name: /Allocate 500\.00/ }).click();
  await expect(page.getByRole('dialog').getByLabel(`Allocate to ${inv}`)).toHaveValue('500.00');
  await page.getByRole('dialog').getByRole('button', { name: 'Allocate' }).click();
  await expect(page.getByText('Allocated', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: inv })).toBeVisible();
});

test('sales staff cannot record payments', async ({ page }) => {
  await signIn(page, 'sales@demo.test');
  await page.goto('/demo/payments');
  await expect(page.getByRole('link', { name: 'Record receipt' })).toHaveCount(0);
  await page.goto('/demo/payments/new');
  await expect(page.getByText(/not found/i).first()).toBeVisible();
});
