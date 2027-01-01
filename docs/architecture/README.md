# Architecture

Claudeline Champions is an original top-down arena brawler: WASD movement,
mouse-aimed skillshots, no auto-targeting, cooldown-based kits with an
energy-fuelled ultimate, short best-of rounds in small symmetric arenas.

This directory is the living reference for humans and agents. The approved
source is the
[design spec](../superpowers/specs/2026-10-01-claudeline-champions-design.md).
If this directory and the spec disagree, fix this directory or change the spec
first.

## How the pieces fit

- One pure TypeScript simulation (`sim`) holds all game rules. It runs at a
  fixed 60 Hz tick and knows nothing about rendering, input or networking.
- `bots` reads the full game state and produces the same `PlayerInput` record
  a human produces.
- `client` maps keyboard and mouse to `PlayerInput`, steps the sim, and renders
  the result with Three.js and an HTML HUD.
- Online (milestone 6, designed in the
  [online design](../superpowers/specs/2026-10-17-online-design.md); only
  `protocol`, the client's net core, the `server` with its router and the
  client's lobby and its online start (#434) are built so far), the
  same sim runs on the server (`server`): clients send their input stream, the
  server stays authoritative, and both sides read and write the messages
  through the `protocol` codec.
- Arenas are JSON. The sim reads them for collision and Blender scripts read
  them to generate the committed `.glb` models.
- Roster kits are JSON too, under `data/kits/<id>.json`: plain data that the
  sim's casting code runs and `validateKit` checks (see
  [ADR-003](decisions/ADR-003-typed-ability-modules.md)).
- `npm run check` is the gate every package must pass.

## Status on main

