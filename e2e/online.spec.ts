import { connect, createServer, type AddressInfo, type Socket } from 'node:net';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { readPort, serverPort } from './port';
import { kitPanelLines } from '../packages/client/src/kit-panel';
import { encodeClientMessage, PROTOCOL_VERSION } from '../packages/protocol/src/index';
import {
  HOSTED,
  SERVER,
  SHOWN,
  SLOW,
  action,
  countdownNotes,
  expectRing,
  expectUncut,
  field,
  hostWithNetworks,
  noteCountdowns,
  numbersOf,
  orFail,
  readKit,
  readSetup,
  step,
  waitForPhase,
  watchProblems,
} from './support';
import { championName, ROSTER_IDS } from '../packages/client/src/roster';
import { SETTINGS_KEY } from '../packages/client/src/platform';
import { openSession, type Session } from '../packages/client/src/net/session';
import { createSocketTransport } from '../packages/client/src/socket-transport';
import { FROM_LINK } from '../packages/client/src/online-words';

// The online screen, in front of the game server Playwright starts beside the dev server: the way in from
// the start screen, two browsers in one room, the match the two start from there, and the problems that end in a
// sentence.

const ELSEWHERE = 'You opened this room in another tab. Go on there.';
const LOST = 'The connection is lost. Trying again.';
const UNREACHABLE =
  'The game server does not answer. Check that it is running and that you are in the same network, then try again.';
const BAD_SERVER = 'The server address in this link is not valid. It has to start with ws:// or wss://.';
/** Colours of menus/base.css, as a browser writes them. */
const ALLY = 'rgb(61, 220, 132)';
const ENEMY = 'rgb(255, 107, 107)';
const WARN = 'rgb(255, 181, 154)';

const ROOM = '[data-screen="room"]';
const message = (page: Page) => page.locator(`${SHOWN} [data-part="message"]`);
/** One part of a place in a team: `name`, `tags`, `champion` or `state`. */
const place = (page: Page, team: 'A' | 'B', index: number, part: string) =>
  page.locator(`${ROOM} [data-team="${team}"] [data-place="${index}"] [data-part="${part}"]`);
const current = (page: Page, attribute: string) => page.locator(`${ROOM} [${attribute}][aria-checked="true"]`);
/** A piece of the room's ring, one a place: `A0` to `B2`. */
const piece = (page: Page, seat: string) => page.locator(`${ROOM} [data-seat="${seat}"]`);

/** "Change champion", the pick and "Take". */
async function pickChampion(page: Page, id: string): Promise<void> {
  await action(page, 'change').click();
  const champions = page.locator('[data-screen="champions"]');
  await champions.locator(`[data-champion="${id}"]`).click();
  await champions.locator('[data-action="take"]').click();
  await expect(champions).toHaveCount(0);
}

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
    await expect(page.locator('[data-screen="friends"]')).toHaveCount(0);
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
    // The button that Enter presses is the filled one.
    await expect(action(page, 'create')).toHaveClass('go');
    await expect(action(page, 'join')).toHaveClass('line');
    await expect(message(page)).toHaveText('');
    await page.screenshot({ path: testInfo.outputPath('friends-start.png') });
    await action(page, 'create').click();
    await orFail(step(page, 'room').waitFor(), host.failed);
    const code = (await page.locator(`${ROOM} [data-part="code"]`).textContent()) ?? '';
    expect(code).toMatch(/^[A-Z2-9]{5}$/);
    expect(new URL(page.url()).searchParams.get('room')).toBe(code);

    await guest.goto(page.url());
    await orFail(step(guest, 'start').waitFor(), joined.failed);
    await expect(field(guest, 'code')).toHaveValue(code);
    await expect(field(guest, 'name')).toBeFocused();
    await expect(message(guest)).toHaveText(FROM_LINK);
    await expect(action(guest, 'join')).toHaveClass('go');
    await expect(action(guest, 'create')).toHaveClass('line');
    await field(guest, 'name').fill('Bo');
    await guest.keyboard.press('Enter');
    await orFail(step(guest, 'room').waitFor(), joined.failed);

    // The name is text: its tags show as typed. The joiner takes the team with fewer people.
    for (const room of [page, guest]) {
      await expect(place(room, 'A', 0, 'name')).toHaveText('<b>Ada</b>');
      await expect(place(room, 'B', 0, 'name')).toHaveText('Bo');
      await expect(place(room, 'A', 1, 'name')).toHaveText('Free place');
      await expect(place(room, 'A', 1, 'champion')).toHaveText('A bot plays here');
    }
    await expect(place(page, 'A', 0, 'tags')).toHaveText('(you, host)');
    await expect(place(guest, 'A', 0, 'tags')).toHaveText('(host)');
    await expect(place(guest, 'B', 0, 'tags')).toHaveText('(you)');
    await expect(place(page, 'B', 0, 'state')).toHaveText('Choosing');
    // Someone joining leaves the focus where the room opened it.
    await expect(action(page, 'copy')).toBeFocused();
    await expect(action(guest, 'change')).toBeFocused();
    await expect(field(page, 'link')).toHaveValue(page.url());
    await action(page, 'copy').click();
    await expect(action(page, 'copy')).toHaveText('Link copied');
    await expect(action(page, 'copy')).toHaveText('Copy link');
    await page.screenshot({ path: testInfo.outputPath('room-two.png') });
    expect(await page.locator('canvas').count()).toBe(0);

    await action(guest, 'leave').click();
    await orFail(step(guest, 'start').waitFor(), joined.failed);
    await expect(field(guest, 'name')).toHaveValue('Bo');
    await expect(field(guest, 'code')).toHaveValue(code);
    await expect(message(guest)).toHaveText('');
    expect(new URL(guest.url()).searchParams.has('room')).toBe(false);
    await expect(place(page, 'B', 0, 'name')).toHaveText('Free place');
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

