import { type Page } from '@playwright/test';
import { test, expect } from './helpers';

/**
 * Pages journey — every page the other journeys do not open, as the admin
 * (who starts in Admin mode): each stays on its route and shows the SDK panel
 * it mounts. One checkpoint per page, so `pnpm e2e:coverage` sees them all.
 */
const appHost = process.env.APP_HOST || 'http://localhost:3000';

async function open(page: Page, path: string) {
  await page.goto(`${appHost}${path}`);
  await expect(page).toHaveURL((url) => url.pathname === path, { timeout: 15_000 });
}

/** A credits 402 as the page receives it, without spending credits. */
async function reportOutOfCredits(page: Page) {
  await page.evaluate(() => {
    document.dispatchEvent(
      new CustomEvent('creditsexhausted', {
        detail: { type: 'credits.exhausted', audience: 'admin', error: 'Insufficient balance' },
        bubbles: true,
        composed: true,
      }),
    );
  });
}

/** The organization on Max, and four plans to pick from: change mode on any test organization. */
async function stubMaxPlan(page: Page) {
  await page.route(
    (url) => url.pathname.endsWith('/api/billing/account/'),
    (route) => {
      if (route.request().method() !== 'GET') return route.continue();
      const org = new URL(route.request().url()).searchParams.get('platform_key') ?? '';
      return route.fulfill({
        json: {
          has_credits: false,
          account_id: 'e2e',
          available_credits: '0',
          auto_recharge_enabled: false,
          auto_recharge_threshold_usd: '0',
          auto_recharge_amount_usd: '0',
          auto_recharge_last_triggered_at: '',
          auto_recharge_spending_limit_usd: '0',
          auto_recharge_total_charged_usd: '0',
          auto_recharge_period_started_at: '',
          auto_recharge_period_ends_at: '',
          platform_key: org,
          has_payment_method: true,
          can_use_auto_recharge: true,
          current_plan: 'Max',
          plan_key: 'max',
          plan_name: 'Max',
          free_trial: false,
          pricing_table: { pricing_table_id: '', pricing_table_js: '', publishable_key: '' },
        },
      });
    },
  );
  await page.route(
    (url) => url.pathname.endsWith('/stripe/pricing-page-session/'),
    (route) =>
      route.fulfill({
        json: {
          client_reference_id: 'e2e',
          plans: (['free', 'premium', 'max', 'ultra'] as const).map((key, i) => ({
            key,
            checkout_url: `https://checkout.invalid/${key}`,
            price_amount: [0, 20, 100, 200][i],
            price_currency: 'usd',
            price_interval: 'month',
            price_interval_count: 1,
          })),
        },
      }),
  );
}

