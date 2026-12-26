import { connect, createServer, type AddressInfo, type Socket } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import { readPort, serverPort } from './port';
import { kitPanelLines } from '../packages/client/src/kit-panel';
import { championName, ROSTER_IDS } from '../packages/client/src/roster';
import { encodeClientMessage, PROTOCOL_VERSION } from '../packages/protocol/src/index';
import { orFail, readKit, waitForPhase, watchProblems, expectRing, expectUncut } from './support';
import { SETTINGS_KEY } from '../packages/client/src/platform';

// The online screen, in front of the game server Playwright starts beside the dev server: the way in from
// the start screen, two browsers in one room, the match the two start from there, and the problems that end in a
// sentence.

const LOBBY = '[data-lobby="panel"]';
const SERVER = `ws://127.0.0.1:${serverPort(readPort())}`;
/** The built page and its server on one address (short-match-server.ts): one round wins a match. */
const HOSTED = `127.0.0.1:${serverPort(readPort()) + 1}`;
const ELSEWHERE = 'You opened this room in another tab. Go on there.';
const LOST = 'The connection is lost. Trying again.';
/** For what waits on a match drawn without a graphics card. */
const SLOW = { timeout: 90_000 };
const UNREACHABLE =
  'The game server does not answer. Check that it is running and that you are in the same network, then try again.';

const step = (page: Page, name: string) => page.locator(`${LOBBY}[data-step="${name}"]`);
const field = (page: Page, name: string) => page.locator(`${LOBBY} [data-field="${name}"]`);
const action = (page: Page, name: string) => page.locator(`${LOBBY} [data-action="${name}"]`);
const message = (page: Page) => page.locator(`${LOBBY} [data-part="message"]`);
/** One part of a place in a team: `name`, `tags`, `champion` or `state`. */
const place = (page: Page, team: 'A' | 'B', index: number, part: string) =>
  page.locator(`${LOBBY} [data-team="${team}"] [data-place="${index}"] [data-part="${part}"]`);
const champion = (page: Page, id: string) => page.locator(`${LOBBY} [data-champion="${id}"]`);
const current = (page: Page, attribute: string) => page.locator(`${LOBBY} [${attribute}][data-current="true"]`);

/** A port nothing listens on: taken free from the system and closed again. */
async function deadPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

test('"Play with friends" opens the online screen, and Back returns to the start screen', async ({ page }) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto('/');
    await page.locator('[data-screen="start"] [data-action="online"]').click();
    await orFail(step(page, 'start').waitFor(), failed);
    await expect(page.locator('[data-screen="start"]')).toHaveCount(0);
    await expect(message(page)).toHaveText('');
    expect(new URL(page.url()).search).toBe('');
    await action(page, 'back').click();
    await orFail(page.locator('[data-screen="start"]').waitFor(), failed);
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

    // The name is text: its tags show as typed. The joiner takes the team with fewer people.
    for (const room of [page, guest]) {
      await expect(place(room, 'A', 0, 'name')).toHaveText('<b>Ada</b>');
      await expect(place(room, 'B', 0, 'name')).toHaveText('Bo');
      await expect(place(room, 'A', 1, 'name')).toHaveText('Bot');
    }
    await expect(place(page, 'A', 0, 'tags')).toHaveText('(you) (host)');
    await expect(place(guest, 'A', 0, 'tags')).toHaveText('(host)');
    await expect(place(guest, 'B', 0, 'tags')).toHaveText('(you)');
    await expect(place(page, 'B', 0, 'state')).toHaveText('not ready');
    // Someone joining leaves the focus where the room opened it.
    await expect(action(page, 'copy')).toBeFocused();
    await expect(champion(guest, ROSTER_IDS[0]!)).not.toHaveCount(0);
    await expect(current(guest, 'data-champion')).toBeFocused();
    await expect(page.locator(`${LOBBY} [data-field="link"]`)).toHaveValue(page.url());
    await action(page, 'copy').click();
    await expect(action(page, 'copy')).toHaveText('Copied');
    await expect(action(page, 'copy')).toHaveText('Copy link');
    await page.screenshot({ path: testInfo.outputPath('lobby-room.png') });
    expect(await page.locator('canvas').count()).toBe(0);

    await action(guest, 'leave').click();
    await orFail(step(guest, 'start').waitFor(), joined.failed);
    await expect(field(guest, 'name')).toHaveValue('Bo');
    await expect(field(guest, 'code')).toHaveValue(code);
    await expect(message(guest)).toHaveText('');
    expect(new URL(guest.url()).searchParams.has('room')).toBe(false);
    await expect(place(page, 'B', 0, 'name')).toHaveText('Bot');
  } finally {
    expect(host.problems).toEqual([]);
    expect(joined.problems).toEqual([]);
    await context.close();
  }
});