test('a match that starts meanwhile closes the champion screen, and both play it', async ({ page, browser }, testInfo) => {
  // Two matches drawn without a graphics card on one machine.
  test.setTimeout(240_000);
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const guest = await context.newPage();
  const host = watchProblems(page);
  const joined = watchProblems(guest);
  // The guest's "not ready" never reaches the server, as when the match starts before it gets there.
  await guest.routeWebSocket(SERVER, (socket) => {
    const server = socket.connectToServer();
    socket.onMessage((message) => {
      if (message !== encodeClientMessage({ t: 'ready', ready: false })) server.send(message);
    });
  });
  try {
    await page.goto(`/?server=${SERVER}`);
    await field(page, 'name').fill('Ada');
    await action(page, 'create').click();
    await orFail(step(page, 'room').waitFor(), host.failed);

    await pickChampion(page, 'quillon');
    await expect(place(page, 'A', 0, 'champion')).toHaveText('Quillon');
    await page.locator(`${ROOM} [data-arena-id="lockworks"]`).click();
    await expect(current(page, 'data-arena-id')).toHaveAttribute('data-arena-id', 'lockworks');

    await guest.goto(page.url());
    await field(guest, 'name').fill('Bo');
    await action(guest, 'join').click();
    await orFail(step(guest, 'room').waitFor(), joined.failed);
    await expect(current(guest, 'data-arena-id')).toHaveAttribute('data-arena-id', 'lockworks');
    await expect(guest.locator(`${ROOM} .foot [role="radio"]:enabled`)).toHaveCount(0);
    await pickChampion(guest, 'ysmeer');
    await expect(place(guest, 'B', 0, 'champion')).toHaveText('Ysmeer');
    await expect(place(page, 'B', 0, 'champion')).toHaveText('Ysmeer');

    await action(page, 'ready').click();
    await expect(action(page, 'ready')).toHaveAttribute('aria-pressed', 'true');
    await expect(action(page, 'ready')).toHaveText('Not ready');
    await expect(message(page)).toHaveText('Waiting for Bo.');
    await expect(place(guest, 'A', 0, 'state')).toHaveText('Ready');
    // The guest is ready first, so the host's Ready is the one that starts the match.
    await action(page, 'ready').click();
    await expect(action(page, 'ready')).toHaveText('Ready');
    await action(guest, 'ready').click();
    await expect(place(page, 'B', 0, 'state')).toHaveText('Ready');
    await action(guest, 'change').click();
    const champions = guest.locator('[data-screen="champions"]');
    await champions.locator('[data-champion="quillon"]').click();
    // The host's match is held while it loads: the room stays, and takes no click, until the first picture.
    let load = () => {};
    const held = new Promise<void>((resolve) => (load = resolve));
    await page.route('**/models/**', async (route) => {
      await held;
      await route.continue();
    });
    await action(page, 'ready').click();
    await expect(page.locator('canvas')).toHaveCount(1);
    await expect(step(page, 'room')).toBeVisible();
    await expect(page.locator(`${ROOM} [data-stage]`)).toHaveAttribute('inert');
    const ready = (await action(page, 'ready').boundingBox())!;
    const under = () =>
      page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest('[data-screen]')?.getAttribute('data-screen'), [ready.x + ready.width / 2, ready.y + ready.height / 2]);
    expect(await under()).toBe('room');
    await expect(page.locator('[data-hud="health-bar"]')).toBeHidden();
    load();

    for (const [player, problems] of [[page, host], [guest, joined]] as const) {
      await waitForPhase(player, 'round', problems.failed);
      await expect(player.locator('canvas')).toHaveAttribute('data-arena', 'lockworks');
      await expect(player.locator('[data-screen="friends"], [data-screen="room"], [data-screen="champions"]')).toHaveCount(0);
      await expect(player.locator('[data-hud="scoreboard"] [data-row]:not([data-row="header"])')).toHaveCount(4);
    }
    const hud = (player: Page) => player.locator('[data-hud="cooldown-icons"] [data-part="ability-name"]');
    await expect(hud(page)).toHaveText(abilityNames('quillon'));
    await expect(hud(guest)).toHaveText(abilityNames('ysmeer'));

    // The host's champion is id 0, the first of team A: on her own page the position hooks are hers, on the
    // guest's page the clip hook of her id. She starts behind a wall, unseen by the guest's team, whose page
    // then draws nothing of her and reads `x`, until the guest's bot walks round it: she walks north, past its
    // end at y = 2.75, into their sight.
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
    await pickChampion(page, 'hargrim');
    await page.locator(`${ROOM} [data-arena-id="lockworks"]`).click();
    await expect(current(guest, 'data-arena-id')).toHaveAttribute('data-arena-id', 'lockworks');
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

    // Zoom 1, so the pictures show the whole arena: eight notches of the wheel out from the default.
    for (const player of [page, guest]) {
      for (let i = 0; i < 8; i++) await player.mouse.wheel(0, 100);
      await expect(player.locator('canvas')).toHaveAttribute('data-zoom', '1', SLOW);
    }

    // Ids 0 and 1 are the host's team, 2 and 3 the guest's. All four start behind the two walls of The Lockworks.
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

    // Cy walks from y = -2, behind the wall, which ends at y = -2.75, to y = -5.3, and the guest's team sees Cy's
    // champion, id 1. It does so from about y = -4.85 to y = -6.45, where a pillar hides it again.
    walk(cy, -1, 6, 0);
    await orFail(expect(guestCanvas).toHaveAttribute('data-seen', '1,2,3', SLOW), joined.failed);
    await expect(guestCanvas).toHaveAttribute('data-anim1', 'Idle', SLOW);
    await guest.screenshot({ path: testInfo.outputPath('online-fog.png') });

    // Back behind the wall, to y = -1.63: it is gone, and the ring lies where it was last seen, for 2 s.
    walk(cy, 1, 10, 6);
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

/** A player with no page, who joins through the net core. */
function joinSession(code: string, name: string): Promise<Session> {
  return new Promise((resolve, reject) => {
    const session: Session = openSession(
      createSocketTransport(SERVER),
      { kind: 'join', name, roomCode: code },
      {
        welcome() {},
        room: () => resolve(session),
        refused() {},
        ended: (end) => reject(new Error(`${name} did not get into room ${code}: ${end.why}`)),
        matchStart() {},
      },
      0,
    );
  });
}

/** The names that need the most space in a place of the room: sixteen wide letters, and ten, which are written larger. */
const WIDE = ['W', 'M', '@', 'Q', 'G', 'O'].map((letter, i) => letter.repeat(i % 2 === 0 ? 16 : 10));

test('the room fits full of long names', async ({ page, browser }, testInfo) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const guest = await context.newPage();
  const host = watchProblems(page);
  const joined = watchProblems(guest);
  const sessions: Session[] = [];
  try {
    await page.goto(`/?server=${SERVER}`);
    await field(page, 'name').fill(WIDE[0]!);
    await page.evaluate(() => document.fonts.ready);
    await expectUncut(page);
    await page.screenshot({ path: testInfo.outputPath('friends.png') });
    await action(page, 'create').click();
    await orFail(step(page, 'room').waitFor(SLOW), host.failed);
    await page.locator(`${ROOM} [data-team-size="3"]`).click();
    await expect(current(page, 'data-team-size')).toHaveAttribute('data-team-size', '3');
    const code = new URL(page.url()).searchParams.get('room') ?? '';
    // The second to join plays in the other team, East.
    await guest.goto(page.url());
    await field(guest, 'name').fill(WIDE[1]!);
    await action(guest, 'join').click();
    await orFail(step(guest, 'room').waitFor(SLOW), joined.failed);
    for (const name of WIDE.slice(2)) sessions.push(await joinSession(code, name));
    for (const session of sessions.slice(0, 2)) session.send({ t: 'ready', ready: true });
    await expect(page.locator(`${ROOM} [data-free="false"]`)).toHaveCount(6);
    await expect(page.locator(`${ROOM} [data-part="state"]`).filter({ hasText: 'Ready' })).toHaveCount(2);

    // Every place is taken, so "Switch team" says so in today's sentence.
    await action(page, 'switch').click();
    await expect(message(page)).toHaveText('That team is full.');
    await expect(message(page)).toHaveCSS('color', WARN);
    // And the longest sentence the ring has to hold.
    await page.locator(`${ROOM} [data-team-size="2"]`).click();
    await expect(message(page)).toHaveText('Not everyone fits into 2v2. Someone has to switch team, or leave and join again.');
    for (const [player, side] of [[page, ''], [guest, '-east']] as const) {
      await player.evaluate(() => document.fonts.ready);
      for (const [viewport, size] of [[{ width: 1920, height: 1080 }, '-1080'], [{ width: 1280, height: 720 }, '']] as const) {
        await player.setViewportSize(viewport);
        // The server draws the code, so the widest one there can be takes its place.
        await player.locator(`${ROOM} [data-part="code"]`).evaluate((code) => { code.textContent = 'WWWWW'; });
        await expectUncut(player);
        await player.screenshot({ path: testInfo.outputPath(`room${side}${size}.png`) });
      }
    }
  } finally {
    for (const session of sessions) session.drop();
    expect(host.problems).toEqual([]);
    expect(joined.problems).toEqual([]);
    await context.close();
  }
});

test('a guest sees the setup, the host changes it', async ({ page, browser }, testInfo) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const guest = await context.newPage();
  const host = watchProblems(page);
  const joined = watchProblems(guest);
  try {
    await meetInRoom(page, guest, SERVER);
    const aside = (player: Page) => player.locator(`${ROOM} .aside`);
    await expect(aside(guest)).toHaveText('Ada chooses these.');
    await expect(aside(page)).toBeHidden();
    await expect(guest.locator(`${ROOM} .foot [role="radio"]`)).not.toHaveCount(0);
    await expect(guest.locator(`${ROOM} .foot [role="radio"]:enabled`)).toHaveCount(0);
    const opacity = (selector: string) => guest.locator(`${ROOM} ${selector}`).first().evaluate((element) => Number(getComputedStyle(element).opacity));
    expect(await opacity('[data-arena-id][aria-checked="true"]')).toBe(1);
    expect(await opacity('[data-arena-id][aria-checked="false"]')).toBeLessThan(0.5);
    // The own team has the circle and the ally colour of the match, the other one the diamond and the enemy colour.
    for (const [player, own, other] of [[page, 'A', 'B'], [guest, 'B', 'A']] as const) {
      const team = (id: string) => player.locator(`${ROOM} [data-team="${id}"]`);
      await expect(team(own).locator('h2 circle')).toHaveCSS('fill', ALLY);
      await expect(team(other).locator('h2 path')).toHaveCSS('fill', ENEMY);
      await expect(team(own).locator('[data-place="0"] .sign circle')).toHaveCSS('stroke', ALLY);
      await expect(team(other).locator('[data-place="0"] .sign circle')).toHaveCSS('stroke', ENEMY);
    }

    await page.locator(`${ROOM} [data-arena-id="lockworks"]`).click();
    await page.locator(`${ROOM} [data-team-size="3"]`).click();
    await page.locator(`${ROOM} [data-difficulty="hard"]`).click();
    for (const player of [page, guest]) {
      await expect(current(player, 'data-arena-id')).toHaveAttribute('data-arena-id', 'lockworks');
      await expect(current(player, 'data-team-size')).toHaveAttribute('data-team-size', '3');
      await expect(current(player, 'data-difficulty')).toHaveAttribute('data-difficulty', 'hard');
      // One piece a place. A free one is lit: a bot plays there.
      await expect(player.locator(`${ROOM} [data-lit]`)).toHaveCount(6);
      await expect(player.locator(`${ROOM} [data-lit="true"]`)).toHaveCount(4);
      await expect(piece(player, 'A0')).toHaveAttribute('data-lit', 'false');
      await expect(piece(player, 'B0')).toHaveAttribute('data-lit', 'false');
      // The pieces stand as the places do: from the top, team A at the left and team B at the right.
      const middles = (team: string) =>
        player.locator(`${ROOM} [data-seat^="${team}"]`).evaluateAll((pieces) =>
          pieces
            .sort((a, b) => a.getAttribute('data-seat')!.localeCompare(b.getAttribute('data-seat')!))
            .map((piece) => piece.getBoundingClientRect())
            .map((box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 })),
        );
      for (const [team, side] of [['A', -1], ['B', 1]] as const) {
        const at = await middles(team);
        expect(at.map(({ x }) => Math.sign(x - 640))).toEqual([side, side, side]);
        expect(at.map(({ y }) => y)).toEqual(at.map(({ y }) => y).sort((a, b) => a - b));
      }
      await expect(message(player)).toHaveText('Choose your champion, then press Ready.');
    }
    // A free place is a dark disc of its badge's size.
    const badge = (await guest.locator(`${ROOM} [data-team="A"] [data-place="1"] .badge`).boundingBox())!;
    const disc = (await guest.locator(`${ROOM} [data-team="A"] [data-place="1"] .empty`).boundingBox())!;
    expect([disc.width, disc.height]).toEqual([badge.width, badge.height]);
    await guest.screenshot({ path: testInfo.outputPath('room-guest.png') });

    // A message of the room between pressing and releasing the mouse takes neither the click nor the focus.
    await action(guest, 'ready').hover();
    await guest.mouse.down();
    await page.locator(`${ROOM} [data-team-size="2"]`).click();
    await expect(guest.locator(`${ROOM} [data-lit]`)).toHaveCount(4);
    await expect(action(guest, 'ready')).toBeFocused();
    await guest.mouse.up();
    for (const player of [page, guest]) await expect(piece(player, 'B0')).toHaveAttribute('data-lit', 'true');
    await expect(action(guest, 'ready')).toBeFocused();
    await expect(message(guest)).toHaveText('Waiting for Ada.');
    await action(guest, 'ready').click();
    for (const player of [page, guest]) await expect(piece(player, 'B0')).toHaveAttribute('data-lit', 'false');
    await action(page, 'ready').click();
    for (const player of [page, guest]) await expect(piece(player, 'A0')).toHaveAttribute('data-lit', 'true');
    await expect(message(page)).toHaveText('Waiting for Bo.');
  } finally {
    expect(host.problems).toEqual([]);
    expect(joined.problems).toEqual([]);
    await context.close();
  }
});

