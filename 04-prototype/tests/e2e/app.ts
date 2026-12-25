import { expect, type Page } from '@playwright/test';

/** Short verbs for using the app the way a person does. */
export const on = (page: Page) => {
  const demo = page.getByRole('complementary', { name: 'Demo controls' });
  const next = page.locator('.next');
  const app = {
    page, demo, next,
    headline: page.locator('.case-head .answer'),
    status: page.getByRole('status'),
    async open(hash = '') {
      const base = (page.context() as unknown as { _options?: { baseURL?: string } })._options?.baseURL ?? '';
      await page.goto(base.startsWith('file:') ? base + hash : `/${hash}`);
      await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    },
    async idle() { await expect(page.locator('.live, [aria-busy=true]')).toHaveCount(0, { timeout: 20_000 }); },
    async pick(client: string) { await page.getByRole('navigation', { name: 'Short payments' }).getByRole('link', { name: new RegExp(client) }).click(); },
    async demoMenu(menu: string | RegExp, item: string | RegExp) {
      await demo.getByRole('button', { name: menu }).click();
      await page.getByRole('menuitem', { name: item }).click();
      await app.idle();
    },
    goTo: (day: string) => app.demoMenu(/^\w{3} \d{1,2} \w{3}/, day),
    async as(name: string) {
      await page.locator('.user button').first().click();
      await page.getByRole('menuitem', { name }).click();
      await expect(page.locator('.user-name')).toContainText(name);
    },
    async approve() { await next.getByRole('button', { name: /^(Approve|Try again)/ }).click(); await app.idle(); },
  };
  return app;
};