/** The names under the seven HUD boxes of a champion's abilities, the EX variants left out. */
const abilityNames = (id: string) =>
  kitPanelLines(id, [readKit(id)])
    .filter((line) => !line.ex)
    .map((line) => line.name);

/** Whether the room's panel lies inside the viewport and its middle holds all of its content. */
async function expectRoomFits(page: Page, what: string): Promise<void> {
  const read = await page.evaluate((selector) => {
    const panel = document.querySelector(selector)!.getBoundingClientRect();
    const middle = document.querySelector(`${selector} [data-part="middle"]`)!;
    return {
      left: panel.left,
      top: panel.top,
      right: panel.right,
      bottom: panel.bottom,
      over: [middle.scrollWidth - middle.clientWidth, middle.scrollHeight - middle.clientHeight],
    };
  }, LOBBY);
  expect(read.left, what).toBeGreaterThanOrEqual(0);
  expect(read.top, what).toBeGreaterThanOrEqual(0);
  expect(read.right, what).toBeLessThanOrEqual(1280);
  expect(read.bottom, what).toBeLessThanOrEqual(720);
  expect(Math.max(...read.over), what).toBeLessThanOrEqual(0);
}

test('two players pick in one room, the room fits for every champion, and both play the match', async ({ page, browser }, testInfo) => {
  // Two matches drawn without a graphics card on one machine.
  test.setTimeout(240_000);
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const guest = await context.newPage();
  const host = watchProblems(page);
  const joined = watchProblems(guest);
  try {
    await page.goto(`/?server=${SERVER}`);
    await field(page, 'name').fill('Ada');
    await action(page, 'create').click();
    await orFail(step(page, 'room').waitFor(), host.failed);

    for (const id of ROSTER_IDS) {
      await champion(page, id).click();
      await expect(champion(page, id)).toHaveAttribute('data-current', 'true');
      await expect(place(page, 'A', 0, 'champion')).toHaveText(championName(id));
      await action(page, 'show-abilities').click();
      await expect(page.locator(`${LOBBY} [data-kit="${id}"]`)).toBeVisible();
      await expectRoomFits(page, `${id}, abilities`);
      await action(page, 'show-match').click();
      await expectRoomFits(page, `${id}, match`);
    }
    await champion(page, 'quillon').click();
    await expect(place(page, 'A', 0, 'champion')).toHaveText('Quillon');
    await page.locator(`${LOBBY} [data-arena-id="arena02"]`).click();
    await expect(current(page, 'data-arena-id')).toHaveAttribute('data-arena-id', 'arena02');

    await guest.goto(page.url());
    await field(guest, 'name').fill('Bo');
    await action(guest, 'join').click();
    await orFail(step(guest, 'room').waitFor(), joined.failed);
    await expect(current(guest, 'data-arena-id')).toHaveAttribute('data-arena-id', 'arena02');
    await expect(guest.locator(`${LOBBY} [data-part="settings"] button`)).toHaveCount(0);
    await champion(guest, 'ysmeer').click();
    await expect(place(guest, 'B', 0, 'champion')).toHaveText('Ysmeer');
    await expect(place(page, 'B', 0, 'champion')).toHaveText('Ysmeer');

    await action(page, 'ready').click();
    await expect(action(page, 'ready')).toHaveAttribute('data-current', 'true');
    await expect(action(page, 'ready')).toHaveText('Ready');
    await expect(message(page)).toHaveText('Waiting for Bo.');
    await expect(place(guest, 'A', 0, 'state')).toHaveText('ready');
    await action(guest, 'ready').click();

    for (const [player, problems] of [[page, host], [guest, joined]] as const) {
      await waitForPhase(player, 'round', problems.failed);
      await expect(player.locator('canvas')).toHaveAttribute('data-arena', 'arena02');
      await expect(player.locator(LOBBY)).toHaveCount(0);
      await expect(player.locator('[data-hud="scoreboard"] [data-row]:not([data-row="header"])')).toHaveCount(4);
    }
    const hud = (player: Page) => player.locator('[data-hud="cooldown-icons"] [data-part="ability-name"]');
    await expect(hud(page)).toHaveText(abilityNames('quillon'));
    await expect(hud(guest)).toHaveText(abilityNames('ysmeer'));

    // The host's champion is id 0, the first of team A: on her own page the position hooks are hers, on the
    // guest's page the clip hook of her id. She starts behind a wall, unseen by the guest's team, whose page
    // then draws nothing of her and reads `x`, until the guest's bot walks round it: she walks north, past its
    // end at y = 2, into their sight.
    const hostCanvas = page.locator('canvas');
    await expect(guest.locator('canvas')).toHaveAttribute('data-anim0', /^(x|Idle)$/);
    await page.keyboard.down('w');
    const north = async () => Number(await hostCanvas.getAttribute('data-p0y'));
    await orFail(expect.poll(north, { timeout: 30_000 }).toBeGreaterThan(300), host.failed);
    await orFail(expect(guest.locator('canvas')).toHaveAttribute('data-anim0', 'Run', { timeout: 30_000 }), joined.failed);
    await guest.screenshot({ path: testInfo.outputPath('online.png') });
    await page.keyboard.up('w');

    // The menu with friends: four buttons and no Restart, over the left side of a match that goes on.
    const menu = guest.locator('[data-screen="menu"]');
    const tick = async () => Number(await guest.locator('canvas').getAttribute('data-tick'));
    await guest.keyboard.press('Escape');
    await expect(menu.locator('button')).toHaveText(['Resume', 'Abilities', 'Settings', 'Leave the room']);
    await expect(menu.locator('.stop p')).toHaveText('The match goes on while this is open.');
    await expect(guest.locator('[data-hud="cooldown-icons"]')).toBeVisible();
    const opened = await tick();
    await orFail(expect.poll(tick, { timeout: 30_000 }).toBeGreaterThan(opened), joined.failed);
    await guest.evaluate(() => document.fonts.ready);
    await expectUncut(guest);
    await guest.screenshot({ path: testInfo.outputPath('online-menu.png') });
    // Abilities shows the numbers with the player's own keys.
    await menu.locator('[data-action="settings"]').click();
    await guest.locator('[data-screen="settings"] [data-binding="Q"]').click();
    await guest.keyboard.press('t');
    await guest.keyboard.press('Escape');
    await menu.locator('[data-action="numbers"]').click();
    await expect(guest.locator('[data-screen="numbers"] [data-kit-slot="Q"] [data-part="key"]').first()).toHaveText('T');
    await guest.keyboard.press('Escape');
    await menu.locator('[data-action="leave"]').click();
    await orFail(step(guest, 'start').waitFor(), joined.failed);
    expect(new URL(guest.url()).search).toBe(`?server=${encodeURIComponent(SERVER)}`);
    expect(await guest.locator('canvas').count()).toBe(0);
  } finally {
    expect(host.problems).toEqual([]);
    expect(joined.problems).toEqual([]);
    await context.close();
  }
});