/** Tab, until the focus is there. */
async function tabTo(page: Page, target: Locator, key = 'Tab'): Promise<void> {
  for (let i = 0; i < 30; i++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press(key);
  }
  await expect(target).toBeFocused();
}

test('the keyboard alone leads into a room and through it', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const guest = await context.newPage();
  const host = watchProblems(page);
  const joined = watchProblems(guest);
  try {
    await page.goto(`/?server=${SERVER}`);
    await field(page, 'name').fill('Ada');
    await action(page, 'create').click();
    await orFail(step(page, 'room').waitFor(SLOW), host.failed);
    const code = new URL(page.url()).searchParams.get('room') ?? '';

    await guest.goto(`/?server=${SERVER}`);
    await expect(field(guest, 'name')).toBeFocused();
    await guest.keyboard.type('Bo');
    await tabTo(guest, field(guest, 'code'));
    // As a code is read out or pasted: small letters and spaces, and more than the field takes.
    await guest.keyboard.insertText(` ${code.slice(0, 3).toLowerCase()} ${code.slice(3).toLowerCase()}xx`);
    await expect(field(guest, 'code')).toHaveValue(code);
    await expect(guest.locator('[data-screen="friends"] .windows i')).toHaveText([...code]);
    await expect(action(guest, 'join')).toHaveClass('go');
    await guest.keyboard.press('Enter');
    await orFail(step(guest, 'room').waitFor(SLOW), joined.failed);

    await expect(action(guest, 'change')).toBeFocused();
    await tabTo(guest, action(guest, 'switch'));
    await guest.keyboard.press('Enter');
    // The buttons go to the new place with the player, and keep the focus.
    await expect(place(guest, 'A', 1, 'name')).toHaveText('Bo');
    await expect(guest.locator(`${ROOM} [data-team="A"] [data-place="1"] [data-action="switch"]`)).toBeFocused();

    await tabTo(guest, action(guest, 'ready'));
    // A held key presses once.
    await guest.keyboard.down('Enter');
    await guest.keyboard.down('Enter');
    await guest.keyboard.up('Enter');
    await expect(action(guest, 'ready')).toHaveText('Not ready');
    await expect(place(page, 'A', 1, 'state')).toHaveText('Ready');
    await guest.keyboard.press('Enter');
    await expect(action(guest, 'ready')).toHaveText('Ready');
    await expect(place(page, 'A', 1, 'state')).toHaveText('Choosing');

    await guest.keyboard.press('Escape');
    await expect(step(guest, 'room')).toBeVisible();
    await tabTo(guest, action(guest, 'leave'), 'Shift+Tab');
    await guest.keyboard.press('Enter');
    await orFail(step(guest, 'start').waitFor(SLOW), joined.failed);
    await expect(field(guest, 'name')).toBeFocused();
    await expect(place(page, 'A', 1, 'name')).toHaveText('Free place');

    // Escape on the form leads back to the start screen.
    await guest.keyboard.press('Escape');
    await orFail(guest.locator('[data-screen="start"]').waitFor(SLOW), joined.failed);
  } finally {
    expect(host.problems).toEqual([]);
    expect(joined.problems).toEqual([]);
    await context.close();
  }
});

