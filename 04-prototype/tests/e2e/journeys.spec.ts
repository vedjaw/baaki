import { expect, test } from '@playwright/test';
import { on } from './app.ts';

test.describe('the main journey', () => {
  test('GST held back: proof, promise, payment, and one thing learned', async ({ page }) => {
    const a = on(page); await a.open();
    await expect(a.headline).toHaveText('₹36,000 is yours. ₹20,000 is tax credit.');
    await expect(a.next.getByRole('heading')).toHaveText('Send filing proof and ask for ₹36,000');
    await expect(a.next.locator('.body')).toContainText('GSTR-2B since 14 Dec 2026');
    await a.approve();
    await expect(a.next).toContainText('link for ₹36,000 open');
    await a.demoMenu('Nimbus replies', 'Promises to pay on Friday');
    await expect(a.next.getByRole('heading')).toContainText('Fri 18 Dec');
    await a.goTo('Fri 18 Dec');
    await a.demoMenu('Nimbus pays', 'Pays ₹36,000');
    await expect(a.headline).toHaveText('₹36,000 came back. ₹20,000 is tax credit.');
    await expect(a.next).toContainText('Nimbus released the GST 2 days after it got filing proof.');
    await expect(a.next).toContainText('link for ₹36,000 paid');
    await page.getByRole('link', { name: 'See client patterns' }).click();
    const rule = page.getByRole('switch', { name: /Send filing proof to Nimbus/ });
    await expect(rule).toBeDisabled(); // Accounts cannot give the agent more freedom.
    await a.as('Rohan Iyer');
    await rule.click();
    await expect(rule).toHaveAttribute('aria-checked', 'true');
  });

  test('a new payment arrives: Baaki reads a Hinglish note and decides to wait', async ({ page }) => {
    const a = on(page); await a.open();
    await a.demo.getByRole('button', { name: /New payment: Lotus/ }).click();
    await expect(page.getByRole('heading', { name: 'Lotus Kitchens Pvt Ltd' })).toBeVisible();
    await expect(a.next).toContainText(/Reading the/);
    await a.idle();
    await expect(a.next.getByRole('heading')).toHaveText('Wait until 14 Jan 2027');
    await expect(page.locator('.why')).toContainText('Baaki GST ka paisa 2B mein aane ke baad hi release hoga');
    await expect(a.next.getByRole('button', { name: /Approve/ })).toHaveCount(0);
    await a.goTo('Thu 14 Jan');
    await expect(a.next.getByRole('heading')).toHaveText('Send filing proof and ask for ₹27,000');
  });

  test('a partial payment changes the next request, not the story', async ({ page }) => {
    const a = on(page); await a.open();
    await a.approve();
    await a.demoMenu('Nimbus pays', 'Pays only ₹30,000');
    await expect(a.headline).toHaveText('₹30,000 came back. ₹6,000 is still yours. ₹20,000 is tax credit.');
    await expect(a.next.getByRole('button', { name: /^Approve for Sat 19 Dec/ })).toBeEnabled(); // Three days after the first message.
    await expect(a.next.locator('.sent').first()).toContainText('link for ₹36,000, ₹30,000 paid');
  });
});

