import { createServer, type AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import { readPort, serverPort } from './port';
import { orFail, watchProblems } from './support';

// The online screen, in front of the game server Playwright starts beside the dev server: the way in from
// the select, two browsers in one room, and the problems that end in a sentence. No match and no canvas.

const LOBBY = '[data-lobby="panel"]';
const SERVER = `ws://127.0.0.1:${serverPort(readPort())}`;
const UNREACHABLE =
  'The game server does not answer. Check that it is running and that you are in the same network, then try again.';

const step = (page: Page, name: string) => page.locator(`${LOBBY}[data-step="${name}"]`);
const field = (page: Page, name: string) => page.locator(`${LOBBY} [data-field="${name}"]`);
const action = (page: Page, name: string) => page.locator(`${LOBBY} [data-action="${name}"]`);
const message = (page: Page) => page.locator(`${LOBBY} [data-part="message"]`);
const seats = (page: Page) => page.locator(`${LOBBY} [data-seat]`);

/** A port nothing listens on: taken free from the system and closed again. */
async function deadPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

test('"Play with friends" opens the online screen, and Back returns to the select', async ({ page }) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto('/');
    await page.locator('[data-select="panel"] [data-action="online"]').click();
    await orFail(step(page, 'start').waitFor(), failed);
    await expect(page.locator('[data-select="panel"]')).toHaveCount(0);
    await expect(message(page)).toHaveText('');
    expect(new URL(page.url()).search).toBe('');
    await action(page, 'back').click();
    await orFail(page.locator('[data-select="panel"]').waitFor(), failed);
    await expect(page.locator(LOBBY)).toHaveCount(0);
    expect(await page.locator('canvas').count()).toBe(0);
  } finally {
    expect(problems).toEqual([]);
  }
});

test('two browsers enter one room and see each other, and leaving returns to the screen', async ({ page, browser }, testInfo) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const guest = await context.newPage();
  const host = watchProblems(page);
  const joined = watchProblems(guest);
  try {
    await page.goto(`/?server=${SERVER}`);
    await orFail(step(page, 'start').waitFor(), host.failed);
    await field(page, 'name').fill('<b>Ada</b>');
    await page.screenshot({ path: testInfo.outputPath('lobby-start.png') });
    await action(page, 'create').click();
    await orFail(step(page, 'room').waitFor(), host.failed);
    const code = (await page.locator(`${LOBBY} [data-part="code"]`).textContent()) ?? '';
    expect(code).toMatch(/^[A-Z2-9]{5}$/);
    expect(new URL(page.url()).searchParams.get('room')).toBe(code);

    await guest.goto(page.url());
    await orFail(step(guest, 'start').waitFor(), joined.failed);
    await expect(field(guest, 'code')).toHaveValue(code);
    await expect(field(guest, 'name')).toBeFocused();
    await field(guest, 'name').fill('Bo');
    await guest.keyboard.press('Enter');
    await orFail(step(guest, 'room').waitFor(), joined.failed);

    // The name is text: its tags show as typed.
    await expect(seats(page)).toHaveText(['<b>Ada</b> (you) (host)', 'Bo']);
    await expect(seats(guest)).toHaveText(['<b>Ada</b> (host)', 'Bo (you)']);
    await page.screenshot({ path: testInfo.outputPath('lobby-room.png') });
    expect(await page.locator('canvas').count()).toBe(0);

    await action(guest, 'leave').click();
    await orFail(step(guest, 'start').waitFor(), joined.failed);
    await expect(field(guest, 'name')).toHaveValue('Bo');
    await expect(field(guest, 'code')).toHaveValue(code);
    await expect(message(guest)).toHaveText('');
    expect(new URL(guest.url()).searchParams.has('room')).toBe(false);
    await expect(seats(page)).toHaveText(['<b>Ada</b> (you) (host)']);
  } finally {
    expect(host.problems).toEqual([]);
    expect(joined.problems).toEqual([]);
    await context.close();
  }
});

test('a code no room has, a server that is not there and a bad address each show their sentence', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('console', (line) => {
    if (line.type() === 'error') problems.push(line.text());
  });

  await page.goto(`/?server=${SERVER}&room=ZZZZZ`);
  await field(page, 'name').fill('Ada');
  await action(page, 'join').click();
  await expect(message(page)).toHaveText('There is no room ZZZZZ. Check the code, or ask for a new link.');
  await expect(action(page, 'join')).toBeEnabled();
  expect(problems).toEqual([]);

  await page.goto(`/?server=ws://127.0.0.1:${await deadPort()}&room=ZZZZZ`);
  await field(page, 'name').fill('Ada');
  await action(page, 'create').click();
  await expect(message(page)).toHaveText(UNREACHABLE);
  await expect(action(page, 'create')).toBeEnabled();

  await page.goto('/?server=http://127.0.0.1');
  await expect(message(page)).toHaveText(
    'The server address in this link is not valid. It has to start with ws:// or wss://.',
  );
  expect(await page.locator('canvas').count()).toBe(0);
  // The browser logs the refused connection itself; nothing else may be on the console.
  expect(problems.filter((line) => !/^WebSocket connection to .* failed: .*ERR_CONNECTION_REFUSED/.test(line))).toEqual([]);
});