test('rests its two buttons while it connects, and they keep the focus', async ({ page }) => {
  // A server that takes the connection and says nothing.
  await page.routeWebSocket(SERVER, () => {});
  await page.goto(`/?server=${SERVER}`);
  await field(page, 'name').fill('Ada');
  await action(page, 'create').focus();
  await page.keyboard.press('Enter');
  await expect(message(page)).toHaveText('Connecting');
  for (const name of ['create', 'join']) await expect(action(page, name)).toHaveAttribute('aria-disabled', 'true');
  await expect(action(page, 'create')).toBeFocused();
  await field(page, 'code').fill('KQ7RM');
  await action(page, 'create').focus();
  await expect(message(page)).toHaveText(UNREACHABLE, SLOW);
  await expect(message(page)).toHaveCSS('color', WARN);
  await expect(action(page, 'create')).toBeFocused();
  // What was typed meanwhile stays.
  await expect(field(page, 'code')).toHaveValue('KQ7RM');
  await expect(action(page, 'create')).toBeEnabled();
});

test('both change champion in the room', async ({ page, browser }, testInfo) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const guest = await context.newPage();
  const host = watchProblems(page);
  const joined = watchProblems(guest);
  // While `late` is a list, what the server tells the guest waits in it.
  let late: (() => void)[] | null = null;
  await guest.routeWebSocket(SERVER, (socket) => {
    socket.connectToServer().onMessage((message) => {
      if (late) late.push(() => socket.send(message));
      else socket.send(message);
    });
  });
  try {
    await meetInRoom(page, guest, SERVER);
    const champions = guest.locator('[data-screen="champions"]');
    const had = (await place(page, 'B', 0, 'champion').textContent()) ?? '';
    expect(had).not.toBe('Ysmeer');
    const waiting: (() => void)[] = (late = []);
    await action(guest, 'ready').click();
    await expect(place(page, 'B', 0, 'state')).toHaveText('Ready');

    // The screen takes the guest's Ready back, so the match waits, also one the guest has no answer to yet.
    await action(guest, 'change').click();
    await expect(place(page, 'B', 0, 'state')).toHaveText('Choosing');
    late = null;
    for (const tell of waiting) tell();
    // It has no setup.
    await expect(champions.locator('.aside')).toHaveText('Your place in the room is kept. The match cannot start while you choose.');
    await expect(champions.locator('[data-arena-id], [data-team-size], [data-difficulty], [data-graphics], [data-action="start"]')).toHaveCount(0);
    await expect(champions.locator('[data-champion]:enabled')).toHaveCount(ROSTER_IDS.length);
    await expect(champions.locator('[data-champion][aria-checked="true"]')).toBeFocused();

    // Back and Escape change nothing. A pick alone is not sent.
    await champions.locator('[data-champion="ysmeer"]').click();
    await expect(champions.locator('[data-action="take"]')).toHaveText('Take Ysmeer');
    await champions.locator('[data-action="back"]').click();
    await expect(champions).toHaveCount(0);
    await expect(action(guest, 'change')).toBeFocused();
    await expect(action(guest, 'ready')).toHaveText('Ready');
    await action(guest, 'change').click();
    await champions.locator('[data-champion="ysmeer"]').click();
    await guest.keyboard.press('Escape');
    await expect(champions).toHaveCount(0);
    await expect(place(page, 'B', 0, 'champion')).toHaveText(had);

    for (const [player, team] of [[page, 'A'], [guest, 'B']] as const) {
      const screen = player.locator('[data-screen="champions"]');
      for (const id of player === guest ? ROSTER_IDS : ['quillon']) {
        await action(player, 'change').click();
        await screen.locator(`[data-champion="${id}"]`).click();
        await player.evaluate(() => document.fonts.ready);
        await expectUncut(player);
        if (player === guest && id === 'ysmeer') await player.screenshot({ path: testInfo.outputPath('room-champions.png') });
        await screen.locator('[data-action="take"]').click();
        await expect(screen).toHaveCount(0);
        await expect(action(player, 'change')).toBeFocused();
        for (const other of [page, guest]) await expect(place(other, team, 0, 'champion')).toHaveText(championName(id));
      }
    }
  } finally {
    expect(host.problems).toEqual([]);
    expect(joined.problems).toEqual([]);
    await context.close();
  }
});

