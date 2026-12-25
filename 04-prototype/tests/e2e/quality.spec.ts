import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { on } from './app.ts';

const PAGES = ['#/cases', '#/clients', '#/controls', '#/log'];
async function clean(page: Page, where: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  expect.soft(r.violations.map((v) => `${where}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.html.slice(0, 160)} ${v.nodes[0]?.failureSummary?.split('\n')[1]?.trim()}`)).toEqual([]);
}

for (const [name, size] of [['desktop', { width: 1440, height: 860 }], ['phone', { width: 360, height: 780 }]] as const)
  test(`no accessibility errors, ${name}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const a = on(page);
    for (const p of PAGES) { await a.open(p); await clean(page, p); }
    await a.open('#/cases');
    for (const c of ['Nimbus', 'Quill', 'Prism', 'Sagar', 'Veda', 'Arka']) {
      await a.open('#/cases'); await a.pick(c); await clean(page, c);
    }
  });

test('no accessibility errors in dialogs', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const a = on(page); await a.open();
  for (const [client, button] of [['Nimbus', 'Payment advice, 11 Dec'], ['Nimbus', 'This reason is wrong'], ['Nimbus', 'Not now'], ['Nimbus', 'Close without asking'], ['Quill', 'Agree on part of it']] as const) {
    await a.pick(client);
    await page.getByRole('button', { name: button }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await clean(page, button);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});

test('nothing runs off the side at any width', async ({ page }) => {
  const a = on(page); await a.open();
  for (const width of [340, 390, 768, 900, 1080, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 860 });
    for (const p of [...PAGES, '#/cases/case_pay_nimbus1', '#/cases/case_pay_meridian1']) {
      await a.open(p);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `${p} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
});

test('works with the keyboard alone, and focus comes back after a dialog', async ({ page }) => {
  const a = on(page); await a.open();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  const quote = page.getByRole('button', { name: 'Payment advice, 11 Dec' }).first();
  await quote.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog').locator('mark')).toContainText('TDS @ 10%');
  await page.keyboard.press('Escape');
  await expect(quote).toBeFocused();
  const approve = a.next.getByRole('button', { name: /^Approve/ });
  await approve.focus();
  await page.keyboard.press('Enter');
  await expect(a.next).toContainText('Sent to Priya Nair');
});

test('opens quickly and calls nothing on the internet', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', (r) => { if (/^https?:/.test(r.url())) calls.push(r.url()); });
  const a = on(page);
  const start = Date.now();
  await a.open();
  await expect(a.headline).toBeVisible();
  expect(Date.now() - start).toBeLessThan(3000);
  expect(calls).toEqual([]);
});