/**
 * A player with no page: joins the room, is ready, and then sends nothing, so their champion stands where
 * it started until `walk` moves it. With one of these in each team no bot walks about, and what a team sees is
 * the script's alone.
 */
async function idlePlayer(code: string, name: string): Promise<WebSocket> {
  const socket = new WebSocket(SERVER);
  await new Promise<void>((resolve, reject) => {
    socket.onerror = () => reject(new Error(`${name} did not get into room ${code}`));
    socket.onopen = () => socket.send(encodeClientMessage({ t: 'joinRoom', v: PROTOCOL_VERSION, roomCode: code, name }));
    socket.onmessage = (event) => {
      if (!String(event.data).startsWith('{"t":"welcome"')) return;
      socket.send(encodeClientMessage({ t: 'ready', ready: true }));
      resolve();
    };
  });
  return socket;
}

/**
 * Moves the champion of a player with no page along y by an exact way, however slowly the pages draw. The server
 * takes one message a tick and repeats the last for 30 (`REPEAT_TICKS`), so `count` messages at once make
 * `count` + 30 ticks of 9.17 cm each. `first` is how many this player has sent before.
 */
function walk(player: WebSocket, moveY: 1 | -1, count: number, first: number): void {
  for (let i = 0; i < count; i++) {
    player.send(encodeClientMessage({ t: 'input', tick: first + i, input: { moveX: 0, moveY, aimX: 0, aimY: 0, buttons: 0 } }));
  }
}

