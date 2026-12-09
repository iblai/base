import { test, expect } from './helpers';

/**
 * Auth journey — verifies the SSO authentication flow.
 *
 * Requires auth.setup.ts to have run first (via the "setup" dependency).
 * The setup saves browser storage state so the user is already logged in.
 */
test.describe('auth journey', () => {
  test('A1 · authenticated user lands on the home page', async ({ page }) => {
    const appHost = process.env.APP_HOST || 'http://localhost:3000';

    await page.goto(appHost);

    // User should reach the home page without being redirected to auth SPA
    await page.waitForURL((url) => url.href.startsWith(appHost + '/'), {
      timeout: 15_000,
    });
    await expect(page).toHaveURL(new RegExp(`^${appHost}`));
  });

  test('A2 · auth tokens are stored in localStorage', async ({ page }) => {
    const appHost = process.env.APP_HOST || 'http://localhost:3000';

    await page.goto(appHost);

    // Wait for the app to finish loading (avoid networkidle — WebKit keeps connections open)
    await page.waitForLoadState('domcontentloaded', { timeout: 15_000 });
    // Give the app a moment to restore localStorage from storage state
    await page.waitForFunction(() => !!window.localStorage.getItem('axd_token'), {
      timeout: 10_000,
    });

    // ibl.ai auth tokens should be present after login
    const axdToken = await page.evaluate(() =>
      window.localStorage.getItem('axd_token'),
    );
    expect(axdToken).toBeTruthy();

    const userData = await page.evaluate(() =>
      window.localStorage.getItem('userData'),
    );
    expect(userData).toBeTruthy();

    const parsed = JSON.parse(userData!);
    expect(parsed).toHaveProperty('user_nicename');
  });

  test('A3 · a session that dies mid-use and is refused 403 signs in again to the same page', async ({ page }) => {
    const app = new URL(process.env.APP_HOST || 'http://localhost:3000').origin;
    await expect(page.getByRole('link', { name: 'Agents' })).toBeVisible({ timeout: 30_000 });

    // The platform refuses a dead session 403 (iblai-platform#3111); only the check answers 401.
    let checks = 0;
    await page.route(
      (url) => url.origin !== app && url.pathname.includes('/api/'),
      (route) => {
        if (route.request().url().includes('/recently-accessed-mentors/')) {
          checks += 1;
          return route.fulfill({ status: 401, json: { detail: 'Invalid token.' } });
        }
        return route.fulfill({ status: 403, json: { detail: 'Invalid token.' } });
      },
    );
    // The sign-in app's refresh, answered here rather than followed.
    await page.route(
      (url) => url.pathname.endsWith('/login/complete'),
      (route) => route.fulfill({ contentType: 'text/html', body: '<p>refresh</p>' }),
    );

    await page.getByRole('link', { name: 'Agents' }).click();
    await page.waitForURL((url) => url.pathname.endsWith('/login/complete'), { timeout: 30_000 });
    const refresh = new URL(page.url());
    expect(refresh.searchParams.get('redirect-to')).toBe(app);
    expect(refresh.searchParams.get('redirect-path')).toBe('/agents');
    expect(checks).toBeGreaterThan(0);
  });
});