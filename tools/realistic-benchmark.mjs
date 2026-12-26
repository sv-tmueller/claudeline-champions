// `npm run bench:realistic`: what the realistic champions cost in the production build. Manual; CI neither runs it nor
// builds it. It serves packages/client/dist, which `npm run build` wrote, and plays the page with its own animation
// loop, so every number is what a player's browser does.
//
//   node tools/realistic-benchmark.mjs [--out <dir>] [--headed] [--frames <n>] [--only <setup>]
//
// Each run loads the match in a new browser context (cold), loads it again in the same page (warm) and then times the
// frames from tick 360 on, the human standing still. A second pass with the browser's frame limit switched off gives
// the uncapped frame numbers. It stops with a reason and writes nothing when a run cannot be trusted.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const USAGE = 'usage: node tools/realistic-benchmark.mjs [--out <dir>] [--headed] [--frames <n>] [--only classic|default|brimwick|wrenna]';

/** Classic, the default line-up, and two matches of four exports: the largest file and the most work per frame. */
export const SETUPS = [
  { name: 'classic', label: 'Classic', pick: 'hargrim', realistic: false },
  { name: 'default', label: 'Realistic, default line-up', pick: 'hargrim', realistic: true },
  { name: 'brimwick', label: 'Four exports, Brimwick', pick: 'brimwick', realistic: true },
  { name: 'wrenna', label: 'Four exports, Wrenna', pick: 'wrenna', realistic: true },
];
const RUNS = 3;
const FIRST_TICK = 360;
/** The most ticks the game steps in one frame, and the time of one (loop.ts). */
const MAX_STEPS = 5;
const STEP_MS = 1000 / 60;
/** More than the rounding in a sum of frame times. */
const ROUNDING_MS = 1e-3;
const FRAMES = 600;
const SOFTWARE_FRAMES = 240;
const VIEWPORT = { width: 1280, height: 720 };
const ROUND_TIMEOUT_MS = 180_000;
const FRAMES_TIMEOUT_MS = 300_000;
const ENEMIES = ['hargrim', 'quillon', 'lumeth'];

/** What the canvas's `data-realistic` says of this setup's 3v3, the pick in champion 0 (match-setup.ts). */
export function expectedRealistic(setup) {
  if (!setup.realistic) return '';
  const own = ENEMIES.indexOf(setup.pick);
  const allies = ENEMIES.filter((_, index) => index !== Math.max(0, own));
  return [setup.pick, ...allies, ...ENEMIES].map((id, index) => `${index}:${id}`).join(' ');
}

/** Each run starts one setup later, so that none is always first. */
export const inTurn = (setups, run) => setups.map((_, index) => setups[(index + run) % setups.length]);

const sorted = (values) => [...values].sort((a, b) => a - b);

export function median(values) {
  const v = sorted(values);
  return v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
}

/** Nearest rank. */
export const p95 = (values) => sorted(values)[Math.ceil(0.95 * values.length) - 1];

export const isSoftware = (renderer) => /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);

/** What to report of a console error at `url`, or null: a headed browser asks for an icon that the build does not have. */
export function consoleProblem(text, url) {
  const file = url ? new URL(url).pathname : '';
  return file === '/favicon.ico' ? null : `console error: ${text}${file && ` (${file})`}`;
}

/** Why a load cannot be measured, or null. `problems` are the page's errors and the responses that failed. */
export function loadReason(load, setup) {
  if (load.problems.length) return `the page reported: ${load.problems.join('; ')}`;
  const expected = expectedRealistic(setup);
  if (load.realistic !== expected) {
    return `the wrong champions are realistic: expected "${expected}", the page shows "${load.realistic}"`;
  }
  return null;
}

