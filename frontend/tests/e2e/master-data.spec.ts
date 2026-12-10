import { expect, test, type Page } from '@playwright/test';

/** Phase 2: products, packaging, stock, parties, import/export. Needs a FRESH seed (`pnpm db:reset`). */
const PASSWORD = 'Password123!';

async function signIn(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

test('inventory user creates a product with drum packaging and opening stock', async ({ page }) => {
  await signIn(page, 'inventory@demo.test');
  await page.goto('/demo/products/new');
  await page.getByLabel('Name').fill('Ethyl acetate');
  await page.getByLabel('SKU / code').fill('ETA-001');
  await page.getByLabel('Base unit').selectOption({ label: 'L — Liter' });
  await page.getByLabel('Purchase rate').fill('400');
  await page.getByLabel('Sale rate').fill('460');
  await page.getByRole('button', { name: 'Create product' }).click();
  await expect(page).toHaveURL(/\/demo\/products\/[0-9a-f-]{36}\?tab=units$/);

  await page.getByRole('button', { name: 'Add unit' }).click();
  await page
    .getByRole('combobox', { name: 'Unit', exact: true })
    .selectOption({ label: 'drum — Drum' });
  await page.getByLabel('L per drum').fill('180');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('cell', { name: '180 L' })).toBeVisible();

  await page
    .getByRole('navigation', { name: 'Product sections' })
    .getByRole('link', { name: 'Stock' })
    .click();
  await page.getByRole('button', { name: 'Opening stock' }).click();
  await page.getByLabel('Quantity').fill('2');
  await page.getByRole('combobox', { name: 'Unit', exact: true }).selectOption('drum');
  await expect(page.getByText('= 360 L')).toBeVisible();
  // filled in from the purchase rate (400 per L × 180 L)
  await expect(page.getByLabel(/Cost per drum/)).toHaveValue('72000');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('360 L on hand')).toBeVisible();
  await expect(page.getByText(/average cost .*400\.00 per L/)).toBeVisible();
});

test('negative stock is refused', async ({ page }) => {
  await signIn(page, 'inventory@demo.test');
  await page.goto('/demo/inventory');
  await page.getByRole('button', { name: 'Adjust' }).click();
  await page.getByRole('combobox', { name: 'Product' }).click();
  await page.getByPlaceholder('Search name, SKU or barcode…').fill('NIT-001');
  await page.getByRole('option', { name: /Nitric acid/ }).click();
  await page.getByLabel('Quantity').fill('-5');
  await page.getByLabel('Reason').fill('Test');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(/Insufficient stock/)).toBeVisible();
});

test('sales sees products read-only but can add a customer', async ({ page }) => {
  await signIn(page, 'sales@demo.test');
  await page.goto('/demo/products');
  await expect(page.getByRole('link', { name: 'Toluene' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Add product' })).toHaveCount(0);

  await page.goto('/demo/customers/new');
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Lahore Coatings');
  await page.getByLabel('Status').selectOption('registered');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByText('Registered parties need an NTN or STRN')).toBeVisible();
  await page.getByLabel('NTN').fill('8765432-1');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('heading', { name: 'Lahore Coatings' })).toBeVisible();
});

test('CSV import previews errors and imports valid rows', async ({ page }) => {
  await signIn(page, 'admin@demo.test');
  await page.goto('/demo/products/import');
  await page.waitForLoadState('networkidle'); // hydrated: the file input's change handler is attached
  const csv = [
    'Item Code,Product Name,UOM,Sale Price,Cost Price,Category,Packaging,Pack Size,Opening Stock',
    'BUT-001,Butanol,L,"1,250",1100,Solvents,drum,200,400',
    'BAD-001,Broken,barrel,10,5,,,,',
  ].join('\n');
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'products.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await expect(page.getByText('1 ready')).toBeVisible();
  await expect(page.getByText('Unknown unit "barrel"')).toBeVisible();
  await page.getByRole('button', { name: 'Import 1 products' }).click();
  await expect(page.getByText('1 created · 0 updated · 1 opening stock entries')).toBeVisible();
  await page.goto('/demo/products?q=BUT-001');
  await expect(page.getByRole('link', { name: 'Butanol' })).toBeVisible();
  await expect(page.getByText('400 L')).toBeVisible();
});

test('exports are limited to the signed-in tenant', async ({ page }) => {
  await signIn(page, 'owner@demo.test');
  const ok = await page.request.get(
    '/api/export/products?org=10000000-0000-4000-a000-000000000001&format=csv',
  );
  expect(ok.status()).toBe(200);
  const body = await ok.text();
  expect(body).toContain('TOL-001');
  expect(body).not.toContain('RT-001');
  await page.context().clearCookies();
  await signIn(page, 'admin@demo.test');
  const denied = await page.request.get(
    '/api/export/products?org=10000000-0000-4000-a000-000000000002&format=csv',
  );
  expect(denied.status()).toBe(404);
});

test('accountant maintains HS codes in master data', async ({ page }) => {
  await signIn(page, 'accountant@demo.test');
  await page.goto('/demo/master-data?tab=hs-codes');
  await page.getByRole('button', { name: 'Add HS code' }).click();
  await page.getByRole('textbox', { name: 'HS code' }).fill('2905.1300');
  await page.getByLabel('Description').fill('Butan-1-ol');
  await page.getByLabel('Default tax rate %').fill('18');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('cell', { name: '2905.1300' })).toBeVisible();
  await page.goto('/demo/master-data?tab=categories');
  await expect(page.getByRole('button', { name: 'Add category' })).toHaveCount(0);
});
