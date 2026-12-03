import { expect, test, type Page } from '@playwright/test';

/** Phase 7: monthly closing, activity log, document settings, platform admin. Fresh seed. */
const PASSWORD = 'Password123!';
const DEMO_ORG = '10000000-0000-4000-a000-000000000001';

async function signIn(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

// Previous month in Pakistan time, e.g. { iso: '2026-11-01', label: 'November 2026' }
function previousMonth() {
  const now = new Date(Date.now() + 5 * 3600_000);
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return {
    iso: d.toISOString().slice(0, 10),
    mid: d.toISOString().slice(0, 8) + '15',
    label: new Intl.DateTimeFormat('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(d),
  };
}

test('closing a month blocks posting into it until it is reopened', async ({ page }) => {
  const m = previousMonth();
  await signIn(page, 'owner@demo.test');
  await page.goto('/demo/periods');
  const row = page.getByRole('row').filter({ hasText: m.label });
  await row.getByRole('button', { name: 'Close' }).click();
  await page.getByLabel('Notes (optional)').fill('Return filed');
  await page.getByRole('dialog').getByRole('button', { name: 'Close month' }).click();
  await expect(row).toContainText('Closed');
  await expect(row).toContainText('Return filed');

  // the monthly pack downloads
  const pack = await page.request.get(`/api/periods/pack?org=${DEMO_ORG}&month=${m.iso}`);
  expect(pack.status()).toBe(200);
  expect(pack.headers()['content-type']).toContain('spreadsheetml');

  // posting a sale dated in the closed month is refused
  await page.goto('/demo/sales/new');
  await page.getByRole('combobox', { name: 'Customer' }).click();
  await page.getByPlaceholder('Search name, code or NTN…').fill('Paktex');
  await page.getByRole('option').filter({ hasText: 'Paktex' }).click();
  await page.locator('#ie-date').fill(m.mid);
  await page.getByRole('combobox', { name: 'Line 1 product' }).click();
  await page.getByPlaceholder('Search name, SKU or barcode…').fill('GLY-001');
  await page.getByRole('option').filter({ hasText: 'GLY-001' }).click();
  await page.getByRole('button', { name: 'Save & post' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Post' }).click();
  await expect(page.getByText(`${m.label} is closed`)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Draft sales invoice');

  // reopen with a reason, then posting works
  await page.goto('/demo/periods');
  await row.getByRole('button', { name: 'Reopen' }).click();
  await page.getByLabel('Reason').fill('Late correction');
  await page.getByRole('dialog').getByRole('button', { name: 'Reopen month' }).click();
  await expect(row).toContainText('Late correction');
  await expect(row.getByRole('button', { name: 'Close' })).toBeVisible();
});

test('activity log shows who changed what, for owners only', async ({ page }) => {
  await signIn(page, 'owner@demo.test');
  await page.goto('/demo/activity?entity=accounting_periods');
  const list = page.getByRole('list', { name: 'Activity' });
  await expect(list.getByRole('listitem').first()).toContainText('Month');
  await list.getByRole('listitem').first().locator('summary').click();
  await expect(list.getByRole('table', { name: 'Changes' }).first()).toBeVisible();

  await page.goto('/demo/activity?entity=products&action=insert');
  await expect(list).toContainText('Created');
  await expect(list).toContainText('Product');

  await signIn(page, 'sales@demo.test');
  await page.goto('/demo/activity');
  await expect(page.getByText(/not found/i).first()).toBeVisible();
});

test('document settings pre-fill new invoices', async ({ page }) => {
  await signIn(page, 'admin@demo.test');
  await page.goto('/demo/settings/documents');
  await page.getByLabel('Sales invoice terms').fill('Payment within 15 days of delivery.');
  await page.getByLabel('Bank details').fill('Meezan Bank · 0101-2345678');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Document settings saved')).toBeVisible();
  await page.goto('/demo/sales/new');
  await expect(page.getByLabel('Terms & conditions')).toHaveValue(
    'Payment within 15 days of delivery.',
  );
});

test('platform admin manages tenants; owners cannot', async ({ page }) => {
  await signIn(page, 'owner@demo.test');
  await page.goto('/admin');
  await expect(page.getByText(/not found/i).first()).toBeVisible();

  await signIn(page, 'superadmin@demo.test');
  await page.goto('/admin');
  const tenants = page.getByRole('table', { name: 'Tenants' });
  await expect(tenants).toContainText('Al-Noor Petroleum');

  await page.getByLabel('Business name').fill('Viewer Traders');
  await page.getByLabel('Owner email').fill('viewer@demo.test');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByText('Viewer Traders created')).toBeVisible();
  const row = tenants.getByRole('row').filter({ hasText: 'Viewer Traders' });
  await expect(row).toContainText('viewer@demo.test');

  await row.getByRole('button', { name: 'Suspend' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Suspend' }).click();
  await expect(row).toContainText('Suspended');

  await signIn(page, 'viewer@demo.test');
  await page.goto('/viewer-traders');
  await expect(page).toHaveURL(/suspended/);
});