test('a connection that breaks closes the champion screen', async ({ page, browser }) => {
  test.setTimeout(120_000);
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
  try {
    await meetInRoom(page, guest, SERVER, relay.url);
    await action(guest, 'change').click();
    await expect(guest.locator('[data-screen="champions"]')).toBeVisible();
    // The numbers lie over it, and go with it.
    await guest.locator('[data-screen="champions"] [data-action="numbers"]').click();
    relay.cut();
    await expect(guest.locator('[data-screen="champions"], [data-screen="numbers"]')).toHaveCount(0, SLOW);
    await expect(message(guest)).toHaveText(LOST);
    await expect(field(guest, 'name')).toBeFocused();
    relay.restore();
    await expect(step(guest, 'room')).toBeVisible(SLOW);
    await expect(action(guest, 'change')).toBeFocused();
  } finally {
    expect(host.problems).toEqual([]);
    expect(refused).toEqual([]);
    await context.close();
    await relay.close();
  }
});

test('shows one link for each network', async ({ page, context }, testInfo) => {
  test.setTimeout(120_000);
  const { problems, failed } = watchProblems(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const hosts = ['192.168.178.23', '10.8.0.2', '172.20.10.4', '192.168.56.1'];
  const code = await hostWithNetworks(page, hosts.map((host) => `http://${host}:8787`), failed);
  const links = page.locator(`${ROOM} [data-action="copy"]`);
  await expect(links).toHaveText(hosts);
  await expect(page.locator(`${ROOM} .pick`)).toHaveText('Copy the link for your network');
  // The button that had the focus is the first network's now.
  await expect(links.first()).toBeFocused();
  const inSight = () =>
    links.evaluateAll((buttons) => {
      const list = buttons[0]!.parentElement!.getBoundingClientRect();
      return buttons.filter((button) => {
        const box = button.getBoundingClientRect();
        return box.top >= list.top - 1 && box.bottom <= list.bottom + 1;
      }).length;
    });
  expect(await inSight()).toBe(3);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: testInfo.outputPath('room-networks.png') });
  await tabTo(page, links.nth(3));
  expect(await inSight()).toBe(3);
  await page.keyboard.press('Enter');
  await expect(links.nth(3)).toHaveText('Link copied');
  await expect(links.nth(3)).toBeFocused();
  const link = `http://${hosts[3]}:8787/?room=${code}`;
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
  await expect(field(page, 'link')).toHaveValue(link);
  await expect(links.nth(3)).toHaveText(hosts[3]!);
  expect(problems).toEqual([]);
});