test.describe('pages journey', () => {
  test('K1 · /account shows the organization settings', async ({ page }) => {
    await open(page, '/account');
    await expect(page.locator('nav[aria-label="Organization settings"]')).toBeVisible({ timeout: 30_000 });
  });

  test('K2 · /notifications shows the notification center', async ({ page }) => {
    await open(page, '/notifications');
    await expect(page.getByText('Loading notifications...')).toHaveCount(0, { timeout: 30_000 });
    await expect(page.locator('.rounded-lg.border').getByText(/notification/i).first()).toBeVisible({ timeout: 30_000 });
  });

  test('K3 · /admin/analytics/users opens inside the analytics tab strip', async ({ page }) => {
    await open(page, '/admin/analytics/users');
    await expect(page.getByText('Transcripts').first()).toBeVisible({ timeout: 30_000 });
  });

  test('K4 · /admin/analytics/topics opens inside the analytics tab strip', async ({ page }) => {
    await open(page, '/admin/analytics/topics');
    await expect(page.getByText('Transcripts').first()).toBeVisible({ timeout: 30_000 });
  });

  test('K5 · /admin/analytics/transcripts opens inside the analytics tab strip', async ({ page }) => {
    await open(page, '/admin/analytics/transcripts');
    await expect(page.getByText('Topics').first()).toBeVisible({ timeout: 30_000 });
  });

  test('K6 · /admin/analytics/financial opens inside the analytics tab strip', async ({ page }) => {
    await open(page, '/admin/analytics/financial');
    await expect(page.getByText('Transcripts').first()).toBeVisible({ timeout: 30_000 });
  });

  test('K7 · /admin/analytics/reports opens inside the analytics tab strip', async ({ page }) => {
    await open(page, '/admin/analytics/reports');
    await expect(page.getByText('Transcripts').first()).toBeVisible({ timeout: 30_000 });
  });

  test('K8 · /admin/billing mounts the account panel', async ({ page }) => {
    await open(page, '/admin/billing');
    // The SDK shows its Billing tab (Plan & Credits) only to organizations with
    // billing enabled; elsewhere the panel opens on Organization.
    await expect(page.locator('nav[aria-label="Organization settings"]')).toBeVisible({ timeout: 30_000 });
  });

  test('K9 · /admin/memory shows the memory panel', async ({ page }) => {
    await open(page, '/admin/memory');
    await expect(page.getByText(/global memories|shared memory/i).first()).toBeVisible({ timeout: 30_000 });
  });

  /**
   * Every out-of-credits path (the chat's `reportCreditsExhausted`, a REST 402,
   * an embedded agent) reaches `CreditExhaustionHandler` as the
   * `creditsexhausted` event, so dispatching it by hand runs the admin's branch
   * on any organization without spending credits: the plan picker on the page,
   * never a jump to Billing.
   */
  test('K10 · out of credits, an admin gets the plan picker on the page they are on', async ({ page }) => {
    await open(page, '/');
    await reportOutOfCredits(page);
    await expect(page.getByRole('dialog', { name: /(choose|change) your plan/i })).toBeVisible({ timeout: 30_000 });
    expect(new URL(page.url()).pathname).toBe('/');
  });

  test('K11 · an admin on a plan gets Change Your Plan; Add One-Time Credits opens Billing', async ({ page }) => {
    await stubMaxPlan(page);
    await open(page, '/');
    await reportOutOfCredits(page);
    const picker = page.getByRole('dialog', { name: /change your plan/i });
    await expect(picker).toBeVisible({ timeout: 30_000 });
    await expect(picker.getByText('Current Plan')).toBeVisible({ timeout: 30_000 });
    await picker.getByRole('button', { name: 'Add One-Time Credits' }).click();
    await expect(page).toHaveURL((url) => url.pathname === '/admin/billing', { timeout: 15_000 });
    await expect(picker).toHaveCount(0);
  });

  test('K12 · from User mode, Add One-Time Credits turns Admin mode on and stays on Billing', async ({ page }) => {
    await stubMaxPlan(page);
    await open(page, '/');
    const adminSwitch = page.getByRole('switch', { name: /admin mode/i });
    await adminSwitch.click();
    await expect(adminSwitch).not.toBeChecked();
    await reportOutOfCredits(page);
    const picker = page.getByRole('dialog', { name: /change your plan/i });
    await picker.getByRole('button', { name: 'Add One-Time Credits' }).click({ timeout: 30_000 });
    await expect(adminSwitch).toBeChecked();
    // The account panel mounting proves the admin area's guard did not send them home.
    await expect(page.locator('nav[aria-label="Organization settings"]')).toBeVisible({ timeout: 30_000 });
    expect(new URL(page.url()).pathname).toBe('/admin/billing');
  });

  test('K13 · an admin whose plan cannot be read goes to Billing instead of a picker', async ({ page }) => {
    await page.route(
      (url) => url.pathname.endsWith('/api/billing/account/'),
      (route) =>
        route.request().method() === 'GET'
          ? route.fulfill({ status: 500, json: { detail: 'e2e' } })
          : route.continue(),
    );
    await open(page, '/');
    await reportOutOfCredits(page);
    await expect(page).toHaveURL((url) => url.pathname === '/admin/billing', { timeout: 30_000 });
    await expect(page.getByRole('dialog', { name: /(choose|change) your plan/i })).toHaveCount(0);
  });
});
