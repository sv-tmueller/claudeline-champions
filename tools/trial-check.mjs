// Throwaway check in Chromium: the page as a file, and inside a sandboxed frame with a strict policy.
// `flow` plays each version into round 2 at four times the speed in a small window; `look` takes pictures.
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
const [mode, shots, ...only] = process.argv.slice(2);
const file = new URL('../trial-dist/Arena-Size-Test.html', import.meta.url);
const html = readFileSync(file);
const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src 'self'; font-src data:";
const server = createServer((req, res) => {
  res.setHeader('content-type', 'text/html');
  if (req.url === '/game') { res.setHeader('content-security-policy', csp); res.end(html); }
  else res.end(`<style>body{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe sandbox="${req.url === '/opaque' ? 'allow-scripts' : 'allow-scripts allow-same-origin'}" src="/game"></iframe>`);
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const run = async (n) => {
  const url = n === 1 ? file.href : n === 2 ? `${base}/opaque` : `${base}/frame`;
  const flow = mode === 'flow';
  const context = await browser.newContext({ viewport: flow ? { width: 480, height: 270 } : { width: 1280, height: 720 } });
  if (flow) await context.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => raf((t) => cb(t * 4)); });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url);
  const root = n === 1 ? page : page.frameLocator('iframe');
  const out = { version: n, opened: n === 1 ? 'as a file' : n === 2 ? 'frame without storage' : 'frame', errors };
  try {
    if (n >= 3) await root.locator('#champion-quillon').check({ force: true });
    if (n === 4) await root.locator('#teamsize-3').check({ force: true });
    if (!flow && n === 1) await page.screenshot({ path: `${shots}/start.png` });
    await root.locator(`#v${n}`).click();
    const canvas = root.locator('#app canvas');
    const reach = (selector, timeout) => root.locator(`#app canvas${selector}`).waitFor({ state: 'attached', timeout });
    const countdown = async () => { const c = root.locator('[data-trial="countdown"]'); return (await c.count()) ? await c.textContent() : ''; };
    await reach('[data-phase="round"]', 15000);
    out.zoom = Number(await canvas.getAttribute('data-zoom')).toFixed(3);
    if (!flow) { await page.waitForTimeout(500); await page.screenshot({ path: `${shots}/v${n}-round.png` }); return out; }
    await reach('[data-phase="roundEnd"]', 40000);
    await reach(':not([data-phase="roundEnd"])', 10000);
    out.afterRound1 = await canvas.getAttribute('data-phase');
    out.number = await countdown();
    await reach('[data-phase="round"][data-round="2"]', 10000);
    out.numberInRound2 = await countdown();
    await page.keyboard.press('Escape');
    await root.locator('#menu [data-action="select"]').click();
    const other = n === 4 ? 'v1' : `v${n + 1}`;
    await page.screenshot({ path: `${shots}/v${n}-menu.png` });
    await root.locator(`#menu a[data-arena-id="${other}"]`).click();
    out.switchTo = await Promise.race([
      reach(`[data-arena="${other}"]`, 15000).then(() => `playing ${other}`),
      root.locator('[data-trial="page"]').waitFor({ timeout: 15000 }).then(() => 'start page'),
    ]);
    if (out.switchTo.startsWith('playing')) {
      await reach('[data-phase="round"]', 15000);
      await page.keyboard.press('Escape');
      await root.locator('#menu [data-action="restart"]').click();
      await reach('[data-phase="warmup"]', 15000);
      out.restart = await canvas.getAttribute('data-arena') ?? 'loading';
    }
  } catch (e) { out.failed = e.message.split('\n').slice(0, 4).join(' | '); }
  await context.close();
  return out;
};
const picked = only.length ? only.map(Number) : [1, 2, 3, 4];
for (const line of await Promise.all(picked.map(run))) console.log(JSON.stringify(line));
await browser.close();
server.close();
