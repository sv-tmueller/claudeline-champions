import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { fixtureUrl } from './files.ts';

// The CLI as `npm run fixtures:search` runs it: Node's own type stripping, the resolve hooks of
// register.ts (which need Node 22.15 or later) and vitest's `expect` outside the runner, which the
// shared oracle uses.
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);
const HAS_HOOKS = major > 22 || (major === 22 && minor >= 15);
// Every case spawns the CLI (a Node start, the type stripping and the hook each, one to seven times in a row),
// which is wall time the default 5 s did not cover on a loaded host (#451). Measured on a six-core Linux host
// (Node 24) with the other packages and two `npm run e2e` loops running (load average 36 to 41): in 25 runs the
// Hargrim search read 1.3 to 2.9 s, Quillon's three attempts 0.5 to 1.3 s and the seven error rows 1.9 to 4.9 s.
// With three more copies of the file running beside it (load average 33 to 54) 30 runs read up to 4.9 s, 2.0 s and
// 7.4 s, and the error rows went red on the 5 s default in 18 of them. The timeout is the smallest of 10, 15 or
// 20 s that is at least twice the slowest time seen (testing.md, Check suite): twice 7.4 s is 14.9 s, which 15 s
// covers by 0.1 s, and 7.4 s is within 0.1 s of half of 15 s, so 20 s, as `tools/balance/run.test.ts` has. The
// bodies are synchronous (`spawnSync`), so the timeout is checked when a body returns and stops no hang; the unit
// job's `timeout-minutes` does that.
const CLI_TIMEOUT_MS = 20_000;

function search(...args: string[]) {
  return spawnSync(
    process.execPath,
    ['--experimental-strip-types', '--import', './tools/fixtures/register.ts', 'tools/fixtures/run.ts', ...args],
    { cwd: ROOT, encoding: 'utf8' },
  );
}

describe.skipIf(!HAS_HOOKS)('the fixture search CLI', () => {
  it('writes the committed Hargrim fixture to --out and prints the attempt and the wall time to stdout', { timeout: CLI_TIMEOUT_MS }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'fixtures-'));
    try {
      const file = join(dir, 'hargrim.json');
      const run = search('hargrim', '--out', file);
      expect(run.status, run.stderr).toBe(0);
      expect(run.stdout).toMatch(/^hargrim: attempt 1\n/);
      expect(run.stdout).toMatch(/wrote .*hargrim\.json in \d+\.\d s\n$/);
      expect(readFileSync(file, 'utf8')).toBe(readFileSync(fixtureUrl('hargrim'), 'utf8'));
      expect(readFileSync(file, 'utf8')).not.toMatch(/\d+\.\d s\b/);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it('exits 1 with a message and writes nothing when no attempt within --max-attempts covers', { timeout: CLI_TIMEOUT_MS }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'fixtures-'));
    try {
      const file = join(dir, 'quillon.json');
      const run = search('quillon', '--out', file, '--max-attempts', '3');
      expect(run.status).toBe(1);
      expect(run.stdout).toBe('');
      expect(run.stderr).toMatch(/quillon: no attempt of 3 covers everything; attempt \d missed the fewest: /);
      expect(existsSync(file)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it('exits 1 with a message and an empty stdout on a missing kit, an unknown kit and bad arguments', { timeout: CLI_TIMEOUT_MS }, () => {
    for (const args of [
      [],
      ['nobody'],
      ['hargrim', '--max-attempts', '0'],
      ['hargrim', '--max-attempts', 'x'],
      ['hargrim', '--out'],
      ['hargrim', '--bogus'],
      ['hargrim', 'quillon'],
    ]) {
      const run = search(...args);
      expect(run.status, args.join(' ')).toBe(1);
      expect(run.stderr.length, args.join(' ')).toBeGreaterThan(0);
      expect(run.stdout, args.join(' ')).toBe('');
    }
  });
});