- `sim`: the 60 Hz step with movement and collision; the effects toolkit
  (projectiles, areas, melee arcs, statuses, forced motion), with projectile
  ally effects since #69, the self-cast rule (an ally projectile aimed at its
  caster lands on her at 60 percent heal) since #191 and the `wound` status (10
  percent less healing per stack, up to 3 stacks) since #158, the fuse on
  areas (delayed detonation, `fuseTicks`, rules 2.7) since #159 and the area a
  projectile leaves where it ends (`endArea`, rules 2.8) since #160; kits with casting,
  cooldowns, windups and energy; match flow with rounds and the sudden-death
  ring, opt-in through `roundsToWin`; the energy orb, opt-in through
  `energyOrb` (the point from `data/orbs.json`, #218); the on-hit counter a kit
  may declare, built by the hits of one slot, decayed by a window and reset each
  round, and its two spend verbs (#227, #245; Wrenna's kit of #270 is the first to
  declare one, and she plays since #281); angles through `dmath.ts`; the sweep's
  heap check in `packages/sim/test/allocation.test.ts`; team sight for fog of war
  (`vision.ts`: `teamSight` and an allocation-free `lineOfSight`, read by no
  `step`, #382) with its heap check in `packages/sim/test/vision-allocation.test.ts`,
  and what a team may be sent of a state and of its events (`redact.ts`:
  `redactFor` and `filterEventsFor`, read by no `step`, #396).
- `bots`: the navigation grid, A-star and the path follower; engage, kite and
  retreat by utility with the finisher and deadlock rules, the deadlock's entry
  test and latched stand reading a `latchReach` profile double (#222); the
  clear-shot test
  (none for a melee arc, whose press lands as the sim's arc does, #186); casting
  from kit data with range profiles for all nine roster ids; the energy reserve;
  openers and escapes for Hargrim, Quillon and Skerrow (#81), Skerrow's wait at
  6 to 8 m and her Quiet Dart opener, and no dash pressed on an escape think for
  any kit (#98); aim leading and three tiers; the contest of the energy orb (a
  bot walks to it from the warning, tick 1020, so that it is on it at 1200, when no enemy is in its own reach and it
  is nearer than every enemy and no living ally is nearer, #225, #437, #476). A think allocates 0 B in the optimizing
  tiers in the steady state and a plan search only its path
  (`packages/bots/test/allocation.test.ts`; baseline code after a first-time deopt
  does allocate, see [Bots](bots.md#what-the-rule-guarantees-in-a-match-290)). Lumeth has Binding Sigil beside an
  ally, the 3 m escape trigger with Lantern Burst and Glide, and her ally slots:
  Mend Bolt, Soothing Surge, Aegis Veil and Dawnbloom pressed at the ally that
  needs them, with the bolts aimed at it through their windup. Her leash to an
  ally and the EX variants of M2 and R are not built. Ondrel has Undertow on a
  target walking away, Reed Step and Reed Screen as escapes and rangeMin 5;
  Brimwick Flash Powder on a target walking toward her, Flare Step and Smoke Pot
  as escapes, rangeMin 7 and Grand Finale held for a target at 55 health or less
  or a cornered one (#165). One escape streak gates the whole escape order, and
  the areas lead at the nominal 20 m/s, except the one-hit aimed ones (Firecracker
  and Binding Sigil), whose lead offset is capped at half the area's radius, the
  lingering ones staying nominal (measured, see [bots](bots.md), Aim; #187).
  Durnhal (#211) stands at 2.4 m, throws Breaker Throw at a target walking away,
  and has Bulwark Charge then Aegis Line as escapes, the dash an escape only (the
  `escapeOnly` field of his rule). Wrenna (#281) keeps 10 to 13 m, throws Pinning
  Shot at a target walking toward her, escapes by Tumble then Fade Step, and
  presses the base Heartseeker while her counter stands (the `spendBase` field of
  her rule), so the stacks are spent, not left on the EX variant. Ysmeer (#307)
  keeps 8 to 10 m, has no opener, escapes by Drift then Eclipse and presses every
  other slot on its kit band; the bots read neither a fuse nor an end area, so
  her fused areas are aimed at the capped lead like any one-hit area (see
  [bots](bots.md), Aim).
- `client`: a 2v2 with three bots or a 3v3 with five (`?teamsize=`), on either
  arena (the arenas `data/arena-order.json` lists, in its order). `?champion=` picks any
  champion with a kit, `?difficulty=` picks the tier and `?arena=` picks the
  arena. The standard match has the energy orb on, at the arena's point of
  `data/orbs.json` (#224): a warning ring from `orbSpawn`, the orb while it is
  collectible, a kill-feed line naming the taker and a warning sound; the bots
  contest it (#225). The HUD has the ring warning and the kill feed, and the result screen
  leads on to the champion screen. Escape opens a menu that pauses the match
  (Resume, Restart, change champion or arena, settings with all keys and the
  sound, leave). The first-pass sound is generated in code (a hit, a cast, a
  death, a round start, a round end and the orb warning) and is counted by the heap probe. The
  `Platform` interface has its two settings methods, asynchronous, and a `sound`
  sub-object; the browser platform keeps the bindings and the mute in
  `localStorage`. Dev only: `?scene=sandbox`, `?timescale=` and the
  `__runProbeFrames` hook. The heap probe measures two scenes, the sandbox and
  the live match with a moving pointer, and bounds the bots' bytes in the live
  match. No raw double crosses a call in the aim sampling, the champion placing,
  the entity drawing, the overlay circles, the ring records, the animation state
  machine or the clip sampler, and a heal bolt's ring takes the projectile
  colour of its team. The six clips play: a state machine per champion (Idle and
  Run, an Attack, Cast or Hit over the upper body, Death held) and a sampler of
  our own on the clip data, with `data-anim0` to `data-animN` hooks, both
  counted by the heap probe. A bare address opens the start screen, and any
  launch key plays a match as before. Not built: music, the other three `Platform` methods (`identity`,
  `unlockAchievement`, `openUrl`).
- Content: the arenas Quarry Court, The Lockworks and The Meridian, and arena01,
  arena02 and arena03 for tests only (JSON and committed models); the Hargrim,
  Quillon, Skerrow and Lumeth kits, and the Ondrel and Brimwick kits (bot
  profiles since #165); Durnhal's kit as data (#204) with his bot profile
  (#211); Wrenna's kit as data (#270), the first with a counter, with her bot
  profile and client entry (#281, roadmap step 3.4); Ysmeer's kit as data
  (#271), the first with a fuse and an end area, and her model (#273), with her
  bot profile, client entry and harness place (#307, roadmap step 4.3); models
  for the nine roster ids and the placeholder, each rigged, with six clips (the
  client registers and plays all nine).
  The v1 kits carry the first tuning pass's two numbers, Skerrow's Rend damage
  and Lumeth's Binding Sigil radius (see [balance.md](../design/balance.md)).
- `tools/balance`: the balance harness. `npm run balance` plays every champion
  pairing bot against bot, in 2v2 and 3v3 on every arena, over a seed set and
  writes the win-rate report into [balance.md](../design/balance.md); `--check`
  compares a fresh run with the committed block. Each cell plays about 200
  matches (seeds per config from the cell's fills, per mode), and
  `--mode 2v2|3v3` plays and checks one mode, which the manual workflow runs as
  two jobs. Its unit tests are the `tools` Vitest project, and a manual workflow
  reproduces the report on a runner (see [Testing](testing.md)). It needs Node
  22.15 or later. It plays the `HARNESS_KITS` of `tools/balance/inputs.ts`
  (nine since #307, every kit file), with the standard match (the arena's orb
  point of `data/orbs.json`): 216 cells and 39 312 matches over three arenas,
  at 28 seeds a 2v2 config and 4 a 3v3 config. `--vision sight|full` says what the
  bots read: `sight`, the default, is their team's sight, `full` the whole state.
  The committed block is the nine-kit report played with the sight (#454), which
  took 11789.5 s locally on a shared 6-core Linux host under load (measured, see
  [balance.md](../design/balance.md#7-how-to-regenerate)), and `--check` and the
  manual workflow compare a fresh run with it; it predates the recoverable health
  band (#354), so `--check` fails until #356 regenerates it. The block it replaced,
  the full-vision report of #327, took 7511.9 s locally, and on the runner its
  check steps took 47 min 56 s (2v2) and 97 min 48 s (3v3), measured in run
  45402308044 (see [Testing](testing.md)); the sight run has not run on the
  runner. The seven-kit
  report of #244 (126 cells, 25 200 matches) was estimated at about 31 minutes
  on Apple silicon by match count, not measured.
- `tools/fixtures`: the scripted roster fixture search. `npm run
  fixtures:search -- <kit>` plays the seeded random player of the header of
  `roster-fixtures.test.ts` until an attempt covers everything the test
  requires, and writes that kit's fixture in the committed layout; it shares
  the format, the replay, the coverage and the oracle with the test through
  `packages/sim/test/roster-fixture.ts`. Its tests reproduce the committed roster
  fixtures byte for byte (see [Testing](testing.md#fixture-search)). It needs
  Node 22.15 or later.
- `tools/trace`: a hook-free trace of one match (#328). `CLAUDELINE_PORT=<port>
  npm run trace -- [--champion <kit>] [--teamsize 2|3] [--arena <id>]
  [--difficulty <tier>] [--log <file>]` starts the dev server on that port,
  runs the unmodified client in Playwright's Chromium with only
  `--trace-opt --trace-deopt`, drives the match to its end with the live probe's
  script and prints, per function of `packages/bots/src`, each drop out of
  optimized code and its return, in ticks of the 30-tick windows (the method of
  [Bots](bots.md), "The drops of #303, measured (#318)"). `npm run trace --
  --parse <log>` prints the same from a saved log, with no browser. It is
  manual and Linux-only (it needs coreutils' `libstdbuf.so`, to line-buffer
  Chromium's output): CI neither runs nor builds it, and only its parser's tests run in the
  unit job (see [Testing](testing.md)).
- `protocol`: the message types of the online design, `PROTOCOL_VERSION`, three
  total decoders (first message, session message, server message), the
  encoders in the spec's key order and the snapshot splice, with the lint
  blocks that keep it to `@claudeline/sim` and relative paths (see
  [Online](online.md)). The client's net core imports it (#168), and so do the online screen and the online start (#434). The `server` imports it.
- `server`: the P2 skeleton (#167) and the P3 transport (#433): `Room` with the lobby and ready flow, bot
  fill, a 60 Hz accumulator loop on an injected clock, the input queue, the
  snapshot cadence and event batches, the 20-bad-messages close, the two-way
  `Difficulty` check, and a loopback test that plays a 2v2 and a 3v3 to a
  result through the codec. Its matches have the energy orb on: `RoomData`
  carries the arena's point from `data/orbs.json` and `Room` sets `energyOrb`
  (#224). P3 (#433) adds the transport and the processes: `npm run server`
  starts a router on `ws://127.0.0.1:8787` (`PORT` and `HOST` override) that draws
  the room code, forks one child process per room and relays each socket's
  text to it over IPC. The child runs the `Room` with a 4 ms timer while a
  match plays and exits when the room is empty. `npm run online` hands out the
  built page on the same address, to every network of the computer (see
  [Online](online.md#hosting-for-friends)). `ws` is its one runtime
  dependency, pinned. The socket test plays a match over real sockets and checks
  that no child outlives it (see [Online](online.md#the-transport-and-processes-p3)).
- `desktop`: not started (milestone 8).

## Index

Topics:

- [Packages](packages.md): repository layout, dependency rules, data flow.
- [Simulation](simulation.md): time and space, input, state, entities,
  statuses, abilities, match flow, determinism rules.
- [Client](client.md): loop, input, camera, scene, HUD, platform interface.
- [Menus](menus.md): the screens before, over and after a match.
- [Bots](bots.md): navigation, decisions, aim, difficulty tiers.
- [Online](online.md): the milestone 6 netcode design, its packages and tests,
  and the ladder: matchmaking, Quick Play and Ranked (designed, not built). The
  approved sources are the
  [online design](../superpowers/specs/2026-10-17-online-design.md) and the
  [matchmaking design](../superpowers/specs/2026-12-29-matchmaking.md).
- [Assets](assets.md): Blender pipeline, node naming, arena definition, the
  champion rig and clips.
- [Testing](testing.md): check suite, test types, the heap probe and the
  manual balance workflow.
- [Balance](../design/balance.md) (a design doc): the bands, the report that
  `npm run balance` writes and the tuning passes.

Decisions:

- [ADR-001: TypeScript stack](decisions/ADR-001-typescript-stack.md)
- [ADR-002: server-authoritative simulation](decisions/ADR-002-server-authoritative-sim.md)
- [ADR-003: typed ability modules](decisions/ADR-003-typed-ability-modules.md)
- [ADR-004: script-driven Blender assets](decisions/ADR-004-script-driven-blender-assets.md)
- [ADR-005: original content](decisions/ADR-005-original-content.md)
- [ADR-006: the first online cut](decisions/ADR-006-online-first-cut.md)
- [ADR-007: the matchmaking service](decisions/ADR-007-matchmaking-service.md)

Batch decisions that shaped the structure (none of them is a new ADR):

- Kits are JSON data:
  [batch #32 decision 4](https://github.com/sv-tmueller/claudeline-champions/issues/32#issuecomment-5945491586),
  [batch #53 decision 1](https://github.com/sv-tmueller/claudeline-champions/issues/53#issuecomment-5954741436),
  [batch #53 decision 6](https://github.com/sv-tmueller/claudeline-champions/issues/53#issuecomment-5996621415).
  Recorded in [ADR-003](decisions/ADR-003-typed-ability-modules.md) and
  [Simulation](simulation.md#kit-contract-and-registration).
- The heap probe runs through the dev-only counted frame hook on two scenes,
  asserting the second-lowest of windows 1 to 4 in the sandbox (580 B since
  #378) and the median of five windows in the live match (780 B), both by the
  limit rule (about 100 B above the largest clean value, below the smallest
  mutation the scene gates), and 18 000 B for the
  bots' bytes in the live match (50 percent above the largest clean median):
  [batch #53 decision 9](https://github.com/sv-tmueller/claudeline-champions/issues/53#issuecomment-5996986020),
  [batch #53 decision 18](https://github.com/sv-tmueller/claudeline-champions/issues/53#issuecomment-5998600236),
  [batch #91 decision 2](https://github.com/sv-tmueller/claudeline-champions/issues/91#issuecomment-6014685854),
  [batch #91 decision 3](https://github.com/sv-tmueller/claudeline-champions/issues/91#issuecomment-6014761763),
  [batch #91 decision 7](https://github.com/sv-tmueller/claudeline-champions/issues/91#issuecomment-6015519796),
  [batch #91 decision 12](https://github.com/sv-tmueller/claudeline-champions/issues/91#issuecomment-6019121228),
  [batch #91 decision 18](https://github.com/sv-tmueller/claudeline-champions/issues/91#issuecomment-6020995527),
  [its addendum](https://github.com/sv-tmueller/claudeline-champions/issues/91#issuecomment-6021485382).
  Recorded in [Testing](testing.md#the-heap-probe) and
  [Bots](bots.md#in-the-browser).
- arena01's two deviations are grandfathered:
  [batch #63 decision 14](https://github.com/sv-tmueller/claudeline-champions/issues/63#issuecomment-6002137472).
  Recorded in [the arena design](../design/arenas.md#8-the-arenas). Since the
  larger arenas it is an arena for tests only, and nothing checks its layout
  against the rules.
- The bot think allocates 0 B in the optimizing tiers, returns the bot's own record, and
  has a heap check and an identity harness:
  [batch #53 decision 7](https://github.com/sv-tmueller/claudeline-champions/issues/53#issuecomment-5996786969),
  [batch #63 decision 4](https://github.com/sv-tmueller/claudeline-champions/issues/63#issuecomment-6001535132),
  [batch #63 decision 19](https://github.com/sv-tmueller/claudeline-champions/issues/63#issuecomment-6003600257),
  [the harness](https://github.com/sv-tmueller/claudeline-champions/pull/72#issuecomment-6003754462).
  Amended by #290 (the rule is what the optimizing tiers guarantee, not every tick of a
  match; it stands for the default match after its warm-up and not for every shipped
  configuration, and first-time deopts of the others are tracked in #303):
  [the owner's decision on #290](https://github.com/sv-tmueller/claudeline-champions/issues/290#issuecomment-6881084227),
  [the lead's decision after the second measurement](https://github.com/sv-tmueller/claudeline-champions/issues/294#issuecomment-6881795100),
  [the lead's decisions on the developer's report](https://github.com/sv-tmueller/claudeline-champions/issues/294#issuecomment-6884318728).
  Measured by #318 (the drops of #303, a rule that sorts them into fix and accept, the figures per
  configuration; no drop begins after the warm-up of the default match, but one that began in it lasts
  240 to 270 ticks into the steady state at about 11.3 B a think (`needsPlan @94`), and
  `segmentHitsBox @228` may too (a compile race: 2 of 4 hook-free runs), both approved exceptions within the default rule): [the rule decided on #318](https://github.com/sv-tmueller/claudeline-champions/issues/318#issuecomment-6894158392),
  recorded in [Bots](bots.md#the-drops-of-303-measured-318).
  Recorded in [Bots](bots.md#allocation) and its [API](bots.md#api).
- The `Platform` settings methods are asynchronous, so the Electron port reaches
  files over IPC without a signature change, and only those two are built:
  [batch #80 decision 15](https://github.com/sv-tmueller/claudeline-champions/issues/80#issuecomment-6012436842).
  Recorded in [Client](client.md#platform-interface).
- `Platform` gains a `sound` sub-object, `SoundOutput`, so a desktop build can
  swap it, with a dated amendment line under the design spec's section 5, and
  sound runs as a second allocation-free pass, `routeSounds`, right after
  `routeEvents`:
  [batch #105 decision 4](https://github.com/sv-tmueller/claudeline-champions/issues/105#issuecomment-6140641300).
  Recorded in [Client](client.md#platform-interface) and its
  [audio](client.md#audio).
- One rig and six clips for every champion model, the placeholder included,
  each clip keying only the channels it moves, checked by the validator against
  the tables, the floor held at 0 between keys by two pose rules:
  [batch #91 decision 6](https://github.com/sv-tmueller/claudeline-champions/issues/91#issuecomment-6015246696),
  [batch #91 decision 9](https://github.com/sv-tmueller/claudeline-champions/issues/91#issuecomment-6015774432),
  [batch #91 decision 11](https://github.com/sv-tmueller/claudeline-champions/issues/91#issuecomment-6019098915),
  [batch #105 decision 2](https://github.com/sv-tmueller/claudeline-champions/issues/105#issuecomment-6031281041).
  Recorded in [Assets](assets.md#rig) and its [clips](assets.md#clips).
- The address is the whole setup, the team size included: "Start match"
  writes `teamsize`, 2 too, and the arena decides what plays
  (`playableTeamSize`):
  [batch #91 decision 5](https://github.com/sv-tmueller/claudeline-champions/issues/91#issuecomment-6015194380).
  Recorded in [Client](client.md#launch-and-match) and in [Menus](menus.md).

- The six clips play through our own LINEAR sampler on the clip data, counted
  by the heap probe, with three's `AnimationMixer` as the test oracle and not
  the frame path; the state machine's transitions are tuned constants in ticks,
  its triggers ride `routeEvents`' pass and its doubles live in typed arrays:
  [batch #105 decision 11](https://github.com/sv-tmueller/claudeline-champions/issues/105#issuecomment-6221276811).
  Recorded in [Client](client.md#animation) and [Assets](assets.md#clips).

- The online process model and package rules: a router forks one process per
  room, `protocol` holds a pure codec, the client imports `protocol`, and
  online play never pauses:
  [batch #134 decision 1](https://github.com/sv-tmueller/claudeline-champions/issues/134#issuecomment-6232034441).
  Recorded in [ADR-006](decisions/ADR-006-online-first-cut.md), with dated
  amendment lines under the design spec's sections 2, 3.2 and 7, in
  [Online](online.md) and in [Packages](packages.md#dependency-rules).

Planning:

- [Roadmap](../roadmap.md): the nine milestones and their candidate packages.