test('says so when the computer is in no network', async ({ page }) => {
  test.setTimeout(120_000);
  const { problems, failed } = watchProblems(page);
  const code = await hostWithNetworks(page, [], failed);
  await expect(page.locator(`${ROOM} .note`)).toHaveText('Friends cannot open this link. Connect this computer to a network.');
  await expect(action(page, 'copy')).toHaveText('Copy link');
  await expect(field(page, 'link')).toHaveValue(`http://${HOSTED}/?room=${code}`);
  await page.evaluate(() => document.fonts.ready);
  await expectUncut(page);
  expect(problems).toEqual([]);
});

test('shows the link when the browser blocks copying', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const { problems, failed } = watchProblems(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
    document.execCommand = () => false;
  });
  const link = field(page, 'link');
  const selected = () => link.evaluate((input: HTMLInputElement) => input.value.slice(input.selectionStart!, input.selectionEnd!));
  const hosts = ['192.168.178.23', '10.8.0.2'];
  const code = await hostWithNetworks(page, hosts.map((host) => `http://${host}:8787`), failed, async () => {
    await expect(link).toHaveCSS('opacity', '0');
    await action(page, 'copy').click();
    await expect(link).toHaveCSS('opacity', '1');
    await expect(page.locator(`${ROOM} .pick`)).toHaveText('This browser blocks copying. Copy the link by hand.');
    await expect(link).toHaveValue(page.url());
    await expect(link).toBeFocused();
    expect(await selected()).toBe(page.url());
    // It can be pointed at, and it is the only way to the link left.
    const box = (await link.boundingBox())!;
    expect(box.width).toBeGreaterThan(200);
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.getAttribute('data-field'), [box.x + box.width / 2, box.y + box.height / 2])).toBe('link');
    await page.evaluate(() => document.fonts.ready);
    await expectUncut(page);
    await page.screenshot({ path: testInfo.outputPath('room-byhand.png') });
  });
  // The networks are known only now: the field goes with its link, and comes back with the one that is picked.
  const links = page.locator(`${ROOM} [data-action="copy"]`);
  await expect(links).toHaveText(hosts);
  await expect(link).toHaveCSS('opacity', '0');
  await links.nth(1).click();
  await expect(link).toHaveCSS('opacity', '1');
  await expect(link).toHaveValue(`http://${hosts[1]}:8787/?room=${code}`);
  expect(await selected()).toBe(`http://${hosts[1]}:8787/?room=${code}`);
  expect(problems).toEqual([]);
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

/** The plate of a lost connection lies over whatever is open, and takes no click. */
async function expectPlateOnTop(page: Page): Promise<void> {
  const found = await page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('#menus [data-lost]')!;
    const plate = root.querySelector<HTMLElement>('.notice')!;
    const box = plate.getBoundingClientRect();
    const inMiddle = () => plate.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
    const taken = inMiddle();
    plate.style.pointerEvents = 'auto';
    const onTop = inMiddle();
    plate.style.pointerEvents = '';
    return { taken, onTop };
  });
  expect(found).toEqual({ taken: false, onTop: true });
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
async function meetInRoom(host: Page, guest: Page, server: string, guestServer = server): Promise<string> {
  await host.goto(`/?server=${server}`);
  await field(host, 'name').fill('Ada');
  await action(host, 'create').click();
  await step(host, 'room').waitFor(SLOW);
  const code = new URL(host.url()).searchParams.get('room') ?? '';
  await guest.goto(`/?server=${guestServer}&room=${code}`);
  await field(guest, 'name').fill('Bo');
  await action(guest, 'join').click();
  await step(guest, 'room').waitFor(SLOW);
  await expect(place(host, 'B', 0, 'name')).toHaveText('Bo');
  return code;
}

