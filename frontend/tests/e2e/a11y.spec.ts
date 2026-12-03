import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Automated accessibility scan (axe-core, WCAG 2.1 A/AA) of the main screens. */
const PASSWORD = 'Password123!';

async function signIn(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

async function scan(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  const r = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const serious = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const report = serious.map(
    (v) =>
      `${path} · ${v.id} (${v.impact ?? ''}): ${v.help} → ${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(' '))
        .join(' | ')}`,
  );
  return report;
}

test('public pages have no serious accessibility violations', async ({ page }) => {
  const all = [
    ...(await scan(page, '/login')),
    ...(await scan(page, '/signup')),
    ...(await scan(page, '/forgot-password')),
  ];
  expect(all, all.join('\n')).toEqual([]);
});

test('main app screens have no serious accessibility violations', async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, 'owner@demo.test');
  const pages = [
    '/demo',
    '/demo/products',
    '/demo/products/new',
    '/demo/inventory',
    '/demo/customers',
    '/demo/sales',
    '/demo/sales/new',
    '/demo/quotations',
    '/demo/purchases',
    '/demo/payments',
    '/demo/payments/new',
    '/demo/payments/aging',
    '/demo/tax',
    '/demo/logistics/trips',
    '/demo/logistics/trips/new',
    '/demo/logistics/vehicles',
    '/demo/reports/deliveries',
    '/demo/manufacturing',
    '/demo/manufacturing/recipes',
    '/demo/manufacturing/recipes/new',
    '/demo/manufacturing/new',
    '/demo/reports/production',
    '/demo/reports',
    '/demo/reports/sales-tax',
    '/demo/reports/stock',
    '/demo/periods',
    '/demo/activity',
    '/demo/settings',
    '/demo/settings/members',
    '/demo/settings/documents',
    '/demo/settings/fbr',
  ];
  const all: string[] = [];
  for (const p of pages) all.push(...(await scan(page, p)));
  expect(all, all.join('\n')).toEqual([]);
});

test('dark mode keeps sufficient contrast', async ({ page }) => {
  await signIn(page, 'owner@demo.test');
  await page.emulateMedia({ colorScheme: 'dark' });
  const all = [
    ...(await scan(page, '/demo')),
    ...(await scan(page, '/demo/sales/new')),
    ...(await scan(page, '/demo/reports/sales-tax')),
  ];
  expect(all, all.join('\n')).toEqual([]);
});