/** Why the timed frames cannot be used, or null. A frame is [interval, callback, tick, draw calls, triangles]. */
export function framesReason(frames, wanted) {
  if (frames.length !== wanted) return `${frames.length} of ${wanted} frames were recorded`;
  const first = frames[0][2];
  if (first < FIRST_TICK || first >= FIRST_TICK + MAX_STEPS) {
    return `the tick window starts at ${first}, not at ${FIRST_TICK} to ${FIRST_TICK + MAX_STEPS - 1}`;
  }
  for (let i = 1; i < frames.length; i++) {
    const step = frames[i][2] - frames[i - 1][2];
    if (step < 0 || step > MAX_STEPS) return `the tick window jumps from ${frames[i - 1][2]} to ${frames[i][2]}`;
  }
  if (frames[frames.length - 1][2] === first) return `the tick window does not advance from ${first}`;
  // The game's clock has banked at least the time since the last tick, so a match that is not paused or over steps at
  // least that. How much more it had banked cannot be told from the frames: past MAX_STEPS it drops the rest.
  let banked = 0;
  for (let i = 1; i < frames.length; i++) {
    const step = frames[i][2] - frames[i - 1][2];
    banked += frames[i][0];
    const due = Math.min(Math.floor((banked - ROUNDING_MS) / STEP_MS), MAX_STEPS);
    if (step < due) return `the sim fell behind at tick ${frames[i][2]}: ${step} ticks in a frame that had time for ${due}`;
    if (step > 0) banked = 0;
  }
  if (frames.some((frame) => !(frame[0] > 0))) return 'there is no time between two frames';
  if (frames.some((frame) => !(frame[3] > 0))) return 'a frame drew nothing';
  return null;
}

export function summary(frames) {
  const column = (at) => frames.map((frame) => frame[at]);
  return {
    firstTick: frames[0][2],
    lastTick: frames[frames.length - 1][2],
    frames: frames.length,
    interval: median(column(0)),
    intervalP95: p95(column(0)),
    callback: median(column(1)),
    callbackP95: p95(column(1)),
    drawCalls: median(column(3)),
    triangles: median(column(4)),
  };
}

/** The lowest and highest of the runs, or one value when they agree. */
export function range(values, digits = 0) {
  const show = (value) =>
    typeof value === 'string' ? value : value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const all = [...new Set(typeof values[0] === 'string' ? values : sorted(values))].map(show);
  if (typeof values[0] === 'string') return all.join(' or ');
  return all[0] === all[all.length - 1] ? all[0] : `${all[0]} to ${all[all.length - 1]}`;
}

/** A markdown table: one column per setup, each cell the range over that setup's runs. */
export function table(results, setups, rows) {
  return [
    `| | ${setups.map((setup) => setup.label).join(' | ')} |`,
    `| --- |${setups.map(() => ' --- |').join('')}`,
    ...rows.map(([label, get, digits]) => {
      const cells = setups.map((setup) => range(results.filter((r) => r.setup === setup.name).map(get), digits));
      return `| ${label} | ${cells.join(' | ')} |`;
    }),
  ].join('\n');
}

export function parseArgs(args) {
  const options = { out: path.join(ROOT, 'test-results', 'benchmark'), headed: false, frames: null, only: null };
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag === '--headed') {
      options.headed = true;
      continue;
    }
    const value = args[++i];
    if (value === undefined || value.startsWith('--')) throw new Error(`${flag} needs a value\n${USAGE}`);
    if (flag === '--out') options.out = path.resolve(value);
    else if (flag === '--frames') options.frames = Number(value);
    else if (flag === '--only') options.only = value;
    else throw new Error(`unknown argument ${flag}\n${USAGE}`);
  }
  if (options.frames !== null && !(Number.isInteger(options.frames) && options.frames > 1)) {
    throw new Error(`--frames is a whole number above 1\n${USAGE}`);
  }
  if (options.only !== null && !SETUPS.some((setup) => setup.name === options.only)) throw new Error(`unknown setup ${options.only}\n${USAGE}`);
  return options;
}

// ---------------------------------------------------------------- the browser

