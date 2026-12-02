import { expect, test, type Page } from '@playwright/test';

/** Phase 3: tax rules and calculator. Needs a FRESH seed (`pnpm db:reset`). */
const PASSWORD = 'Password123!';

async function signIn(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

async function pick(page: Page, sku: string) {
  await page.getByRole('combobox', { name: 'Product' }).click();
  await page.getByPlaceholder('Search name, SKU or barcode…').fill(sku);
  await page.getByRole('option').filter({ hasText: sku }).click();
}

const breakdown = (page: Page) => page.getByRole('table', { name: 'Tax breakdown' });

test('calculator applies further tax only to unregistered buyers', async ({ page }) => {
  await signIn(page, 'accountant@demo.test');
  await page.goto('/demo/tax');
  await expect(page.getByText('Everything (default)').first()).toBeVisible();
  await pick(page, 'TOL-001');
  await page.getByLabel('Quantity').fill('10');
  await page.getByRole('button', { name: 'Calculate' }).click();
  await expect(breakdown(page)).toContainText('Sales Tax');
  await expect(breakdown(page)).not.toContainText('Further Tax');
  await expect(breakdown(page)).toContainText(/4,130\.00/);

  await page.getByLabel('Buyer').selectOption('unregistered');
  await page.getByRole('button', { name: 'Calculate' }).click();
  await expect(breakdown(page)).toContainText('Further Tax');
  await expect(breakdown(page)).toContainText(/4,270\.00/);

  await page.getByLabel('Price includes tax').check();
  await page.getByRole('button', { name: 'Calculate' }).click();
  await expect(breakdown(page)).toContainText(/3,500\.00/); // line total = the price entered
});

test('per-liter levy is charged on kerosene sold by the IBC tank', async ({ page }) => {
  await signIn(page, 'accountant@demo.test');
  await page.goto('/demo/tax');
  await pick(page, 'KER-001');
  await page.getByRole('combobox', { name: 'Unit' }).selectOption('ibc');
  await expect(page.getByLabel('Price per ibc')).toHaveValue('255000');
  await page.getByRole('button', { name: 'Calculate' }).click();
  await expect(breakdown(page)).toContainText('Petroleum Levy');
  await expect(breakdown(page)).toContainText(/70,000\.00/);
  await expect(breakdown(page)).toContainText(/370,900\.00/);
});

test("a rate change from a future date keeps today's rate", async ({ page }) => {
  await signIn(page, 'accountant@demo.test');
  await page.goto('/demo/tax');
  const stCard = page.locator('[data-slot=card]').filter({ hasText: 'Sales Tax' }).first();
  await stCard
    .getByRole('row')
    .filter({ hasText: 'Everything (default)' })
    .getByRole('button', { name: 'Rule actions' })
    .click();
  await page.getByRole('menuitem', { name: 'New rate from…' }).click();
  await page.getByLabel('New rate starts on').fill('2027-07-01');
  await page.getByLabel('New rate %').fill('19');
  await page.getByRole('button', { name: 'Apply new rate' }).click();
  await expect(stCard.getByText('Upcoming')).toBeVisible();
  await expect(stCard.getByRole('cell', { name: '19%' })).toBeVisible();

  await pick(page, 'TOL-001');
  await page.getByLabel('Quantity').fill('10');
  await page.getByRole('button', { name: 'Calculate' }).click();
  await expect(breakdown(page)).toContainText(/4,130\.00/);
  await page.getByLabel('Date').fill('2027-07-01');
  await page.getByRole('button', { name: 'Calculate' }).click();
  await expect(breakdown(page)).toContainText(/4,165\.00/);
});

test('sales staff can use the calculator but not edit rules', async ({ page }) => {
  await signIn(page, 'sales@demo.test');
  await page.goto('/demo/tax');
  await expect(page.getByRole('button', { name: 'Add rule' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Calculate' })).toBeVisible();
});
