import { expect, Page, test } from '@playwright/test';
const PASSWORD = process.env.E2E_PASSWORD ?? 'demo-password-1', SHOTS = process.env.SHOTS;
const shot = async (p: Page, n: string) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${n}.png` }); };
async function login(p: Page, who = 'admin') {
  await p.goto('/login'); await p.getByLabel('Email').fill(`${who}@rescue.demo`); await p.getByLabel('Password').fill(PASSWORD); await p.getByRole('button', { name: 'Sign in' }).click(); await expect(p.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
}
test('protected pages send visitors to sign in, and a wrong password is explained', async ({ page }) => {
  await page.goto('/dashboard'); await expect(page).toHaveURL(/login/); await shot(page, 'login');
  await page.getByLabel('Email').fill('admin@rescue.demo'); await page.getByLabel('Password').fill('wrong'); await page.getByRole('button', { name: 'Sign in' }).click(); await expect(page.getByText('Email or password is incorrect')).toBeVisible();
});
test('customer rescue, takeover and release, end to end', async ({ page, context }) => {
  await login(page);
  await page.getByRole('button', { name: 'Try a conversation' }).click(); await page.getByLabel('Customer name').fill('Playwright Kumar');
  const popup = context.waitForEvent('page'); await page.getByRole('button', { name: 'Create and open chat' }).click(); const chat = await popup;
  const say = async (t: string) => { await chat.getByLabel('Message').fill(t); await chat.getByLabel('Send').click(); };
  await expect(chat.getByText('डिलीवरी टीम')).toBeVisible({ timeout: 20_000 });
  const d = new Date(Date.now() + 5.5 * 3600_000 + 86400_000); if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
  const en = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  await say(`Haan chahiye, ${en} ko shaam ko bhej do`); await expect(chat.getByText('Sahi hai?')).toBeVisible();
  await say('Haan sahi hai'); await expect(chat.getByText('schedule ho gayi hai')).toBeVisible({ timeout: 30_000 }); await chat.setViewportSize({ width: 390, height: 780 }); await shot(chat, 'chat');
  await expect(page.getByText('Verified').first()).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Take over' }).click(); await expect(page.getByRole('button', { name: 'Release to AI' })).toBeVisible();
  await say('ek aur sawaal hai, kal aana'); await page.getByLabel('Message').fill('Namaste, main Ravi, operations team se.'); await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(chat.getByText('main Ravi')).toBeVisible({ timeout: 15_000 }); await shot(page, 'inbox');
  await page.getByRole('button', { name: 'Release to AI' }).click(); await expect(page.getByRole('button', { name: 'Take over' })).toBeVisible();
  await page.getByRole('link', { name: 'Shipment timeline' }).click(); await expect(page.getByText('Re-attempt scheduled in TMS')).toBeVisible(); await expect(page.getByText('Agent took over')).toBeVisible(); await shot(page, 'timeline');
  await say('STOP'); await expect(chat.getByText('message nahi bhejenge').or(chat.getByText('संदेश नहीं भेजेंगे'))).toBeVisible();
});
test('every page renders with data and without console errors', async ({ page }) => {
  const errors: string[] = []; page.on('console', (m) => m.type() === 'error' && errors.push(m.text())); page.on('pageerror', (e) => errors.push(e.message));
  await login(page); errors.length = 0; await page.waitForTimeout(1500); await shot(page, 'dashboard');
  await page.getByRole('link', { name: 'NDR shipments' }).click(); await expect(page.getByText(/of 2,0/)).toBeVisible(); await page.getByLabel('Reason').selectOption('ADDRESS_ISSUE'); await page.getByLabel('Language').selectOption('ta'); await expect(page.locator('tbody tr').first()).toContainText('Address issue'); await shot(page, 'ndr');
  await page.getByRole('link', { name: 'Analytics' }).click(); await expect(page.getByText('Recovery by brand')).toBeVisible(); await page.waitForTimeout(800); if (SHOTS) await page.screenshot({ path: `${SHOTS}/analytics.png`, fullPage: true });
  await page.getByRole('link', { name: 'Settings' }).click(); await expect(page.getByText('TMS connection')).toBeVisible(); if (SHOTS) await page.screenshot({ path: `${SHOTS}/settings.png`, fullPage: true });
  expect(errors).toEqual([]);
});
test('phone width has no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 }); await login(page);
  for (const p of ['/dashboard', '/ndr', '/inbox', '/analytics', '/settings']) { await page.goto(p); await page.waitForTimeout(900); expect([p, await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)]).toEqual([p, 0]); }
  await page.goto('/dashboard'); await page.waitForTimeout(800); await shot(page, 'mobile');
});
test('an agent cannot open settings', async ({ page }) => { await login(page, 'agent'); await expect(page.getByRole('link', { name: 'Settings' })).toHaveCount(0); await page.goto('/settings'); await expect(page.getByText('Your role cannot do this')).toBeVisible(); });
