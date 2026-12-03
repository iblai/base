import { type Page } from '@playwright/test';
import { test, expect } from './helpers';
import fs from 'node:fs';

/**
 * API journey — the app's own /api/admin/* routes, called the way the browser
 * calls them (the session token as `Authorization: Token …`): the admin gets
 * answers, bad input gets 400, a member gets 403. Nothing is created: the only
 * admin POST sends an empty name, which the route refuses before calling the
 * platform. /api/html-preview, the page the chat's canvas runs HTML files in,
 * needs no session and is checked for its headers alone.
 */
const appHost = process.env.APP_HOST || 'http://localhost:3000';

/** The signed-in session's token, read from the page; never logged. */
async function headersOf(page: Page) {
  await page.goto(appHost);
  await page.waitForFunction(() => !!localStorage.getItem('dm_token'), { timeout: 30_000 });
  const token = await page.evaluate(() => localStorage.getItem('dm_token'));
  return { Authorization: `Token ${token}` };
}

/** The member's token from the state auth.setup.ts saved, or null without a member account. */
function memberHeaders(browserName: string) {
  const file = `playwright/.auth/member-${browserName}.json`;
  if (!fs.existsSync(file)) return null;
  const state = JSON.parse(fs.readFileSync(file, 'utf8')) as { origins: { origin: string; localStorage: { name: string; value: string }[] }[] };
  const token = state.origins.find((o) => o.origin === appHost)?.localStorage.find((e) => e.name === 'dm_token')?.value;
  return token ? { Authorization: `Token ${token}` } : null;
}

test.describe('api journey', () => {
  test('R1 · the admin lists the agents through /api/admin/agents', async ({ page }) => {
    const res = await page.request.get(`${appHost}/api/admin/agents`, { headers: await headersOf(page) });
    expect(res.status()).toBe(200);
    expect(Array.isArray((await res.json()).agents)).toBe(true);
  });

  test('R2 · creating an agent without a name is refused with 400', async ({ page }) => {
    const res = await page.request.post(`${appHost}/api/admin/agents`, { headers: await headersOf(page), data: { name: '' } });
    expect(res.status()).toBe(400);
  });

  test("R3 · the admin reads a member's metadata through /api/admin/user-metadata", async ({ page }) => {
    const member = (process.env.PLAYWRIGHT_MEMBER_USERNAME || '').split('@')[0];
    test.skip(!member, 'no member account in e2e/.env.development: pnpm e2e:accounts creates one');
    const res = await page.request.get(`${appHost}/api/admin/user-metadata?username=${member}`, { headers: await headersOf(page) });
    expect(res.status()).toBe(200);
    expect(typeof (await res.json())).toBe('object');
  });

  test('R4 · reading metadata without a username is refused with 400', async ({ page }) => {
    const res = await page.request.get(`${appHost}/api/admin/user-metadata`, { headers: await headersOf(page) });
    expect(res.status()).toBe(400);
  });

  test('R5 · a member is refused with 403', async ({ page, browserName }) => {
    const headers = memberHeaders(browserName);
    test.skip(!headers, 'no member session saved by auth.setup.ts');
    const res = await page.request.post(`${appHost}/api/admin/agents`, { headers: headers!, data: { name: 'never created' } });
    expect(res.status()).toBe(403);
  });

  // The canvas runs an HTML file only when this answer's policy is exactly the
  // SDK's; otherwise it shows the file's code. The middleware's policy must not
  // reach it either: replacing it (production) or riding beside it report-only
  // (`next dev`) both mean the middleware matches a path it must leave alone.
  test('R6 · /api/html-preview answers with the preview policy alone, never stored', async ({ page }) => {
    // Imported here, not at the top: Playwright loads specs as CommonJS, and
    // this entry's CommonJS build cannot be required from them.
    const { HTML_PREVIEW_CSP } = await import('@iblai/iblai-js/security');
    const res = await page.request.get(`${appHost}/api/html-preview`);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-security-policy']).toBe(HTML_PREVIEW_CSP);
    expect(res.headers()['content-security-policy-report-only']).toBeUndefined();
    expect(res.headers()['cache-control']).toBe('no-store');
  });
});