/** Records, in the page, the time to the round and each frame of the game's own loop. */
function instrument({ frames, firstTick }) {
  const bench = { round: null, frames: [], renderer: null };
  window.__bench = bench;
  new MutationObserver((records) => {
    for (const record of records) {
      if (bench.round === null && record.target.getAttribute('data-phase') === 'round') bench.round = performance.now();
    }
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-phase'] });
  const events = new EventTarget();
  window.__THREE_DEVTOOLS__ = events;
  events.addEventListener('observe', (event) => {
    const renderer = event.detail;
    if (!renderer.isWebGLRenderer) return;
    bench.renderer = renderer;
    const loop = renderer.setAnimationLoop.bind(renderer);
    let previous = null;
    renderer.setAnimationLoop = (callback) =>
      loop(
        callback &&
          ((time, frame) => {
            const started = performance.now();
            callback(time, frame);
            const spent = performance.now() - started;
            const tick = Number(renderer.domElement.dataset.tick);
            if (previous !== null && tick >= firstTick && bench.frames.length < frames) {
              bench.frames.push([time - previous, spent, tick, renderer.info.render.calls, renderer.info.render.triangles]);
            }
            previous = time;
          }),
      );
  });
}

async function watchNetwork(context, page) {
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  const requests = new Set();
  const net = { bytes: 0 };
  cdp.on('Network.requestWillBeSent', (event) => {
    if (event.request.url.startsWith('http')) requests.add(event.requestId);
  });
  cdp.on('Network.loadingFinished', (event) => {
    if (requests.has(event.requestId)) net.bytes += event.encodedDataLength;
  });
  return net;
}

async function measure(browser, origin, setup, wanted) {
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
  try {
    const page = await context.newPage();
    const problems = [];
    let fail;
    const failed = new Promise((_, reject) => (fail = reject));
    failed.catch(() => {});
    const report = (problem) => {
      problems.push(problem);
      // A short wait, so that the response that failed is named beside the error it caused.
      setTimeout(() => fail(new Error(`${setup.name}: the page reported: ${problems.join('; ')}`)), 1000);
    };
    page.on('pageerror', (error) => report(`page error: ${error.message}`));
    page.on('console', (message) => {
      const problem = message.type() === 'error' ? consoleProblem(message.text(), message.location().url) : null;
      if (problem) report(problem);
    });
    page.on('requestfailed', (request) => report(`failed request: ${new URL(request.url()).pathname}`));
    page.on('response', (response) => {
      if (response.status() >= 400) report(`failed response: ${response.status()} ${new URL(response.url()).pathname}`);
    });
    await page.addInitScript(instrument, { frames: wanted, firstTick: FIRST_TICK });
    const net = await watchNetwork(context, page);
    const url = `${origin}/?champion=${setup.pick}&teamsize=3&arena=quarry${setup.realistic ? '&graphics=realistic' : ''}`;

    const load = async (kind) => {
      net.bytes = 0;
      await page.goto(url);
      await Promise.race([page.waitForFunction(() => window.__bench.round !== null, null, { timeout: ROUND_TIMEOUT_MS }), failed]);
      const seen = await page.evaluate(() => ({ ms: window.__bench.round, realistic: document.querySelector('canvas').dataset.realistic ?? '' }));
      const loaded = { ...seen, bytes: net.bytes, problems };
      const reason = loadReason(loaded, setup);
      if (reason) throw new Error(`${setup.name}, ${kind} load: ${reason}`);
      return loaded;
    };
    const cold = await load('cold');
    const warm = await load('warm');

    // A match that stops drawing never gets there: then the frames that did come are counted below.
    const recorded = page.waitForFunction((n) => window.__bench.frames.length >= n, wanted, { timeout: FRAMES_TIMEOUT_MS, polling: 500 });
    await Promise.race([recorded.catch((error) => (error.name === 'TimeoutError' ? null : Promise.reject(error))), failed]);
    // Read and left in one step, so that no frame runs between and uploads the released assets again.
    const end = await page.evaluate(() => {
      const { renderer, frames } = window.__bench;
      const before = { ...renderer.info.memory };
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }));
      return { frames, before, after: { ...renderer.info.memory } };
    });
    const reason = problems.length ? `the page reported: ${problems.join('; ')}` : framesReason(end.frames, wanted);
    if (reason) throw new Error(`${setup.name}: ${reason}`);
    return {
      setup: setup.name,
      champions: [...new Set(warm.realistic.split(' ').filter(Boolean).map((entry) => entry.split(':')[1]))].join(', ') || 'none',
      coldMs: cold.ms,
      coldBytes: cold.bytes,
      warmMs: warm.ms,
      warmBytes: warm.bytes,
      ...summary(end.frames),
      geometries: end.before.geometries,
      textures: end.before.textures,
      geometriesLeft: end.after.geometries,
      texturesLeft: end.after.textures,
    };
  } finally {
    await context.close();
  }
}

