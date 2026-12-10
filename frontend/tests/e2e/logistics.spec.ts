import { expect, test, type Page } from '@playwright/test';

/** Phase 5 + Operations role + cost hiding. Needs a FRESH seed. */
const PASSWORD = 'Password123!';

async function signIn(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

/** Operations can raise and post a sales invoice; returns its number. */
async function postedSale(page: Page, customer: string, sku: string, qty: string) {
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
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^INV-\d{4}-\d{6}$/);
  return (await page.getByRole('heading', { level: 1 }).textContent()) ?? '';
}

test('operations plans, dispatches and completes a delivery trip', async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page, 'ops@demo.test');
  const inv1 = await postedSale(page, 'Model Town Fuel', 'ACE-001', '500');
  const inv2 = await postedSale(page, 'Sheikhupura Dyeing', 'XYL-001', '1000');

  // a vehicle of our own
  await page.goto('/demo/logistics/vehicles');
  await page.getByRole('button', { name: 'Add vehicle' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Registration no.').fill('lea-42');
  await dlg.getByLabel('Type').selectOption('pickup');
  await dlg.getByLabel('Capacity (litres)').fill('1000');
  await dlg.getByLabel('Usual driver').fill('Bashir');
  await dlg.getByRole('button', { name: 'Save vehicle' }).click();
  await expect(page.getByRole('table', { name: 'Vehicles' })).toContainText('LEA-42');

  // plan: tanker, two invoices, fuel
  await page.goto('/demo/logistics/trips/new');
  await page.getByLabel('Vehicle').selectOption({ label: 'LES-1234 · 6,000 L' });
  await expect(page.getByLabel('Driver', { exact: true })).toHaveValue('Aslam Khan');
  await page.getByLabel('Route').fill('Lahore ring road');
  const search = page.getByLabel('Search invoices to load');
  for (const n of [inv1, inv2]) {
    await search.fill(n);
    await page.getByRole('button', { name: `Add ${n}` }).click();
  }
  await expect(page.getByRole('list', { name: 'Stops' }).getByRole('listitem')).toHaveCount(2);
  await expect(page.getByLabel('Trip load')).toContainText('1,500 L of 6,000 L (25%)');
  await page.getByLabel('Expense 1 litres').fill('40');
  await page.getByLabel('Expense 1 amount').fill('12000');
  await page.getByRole('button', { name: 'Plan trip' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^TRP-\d{4}-\d{6}$/);
  const trip = (await page.getByRole('heading', { level: 1 }).textContent()) ?? '';
  const tripUrl = page.url();
  await expect(page.getByText('Planned').first()).toBeVisible();

  // dispatch
  await page.getByRole('button', { name: 'Dispatch' }).click();
  await page.getByLabel('Odometer at start (km)').fill('1000');
  await page.getByRole('dialog').getByRole('button', { name: 'Dispatch' }).click();
  await expect(page.getByText('On the road').first()).toBeVisible();

  // deliveries
  const rows = page.getByRole('table', { name: 'Deliveries' }).locator('tbody tr');
  await rows
    .nth(0)
    .getByRole('button', { name: /delivered$/ })
    .first()
    .click();
  await page.getByLabel('Received by').fill('Rauf');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(rows.nth(0)).toContainText('Rauf');
  await rows
    .nth(1)
    .getByRole('button', { name: /not delivered$/ })
    .click();
  await page.getByLabel('Reason').fill('Gate closed');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(rows.nth(1)).toContainText('Gate closed');

  // complete
  await page.getByRole('button', { name: 'Complete trip' }).click();
  await page.getByLabel('Odometer at end (km)').fill('1100');
  await page.getByRole('dialog').getByRole('button', { name: 'Complete trip' }).click();
  await expect(page.getByText('Completed').first()).toBeVisible();
  await expect(page.getByText('(100 km)')).toBeVisible();
  await expect(page.getByLabel('Trip expenses')).toContainText('12,000.00');

  // report
  await page.goto('/demo/reports/deliveries?preset=fy');
  const row = page.getByRole('row').filter({ hasText: 'LES-1234' });
  await expect(row).toContainText('12,000.00');

  // sales staff: follow deliveries, but no expenses, no purchases, no cost
  await signIn(page, 'sales@demo.test');
  await page.goto('/demo/logistics/trips');
  await expect(page.getByText(trip)).toBeVisible();
  await page.goto(tripUrl);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(trip);
  await expect(page.getByLabel('Trip expenses')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Expenses' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Purchases' })).toHaveCount(0);
  await page.goto('/demo/purchases');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await page.goto('/demo/reports/deliveries?preset=fy');
  await expect(page.getByRole('columnheader', { name: 'Expenses' })).toHaveCount(0);
});

test('invite dialog explains the Operations role', async ({ page }) => {
  await signIn(page, 'owner@demo.test');
  await page.goto('/demo/settings/members');
  await page
    .getByRole('button', { name: /Invite/ })
    .first()
    .click();
  await page.getByLabel('Role').selectOption('operations');
  await expect(page.getByRole('dialog')).toContainText('No payments, tax rules, users or settings');
});
