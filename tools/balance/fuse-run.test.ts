import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The CLI as bots.md gives it: Node's own type stripping and the resolve hook of register.ts.
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);
const HAS_HOOKS = major > 22 || (major === 22 && minor >= 15);

function fuse(...args: string[]) {
  return spawnSync(
    process.execPath,
    ['--experimental-strip-types', '--import', './tools/balance/register.ts', 'tools/balance/fuse-run.ts', ...args],
    { cwd: ROOT, encoding: 'utf8' },
  );
}

describe.skipIf(!HAS_HOOKS)('the fused-area CLI', () => {
  it('prints the sample and the table of a 7-match run against one kit, and writes the casts to --casts', { timeout: 120_000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'fuse-'));
    try {
      const file = join(dir, 'casts.json');
      const run = fuse('--mode', '2v2', '--seeds', '1', '--arena', 'arena01', '--vs', 'hargrim', '--casts', file);
      expect(run.status, run.stderr).toBe(0);
      // Ysmeer v Hargrim: the 7 fills of the pair in 2v2, one seed, one arena.
      expect(run.stdout).toMatch(/Sample: 7 matches \(2v2 seeds 1 to 1; arena01; ysmeer v hargrim\)/);
      expect(run.stdout).toContain('| Ability | Target | Casts | Hits | Hit % |');
      const casts = JSON.parse(readFileSync(file, 'utf8')) as { mode: string; arena: string; slot: string }[];
      expect(casts.length).toBeGreaterThan(0);
      expect(casts.every((c) => c.mode === '2v2' && c.arena === 'arena01')).toBe(true);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it('refuses an unknown argument, an unknown arena and a kit that is not Ysmeer\'s opponent in the roster', () => {
    const unknown = fuse('--bogus');
    expect(unknown.status).toBe(1);
    expect(unknown.stderr).toContain('unknown argument --bogus');
    const arena = fuse('--arena', 'nowhere');
    expect(arena.status).toBe(1);
    expect(arena.stderr).toContain('no arena nowhere');
    const kit = fuse('--vs', 'nobody');
    expect(kit.status).toBe(1);
    expect(kit.stderr).toContain('--vs needs a kit of the harness');
  });
});
