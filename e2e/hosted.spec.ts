import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { startHosted } from '../packages/server/src/hosted';
import { createInvite } from '../packages/server/src/invites';
import { readPort, serverPort } from './port';
import { SLOW, action, field, orFail, step, watchProblems } from './support';

// The hosted game in a real browser: the form before the page, the cookie it leaves, the link of a room, a reload and
// the end of an invitation. The page is the one short-match-server.ts builds before the tests start.

const besidePage = serverPort(readPort()) + 1;
const root = fileURLToPath(new URL(`../node_modules/.cache/claudeline-e2e-page-${besidePage}`, import.meta.url));
const port = besidePage + 1;
const ORIGIN = `http://localhost:${port}`;

test('a code opens the hosted game, a link alone does not, and both end with the invitation', async ({ page, browser }) => {
  const ada = createInvite();
  const bo = createInvite();
  const env = { PUBLIC_ORIGIN: ORIGIN, PORT: String(port), INVITE_ADA: ada.value, INVITE_BO: bo.value };
  const start = (changed = {}) => startHosted({ ...env, ...changed }, { root, host: '127.0.0.1' }, () => undefined);
  let server = await start();
  const context = await browser.newContext();
  const guest = await context.newPage();
  try {
    // Only a page opened as this computer asks for its addresses. The hosted server has none to tell.
    for (const one of [page, guest]) await one.route('**/addresses.json', (route) => route.fulfill({ json: [] }));
    const code = (of: typeof page) => of.getByLabel('Invitation code');
    await page.goto(`${ORIGIN}/?online=1`);
    await expect(page.locator('#menus')).toHaveCount(0);
    await code(page).fill('not a code');
    await code(page).press('Enter');
    await expect(page.getByRole('alert')).toHaveText('This code is not valid. Check it, or ask for a new one.');
    await code(page).fill(ada.code);
    const { failed } = watchProblems(page);
    await code(page).press('Enter');
    await orFail(step(page, 'start').waitFor(SLOW), failed);
    expect(page.url()).toBe(`${ORIGIN}/?online=1`);
    await field(page, 'name').fill('Ada');
    await action(page, 'create').click();
    await orFail(step(page, 'room').waitFor(SLOW), failed);

    // The link of the room asks a friend for a code of their own, and leads on to the room.
    const link = page.url();
    expect(new URL(link).searchParams.get('room')).toMatch(/^[A-Z2-9]{5}$/);
    await guest.goto(link);
    await expect(guest.locator('#menus')).toHaveCount(0);
    await code(guest).fill(bo.code.toLowerCase());
    await guest.getByRole('button', { name: 'Enter' }).click();
    await step(guest, 'start').waitFor(SLOW);
    expect(guest.url()).toBe(link);
    await field(guest, 'name').fill('Bo');
    await action(guest, 'join').click();
    await step(guest, 'room').waitFor(SLOW);

    // A reload leads back to the seat without a code.
    await guest.reload();
    await step(guest, 'room').waitFor(SLOW);

    // Bo's invitation is taken back: the server starts again without it. Ada stays in.
    await server.close();
    server = await start({ INVITE_BO: undefined });
    await guest.goto(link);
    await expect(code(guest)).toBeVisible();
    await expect(guest.locator('#menus')).toHaveCount(0);
    await page.goto(`${ORIGIN}/?online=1`);
    await step(page, 'start').waitFor(SLOW);
  } finally {
    await context.close();
    await server.close();
  }
});