/** The renderer's name and the display's frame rate, on a blank page. */
async function probe(browser) {
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
  try {
    const page = await context.newPage();
    return await page.evaluate(async () => {
      const gl = document.createElement('canvas').getContext('webgl2');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      const times = [];
      for (let i = 0; i < 61; i++) times.push(await new Promise(requestAnimationFrame));
      return {
        renderer: gl ? gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : 'no WebGL',
        intervals: times.slice(1).map((time, i) => time - times[i]),
      };
    });
  } finally {
    await context.close();
  }
}

// ---------------------------------------------------------------- the server and the report

/** The newest file under a directory or at a path, in ms. */
function newest(file) {
  const stat = statSync(file);
  if (!stat.isDirectory()) return stat.mtimeMs;
  return Math.max(0, ...readdirSync(file).map((name) => newest(path.join(file, name))));
}

/** A build older than a source or an asset would measure other code than the report names. */
function checkBuild() {
  const built = path.join(ROOT, 'packages/client/dist/index.html');
  let at;
  try {
    at = statSync(built).mtimeMs;
  } catch {
    throw new Error('there is no build: run `npm run build` first');
  }
  const sources = ['assets', 'data', 'packages/client/index.html', ...['client', 'sim', 'bots', 'protocol'].map((name) => `packages/${name}/src`)];
  const changed = sources.find((source) => newest(path.join(ROOT, source)) > at);
  if (changed) throw new Error(`the build is older than ${changed}: run \`npm run build\` again`);
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = createServer().once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

async function cacheHeaders(origin) {
  const lines = [];
  for (const file of ['index.html', 'models/champions/hargrim.glb', 'realistic/hargrim/hargrim.glb']) {
    const { headers } = await fetch(`${origin}/${file}`, { method: 'HEAD' });
    const has = (name) => (headers.has(name) ? 'yes' : 'no');
    lines.push(`${file}: Cache-Control "${headers.get('cache-control') ?? 'none'}", ETag ${has('etag')}, Last-Modified ${has('last-modified')}`);
  }
  return lines;
}

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
const load = () => os.loadavg().map((value) => value.toFixed(2)).join(' ');

export function report(record) {
  const { setups, capped, uncapped } = record;
  const loads = [
    ['Realistic champions loaded', (r) => r.champions],
    ['Cold start to the round, ms', (r) => r.coldMs],
    ['Cold start, bytes over the network', (r) => r.coldBytes],
    ['Warm start to the round, ms', (r) => r.warmMs],
    ['Warm start, bytes over the network', (r) => r.warmBytes],
  ];
  const times = [
    ['Frame interval, median, ms', (r) => r.interval, 1],
    ['Frame interval, p95, ms', (r) => r.intervalP95, 1],
    ['In the frame callback, median, ms', (r) => r.callback, 1],
    ['In the frame callback, p95, ms', (r) => r.callbackP95, 1],
  ];
  const counts = [
    ['Draw calls per frame, median', (r) => r.drawCalls],
    ['Triangles per frame, median', (r) => r.triangles],
    ['Geometries', (r) => r.geometries],
    ['Textures', (r) => r.textures],
    ['Geometries after leaving the page', (r) => r.geometriesLeft],
    ['Textures after leaving the page', (r) => r.texturesLeft],
  ];
  return [
    '# Realistic champions benchmark',
    '',
    `Commit \`${record.commit}\`${record.dirty ? ', with uncommitted changes' : ''}, ${record.date}.`,
    `${record.browser}, ${record.headed ? 'headed' : 'headless'}. Renderer: ${record.renderer} (${record.software ? 'software' : 'not a software renderer'}).`,
    `CPU: ${record.cpu}, ${record.platform}. Load average (1, 5, 15 min) at the start ${record.loadStart}, at the end ${record.loadEnd}.`,
    `Viewport ${VIEWPORT.width}x${VIEWPORT.height}, pixel ratio 1, display rate as measured ${record.displayHz.toFixed(1)} Hz.`,
    `3v3 on Quarry Court against normal bots, the human standing still. ${record.frames} frames from tick ${FIRST_TICK} on, on the warm page. ${RUNS} runs of each setup in rotating order; a range is the lowest and highest of the runs.`,
    'The time in the frame callback is the script alone: what the browser draws after it is not in it.',
    'Server cache headers:',
    ...record.cacheHeaders.map((line) => `- ${line}`),
    '',
    ...(record.software
      ? ['**Software rendering: these frames say nothing about a graphics card.** They compare the setups with each other on this machine.', '']
      : []),
    table(capped, setups, [...loads, ...times, ...counts]),
    '',
    '## Uncapped: frame limit switched off',
    '',
    "A frame interval cannot fall below the display's own. These are the same runs with Chromium's frame limit and vertical sync off.",
    '',
    table(uncapped, setups, times),
    '',
    '## Every run, in the order run',
    '',
    "A frame steps at most 5 ticks, so a slow renderer's frames span other ticks than a fast one's.",
    '',
    '| Pass | Run | Setup | Ticks | Cold ms | Warm ms | Median ms | p95 ms | Load (1 min) |',
    '| --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |',
    ...[...capped, ...uncapped].map(
      (r) =>
        `| ${r.pass} | ${r.run} | ${r.setup} | ${r.firstTick} to ${r.lastTick} | ${r.coldMs.toFixed(0)} | ${r.warmMs.toFixed(0)} | ${r.interval.toFixed(1)} | ${r.intervalP95.toFixed(1)} | ${r.load} |`,
    ),
    '',
  ].join('\n');
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  checkBuild();
  // Loaded here, so that the test of the pure parts starts neither.
  const { chromium } = await import('playwright');
  const { preview } = await import('vite');
  const port = await freePort();
  const server = await preview({
    root: path.join(ROOT, 'packages/client'),
    preview: { host: '127.0.0.1', port, strictPort: true },
    logLevel: 'warn',
  });
  const origin = `http://127.0.0.1:${port}`;
  const setups = SETUPS.filter((setup) => options.only === null || setup.name === options.only);
  try {
    const record = {
      commit: git('rev-parse', 'HEAD'),
      dirty: git('status', '--porcelain') !== '',
      date: new Date().toISOString().slice(0, 10),
      headed: options.headed,
      cpu: `${os.cpus()[0]?.model ?? 'unknown'}, ${os.cpus().length} threads`,
      platform: `${process.platform} ${process.arch}`,
      loadStart: load(),
      cacheHeaders: await cacheHeaders(origin),
      setups,
      capped: [],
      uncapped: [],
    };
    for (const [pass, args] of [
      ['capped', []],
      ['uncapped', ['--disable-frame-rate-limit', '--disable-gpu-vsync']],
    ]) {
      const browser = await chromium.launch({ headless: !options.headed, args });
      try {
        if (pass === 'capped') {
          const { renderer, intervals } = await probe(browser);
          record.browser = `Chromium ${browser.version()}`;
          record.renderer = renderer;
          record.software = isSoftware(renderer);
          record.displayHz = 1000 / median(intervals);
          record.frames = options.frames ?? (record.software ? SOFTWARE_FRAMES : FRAMES);
        }
        for (let run = 0; run < RUNS; run++) {
          for (const setup of inTurn(setups, run)) {
            const result = await measure(browser, origin, setup, record.frames);
            record[pass].push({ pass, run: run + 1, ...result, load: os.loadavg()[0].toFixed(2) });
            console.log(
              `${pass} run ${run + 1} ${setup.name}: cold ${result.coldMs.toFixed(0)} ms, warm ${result.warmMs.toFixed(0)} ms, median ${result.interval.toFixed(1)} ms, p95 ${result.intervalP95.toFixed(1)} ms`,
            );
          }
        }
      } finally {
        await browser.close();
      }
    }
    record.loadEnd = load();
    mkdirSync(options.out, { recursive: true });
    writeFileSync(path.join(options.out, 'benchmark.json'), JSON.stringify(record, null, 1));
    const text = report(record);
    writeFileSync(path.join(options.out, 'benchmark.md'), text);
    console.log(`\n${text}\nwritten to ${path.relative(process.cwd(), options.out) || '.'}`);
  } finally {
    await server.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`STOPPED: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
