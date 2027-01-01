# Packages

Repository layout, dependency rules and data flow. Source: spec sections 3.1,
3.2 and 3.3, and the dated amendment under 3.2
([batch #134 decision 1](https://github.com/sv-tmueller/claudeline-champions/issues/134#issuecomment-6232034441)).

## Repository layout

```
package.json                npm workspaces root and the npm scripts
packages/sim/               pure TypeScript, zero runtime deps, no DOM types
packages/bots/              depends on sim only
packages/client/            Vite + Three.js, depends on sim, bots and (milestone 6) protocol
packages/server/            Node authoritative match room (lobby, loop, bots, snapshots) and the router that forks one child per room over ws (milestone 6)
packages/protocol/          shared network message types and pure codec, depends on sim (types only)
packages/matchmaking/       pure rules of the search, parties and ready check, no I/O (milestone 7, designed)
packages/service/           Node process with accounts, matchmaking, ratings and the database (milestone 7, designed)
packages/desktop/           Electron shell + Steamworks (milestone 8)
tools/blender/              Python scripts run via Blender in background mode
tools/balance/              bot-versus-bot win-rate harness, `npm run balance`
tools/fixtures/             scripted roster fixture search, `npm run fixtures:search`
tools/trace/                hook-free Chromium trace of a match, `npm run trace`
data/arenas/                definitions (JSON) of the arenas the game offers, read by sim and by Blender scripts
data/test-arenas/           the small arenas, for tests and the dev server only
data/arena-order.json       the ids of the arenas the game offers, in the order it shows them
data/kits/                  roster kit definitions (JSON, one `KitDef` per champion), read like arenas
assets/models/              generated .glb files, committed
docs/architecture/          living reference for humans and agents
docs/design/                game design documents (rules, roster, arenas)
docs/roadmap.md             living roadmap
docs/superpowers/specs/     approved designs (the design spec)
.github/workflows/ci.yml    typecheck, lint, unit tests and asset checks on every pull request; build and e2e on ready pull requests and main
.github/workflows/balance.yml  manual run that reproduces the balance report
```

## Dependency rules

- `sim` imports nothing outside itself. Its tsconfig has no DOM lib. It never
  reads the wall clock, never calls `Math.random`, never touches `window`,
  `document`, `fetch` or Node built-ins.
- `bots` imports `sim` only.
- `client` imports `sim`, `bots` and `protocol` (the net core in `src/net/` does,
  #168, and the online start in `src/online-start.ts`, #434; `main.ts` reaches the net core through the online
  screen and then the online start). It owns all rendering,
  input, audio and UI. It never imports `server`: a lint block denies that
  today, for static imports, for `import()` expressions and for `import()`
  types, for `@claudeline/server` and any relative path with a `server`
  segment. A client file cannot be named `server`; `./server-socket` is fine.
- `protocol` (built, #151) holds the message types, `PROTOCOL_VERSION` and
  pure JSON encode and decode with validation: no I/O, no transport, no game
  logic. It imports relative paths and `@claudeline/sim` only (`import type`;
  its runtime graph has no sim module). It has the host bans of `sim`: the
  globals `Date`, `performance`, `setTimeout`, `setInterval`, `window`,
  `document` and `fetch`, the properties `Math.random`, `Date.now` and
  `performance.now`, no Node built-ins, and no dynamic `import()` or
  `import()` types. It does not have sim's math ban, `**` ban or
  `noInlineConfig`: floats cross the wire only inside the opaque `state`,
  `arena` and `kits`, which the codec passes through `JSON.stringify` and
  `JSON.parse` and computes nothing with. Its tsconfig has `lib: ["ES2023"]`,
  `types: []` and `erasableSyntaxOnly`. Lint has a source block and a test
  block (relative paths, `@claudeline/sim` and `vitest`).
- `server` (built as the P2 skeleton, #167, and the P3 transport, #433; the
  amendment under spec section 3.2, [online design section 3](../superpowers/specs/2026-10-17-online-design.md#3-package-layout-and-rules))
  imports relative paths, `node:` built-ins, `ws` and exactly the entry points of
  `@claudeline/sim`, `@claudeline/bots` and `@claudeline/protocol` (a deep path
  such as `@claudeline/sim/src/kit` or `ws/lib/websocket` is red). It never imports `client`, has the
  Node globals and may read the wall clock, so the clock, timer and math bans of
  `sim` are not applied; dynamic `import()` and `import()` types are banned.
  `ws` joined the list with P3, which added the dependency (exact version in
  `packages/server/package.json`, with `@types/ws` beside it, since `ws` ships no
  types). Its relative-path bans name `sim`, `bots`, `protocol` and `client`. Its
  tsconfig has `lib: ["ES2023"]`, `types: ["node"]` and `erasableSyntaxOnly`,
  since P3 runs the source through Node's type stripping and the resolve hook of
  `tools/balance/register.ts`, which covers the protocol and server trees since
  P3. The test block allows `ws` and `vitest` too. `src/difficulty.ts` pins the
  bots and wire `Difficulty` unions together in both directions.
- `tools/balance` imports relative paths, `node:` builtins, `vitest` and the
  entry points of `@claudeline/sim` and `@claudeline/bots`. It reads `data/`
  and never a package's own files.
- `tools/fixtures` imports relative paths, `node:` builtins, `vitest` and the
  entry point of `@claudeline/sim`, and two sim test support modules by
  relative path, `packages/sim/test/roster-fixture.ts` and
  `packages/sim/test/ability-watch.ts`, so that the search and
  `roster-fixtures.test.ts` share one definition of the fixture format, the
  replay loop, the coverage and the oracle. It imports no other file of a
  package, no `@claudeline/bots` and nothing under `node_modules`, `tests` or
  `e2e`. It reads `data/` and writes `packages/sim/test/fixtures/` by file path.
  The sim test lint is unchanged: the sim suite does not import the tool.
- `tools/trace` imports `node:` builtins, `@playwright/test` and
  `e2e/port.ts` by relative path, and imports no package. `parse.ts` imports
  nothing. It reads `packages/bots/src`, `packages/sim/src` and
  `packages/client/src` as text, to name the functions of the bots, and the
  dev server it starts is the client's. It is Linux-only: it preloads coreutils'
  `libstdbuf.so` (`LD_PRELOAD`, `_STDBUF_O=L`) into Chromium to line-buffer
  its output, and refuses to run when the library is missing. It has no lint block, since it
  imports no package and a block would protect nothing; `tsconfig.tools.json`
  typechecks it.
- Lint enforces these boundaries. A violation fails `npm run check`. Today
  that holds for `sim`, `bots`, `protocol`, `server`, `tools/balance` and
  `tools/fixtures`, and for the client's deny of `server`. The segment bans of
  `sim` and `bots` name `protocol` and `server` too, so a relative path such as
  `../../protocol/src/index` or `../../server/src/room` is red there as the
  package name already was (batch #147 decision 4, and #167 for `server`).

## Data flow

```
keyboard+mouse -> client input mapper -> PlayerInput (per tick)
bots            -> bot.think(state)   -> PlayerInput (per tick)
PlayerInput[] + GameState -> sim.step() -> GameState' + events[]
GameState' -> client renderer (interpolated) + HUD
GameState' -> server snapshot -> remote clients          (milestone 6)
remote client -> PlayerInput + tick -> socket -> server   (milestone 6)
```

Locally the client, the bots and the sim live in one process, so there is zero
input latency. Online, the same sim runs on the server and clients send their
PlayerInput stream, one message per sampled tick, over a WebSocket. The server
queues them per seat, steps the sim, and sends a full snapshot every third
tick, which the client renders 6 ticks behind through the interpolation (see
[Online](online.md#netcode)).

## Related

- [Simulation](simulation.md) for `PlayerInput`, `GameState` and `step`.
- [Client](client.md) for the input mapper and renderer.
- [Bots](bots.md) for `bot.think`.
- [Online](online.md) for snapshots, the server and its router.
