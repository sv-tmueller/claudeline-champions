import { defineConfig } from 'vitest/config';

// The bots' heap check (packages/bots/test/allocation.test.ts) in the two tiers it needs: V8's
// default tiers, and Maglev alone. V8 flags apply per process, and Vitest's command line cannot
// pass them, so the Maglev project is its own forks pool with its own execArgv. The workers run
// the node of the parent: run this config with the Node the Maglev limits were measured on
// (26.7.0, V8 14.6; see packages/bots/test/allocation.test.ts and docs/architecture/bots.md).
//
//   npx vitest run --config vitest.heap.config.ts
//   npx vitest run --config vitest.heap.config.ts --project bots-heap
//
// The Maglev project runs with `--no-concurrent-recompilation --no-use-osr`. V8 optimises a hot
// function on a background thread and installs the code when the job is done, and replaces a hot
// loop of the test on the stack (OSR) with code that has `think` inlined, so which code a window of
// the test measures can depend on timing. On a busy machine that read 480 B in a block of 15 thinks
// (32 B a think) and 32 B a think after the move to -0 in some runs of a clean tree and not in
// others (six copies in parallel: 4 of 18 and 15 of 36 tests red), and once in about twenty runs
// on the runner, with --no-concurrent-recompilation alone. Compiled on the calling thread and
// without OSR the same tree read the same figures in every run (0 of 27 copies red locally, 5 of 5
// runs of the job green on the runner). That timing is the likely cause and not a proven one
// (Rosetta and Docker did not reproduce the runner, a hardware difference is not excluded). The
// browser keeps both on, so this project measures what Maglev's code boxes and not how the browser
// tiers the bots up: that is the live probe's job.
//
// Those two flags do not pin everything. A major GC that lands in a measured window clears the
// weak objects embedded in the shared Maglev code of bots that have died, deoptimizes it, and the
// window reads 32 B a think (480 B in a block of 15) from baseline code. The test keeps every bot
// it makes alive for that reason (`madeScenes` in allocation.test.ts, #290), and no flag is
// needed: the GC is left on, as in the browser.
//
// The Maglev project also runs packages/sim/test/vision-allocation-maglev.test.ts (#382), the
// Maglev-only check of `teamSight` and the line-of-sight port, in its own file so that the pins of
// the bots' file do not move (#290). CI runs it on Node 26.7.0 only.
//
// The project also has `--allow-natives-syntax`, for the one pin that reads a function's tier
// (`%GetOptimizationStatus`) in packages/bots/test/cold-branch-feedback.test.ts (#351): the flag only
// lets the parser read `%Name(...)` calls, and no source of the bots or the sim has one.
//
// It also runs packages/bots/test/dodge-feedback.test.ts (#346), the first time `dodgeInto` meets a
// case (two yes coins, a bolt that has hit a champion; and, #439, the first place the search drops),
// in a file of its own: V8 keeps the type
// feedback of a function per function and shares it between all bots of a process, so a scene of
// allocation.test.ts that reaches a case warms it for every pin after it, and each pin there would
// read green against the code before the change. Maglev alone, like the file above; Node 26.7.0 only.
//
// And packages/bots/test/cold-branch-feedback.test.ts (#351), for the same reason: the first bot of
// slot 2 and of team B to reach `ownSpawnInto`, and the first path from a cell to itself in
// `findPath`.
//
// Both projects also run packages/bots/test/fog-allocation.test.ts (#397), the check of a think with
// a sight record (`think(state, sight)`), in a file of its own for the same reason: a new case in
// allocation.test.ts would move its pins. It has the guard and the Maglev control of that file and
// reads the two limits of it, 128 B a think in the default tiers and 8 B in Maglev alone.
//
// The default-tier project also runs packages/bots/test/meridian-allocation.test.ts, the same check
// of a think on the largest block count (The Meridian, 17 blocks), with the limit of 128 B.
//
// The Maglev project needs Node 26: on Node 22 its guard and its checks fail on V8 12.4, so the
// whole config is red there by design, and the Node 22 command is `--project bots-heap`.
//
// `npm run test` runs the default tier in the `bots` project of vitest.config.ts as well.
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'bots-heap',
          environment: 'node',
          include: [
            'packages/bots/test/allocation.test.ts',
            'packages/bots/test/fog-allocation.test.ts',
            'packages/bots/test/meridian-allocation.test.ts',
          ],
        },
      },
      {
        test: {
          name: 'bots-heap-maglev',
          environment: 'node',
          include: [
            'packages/bots/test/allocation.test.ts',
            'packages/bots/test/fog-allocation.test.ts',
            'packages/bots/test/dodge-feedback.test.ts',
            'packages/bots/test/cold-branch-feedback.test.ts',
            'packages/sim/test/vision-allocation-maglev.test.ts',
          ],
          pool: 'forks',
          execArgv: ['--maglev', '--no-turbofan', '--no-concurrent-recompilation', '--no-use-osr', '--allow-natives-syntax'],
          env: { BOTS_HEAP_TIER: 'maglev' },
        },
      },
    ],
  },
});