/** The same, and the guest plays Ysmeer. */
async function enterRoom(host: Page, guest: Page, server: string, guestServer = server): Promise<string> {
  const code = await meetInRoom(host, guest, server, guestServer);
  await pickChampion(guest, 'ysmeer');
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
    await expect(place(page, 'B', 0, 'state')).toHaveText('Ready');

    await guest.reload();
    await orFail(step(guest, 'room').waitFor(), joined.failed);
    await expect(place(guest, 'B', 0, 'tags')).toHaveText('(you)');
    await expect(place(guest, 'B', 0, 'champion')).toHaveText('Ysmeer');
    await expect(place(page, 'B', 0, 'state')).toHaveText('Choosing');
    await expect(place(page, 'B', 0, 'name')).toHaveText('Bo');

    const address = guest.url();
    await guest.goto('about:blank');
    await expect(place(page, 'B', 0, 'state')).toHaveText('Away');
    await expect(page.locator(`${ROOM} [data-team="B"] [data-place="0"] .badge`)).toHaveCSS('opacity', '0.4');
    await expect(piece(page, 'B0')).toHaveAttribute('data-lit', 'false');
    await page.screenshot({ path: testInfo.outputPath('room-away.png') });
    await guest.goto(address);
    await orFail(step(guest, 'room').waitFor(), joined.failed);
    await expect(place(page, 'B', 0, 'state')).toHaveText('Choosing');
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
    const code = await enterRoom(page, guest, SERVER, relay.url);
    await action(page, 'ready').click();
    await action(guest, 'ready').click();
    await waitForPhase(page, 'round', host.failed);
    await waitForPhase(guest, 'round', never);

    // Until the match shows again, the form says where the page is going. The room would ask for a champion.
    let load = () => {};
    const held = new Promise<void>((resolve) => (load = resolve));
    await guest.route('**/models/**', async (route) => {
      await held;
      await route.continue();
    });
    await guest.reload();
    await expect(guest.locator('canvas')).toHaveCount(1, SLOW);
    await expect(message(guest)).toHaveText(`Back to room ${code}`);
    await expect(step(guest, 'room')).toHaveCount(0);
    load();
    await expect(guest.locator('canvas')).toHaveAttribute('data-arena', 'quarry', SLOW);
    await expect(abilityHud(guest)).toHaveText(abilityNames('ysmeer'), SLOW);
    await expectMoves(guest, ['w', 'd'], never);
    await expect(async () => expect(await scoreboard(guest)).toEqual(await scoreboard(page))).toPass(SLOW);

    const screen = (name: string) => guest.locator(`[data-screen="${name}"]`);
    const lost = guest.locator('#menus [data-lost]');
    // The menu and its settings are open when the connection breaks.
    await guest.keyboard.press('Escape');
    await screen('menu').locator('[data-action="settings"]').click();
    relay.cut();
    await expect(lost).toHaveText(LOST, SLOW);
    await expectPlateOnTop(guest);
    await screen('settings').locator('[data-action="back"]').click();
    await expect(screen('menu')).toBeVisible();
    await expectPlateOnTop(guest);
    // What opens now lies under it too, and works.
    await screen('menu').locator('[data-action="numbers"]').click();
    await expect(screen('numbers')).toBeVisible();
    await expectPlateOnTop(guest);
    await screen('numbers').locator('[data-action="back"]').click();
    await screen('menu').locator('[data-action="resume"]').click();
    await expect(screen('menu')).toBeHidden();
    await expectPlateOnTop(guest);
    await guest.screenshot({ path: testInfo.outputPath('lost.png') });
    await guest.keyboard.press('Escape');
    await expect(screen('menu')).toBeVisible();
    await expectPlateOnTop(guest);
    await screen('menu').locator('[data-action="settings"]').click();
    await expect(screen('settings')).toBeVisible();
    await expectPlateOnTop(guest);
    relay.restore();
    await expect(lost).toHaveCount(0, SLOW);
    await expect(abilityHud(guest)).toHaveText(abilityNames('ysmeer'), SLOW);
    await expectMoves(guest, ['s', 'a'], never);
    await expect(guest.locator(`[data-screen="friends"], ${ROOM}`)).toHaveCount(0);

    // A second tab takes the seat, and the first gives it up for good: its reload does not take it back.
    const popup = guest.waitForEvent('popup');
    await guest.evaluate(() => void window.open(location.href));
    const second = await popup;
    await expect(lost).toHaveText(ELSEWHERE, SLOW);
    await guest.reload();
    await expect(message(guest)).toHaveText(FROM_LINK);
    await expect(second.locator('canvas')).toHaveCount(1, SLOW);
    await expect(second.locator('#menus [data-lost]')).toHaveCount(0);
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

/** The types the menus' pictures and fonts must have, since the server says `nosniff`. */
const TYPES: Readonly<Record<string, string>> = { webp: 'image/webp', woff2: 'font/woff2', ttf: 'font/ttf' };

/** What the page asks for, as it is answered: the address, the status and the type. */
function watchResponses(page: Page): { url: string; status: number; type: string | undefined }[] {
  const answered: { url: string; status: number; type: string | undefined }[] = [];
  page.on('response', (response) => answered.push({ url: response.url(), status: response.status(), type: response.headers()['content-type'] }));
  page.on('requestfailed', (request) => answered.push({ url: request.url(), status: 0, type: request.failure()?.errorText }));
  return answered;
}

/** Waits for the fonts and every picture of the page, then: each request answered 200 by the host, with its type. */
async function expectServed(page: Page, answered: ReturnType<typeof watchResponses>): Promise<void> {
  await expect.poll(() => page.evaluate(() => [...document.images].every((img) => img.complete && img.naturalWidth > 0))).toBe(true);
  await page.evaluate(() => document.fonts.ready);
  const wrong = answered.filter(({ url, status, type }) => {
    const expected = TYPES[new URL(url).pathname.split('.').pop()!];
    return status !== 200 || new URL(url).host !== HOSTED || (expected !== undefined && type !== expected);
  });
  expect(wrong).toEqual([]);
  for (const ending of Object.keys(TYPES)) {
    expect(answered.filter(({ url }) => url.endsWith(`.${ending}`)), ending).not.toEqual([]);
  }
}

test('friends open the hosted page, play a match by the copied link, and play a second one', async ({ page, browser }, testInfo) => {
  test.setTimeout(400_000);
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const guest = await context.newPage();
  const host = watchProblems(page);
  const joined = watchProblems(guest);
  const elsewhere = [watchRequests(page), watchRequests(guest)];
  const answered = [watchResponses(page), watchResponses(guest)] as const;
  try {
    await noteCountdowns(page);
    await noteCountdowns(guest);
    await page.goto(`http://${HOSTED}/`);
    // The champion screen before a match has every figure and arena of the menus.
    await page.locator('[data-screen="start"] [data-action="bots"]').click();
    await expectServed(page, answered[0]);
    await page.locator('[data-screen="champions"] [data-action="back"]').click();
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
    await expect(action(page, 'copy')).toHaveText('Link copied');

    await guest.goto(await field(page, 'link').inputValue());
    await field(guest, 'name').fill('Bo');
    await action(guest, 'join').click();
    await orFail(step(guest, 'room').waitFor(SLOW), joined.failed);
    await pickChampion(guest, 'ysmeer');
    await expect(place(page, 'B', 0, 'champion')).toHaveText('Ysmeer');
    // The start screen, the champion screens and the room.
    await expectServed(page, answered[0]);
    await expectServed(guest, answered[1]);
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
    // Both saw the countdown of the second round, with everyone standing and the start zoom from its first
    // frame. A slow frame may miss a number.
    for (const player of [page, guest]) {
      const notes = await countdownNotes(player, 1);
      expect(notes.length, 'the countdown after round 1 was seen').toBeGreaterThan(0);
      for (const note of notes) {
        expect([note.anims, note.bars, note.zoom, note.timer]).toEqual([
          ['Idle', 'Idle', 'Idle', 'Idle'],
          ['100', '100', '100', '100'],
          '0.12',
          '1:30',
        ]);
      }
      const numbers = numbersOf(notes);
      expect(numbers, 'the numbers fall, from 3 to 1').toEqual(['3', '2', '1'].filter((number) => numbers.includes(number)));
    }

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
    await page.locator(`${ROOM} [data-arena-id="lockworks"]`).click();
    await expect(current(guest, 'data-arena-id')).toHaveAttribute('data-arena-id', 'lockworks');
    await action(page, 'ready').click();
    await action(guest, 'ready').click();
    for (const [player, problems] of [[page, host], [guest, joined]] as const) {
      await orFail(expect(player.locator('canvas')).toHaveAttribute('data-arena', 'lockworks', SLOW), problems.failed);
      await waitForPhase(player, 'round', problems.failed);
    }
  } finally {
    expect(elsewhere).toEqual([[], []]);
    expect(host.problems).toEqual([]);
    expect(joined.problems).toEqual([]);
    await context.close();
  }
});

test('an old link to a small arena starts Quarry Court on the built page', async ({ page }) => {
  const { problems, failed } = watchProblems(page);
  try {
    await page.goto(`http://${HOSTED}/?arena=arena01`);
    await orFail(page.waitForSelector('canvas[data-arena="quarry"][data-tick]'), failed);
    // Its own build: no small arena is in it, so the champion screen behind the pause offers the three large ones.
    expect((await readSetup(page)).arenas).toEqual(['quarry', 'lockworks', 'meridian']);
  } finally {
    expect(problems).toEqual([]);
  }
});

test('says so when the match does not load', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/models/arenas/**', (route) => route.fulfill({ status: 404 }));
  await page.goto(`/?server=${SERVER}`);
  await field(page, 'name').fill('Ada');
  await action(page, 'create').click();
  await step(page, 'room').waitFor(SLOW);
  await action(page, 'ready').click();
  await expect(page.locator('#menus [data-lost]')).toHaveText('The match did not load. Reload the page to try again.', SLOW);
  await expectPlateOnTop(page);
  await page.screenshot({ path: testInfo.outputPath('match-not-loaded.png') });
  // The error reaches the console.
  expect(errors.length).toBeGreaterThan(0);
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
  // The windows show no caret, so a correction takes the last letter, wherever the click or the arrow key went.
  await field(page, 'code').fill('KQ7RM');
  const second = (await page.locator('[data-screen="friends"] .windows i').nth(1).boundingBox())!;
  await page.mouse.click(second.x + second.width / 2, second.y + second.height / 2);
  await page.keyboard.press('Backspace');
  await expect(field(page, 'code')).toHaveValue('KQ7R');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.type('x');
  await expect(field(page, 'code')).toHaveValue('KQ7RX');
  // The whole code can still be chosen and typed over.
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('ab');
  await expect(field(page, 'code')).toHaveValue('AB');
  expect(problems).toEqual([]);

  await page.goto(`/?server=ws://127.0.0.1:${await deadPort()}&room=ZZZZZ`);
  await field(page, 'name').fill('Ada');
  await action(page, 'create').click();
  await expect(message(page)).toHaveText(UNREACHABLE);
  await expect(action(page, 'create')).toBeEnabled();

  await page.goto('/?server=http://127.0.0.1');
  await expect(message(page)).toHaveText(BAD_SERVER);
  // Typing takes the sentence away. The next try brings it back.
  await field(page, 'code').fill('AB');
  await field(page, 'code').fill('');
  await field(page, 'name').fill('Ada');
  await action(page, 'create').click();
  await expect(message(page)).toHaveText(BAD_SERVER);
  expect(await page.locator('canvas').count()).toBe(0);
  // The browser logs the refused connection itself; nothing else may be on the console.
  expect(problems.filter((line) => !/^WebSocket connection to .* failed: .*ERR_CONNECTION_REFUSED/.test(line))).toEqual([]);
});