test('an enemy behind a wall is not drawn online, and a ring marks where one was last seen', async ({ page, browser }, testInfo) => {
  // Two matches drawn without a graphics card on one machine.
  test.setTimeout(240_000);
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const guest = await context.newPage();
  const host = watchProblems(page);
  const joined = watchProblems(guest);
  const idle: WebSocket[] = [];
  try {
    const code = await enterRoom(page, guest, SERVER);
    await champion(page, 'hargrim').click();
    await page.locator(`${LOBBY} [data-arena-id="arena02"]`).click();
    await expect(current(guest, 'data-arena-id')).toHaveAttribute('data-arena-id', 'arena02');
    // One for each team: a joiner takes the team with fewer people.
    const cy = await idlePlayer(code, 'Cy');
    idle.push(cy);
    idle.push(await idlePlayer(code, 'Di'));
    await expect(place(page, 'A', 1, 'name')).toHaveText('Cy');
    await expect(place(page, 'B', 1, 'name')).toHaveText('Di');
    await action(page, 'ready').click();
    await action(guest, 'ready').click();
    await waitForPhase(page, 'round', host.failed);
    await waitForPhase(guest, 'round', joined.failed);

    // Zoom 1, so the pictures show the whole arena: six notches of the wheel out from the default.
    for (const player of [page, guest]) {
      for (let i = 0; i < 6; i++) await player.mouse.wheel(0, 100);
      await expect(player.locator('canvas')).toHaveAttribute('data-zoom', '1', SLOW);
    }

    // Ids 0 and 1 are the host's team, 2 and 3 the guest's. All four start behind the two walls of arena02.
    const hostCanvas = page.locator('canvas');
    const guestCanvas = guest.locator('canvas');
    for (const [canvas, seen, enemies] of [[hostCanvas, '0,1', [2, 3]], [guestCanvas, '2,3', [0, 1]]] as const) {
      await expect(canvas).toHaveAttribute('data-fog', 'on');
      await expect(canvas).toHaveAttribute('data-floor', 'on', SLOW);
      await expect(canvas).toHaveAttribute('data-seen', seen, SLOW);
      for (const id of enemies) {
        await expect(canvas).toHaveAttribute(`data-bar${id}`, 'x');
        await expect(canvas).toHaveAttribute(`data-anim${id}`, 'x');
      }
    }
    await page.screenshot({ path: testInfo.outputPath('online-fog-start.png') });

    // Cy walks from y = -2, the end of the wall, to y = -4.84, and the guest's team sees Cy's champion, id 1. Not
    // further: past y = -5.28 the round pillar at (-9, -6) hides it from them again.
    walk(cy, -1, 1, 0);
    await orFail(expect(guestCanvas).toHaveAttribute('data-seen', '1,2,3', SLOW), joined.failed);
    await expect(guestCanvas).toHaveAttribute('data-anim1', 'Idle', SLOW);
    await guest.screenshot({ path: testInfo.outputPath('online-fog.png') });

    // Back behind the wall, to y = -1.54: it is gone, and the ring lies where it was last seen, for 2 s.
    walk(cy, 1, 6, 1);
    await orFail(expect(guestCanvas).toHaveAttribute('data-ghosts', '1', SLOW), joined.failed);
    await guest.screenshot({ path: testInfo.outputPath('online-fog-ring.png') });
    await expect(guestCanvas).toHaveAttribute('data-seen', '2,3', SLOW);
  } finally {
    for (const socket of idle) socket.close();
    expect(host.problems).toEqual([]);
    expect(joined.problems).toEqual([]);
    await context.close();
  }
});

