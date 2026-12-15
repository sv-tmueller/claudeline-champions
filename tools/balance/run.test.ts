import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { REPORT_END, REPORT_START } from './harness.ts';

// The CLI as `npm run balance` runs it: Node's own type stripping and the resolve hook of
// register.ts, which need Node 22.15 or later (the hook's own check says so below that).
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);
const HAS_HOOKS = major > 22 || (major === 22 && minor >= 15);

function balance(...args: string[]) {
  return spawnSync(
    process.execPath,
    ['--experimental-strip-types', '--import', './tools/balance/register.ts', 'tools/balance/run.ts', ...args],
    { cwd: ROOT, encoding: 'utf8' },
  );
}

describe.skipIf(!HAS_HOOKS)('the balance CLI', () => {
  // 756 matches in a spawned process (nine kits: 36 pairings on 3 arenas, 7 fills, 1 seed) with the
  // orb on, so the matches run long. Measured here on the loaded box and sized twice the check time
  // plus a margin (testing.md, Check suite). 102 s locally (Linux x64, Node 24, load average 6 to 10)
  // and 152.4 and 163.3 s on the runner (unit jobs of runs 43691427587 and 43692315600, fast runners,
  // Node 22): about 229 s on a slow one (about 1.4 times), so twice is 457 s, inside the 600 s.
  it('writes the block of a 1-seed 2v2 run to --out and prints the wall time to stdout only', { timeout: 600_000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'balance-'));
    try {
      const file = join(dir, 'report.md');
      const run = balance('--mode', '2v2', '--seeds', '1', '--out', file);
      expect(run.status, run.stderr).toBe(0);
      // Nine kits: 36 pairings on 3 arenas, each with 7 fills and 1 seed.
      expect(run.stdout).toMatch(/played 756 matches in \d+\.\d s/);
      const text = readFileSync(file, 'utf8');
      expect(text.startsWith(`${REPORT_START}\n`)).toBe(true);
      expect(text.endsWith(`${REPORT_END}\n`)).toBe(true);
      expect(text.split('\n').filter((line) => /^\| 2v2 \|/.test(line))).toHaveLength(108);
      expect(text.split('\n').filter((line) => /^\| 3v3 \|/.test(line))).toHaveLength(0);
      expect(text).toContain('Seeds 1 to 1 for each config');
      // The default is the sight: the bots play with their team's (--vision full keeps the old play).
      expect(text).toContain("every bot at the normal tier with its team's sight and a memory of 5 s");
      expect(text).not.toMatch(/\d+\.\d s\b/);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  // The message is pinned, not only the exit code: a parser that rejects `--mode 3v3` fails with "--mode needs
  // one of" and never reaches the last two rows' "never writes the doc", which only a parsed mode gets (the
  // regression of #195, where `--mode 3v3` was always rejected, and which the 3v3 CLI row at 360 matches pinned).
  // Eleven spawns of the CLI in a row (a Node start, the type stripping and the hook each), which is wall time
  // the default 5 s did not cover on a loaded host (#426). Measured on a six-core Linux host (Node 24, the
  // case alone with the other packages running, load average 25: 3.3 to 3.5 s in three runs; beside two other
  // `npm run e2e` loops, load average 38 to 72: 4.9, 6.6, 7.9, 7.9, 8.4 and 8.7 s in six runs, five of them
  // red on the 5 s default; CI saw 6.8 s once). The timeout is the smallest of 10, 15 or 20 s that is at least
  // twice the slowest time seen (testing.md, Check suite): twice 8.7 s is 17.5 s, so 20 s. Those times are of ten spawns; the
  // eleventh (#454, the `--vision` row) adds a tenth, about 9.6 s projected and not re-measured, twice 19.2 s: still 20 s.
  it('exits 1 with the message of the rule broken, and with no output on stdout', { timeout: 20_000 }, () => {
    const bad: [string[], RegExp][] = [
      [['--bogus'], /unknown argument --bogus/],
      [['--seeds', '0'], /--seeds needs a positive integer/],
      [['--seeds', 'x'], /--seeds needs a positive integer/],
      [['--check', '--out', 'x.md'], /--check and --out do not go together/],
      [['--mode'], /--mode needs one of 2v2, 3v3/],
      [['--mode', '4v4'], /--mode needs one of 2v2, 3v3/],
      [['--mode', '2V2', '--out', 'x.md'], /--mode needs one of 2v2, 3v3/],
      [['--vision', 'fog'], /--vision needs one of sight, full/],
      // A single mode never writes the doc: it needs --out or --check.
      [['--mode', '2v2'], /never writes the doc: add --out <file> or --check/],
      [['--mode', '2v2', '--seeds', '1'], /never writes the doc: add --out <file> or --check/],
      [['--mode', '3v3', '--seeds', '1'], /never writes the doc: add --out <file> or --check/],
    ];
    for (const [args, message] of bad) {
      const run = balance(...args);
      expect(run.status, args.join(' ')).toBe(1);
      expect(run.stderr, args.join(' ')).toMatch(message);
      expect(run.stdout, args.join(' ')).toBe('');
    }
  });
});
