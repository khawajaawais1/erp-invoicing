import { expect, test, type Page } from '@playwright/test';

/** Phase 6: dashboard and reports. Runs after the document specs (needs posted invoices). */
const PASSWORD = 'Password123!';
const DEMO_ORG = '10000000-0000-4000-a000-000000000001';

async function signIn(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

test('dashboard shows KPIs, a 12-month chart with a table view, and recent invoices', async ({
  page,
}) => {
  await signIn(page, 'accountant@demo.test');
  await page.goto('/demo');
  const kpis = page.getByRole('region', { name: 'Key figures' });
  await expect(kpis).toContainText('Sales');
  await expect(kpis).toContainText('Gross profit');
  await expect(kpis).toContainText('Receivables');
  await expect(
    page.getByRole('img', { name: 'Sales and purchases, last 12 months' }),
  ).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Show as table' }).click();
  await expect(
    page.getByRole('table', { name: 'Monthly sales and purchases' }).getByRole('row'),
  ).toHaveCount(13);
  await page.getByLabel('Period').selectOption('fy');
  await expect(page).toHaveURL(/preset=fy/);
});

test('sales report by product shows profit and exports to Excel', async ({ page }) => {
  await signIn(page, 'accountant@demo.test');
  await page.goto('/demo/reports/sales?group=product&preset=fy');
  const table = page.getByRole('table', { name: 'Sales by product' });
  await expect(table.getByRole('columnheader', { name: 'Gross profit' })).toBeVisible();
  await expect(table).toContainText('Caustic soda flakes');
  await expect(table.locator('tfoot')).toContainText('Total');

  const res = await page.request.get(
    `/api/export/report?org=${DEMO_ORG}&name=sales&group=product&preset=fy&format=csv`,
  );
  expect(res.status()).toBe(200);
  const csv = await res.text();
  expect(csv.split('\n')[0]).toContain('Gross profit');
  expect(csv).toContain('Caustic soda flakes');
});

test('sales staff see revenue but not cost or profit', async ({ page }) => {
  await signIn(page, 'sales@demo.test');
  await page.goto('/demo');
  await expect(page.getByRole('region', { name: 'Key figures' })).not.toContainText('Gross profit');
  await expect(page.getByRole('region', { name: 'Key figures' })).not.toContainText('Stock value');
  await page.goto('/demo/reports/sales?group=product&preset=fy');
  const table = page.getByRole('table', { name: 'Sales by product' });
  await expect(table.getByRole('columnheader', { name: 'Value excl. tax' })).toBeVisible();
  await expect(table.getByRole('columnheader', { name: 'Gross profit' })).toHaveCount(0);
  const csv = await (
    await page.request.get(
      `/api/export/report?org=${DEMO_ORG}&name=sales&group=product&preset=fy&format=csv`,
    )
  ).text();
  expect(csv.split('\n')[0]).not.toContain('Cost');
});

test('sales tax report: output vs input and invoice-wise detail', async ({ page }) => {
  await signIn(page, 'accountant@demo.test');
  await page.goto('/demo/reports/sales-tax?preset=fy');
  await expect(page.getByText('Output sales tax (on sales)')).toBeVisible();
  const summary = page.getByRole('table', { name: 'Sales tax summary' });
  await expect(summary).toContainText('Output (sales)');
  await expect(summary).toContainText('Input (purchases)');
  await expect(page.getByRole('table', { name: 'Sales tax detail — sales' })).toContainText('INV-');
  await page.goto('/demo/reports/sales-tax?preset=fy&detail=purchases');
  await expect(page.getByRole('table', { name: 'Sales tax detail — purchases' })).toContainText(
    'PUR-',
  );
});

test('stock valuation, movement and slow-moving views', async ({ page }) => {
  await signIn(page, 'inventory@demo.test');
  await page.goto('/demo/reports/stock');
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('table', { name: /Stock valuation as of/ })).toContainText(
    'Caustic soda flakes',
  );
  await page.getByRole('textbox', { name: 'As of' }).fill('2026-07-01');
  await expect(page).toHaveURL(/asOf=2026-07-01/);
  await expect(page.getByRole('table', { name: 'Stock valuation as of 2026-07-01' })).toContainText(
    'Caustic soda flakes',
  );
  await page.goto('/demo/reports/stock?view=movement&preset=fy');
  await expect(page.getByRole('table', { name: 'Stock movement' })).toBeVisible();
  await page.goto('/demo/reports/stock?view=slow');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Stock reports');
});

test('report exports refuse other organizations', async ({ page }) => {
  await signIn(page, 'accountant@demo.test');
  await page.goto('/demo');
  const res = await page.request.get(
    '/api/export/report?org=00000000-0000-4000-a000-000000000999&name=sales&format=csv',
  );
  expect(res.status()).toBe(404);
});
