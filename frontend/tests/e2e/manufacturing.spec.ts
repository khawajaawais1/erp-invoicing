import { expect, test, type Page } from '@playwright/test';

/** Phase 9: recipe → production → stock & cost → where used → report → reversal. Needs a FRESH seed. */
const PASSWORD = 'Password123!';

async function signIn(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

async function pick(page: Page, combobox: string, sku: string) {
  await page.getByRole('combobox', { name: combobox }).click();
  await page.getByPlaceholder('Search name, SKU or barcode…').fill(sku);
  await page.getByRole('option').filter({ hasText: sku }).click();
}

test('make lacquer thinner from turpentine and hexane, then reverse it', async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page, 'inventory@demo.test');

  // recipe: 100 L thinner = 60 L turpentine (+5% wastage) + 40 L hexane
  await page.goto('/demo/manufacturing/recipes/new');
  await pick(page, 'Product made', 'THN-001');
  await page.getByLabel('One batch makes').fill('100');
  await pick(page, 'Material 1 product', 'MTO-001');
  await page.getByLabel('Material 1 quantity').fill('60');
  await page.getByLabel('Material 1 wastage percent').fill('5');
  await page.getByRole('button', { name: 'Add material' }).click();
  await pick(page, 'Material 2 product', 'HEX-001');
  await page.getByLabel('Material 2 quantity').fill('40');
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Recipe: Lacquer thinner');

  // production of 200 L
  await page.getByRole('link', { name: 'Produce' }).click();
  await expect(page.getByLabel('Product to make')).toHaveValue(/[0-9a-f-]{36}/);
  await page.getByLabel('Quantity to make').fill('200');
  await expect(page.getByLabel('Material 1 quantity used')).toHaveValue('126');
  await expect(page.getByLabel('Material 2 quantity used')).toHaveValue('80');
  await page.getByLabel('Extra cost 1 description').fill('Labour');
  await page.getByLabel('Extra cost 1 amount').fill('1000');
  // 126 × 255 + 80 × 360 = 60,930 + 1,000 = 61,930 → 309.65 per L
  const estimate = page.getByLabel('Estimated cost');
  await expect(estimate).toContainText('60,930.00');
  await expect(estimate).toContainText(/Total\s*Rs\s*61,930\.00/);
  await expect(estimate).toContainText('309.65');
  await page.getByRole('button', { name: 'Save and complete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Complete' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^PRD-\d{4}-\d{6}$/);
  const prd = (await page.getByRole('heading', { level: 1 }).textContent()) ?? '';
  const cost = page.getByLabel('Production cost');
  await expect(cost).toContainText(/Total cost\s*Rs\s*61,930\.00/);
  await expect(cost).toContainText('309.65');

  // where used, from the material's product page
  await page.getByRole('link', { name: 'Mineral turpentine oil' }).click();
  await page.getByRole('link', { name: 'Manufacturing' }).click();
  const used = page.getByRole('table', { name: 'Used in' });
  await expect(used).toContainText('Lacquer thinner');
  await expect(used).toContainText('126 L');

  // the ledger shows the production movements
  await page.goto(`/demo/inventory/movements?q=${prd}`);
  await expect(page.locator('tbody').getByText('Production out').first()).toBeVisible();
  await expect(page.locator('tbody').getByText('Production in').first()).toBeVisible();

  // report
  await page.goto('/demo/reports/production?preset=fy');
  await expect(page.getByRole('row').filter({ hasText: 'Lacquer thinner' })).toContainText(
    '61,930.00',
  );

  // sales staff see production but not its cost, and cannot run it
  await signIn(page, 'sales@demo.test');
  await page.goto('/demo/manufacturing');
  await expect(page.getByRole('link', { name: 'New production' })).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: 'Total cost' })).toHaveCount(0);
  await page.getByText(prd).click();
  await expect(page.getByLabel('Production cost')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Reverse' })).toHaveCount(0);

  // reverse
  await signIn(page, 'inventory@demo.test');
  await page.goto('/demo/manufacturing');
  await page.getByText(prd).click();
  await page.getByRole('button', { name: 'Reverse' }).click();
  await page.getByLabel('Reason').fill('Wrong batch size');
  await page.getByRole('button', { name: 'Reverse production' }).click();
  await expect(page.getByText('Reversed').first()).toBeVisible();
  await expect(page.getByText('Wrong batch size')).toBeVisible();
});
