import { expect, test, type Page } from '@playwright/test';

/** A4 / thermal receipt / price stickers, and the receipt + sticker settings. Needs a FRESH seed. */
const PASSWORD = 'Password123!';

async function signIn(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

const mediaBoxes = (pdf: string) =>
  [...pdf.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ]);

test('an invoice prints as A4, as a thermal receipt and as price stickers', async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page, 'owner@demo.test');

  // 3 L of one item, 2 L of another
  await page.goto('/demo/sales/new');
  await page.getByRole('combobox', { name: 'Customer' }).click();
  await page.getByPlaceholder('Search name, code or NTN…').fill('Model Town Fuel');
  await page.getByRole('option').filter({ hasText: 'Model Town Fuel' }).click();
  for (const [i, sku, qty] of [
    [1, 'ACE-001', '3'],
    [2, 'XYL-001', '2'],
  ] as const) {
    if (i > 1) await page.getByRole('button', { name: 'Add line' }).click();
    await page.getByRole('combobox', { name: `Line ${String(i)} product` }).click();
    await page.getByPlaceholder('Search name, SKU or barcode…').fill(sku);
    await page.getByRole('option').filter({ hasText: sku }).click();
    await page.getByLabel(`Line ${String(i)} quantity`).fill(qty);
  }
  await page.getByRole('button', { name: 'Save & post' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Post' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^INV-/);

  await page.getByRole('button', { name: 'Print' }).click();
  const menu = page.getByRole('menu');
  const href = async (name: string) =>
    (await menu.getByRole('menuitem', { name }).getAttribute('href')) ?? '';
  const a4 = await href('A4 invoice');
  const receipt = await href('Receipt (thermal printer)');
  const perItem = await href('Price stickers: one per item');
  const perUnit = await href('Price stickers: one per unit sold');
  await page.keyboard.press('Escape');

  const get = async (url: string) => {
    const r = await page.request.get(url);
    expect(r.status()).toBe(200);
    expect(r.headers()['content-type']).toBe('application/pdf');
    return (await r.body()).toString('latin1');
  };
  expect(mediaBoxes(await get(a4))[0]?.[0]).toBeCloseTo(595.28, 1); // A4
  expect(mediaBoxes(await get(receipt))[0]?.[0]).toBeCloseTo(226.77, 1); // 80 mm
  const items = mediaBoxes(await get(perItem));
  expect(items).toHaveLength(2);
  expect(items[0]?.[0]).toBeCloseTo(141.73, 1); // 50 × 25 mm
  expect(items[0]?.[1]).toBeCloseTo(70.87, 1);
  expect(mediaBoxes(await get(perUnit))).toHaveLength(5);

  // switch to 58 mm receipts and 60 × 40 stickers
  await page.goto('/demo/settings/documents');
  await page.getByLabel('Receipt printer paper').selectOption('58');
  await page.getByLabel('Sticker size').selectOption('60x40');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Document settings saved')).toBeVisible();
  expect(mediaBoxes(await get(receipt))[0]?.[0]).toBeCloseTo(164.41, 1);
  expect(mediaBoxes(await get(perItem))[0]?.[1]).toBeCloseTo(113.39, 1);
});
