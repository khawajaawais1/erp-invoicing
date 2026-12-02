import { expect, test, type Page } from '@playwright/test';

/**
 * Phase 4B: PDF, email and FBR submission. Needs a FRESH seed and the mock services:
 *   node tests/e2e/mock-services.mjs
 *   app env: RESEND_API_KEY=re_test EMAIL_FROM="Invoices <inv@example.test>"
 *            RESEND_API_URL=http://127.0.0.1:4010 FBR_API_BASE_URL=http://127.0.0.1:4010
 */
const PASSWORD = 'Password123!';
const MOCK = 'http://127.0.0.1:4010';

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

test.describe.configure({ mode: 'serial' });

test('owner enables FBR sandbox and saves a write-only token', async ({ page }) => {
  await signIn(page, 'owner@demo.test');
  await page.goto('/demo/settings/fbr');
  await expect(page.getByText('Organization NTN is set')).toBeVisible();
  await page.getByLabel('Enable FBR Digital Invoicing').check();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('FBR settings saved')).toBeVisible();
  await page.getByLabel('Sandbox token').fill('sandbox-token-e2e-0001');
  await page.getByRole('button', { name: 'Save token' }).first().click();
  await expect(page.getByText('Saved (ends 0001)')).toBeVisible();
  await expect(page.getByLabel('Sandbox token')).toHaveValue('');
});

test('invoice PDF, email with attachment, and FBR acceptance', async ({ page }) => {
  await signIn(page, 'accountant@demo.test');
  const inv = await postSale(page, 'Paktex Paints', 'SUL-001', '20');

  // PDF
  const pdfLink = page.getByRole('link', { name: 'PDF', exact: true });
  const href = (await pdfLink.getAttribute('href')) ?? '';
  const res = await page.request.get(href);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toBe('application/pdf');
  expect((await res.body()).subarray(0, 5).toString()).toBe('%PDF-');

  // Email
  await page.getByRole('button', { name: 'Email' }).click();
  await expect(page.getByRole('textbox', { name: 'To' })).toHaveValue('accounts@paktex.test');
  await page.getByRole('dialog').getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Email sent')).toBeVisible();
  const mail = (await (await page.request.get(`${MOCK}/last-email`)).json()) as {
    to: string[];
    attachments: { filename: string; bytes: number }[];
  };
  expect(mail.to).toEqual(['accounts@paktex.test']);
  expect(mail.attachments[0]?.filename).toBe(`${inv}.pdf`);
  expect(mail.attachments[0]?.bytes).toBeGreaterThan(1000);

  // FBR
  await page.getByRole('button', { name: 'Submit to FBR' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Validate only' }).click();
  await expect(page.getByText('FBR validation passed')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByText(/Accepted by FBR: 12345678DI\d+/)).toBeVisible();
  await expect(page.getByText(/FBR invoice no\./)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Submit to FBR' })).toHaveCount(0);
  const sent = (await (await page.request.get(`${MOCK}/last-fbr`)).json()) as {
    url: string;
    body: {
      invoiceType: string;
      scenarioId: string;
      items: { hsCode: string; uoM: string; rate: string }[];
    };
  };
  expect(sent.url).toBe('/postinvoicedata_sb');
  expect(sent.body).toMatchObject({
    invoiceType: 'Sale Invoice',
    scenarioId: 'SN001',
    sellerNTNCNIC: '12345678',
    buyerProvince: 'PUNJAB',
  });
  expect(sent.body.items[0]).toMatchObject({ hsCode: '2807.0000', uoM: 'KG', rate: '18%' });

  // PDF still renders with the FBR number
  expect((await page.request.get(href)).status()).toBe(200);
});

test('FBR lists what is missing before submitting', async ({ page }) => {
  await signIn(page, 'accountant@demo.test');
  await postSale(page, 'Lahore Transport', 'SDA-001', '5'); // soda ash has no HS code in the demo data
  await page.getByRole('button', { name: 'Submit to FBR' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByRole('dialog')).toContainText('has no HS code');
});

test('only owners and admins see FBR settings', async ({ page }) => {
  await signIn(page, 'sales@demo.test');
  await page.goto('/demo/settings/fbr');
  await expect(page.getByText(/not found/i).first()).toBeVisible();
});