/**
 * A TCP relay in front of the game server, for a connection that can be cut: `cut` drops every socket
 * and turns new ones away until `restore`, and for 3 s at least.
 */
async function startRelay(port: number) {
  const sockets = new Set<Socket>();
  let open = true;
  let cutAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const server = createServer((client) => {
    if (!open) return void client.destroy();
    const upstream = connect(port, '127.0.0.1');
    for (const [from, to] of [[client, upstream], [upstream, client]] as const) {
      sockets.add(from);
      from.pipe(to);
      from.on('error', () => to.destroy());
      from.on('close', () => {
        sockets.delete(from);
        to.destroy();
      });
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const drop = () => sockets.forEach((socket) => socket.destroy());
  return {
    url: `ws://127.0.0.1:${(server.address() as AddressInfo).port}`,
    cut() {
      open = false;
      cutAt = Date.now();
      drop();
    },
    restore() {
      timer = setTimeout(() => (open = true), Math.max(0, cutAt + 3000 - Date.now()));
    },
    async close() {
      clearTimeout(timer);
      drop();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

const abilityHud = (page: Page) => page.locator('[data-hud="cooldown-icons"] [data-part="ability-name"]');

/** Holds two movement keys until the local champion has moved (a fallen one does from its next round). */
async function expectMoves(page: Page, keys: readonly [string, string], failed: Promise<never>): Promise<void> {
  const where = () =>
    page.locator('canvas').evaluate((canvas) => `${canvas.getAttribute('data-p0x')},${canvas.getAttribute('data-p0y')}`);
  const standing = await where();
  for (const key of keys) await page.keyboard.down(key);
  await orFail(expect.poll(where, SLOW).not.toBe(standing), failed);
  for (const key of keys) await page.keyboard.up(key);
}

/** The scoreboard's cells by champion id: each page lists its own team first. */
const scoreboard = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[data-hud="scoreboard"] [data-row]:not([data-row="header"])')]
      .map((row) =>
        [row.getAttribute('data-row'), ...['name', 'state', 'kills', 'deaths'].map((part) => row.querySelector(`[data-part="${part}"]`)?.textContent)].join(' '),
      )
      .sort(),
  );

/** A host and a guest in one room, on the two servers or relays their addresses name. */
async function enterRoom(host: Page, guest: Page, server: string, guestServer = server): Promise<string> {
  await host.goto(`/?server=${server}`);
  await field(host, 'name').fill('Ada');
  await action(host, 'create').click();
  await step(host, 'room').waitFor(SLOW);
  const code = new URL(host.url()).searchParams.get('room') ?? '';
  await guest.goto(`/?server=${guestServer}&room=${code}`);
  await field(guest, 'name').fill('Bo');
  await action(guest, 'join').click();
  await step(guest, 'room').waitFor(SLOW);
  await champion(guest, 'ysmeer').click();
  await expect(place(host, 'B', 0, 'champion')).toHaveText('Ysmeer');
  return code;
}

test('a reload keeps the seat in the lobby, and a second tab takes it over', async ({ page, browser }, testInfo) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const guest = await context.newPage();
  const host = watchProblems(page);
  const joined = watchProblems(guest);
  try {
    await enterRoom(page, guest, SERVER);
    await action(guest, 'ready').click();
    await expect(place(page, 'B', 0, 'state')).toHaveText('ready');

    await guest.reload();
    await orFail(step(guest, 'room').waitFor(), joined.failed);
    await expect(place(guest, 'B', 0, 'tags')).toHaveText('(you)');
    await expect(place(guest, 'B', 0, 'champion')).toHaveText('Ysmeer');
    await expect(place(page, 'B', 0, 'state')).toHaveText('not ready');
    await expect(place(page, 'B', 0, 'name')).toHaveText('Bo');

    const address = guest.url();
    await guest.goto('about:blank');
    await expect(place(page, 'B', 0, 'state')).toHaveText('away');
    await page.screenshot({ path: testInfo.outputPath('lobby-away.png') });
    await guest.goto(address);
    await orFail(step(guest, 'room').waitFor(), joined.failed);
    await expect(place(page, 'B', 0, 'state')).toHaveText('not ready');
    await expect(place(page, 'B', 0, 'champion')).toHaveText('Ysmeer');

    // A tab a page opens starts with a copy of the session storage, as a duplicated tab does.
    const popup = guest.waitForEvent('popup');
    await guest.evaluate(() => void window.open(location.href));
    const second = await popup;
    await orFail(step(second, 'room').waitFor(), joined.failed);
    await expect(place(second, 'B', 0, 'tags')).toHaveText('(you)');
    await expect(message(guest)).toHaveText(ELSEWHERE);
    await expect(step(guest, 'room')).toHaveCount(0);
  } finally {
    expect(host.problems).toEqual([]);
    expect(joined.problems).toEqual([]);
    await context.close();
  }
});

test('a reload and a cut connection lead back into the running match', async ({ page, browser }, testInfo) => {
  test.setTimeout(400_000);
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const guest = await context.newPage();
  const relay = await startRelay(serverPort(readPort()));
  const host = watchProblems(page);
  // The browser logs the connections the relay refuses; nothing else may be on the guest's console.
  const refused: string[] = [];
  guest.on('pageerror', (error) => refused.push(`pageerror: ${error.message}`));
  guest.on('console', (line) => {
    if (line.type() === 'error' && !/^WebSocket connection to .* failed/.test(line.text())) refused.push(line.text());
  });
  const never = new Promise<never>(() => undefined);
  try {
    await enterRoom(page, guest, SERVER, relay.url);
    await action(page, 'ready').click();
    await action(guest, 'ready').click();
    await waitForPhase(page, 'round', host.failed);
    await waitForPhase(guest, 'round', never);

    await guest.reload();
    await expect(guest.locator('canvas')).toHaveAttribute('data-arena', 'arena01', SLOW);
    await expect(abilityHud(guest)).toHaveText(abilityNames('ysmeer'), SLOW);
    await expectMoves(guest, ['w', 'd'], never);
    await expect(async () => expect(await scoreboard(guest)).toEqual(await scoreboard(page))).toPass(SLOW);

    relay.cut();
    const lost = guest.locator('#lobby [data-lobby="lost"]');
    await expect(lost).toHaveText(LOST, SLOW);
    await guest.screenshot({ path: testInfo.outputPath('lost.png') });
    relay.restore();
    await expect(lost).toHaveCount(0, SLOW);
    await expect(abilityHud(guest)).toHaveText(abilityNames('ysmeer'), SLOW);
    await expectMoves(guest, ['s', 'a'], never);
  } finally {
    expect(host.problems).toEqual([]);
    expect(refused).toEqual([]);
    await context.close();
    await relay.close();
  }
});

/** Every address the page asks for that is not the host's own. What it makes itself (`blob:`, `data:`) stays in it. */
function watchRequests(page: Page): string[] {
  const elsewhere: string[] = [];
  const see = (url: string) => {
    const { protocol, host } = new URL(url);
    if (protocol !== 'blob:' && protocol !== 'data:' && host !== HOSTED) elsewhere.push(url);
  };
  page.on('request', (request) => see(request.url()));
  page.on('websocket', (socket) => see(socket.url()));
  return elsewhere;
}

test('friends open the hosted page, play a match by the copied link, and play a second one', async ({ page, browser }, testInfo) => {
  test.setTimeout(400_000);
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const guest = await context.newPage();
  const host = watchProblems(page);
  const joined = watchProblems(guest);
  const elsewhere = [watchRequests(page), watchRequests(guest)];
  try {
    await page.goto(`http://${HOSTED}/`);
    // The page was opened as this computer, so it asks for the addresses a friend can open. This host
    // listens on 127.0.0.1 alone, and that is the one it names.
    const addresses = page.waitForResponse(`http://${HOSTED}/addresses.json`);
    await page.locator('[data-screen="start"] [data-action="online"]').click();
    expect(await (await addresses).json()).toEqual([`http://${HOSTED}`]);
    await field(page, 'name').fill('Ada');
    await action(page, 'create').click();
    await orFail(step(page, 'room').waitFor(SLOW), host.failed);
    const code = new URL(page.url()).searchParams.get('room') ?? '';
    await expect(field(page, 'link')).toHaveValue(`http://${HOSTED}/?room=${code}`);
    await action(page, 'copy').click();
    await expect(action(page, 'copy')).toHaveText('Copied');

    await guest.goto(await field(page, 'link').inputValue());
    await field(guest, 'name').fill('Bo');
    await action(guest, 'join').click();
    await orFail(step(guest, 'room').waitFor(SLOW), joined.failed);
    await champion(guest, 'ysmeer').click();
    await expect(place(page, 'B', 0, 'champion')).toHaveText('Ysmeer');
    await action(page, 'ready').click();
    await action(guest, 'ready').click();
    const back = (player: Page) => player.locator('[data-screen="result"] [data-action="lobby"]');
    // The guest has the settings open and a slider held when the match ends: the result takes their place.
    await orFail(waitForPhase(guest, 'round', joined.failed), joined.failed);
    // The match goes on under the menu with friends, so its display stays. Under the settings it is hidden.
    const health = guest.locator('[data-hud="health-bar"]');
    await guest.keyboard.press('Escape');
    await expect(guest.locator('[data-screen="menu"]')).toBeVisible();
    await expect(health).toBeVisible();
    await guest.locator('[data-screen="menu"] [data-action="settings"]').click();
    await expect(health).toBeHidden();
    const volume = guest.locator('[data-screen="settings"] [data-action="volume"]');
    const box = (await volume.boundingBox())!;
    await guest.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2);
    await guest.mouse.down();
    await expect(volume).not.toHaveValue('1');
    const held = Number(await volume.inputValue());
    await orFail(expect(back(page)).toBeVisible({ timeout: 240_000 }), host.failed);
    await orFail(expect(back(guest)).toBeVisible(SLOW), joined.failed);
    await guest.mouse.up();
    expect(await guest.evaluate((name) => JSON.parse(localStorage.getItem(name) ?? 'null') as unknown, SETTINGS_KEY)).toMatchObject({ volume: held });
    await expect(guest.locator('[data-screen="settings"]')).toBeHidden();
    await expect(back(page)).toHaveText('Back to the lobby');
    for (const player of [page, guest]) await expect(player.locator('[data-screen="result"] button')).toHaveText(['Back to the lobby']);
    const titles: string[] = [];
    for (const player of [page, guest]) {
      const title = await player.locator('[data-screen="result"] [data-part="title"]').textContent();
      titles.push(title ?? '');
      await expect(player.locator('[data-screen="result"] [data-action="lobby"]')).toBeFocused();
      await expectRing(player);
      await player.evaluate(() => document.fonts.ready);
      for (const [viewport, size] of [[{ width: 1920, height: 1080 }, '-1080'], [{ width: 1280, height: 720 }, '']] as const) {
        await player.setViewportSize(viewport);
        await expectUncut(player);
        await player.screenshot({ path: testInfo.outputPath(`${title === 'Victory' ? 'result' : 'defeat'}${size}.png`) });
      }
    }
    expect(titles.sort()).toEqual(['Defeat', 'Victory']);
    await page.screenshot({ path: testInfo.outputPath('online-result.png') });

    await back(page).click();
    await orFail(step(page, 'room').waitFor(SLOW), host.failed);
    await back(guest).click();
    await orFail(step(guest, 'room').waitFor(SLOW), joined.failed);
    for (const player of [page, guest]) {
      expect(new URL(player.url()).searchParams.get('room')).toBe(code);
      await expect(place(player, 'A', 0, 'name')).toHaveText('Ada');
      await expect(place(player, 'B', 0, 'name')).toHaveText('Bo');
      await expect(place(player, 'B', 0, 'champion')).toHaveText('Ysmeer');
    }
    await page.locator(`${LOBBY} [data-arena-id="arena02"]`).click();
    await expect(current(guest, 'data-arena-id')).toHaveAttribute('data-arena-id', 'arena02');
    await action(page, 'ready').click();
    await action(guest, 'ready').click();
    for (const [player, problems] of [[page, host], [guest, joined]] as const) {
      await orFail(expect(player.locator('canvas')).toHaveAttribute('data-arena', 'arena02', SLOW), problems.failed);
      await waitForPhase(player, 'round', problems.failed);
    }
  } finally {
    expect(elsewhere).toEqual([[], []]);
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
