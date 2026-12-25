/* global URL, console, process, window, document */
// Throwaway check (spike/balance-test) of the built file in Chromium, opened as a file, with no network.
//   node tools/trial-check.mjs <screenshot folder> [look] [v1 v2 v3 v4 v5 result]
// `look` takes the start page and match pictures at normal speed; the others play at four times the speed.
import { chromium } from '@playwright/test';
const [shots, ...only] = process.argv.slice(2);
const file = new URL('../trial-dist/Balance-Test.html', import.meta.url).href;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function open(width, height, speed) {
  const context = await browser.newContext({ viewport: { width, height }, offline: false });
  if (speed > 1) {
    await context.addInitScript((k) => {
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => raf((t) => cb(t * k));
    }, speed);
  }
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  const requests = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('request', (r) => !/^(file|data|blob):/.test(r.url()) && requests.push(r.url()));
  await page.goto(file);
  return { context, page, errors, requests };
}
const canvas = (page) => page.locator('#app canvas');
const reach = (page, selector, timeout = 30000) => page.locator(`#app canvas${selector}`).waitFor({ state: 'attached', timeout });
const corner = (page) => page.locator('[data-trial="version"]').textContent();
const scrolls = (page) => page.evaluate(() => {
  const main = document.querySelector('[data-trial="page"]');
  return { need: [main.scrollWidth, main.scrollHeight], have: [main.clientWidth, main.clientHeight] };
});

async function look() {
  const out = { run: 'look' };
  for (const [w, h] of [[1280, 720], [1920, 1080]]) {
    const { context, page, errors } = await open(w, h, 1);
    await page.screenshot({ path: `${shots}/start-${w}x${h}.png` });
    out[`${w}x${h}`] = { ...(await scrolls(page)), errors };
    await context.close();
  }
  const { context, page, errors } = await open(1280, 720, 1);
  const picked = () => page.evaluate(() => [...document.querySelectorAll('[data-trial="picks"] input:checked')].map((i) => i.value));
  out.startValues = await picked();
  await page.locator('#seat1-hargrim').check({ force: true });
  out.afterSwap = await picked();
  await page.locator('#seat2-hargrim').check({ force: true });
  out.otherTeamMayRepeat = await picked();
  await page.locator('#seat0-quillon').check({ force: true });
  await page.locator('#v4').click();
  await reach(page, '[data-phase="warmup"]');
  await page.locator('[data-trial="countdown"]').filter({ hasText: /[123]/ }).waitFor();
  await page.screenshot({ path: `${shots}/countdown.png` });
  await reach(page, '[data-phase="round"]');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${shots}/match-v4.png` });
  await page.evaluate(() => {
    const word = document.querySelector('[data-trial="feedback"]');
    word.textContent = 'Hold broken';
    word.style.opacity = '1';
  });
  await page.screenshot({ path: `${shots}/match-v4-word.png` });
  await page.keyboard.press('Escape');
  await page.screenshot({ path: `${shots}/menu.png` });
  await page.locator('#menu [data-action="kit"]').click();
  out.kitV4 = (await page.locator('#menu [data-kit-slot="Q"]').allTextContents()).join(' | ');
  await page.screenshot({ path: `${shots}/menu-kit-v4.png` });
  await page.locator('#menu [data-section="kit"] [data-action="back"]').click();
  await page.locator('#menu [data-action="select"]').click();
  await page.screenshot({ path: `${shots}/menu-versions.png` });
  await page.locator('#menu a[data-arena-id="v1"]').click();
  await reach(page, '[data-phase="warmup"]');
  out.afterSwitch = await corner(page);
  await page.keyboard.press('Escape');
  await page.locator('#menu [data-action="kit"]').click();
  out.kitV1 = (await page.locator('#menu [data-kit-slot="Q"]').allTextContents()).join(' | ');
  await page.locator('#menu [data-section="kit"] [data-action="back"]').click();
  await page.locator('#menu [data-action="select"]').click();
  await page.locator('#menu a[data-team-size="start"]').click();
  await page.locator('[data-trial="page"]').waitFor();
  out.backToStartKeeps = await picked();
  out.errors = errors;
  await context.close();
  return out;
}

async function version(id) {
  const n = Number(id.slice(1));
  const { context, page, errors, requests } = await open(480, 270, 4);
  const out = { run: id };
  try {
    await page.locator(`#${id}`).click();
    out.name = await (await page.locator('[data-trial="version"]').elementHandle()).textContent();
    await reach(page, '[data-phase="round"][data-round="1"]');
    await reach(page, '[data-phase="roundEnd"]', 150000);
    await reach(page, '[data-phase="warmup"]', 30000);
    out.countdown = await page.locator('[data-trial="countdown"]').textContent();
    await reach(page, '[data-phase="round"][data-round="2"]', 30000);
    out.round2 = true;
    out.word = await page.locator('[data-trial="feedback"]').textContent();
    const other = `v${(n % 5) + 1}`;
    await page.keyboard.press('Escape');
    await page.locator('#menu [data-action="select"]').click();
    await page.locator(`#menu a[data-arena-id="${other}"]`).click();
    await reach(page, '[data-phase="warmup"]');
    out.switchedTo = await corner(page);
    await reach(page, '[data-phase="round"]');
    await page.keyboard.press('Escape');
    // The countdown after a restart is too short to wait for at this speed: see the reload, then read the round.
    await page.evaluate(() => (window.beforeRestart = true));
    await page.locator('#menu [data-action="restart"]').click();
    await page.waitForFunction(() => !window.beforeRestart && document.querySelector('#app canvas[data-arena]'));
    out.restarted = `${await corner(page)}, round ${await canvas(page).getAttribute('data-round')}`;
  } catch (e) {
    out.failed = e.message.split('\n').slice(0, 4).join(' | ');
  }
  Object.assign(out, { errors, requests });
  await context.close();
  return out;
}

async function result() {
  const { context, page, errors } = await open(960, 540, 4);
  const out = { run: 'result' };
  try {
    await page.locator('#v5').click();
    await reach(page, '[data-phase="matchEnd"]', 500000);
    await page.locator('#result a[data-arena-id="v3"]').waitFor();
    await page.screenshot({ path: `${shots}/result.png` });
    await page.locator('#result a[data-arena-id="v3"]').click();
    await reach(page, '[data-phase="warmup"]');
    out.fromResultPanel = await corner(page);
  } catch (e) {
    out.failed = e.message.split('\n').slice(0, 4).join(' | ');
  }
  out.errors = errors;
  await context.close();
  return out;
}

for (const name of only.length ? only : ['look', 'v1', 'v2', 'v3', 'v4', 'v5', 'result']) {
  console.log(JSON.stringify(await (name === 'look' ? look() : name === 'result' ? result() : version(name))));
}
await browser.close();