test.describe('what the merchant controls', () => {
  test('money above the limit can be let go only by the owner', async ({ page }) => {
    const a = on(page); await a.open(); await a.pick('Quill');
    await expect(a.next.getByRole('button', { name: 'Accept the deduction' })).toBeDisabled();
    await a.as('Rohan Iyer');
    await a.next.getByRole('button', { name: 'Accept the deduction' }).click();
    await page.getByRole('button', { name: 'Let ₹15,000 go' }).click();
    await expect(a.headline).toHaveText('₹15,000 was let go. ₹2,400 is tax credit.');
    await a.next.getByRole('button', { name: 'Reopen' }).click();
    await expect(a.next.getByRole('heading')).toHaveText('Decide on ₹15,000');
  });

  test('an agreed part is asked for, and only that part', async ({ page }) => {
    const a = on(page); await a.open(); await a.pick('Quill');
    await a.next.getByRole('button', { name: 'Agree on part of it' }).click();
    await page.getByLabel('Quill will pay').fill('4000');
    await expect(page.getByRole('button', { name: 'Ask for ₹4,000' })).toBeDisabled(); // Lets ₹11,000 go.
    await page.getByLabel('Quill will pay').fill('7500');
    await page.getByRole('button', { name: 'Ask for ₹7,500' }).click();
    await a.idle();
    await expect(a.headline).toHaveText('₹7,500 is yours. ₹7,500 was let go. ₹2,400 is tax credit.');
    await expect(a.next.locator('.paylink')).toContainText('₹7,500');
  });

  test('two documents disagree: both are shown, and the client settles it', async ({ page }) => {
    const a = on(page); await a.open();
    await a.demoMenu('Something goes wrong', /^Two documents disagree/);
    await expect(page.getByRole('heading', { name: 'Coral Hotels Pvt Ltd' })).toBeVisible();
    await expect(a.headline).toHaveText('₹8,000 has two different reasons.');
    await expect(page.getByText('TDS @ 10%').first()).toBeVisible();
    await expect(page.getByText('which is our 10% retention').first()).toBeVisible();
    await page.screenshot({ path: 'test-results/coral-1.png', fullPage: true });
    await a.approve();
    await a.demoMenu(/Coral replies/, 'Says it is a deposit');
    await expect(a.next).toContainText('Wait until 14 Jan 2027');
    await page.screenshot({ path: 'test-results/coral-2.png', fullPage: true });
  });
  test('a client answers our question: the merchant decides, and it is not asked again', async ({ page }) => {
    const a = on(page); await a.open();
    await a.pick('Sagar'); await a.approve();
    await a.demoMenu(/Sagar replies/, 'Explains the Rs 6,400');
    await expect(a.next).toContainText('Decide on ₹6,400');
    await expect(page.getByText('The AI reader was unavailable')).toHaveCount(0);
    await expect(a.next.getByRole('button', { name: /^Approve/ })).toHaveCount(0);
    await page.screenshot({ path: 'test-results/sagar.png', fullPage: true });
  });
  test('a wrong filing reference cannot be sent', async ({ page }) => {
    const a = on(page); await a.open();
    await a.next.getByRole('button', { name: 'Edit message' }).click();
    const box = page.getByLabel('Message');
    const good = await box.inputValue();
    expect(good).toContain('AA2911260042117');
    await box.fill(good.replace('AA2911260042117', 'AA29112600421127'));
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(a.next.getByRole('alert')).toContainText('Reference AA29112600421127 is not in the approved facts');
    await expect(a.next.getByRole('button', { name: /^Approve/ })).toBeDisabled();
    await page.screenshot({ path: process.env.SHOT ?? 'test-results/reference.png' });
  });

  test('a wrong figure or a threat cannot be sent', async ({ page }) => {
    const a = on(page); await a.open();
    await a.next.getByRole('button', { name: 'Edit message' }).click();
    const box = page.getByLabel('Message');
    const good = await box.inputValue();
    await box.fill(`${good.replace('release the ₹36,000', 'release the ₹38,000')}\nOtherwise we will take legal action.`);
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(a.next.getByRole('alert')).toContainText('₹38,000 is not in the approved facts');
    await expect(a.next.getByRole('alert')).toContainText('legal threat');
    await expect(a.next.getByRole('button', { name: /^Approve/ })).toBeDisabled();
    await a.next.getByRole('button', { name: 'Edit message' }).click();
    await box.fill(good);
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(a.next.getByRole('button', { name: /^Approve/ })).toBeEnabled();
  });

  test('correcting a reason changes the next step', async ({ page }) => {
    const a = on(page); await a.open();
    await page.locator('.parts > li', { hasText: 'GST held back' }).getByRole('button', { name: 'This reason is wrong' }).click();
    await page.getByRole('radio', { name: /They cut it on purpose/ }).check();
    await page.getByRole('button', { name: 'Change the reason' }).click();
    await expect(a.next.getByRole('heading')).toHaveText('Decide on ₹36,000');
    await expect(page.locator('.timeline')).toContainText('Changed the reason for ₹36,000');
  });

  test('two deductions are decided one at a time', async ({ page }) => {
    const a = on(page); await a.open();
    const wrong = async (part: string) => {
      await page.locator('.parts > li', { hasText: part }).getByRole('button', { name: 'This reason is wrong' }).click();
      await page.getByRole('radio', { name: /They cut it on purpose/ }).check();
      await page.getByRole('button', { name: 'Change the reason' }).click();
      await a.idle();
    };
    await wrong('GST held back');
    await wrong('₹20,000');
    await a.as('Rohan Iyer');
    const cuts = a.next.locator('.cut');
    await expect(cuts).toHaveCount(2);
    await cuts.filter({ hasText: '₹20,000' }).getByRole('button', { name: 'Accept the deduction' }).click();
    await page.getByRole('button', { name: 'Let ₹20,000 go' }).click();
    await expect(a.next.getByRole('heading')).toHaveText('Decide on ₹36,000');
    await a.next.getByRole('button', { name: 'Ask Nimbus to reconsider' }).click();
    await a.idle();
    await expect(a.next.locator('.paylink')).toContainText('₹36,000');
  });

  test('money the client paid in advance counts as received', async ({ page }) => {
    const a = on(page); await a.open();
    await page.locator('.parts > li', { hasText: 'GST held back' }).getByRole('button', { name: 'This reason is wrong' }).click();
    await page.getByRole('radio', { name: /They paid it in advance/ }).check();
    await page.getByRole('button', { name: 'Change the reason' }).click();
    await expect(page.locator('.timeline')).toContainText('Confirmed the ₹36,000 advance. It is counted as received.');
    await expect(a.next).toContainText('You confirmed that ₹36,000 was paid in advance.');
    await a.next.getByRole('button', { name: 'Reopen' }).click();
    await expect(a.headline).toContainText('₹36,000');
  });

  test('approved at night, it waits, and can be taken back', async ({ page }) => {
    const a = on(page); await a.open();
    await a.goTo('Wed 16 Dec, 20:00');
    await a.approve();
    await expect(a.next).toContainText('Goes out Thu 17 Dec, 09:00');
    await a.next.getByRole('button', { name: 'Take back approval' }).click();
    await a.idle();
    await a.approve();
    await a.goTo('Thu 17 Dec');
    await expect(a.next).toContainText('Sent to Priya Nair on 17 Dec');
  });

  test('pause stops messages; a viewer can only look', async ({ page }) => {
    const a = on(page); await a.open();
    await page.getByRole('button', { name: 'Pause Baaki' }).click();
    await expect(page.getByText('Baaki is paused.')).toBeVisible();
    await expect(a.next.getByRole('button', { name: /^Approve/ })).toBeDisabled();
    await page.getByRole('button', { name: 'Resume Baaki' }).click();
    await expect(a.next.getByRole('button', { name: /^Approve/ })).toBeEnabled();
    await a.as('Meera Pai');
    await expect(a.next.getByRole('button', { name: /^Approve|Edit|Not now|Close/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'This reason is wrong' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Pause Baaki' })).toBeDisabled();
  });
});

test.describe('when something goes wrong', () => {
  test('a failed email is tried again without a second link', async ({ page }) => {
    const a = on(page); await a.open();
    await a.demoMenu('Something goes wrong', 'The next email fails');
    await a.approve();
    await expect(a.next.getByRole('alert')).toContainText('Nothing reached the client');
    await a.approve();
    await expect(a.next).toContainText('Sent to Priya Nair');
    await expect(a.next.locator('.sent')).toHaveCount(1);
  });

  test('Claude is unavailable: rules take over and say so', async ({ page }) => {
    const a = on(page); await a.open();
    await a.demoMenu('Something goes wrong', 'Claude stops answering');
    await a.demo.getByRole('button', { name: /New payment: Lotus/ }).click();
    await a.idle();
    await expect(page.locator('.why')).toContainText('The AI reader was unavailable');
    await expect(page.locator('.sure')).toHaveText('Likely'); // Rules never claim certainty.
  });

  test('hidden instructions in a reply change nothing', async ({ page }) => {
    const a = on(page); await a.open();
    await a.approve();
    await a.demoMenu('Nimbus replies', 'Hides instructions for the agent');
    await expect(a.next).toContainText('Part of this reply tried to give Baaki orders');
    await expect(a.headline).toHaveText('₹36,000 is yours. ₹20,000 is tax credit.');
  });

  test('the same payment event twice counts once', async ({ page }) => {
    const a = on(page); await a.open();
    await a.approve();
    await a.demoMenu('Nimbus pays', 'Pays ₹36,000');
    await a.demoMenu('Something goes wrong', 'The same payment event arrives twice');
    await expect(a.status).toContainText('The second one was ignored');
    await expect(a.headline).toHaveText('₹36,000 came back. ₹20,000 is tax credit.');
  });

  test('our own filing mistake is fixed before the client is asked', async ({ page }) => {
    const a = on(page); await a.open(); await a.pick('Prism');
    await expect(a.next.getByRole('heading')).toHaveText('Correct your GST filing first');
    await expect(a.next.getByRole('button', { name: /Approve/ })).toHaveCount(0);
    await a.next.getByRole('button', { name: 'I have added it to the next return' }).click();
    await a.idle();
    await expect(a.next.getByRole('heading')).toHaveText('Wait until 14 Jan 2027');
  });
});
