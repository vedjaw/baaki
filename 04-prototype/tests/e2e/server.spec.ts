import { createHmac } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { on } from './app.ts';

/** The same screens, now with the agent on the server. One world is shared, so each test starts it again. */
test.beforeEach(async ({ page }) => {
  const a = on(page); await a.open();
  await a.demo.getByRole('button', { name: 'Start again' }).click();
  await expect(a.status).toContainText('Started again');
});

test('a signed Razorpay event from outside closes the case', async ({ page, request }) => {
  const a = on(page);
  await a.approve();
  const { cases } = (await (await page.request.get('/api/state')).json()) as { cases: { case: { id: string; links: { reference: string }[] } }[] };
  const reference = cases.find((v) => v.case.id === 'case_pay_nimbus1')!.case.links[0]!.reference;
  const body = JSON.stringify({
    event: 'payment_link.paid',
    payload: {
      payment: { entity: { id: 'pay_outside1', amount: 36_000_00, created_at: 1_797_500_000, notes: { client_id: 'nimbus' } } },
      payment_link: { entity: { id: 'plink_1', reference_id: reference, notes: { client_id: 'nimbus', invoices: 'KS/26-27/0142' } } },
    },
  });
  const send = (signature: string) => request.post('/webhooks/razorpay', { data: body, headers: { 'content-type': 'application/json', 'x-razorpay-event-id': 'evt_outside1', 'x-razorpay-signature': signature } });
  expect((await send('wrong')).status()).toBe(401);
  const good = createHmac('sha256', 'test_webhook_secret').update(body).digest('hex');
  expect(await (await send(good)).json()).toMatchObject({ ok: true, status: 'updated' });
  expect(await (await send(good)).json()).toMatchObject({ ok: true, status: 'duplicate' });
  await page.reload();
  await a.pick('Nimbus');
  await expect(a.headline).toHaveText('₹36,000 came back. ₹20,000 is tax credit.');
});

test('the server refuses what the screen hides', async ({ page }) => {
  const a = on(page);
  await a.as('Meera Pai');
  const r = await page.request.post('/api/commands', { data: { type: 'approve', caseId: 'case_pay_nimbus1', version: 1 } });
  expect(r.status()).toBe(403);
});

test('a lost connection is shown, and recovers', async ({ page }) => {
  const a = on(page);
  await page.route('**/api/**', (r) => r.abort());
  await a.next.getByRole('button', { name: /^Approve/ }).click();
  await expect(page.getByText('Connection lost.')).toBeVisible();
  await expect(a.status).toContainText('Check the case before you try again');
  await page.unroute('**/api/**');
  await page.getByRole('button', { name: 'Reload' }).click();
  await expect(page.getByText('Connection lost.')).toHaveCount(0);
  await expect(a.next.getByRole('button', { name: /^Approve/ })).toBeEnabled(); // Nothing was sent.
});
