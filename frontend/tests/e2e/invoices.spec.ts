import { expect, test, type Page } from '@playwright/test';

/** Phase 4A: invoices, returns, purchases, quotations. Needs a FRESH seed (`pnpm db:reset`). */
const PASSWORD = 'Password123!';

async function signIn(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

async function pickParty(page: Page, label: 'Customer' | 'Supplier', name: string) {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByPlaceholder('Search name, code or NTN…').fill(name);
  await page.getByRole('option').filter({ hasText: name }).click();
}

async function pickProduct(page: Page, line: number, sku: string) {
  await page.getByRole('combobox', { name: `Line ${String(line)} product` }).click();
  await page.getByPlaceholder('Search name, SKU or barcode…').fill(sku);
  await page.getByRole('option').filter({ hasText: sku }).click();
}

async function onHand(page: Page, sku: string) {
  await page.goto(`/demo/inventory?q=${sku}`);
  return page.getByRole('row').filter({ hasText: sku }).first();
}

const totals = (page: Page) => page.getByLabel('Totals');

test('sale: live tax, post, stock moves, then a partial return', async ({ page }) => {
  await signIn(page, 'sales@demo.test');
  await page.goto('/demo/sales/new');
  await pickParty(page, 'Customer', 'Paktex Paints');
  await pickProduct(page, 1, 'CSF-001');
  await expect(page.getByLabel('Line 1 rate')).toHaveValue('165');
  await page.getByLabel('Line 1 quantity').fill('100');
  await expect(totals(page)).toContainText('16,500.00');
  await expect(totals(page)).toContainText('2,970.00');
  await expect(totals(page)).toContainText(/19,470\.00/);

  // Enter on the last row adds a new line
  await page.getByLabel('Line 1 discount').press('Enter');
  await expect(page.getByRole('combobox', { name: 'Line 2 product' })).toBeFocused();
  await page.getByRole('button', { name: 'Remove line 2' }).click();

  await page.getByRole('button', { name: 'Save & post' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Post' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^INV-\d{4}-\d{6}$/);
  const number = (await page.getByRole('heading', { level: 1 }).textContent()) ?? '';
  await expect(page.getByText('Posted', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Edit', exact: true })).toHaveCount(0);

  // Return 40 kg
  await page.getByRole('button', { name: 'Return (credit note)' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Return quantity for Caustic soda flakes').fill('40');
  await dlg.getByRole('button', { name: 'Create draft note' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Draft credit note');
  await expect(totals(page)).toContainText(/7,788\.00/);
  await page.getByRole('button', { name: 'Post' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Post' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^CN-\d{4}-\d{6}$/);
  await expect(
    page.getByRole('link', { name: new RegExp(`Sales invoice ${number}`) }),
  ).toBeVisible();

  // 5000 opening − 100 sold + 40 returned
  await expect(await onHand(page, 'CSF-001')).toContainText('4,940');

  // Listed under credit notes
  await page.goto('/demo/sales?type=credit_note');
  await expect(page.getByRole('row').filter({ hasText: number })).toBeVisible();
});

test('unregistered buyer pays further tax; cancel posts a full credit note', async ({ page }) => {
  await signIn(page, 'accountant@demo.test');
  await page.goto('/demo/sales/new');
  await pickParty(page, 'Customer', 'Rehman Hardware');
  await pickProduct(page, 1, 'SUL-001');
  await page.getByLabel('Line 1 quantity').fill('10');
  await expect(totals(page)).toContainText('Further Tax');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Draft sales invoice');
  await page.getByRole('button', { name: 'Post' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Post' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^INV-/);

  await page.getByRole('button', { name: 'Cancel invoice' }).click();
  await page.getByLabel('Reason').fill('Wrong customer');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel invoice' }).click();
  await expect(page.getByText('Cancelled', { exact: true }).first()).toBeVisible();
  await expect(page.locator('#main').getByText('Wrong customer')).toBeVisible();
  await expect(page.getByRole('link', { name: /Credit note CN-/ })).toBeVisible();
});

test('purchase adds stock; duplicate supplier invoice number is refused', async ({ page }) => {
  await signIn(page, 'inventory@demo.test');
  for (const attempt of [1, 2]) {
    await page.goto('/demo/purchases/new');
    await pickParty(page, 'Supplier', 'Karachi Chemical');
    await page.getByLabel('Supplier invoice no.').fill('KCI-7781');
    await pickProduct(page, 1, 'ACA-001');
    await page.getByLabel('Line 1 quantity').fill('500');
    await page.getByLabel('Line 1 rate').fill('300');
    await page.getByRole('button', { name: 'Save & post' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Post' }).click();
    if (attempt === 1) {
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^PUR-/);
    } else {
      await expect(page.getByText('Already used for this supplier')).toBeVisible();
    }
  }
  // 420 opening + 500 purchased
  await expect(await onHand(page, 'ACA-001')).toContainText('920');
});

test('quotation is issued and converted into a draft invoice', async ({ page }) => {
  await signIn(page, 'sales@demo.test');
  await page.goto('/demo/quotations/new');
  await pickParty(page, 'Customer', 'Crescent Textiles');
  await pickProduct(page, 1, 'GLY-001');
  await page.getByLabel('Line 1 quantity').fill('50');
  await page.getByRole('button', { name: 'Save & issue' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Issue' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^QT-/);
  await page.getByRole('button', { name: 'Convert to invoice' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Convert' }).click();
  await page.waitForURL(/\/sales\/.+\/edit$/);
  await expect(page.getByRole('combobox', { name: 'Line 1 product' })).toContainText('Glycerine');
  await expect(page.getByLabel('Line 1 quantity')).toHaveValue('50');
});

test('viewers can read invoices but not create them', async ({ page }) => {
  await signIn(page, 'viewer@demo.test');
  await page.goto('/demo/sales');
  await expect(page.getByRole('link', { name: 'New invoice' })).toHaveCount(0);
  await page.goto('/demo/sales/new');
  await expect(page.getByText(/not found/i).first()).toBeVisible();
});
