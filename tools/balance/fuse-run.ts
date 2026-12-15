import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MODES, configs, seedSchedule } from './harness.ts';
import type { Mode } from './harness.ts';
import { loadInputs } from './inputs.ts';
import { LOOKBACK_TICKS, MOVING_FROM, STATIONARY_BELOW, playFuseMatch, renderFuse, summarizeFuse } from './fuse.ts';
import type { FuseCast } from './fuse.ts';

// The fused-area measurement of #335 (docs/architecture/bots.md, "Not built yet"):
//   node --experimental-strip-types --import ./tools/balance/register.ts tools/balance/fuse-run.ts
//        [--seeds N] [--mode 2v2|3v3] [--arena <id>] [--vs <kit>] [--casts <file>]
// plays the matches of the balance harness that have Ysmeer as X or Y (the same configs, seeds, bots
// and orb as `npm run balance`; the bots see the whole arena: the tool calls `think(state)` with no
// sight, so a run under the sight of F6 needs it to pass each team's `teamSight`) and prints the
// sample and the hit rates of her Falling Star and Supernova by the speed of the target. It writes nothing but
// `--casts`, a JSON list of the casts, and it touches no bot, sim or doc file.
//   --seeds N   the seeds 1 to N of every mode played, instead of the schedule of the balance run
//               (28 in 2v2 and 4 in 3v3 at nine kits)
//   --mode M    one mode only
//   --arena ID  one arena only
//   --vs KIT    only the configs of Ysmeer against that kit (as X or Y), with every fill
//   --casts F   writes every cast, with its match, to F

const ROOT = new URL('../../', import.meta.url);
const KIT = 'ysmeer';

interface Options {
  seeds: number | null;
  mode: Mode | null;
  arena: string | null;
  vs: string | null;
  casts: string | null;
}

function fail(problem: string): never {
  throw new Error(problem);
}

function parseArgs(args: readonly string[]): Options {
  const options: Options = { seeds: null, mode: null, arena: null, vs: null, casts: null };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const value = args[i + 1];
    if (arg === '--seeds') {
      const n = Number(value);
      if (!Number.isSafeInteger(n) || n < 1) fail('--seeds needs a positive integer');
      options.seeds = n;
    } else if (arg === '--mode') {
      const mode = MODES.find((m) => m === value);
      if (mode === undefined) fail(`--mode needs one of ${MODES.join(', ')}`);
      options.mode = mode;
    } else if (arg === '--arena') {
      if (value === undefined || value.startsWith('--')) fail('--arena needs an arena id');
      options.arena = value;
    } else if (arg === '--vs') {
      if (value === undefined || value.startsWith('--')) fail('--vs needs a kit of the harness');
      options.vs = value;
    } else if (arg === '--casts') {
      if (value === undefined || value.startsWith('--')) fail('--casts needs a file');
      options.casts = value;
    } else {
      fail(`unknown argument ${String(arg)}; usage: [--seeds N] [--mode 2v2|3v3] [--arena <id>] [--vs <kit>] [--casts <file>]`);
    }
    i++;
  }
  return options;
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  const inputs = loadInputs(ROOT);
  const planned = seedSchedule(inputs.kits.length);
  const arenas = inputs.arenas.filter((a) => options.arena === null || a.id === options.arena);
  if (arenas.length === 0) fail(`no arena ${String(options.arena)}`);
  const kitIds = inputs.kits.map((k) => k.id);
  if (options.vs !== null && (options.vs === KIT || !kitIds.includes(options.vs))) {
    fail(`--vs needs a kit of the harness other than ${KIT}: ${kitIds.filter((id) => id !== KIT).join(', ')}`);
  }
  const all = configs(kitIds).filter(
    (c) => (c.x === KIT || c.y === KIT) && (options.vs === null || c.x === options.vs || c.y === options.vs),
  );
  const started = performance.now();
  const casts: FuseCast[] = [];
  const records: unknown[] = [];
  let matches = 0;
  let damage = 0;
  let unresolved = 0;
  const seedsPlayed: Partial<Record<Mode, number>> = {};
  for (const mode of MODES) {
    if (options.mode !== null && options.mode !== mode) continue;
    const seeds = options.seeds ?? planned[mode];
    seedsPlayed[mode] = seeds;
    for (const arena of arenas) {
      const orb = inputs.orbs.get(arena.id);
      for (const config of all.filter((c) => c.mode === mode)) {
        for (let seed = 1; seed <= seeds; seed++) {
          const played = playFuseMatch(config, arena, inputs.kits, seed, orb, KIT);
          matches++;
          damage += played.damage;
          unresolved += played.unresolved;
          casts.push(...played.casts);
          for (const cast of played.casts) {
            records.push({ mode, arena: arena.id, x: config.x, y: config.y, fill: config.fill.join('+'), seed, ...cast });
          }
        }
      }
    }
  }
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  const summary = summarizeFuse(casts, damage);
  const head = execFileSync('git', ['-C', fileURLToPath(ROOT), 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  const seedText = Object.entries(seedsPlayed)
    .map(([mode, n]) => `${mode} seeds 1 to ${n}`)
    .join(', ');
  console.log(
    [
      `Ysmeer's fused areas, the sources at ${head}, full vision (the tool passes no sight to the bots; see the note below), the energy orb on, bots at the normal tier.`,
      `Sample: ${matches} matches (${seedText}; ${arenas.map((a) => a.id).join(', ')}; ${options.vs === null ? 'every config with ysmeer as X or Y' : `${KIT} v ${options.vs}`}), played in ${seconds} s.`,
      `Casts: ${casts.length} fused areas pulsed, ${summary.dead} on a target dead at the pulse (left out), ${unresolved} never pulsed (the round ended).`,
      `Target speed over the ${LOOKBACK_TICKS} ticks before the cast: stationary below ${STATIONARY_BELOW} m/s, moving from ${MOVING_FROM} m/s, slow between.`,
      '',
      renderFuse(summary),
      '',
      `Damage dealt by Ysmeer to the other team: ${Math.round(damage)}.`,
      `Nominal damage of the misses on moving targets: ${summary.lostMoving} (${(summary.lostShare * 100).toFixed(1)}% of her damage plus it); on every target: ${summary.lostAll} (${(summary.lostAllShare * 100).toFixed(1)}%).`,
      `Vision: every bot saw the whole arena. This tool plays its own match loop and calls think(state) without a sight; to measure under the sight of F6 it has to pass each team's teamSight to think, as the harness's playSpec does once F6 (#454) has landed there.`,
      `A moving cast at the stationary hit rate of its ability would add ${summary.leadGain.toFixed(0)} damage; a straight lead would add ${summary.leadGainModel} (the moving misses it would have hit) and lose ${summary.leadLossModel} (the moving hits it would have missed).`,
    ].join('\n'),
  );
  if (options.casts !== null) writeFileSync(options.casts, `${JSON.stringify(records)}\n`);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
