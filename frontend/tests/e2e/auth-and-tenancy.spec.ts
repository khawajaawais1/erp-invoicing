import { expect, test, type Page } from '@playwright/test';

/**
 * Requires local Supabase with a FRESH seed (`pnpm db:reset`) — the invitation test adds
 * other@demo.test to the demo org, so a second run without a reset will fail that test.
 * Seeded users share the password Password123!. Auth actions are rate-limited
 * (20 sign-ins/min per IP): wait a minute between back-to-back runs.
 */
const PASSWORD = 'Password123!';

async function signIn(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

test('unauthenticated users are sent to login with a return path', async ({ page }) => {
  await page.goto('/demo/settings');
  await expect(page).toHaveURL(/\/login\?next=%2Fdemo%2Fsettings/);
});

test('owner signs in, lands on the org dashboard and can switch org', async ({ page }) => {
  await signIn(page, 'owner@demo.test');
  await expect(page).toHaveURL(/\/demo$/);
  await expect(page.getByRole('heading', { name: 'Al-Noor Petroleum' })).toBeVisible();
  await page.getByRole('button', { name: 'Switch organization' }).click();
  await page.getByRole('menuitem', { name: /Rival Traders/ }).click();
  await expect(page).toHaveURL(/\/rival$/);
});

test('a user cannot open another tenant by URL', async ({ page }) => {
  await signIn(page, 'other@demo.test');
  await expect(page).toHaveURL(/\/rival$/);
  await page.goto('/demo');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});

test('viewer sees settings read-only and no invite button', async ({ page }) => {
  await signIn(page, 'viewer@demo.test');
  await page.goto('/demo/settings');
  await expect(
    page.getByText('Only owners and admins can edit organization settings.'),
  ).toBeVisible();
  await page.goto('/demo/settings/members');
  await expect(page.getByRole('button', { name: 'Invite member' })).toHaveCount(0);
});

test('admin invites an existing user who accepts and joins with the invited role', async ({
  page,
  browser,
}) => {
  await signIn(page, 'admin@demo.test');
  await page.goto('/demo/settings/members');
  await page.getByRole('button', { name: 'Invite member' }).click();
  await page.getByLabel('Email').fill('other@demo.test');
  await page.getByLabel('Role').selectOption('sales');
  await page.getByRole('button', { name: 'Send invitation' }).click();
  const link = await page.getByLabel('Invitation link').inputValue();
  expect(link).toMatch(/\/accept-invite\?token=[0-9a-f]{64}$/);

  const ctx = await browser.newContext();
  const invitee = await ctx.newPage();
  await signIn(invitee, 'other@demo.test');
  await invitee.goto(link);
  await expect(invitee.getByRole('heading', { name: 'Join Al-Noor Petroleum' })).toBeVisible();
  await invitee.getByRole('button', { name: 'Accept and join' }).click();
  await expect(invitee).toHaveURL(/\/demo$/);
  await expect(invitee.getByText('Signed in as Sales')).toBeVisible();
  await ctx.close();
});

test('onboarding wizard creates a new organization owned by the user', async ({ page }) => {
  const slug = `e2e-${Date.now().toString(36)}`;
  await signIn(page, 'other@demo.test'); // owns "Other Tenant", so may create another
  await page.goto('/onboarding');
  await page.getByLabel('Business name').fill('E2E Traders');
  await page.getByLabel('Workspace URL').fill(slug);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('NTN').fill('7654321-0');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Invoice prefix').fill('E2E');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Create organization' }).click();
  await expect(page).toHaveURL(new RegExp(`/${slug}$`));
  await expect(page.getByText('Signed in as Owner')).toBeVisible();
});

test('staff who own no organization cannot create one', async ({ page }) => {
  await signIn(page, 'admin@demo.test');
  await page.getByRole('button', { name: /switch organization/i }).click();
  await expect(page.getByRole('menuitem', { name: 'New organization' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto('/onboarding');
  await expect(
    page.getByRole('heading', { name: 'Only owners can create an organization' }),
  ).toBeVisible();
  await expect(page.getByLabel('Business name')).toHaveCount(0);
});
