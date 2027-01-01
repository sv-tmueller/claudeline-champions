# Roadmap

This is the living roadmap. The approved source is section 11 of the
[design spec](superpowers/specs/2026-10-01-claudeline-champions-design.md).
Architecture notes live in [architecture/README.md](architecture/README.md).

Each milestone is several batches of up to six independent packages. Package
lists are candidates, sliced batch by batch at dispatch time.

## Milestones

| Milestone | Scope | Status |
|-----------|-------|--------|
| 1. Foundations | Monorepo scaffold, check suite and CI, architecture docs, roadmap, rules and roster docs, Blender bootstrap | done ([batch #6](https://github.com/sv-tmueller/claudeline-champions/issues/6) merged) |
| 2. Walking in the arena | Champion movement and collision in the sim, scene and input in the client | done ([batch #12](https://github.com/sv-tmueller/claudeline-champions/issues/12) and [batch #23](https://github.com/sv-tmueller/claudeline-champions/issues/23) merged) |
| 3. First blood | Effects toolkit, combat, match flow with sudden death, HUD, two champions | done ([batch #23](https://github.com/sv-tmueller/claudeline-champions/issues/23), [batch #32](https://github.com/sv-tmueller/claudeline-champions/issues/32), [batch #47](https://github.com/sv-tmueller/claudeline-champions/issues/47) and [batch #53](https://github.com/sv-tmueller/claudeline-champions/issues/53) merged): the effects toolkit, statuses and line of sight, the kit framework with cooldowns, windups and energy, combat rendering and the HUD, match flow with sudden death, the Hargrim and Quillon kits |
| 4. Bots 2v2, the first playable | Bot AI, champions three and four, champion select, match setup, result screen | done as the first playable ([batch #23](https://github.com/sv-tmueller/claudeline-champions/issues/23), [batch #32](https://github.com/sv-tmueller/claudeline-champions/issues/32), [batch #47](https://github.com/sv-tmueller/claudeline-champions/issues/47), [batch #53](https://github.com/sv-tmueller/claudeline-champions/issues/53) and [batch #63](https://github.com/sv-tmueller/claudeline-champions/issues/63) merged): bot navigation, utility intents, aim leading and three tiers, bots that cast from kit data with per-champion range profiles, the energy reserve and allocation-free thinks, the Skerrow kit, a 2v2 versus bots from the browser to the result screen and its champion select; carried to milestone 5: the Lumeth kit ([#70](https://github.com/sv-tmueller/claudeline-champions/issues/70)) and the Lumeth bot profile, a team-size and difficulty choice in the client (the team size in the select since [batch #91](https://github.com/sv-tmueller/claudeline-champions/issues/91), the difficulty since [batch #105](https://github.com/sv-tmueller/claudeline-champions/issues/105)), first-pass sound (in since batch #105) |
| 5. Feel and breadth | Rigs and animation, menus and keybinding, second arena, 3v3, roster to six, balance pass | in progress: arena02 as data and a committed model ([batch #63](https://github.com/sv-tmueller/claudeline-champions/issues/63)); [batch #80](https://github.com/sv-tmueller/claudeline-champions/issues/80): projectiles with ally effects, bot openers and escapes with the Skerrow rules, the live-match heap probe ([#77](https://github.com/sv-tmueller/claudeline-champions/issues/77)) and the arena select with the Escape menu and keybinding ([#82](https://github.com/sv-tmueller/claudeline-champions/issues/82)); [batch #91](https://github.com/sv-tmueller/claudeline-champions/issues/91): the Lumeth kit, which completes the v1 roster as data, 3v3 in match setup and the select on both arenas, the four roster models and the placeholder rigged with the Idle, Run, Cast and Death clips, the pointer aim and the entity drawing allocation-free with the heap probe counting both, the bots' allocation-free plan search with the live probe's bots bound, Skerrow's wait in the 6 to 8 m band and the Quiet Dart opener, with no dash pressed on an escape think for any kit, and the Reaper's Dance pin ([#98](https://github.com/sv-tmueller/claudeline-champions/issues/98)); [batch #105](https://github.com/sv-tmueller/claudeline-champions/issues/105): the Lumeth bot rules, her ally slots, the seeded runs and the 3v3 roster ([#106](https://github.com/sv-tmueller/claudeline-champions/issues/106), [#112](https://github.com/sv-tmueller/claudeline-champions/issues/112)), the Attack and Hit clips, which make six clips (Idle, Run, Cast, Death, Attack, Hit) on the four roster models and the placeholder, with the Run rework and the clip budget ([#107](https://github.com/sv-tmueller/claudeline-champions/issues/107)), the frame-path carries and the animation state machine with its own clip sampler ([#117](https://github.com/sv-tmueller/claudeline-champions/issues/117), [#111](https://github.com/sv-tmueller/claudeline-champions/issues/111)), the difficulty choice and first-pass sound ([#110](https://github.com/sv-tmueller/claudeline-champions/issues/110)), the bots' heap check in CI on Node 26 in Maglev alone and on Node 24, with the aim draw over a typed state ([#108](https://github.com/sv-tmueller/claudeline-champions/issues/108)), and the balance harness with its baseline report and the first tuning pass, in two halves: Skerrow's Rend damage 20 to 14 and Lumeth's Binding Sigil radius 2.0 m, the Hargrim and Quillon half keeping no number ([#109](https://github.com/sv-tmueller/claudeline-champions/issues/109), [#121](https://github.com/sv-tmueller/claudeline-champions/issues/121), [#124](https://github.com/sv-tmueller/claudeline-champions/issues/124)); the milestone 6 design is done ([spec](superpowers/specs/2026-10-17-online-design.md), [batch #134](https://github.com/sv-tmueller/claudeline-champions/issues/134)), with the fixture search tool ([#128](https://github.com/sv-tmueller/claudeline-champions/issues/128), also batch #134); [batch #147](https://github.com/sv-tmueller/claudeline-champions/issues/147), [#177](https://github.com/sv-tmueller/claudeline-champions/issues/177) and [#178](https://github.com/sv-tmueller/claudeline-champions/issues/178): the roster to six on main (the Ondrel and Brimwick kits, models, bot profiles and client entries) and the bot stalls; [batches #193](https://github.com/sv-tmueller/claudeline-champions/issues/193), [#203](https://github.com/sv-tmueller/claudeline-champions/issues/203), [#223](https://github.com/sv-tmueller/claudeline-champions/issues/223) and [#251](https://github.com/sv-tmueller/claudeline-champions/issues/251): the roster to nine design ([roster-v3](design/roster-v3.md), spec of [#175](https://github.com/sv-tmueller/claudeline-champions/issues/175)) with Durnhal's kit, model and bot profile, the energy orb in the client and the bots, the on-hit counter with its spend verbs, the fuse and the end area in the sim, and the seven-kit balance report with the orb on; outside the batches: the energy orb in the sim ([#218](https://github.com/sv-tmueller/claudeline-champions/issues/218)), Durnhal's client entry ([#212](https://github.com/sv-tmueller/claudeline-champions/issues/212)), Wrenna's model ([#235](https://github.com/sv-tmueller/claudeline-champions/issues/235), [PR #242](https://github.com/sv-tmueller/claudeline-champions/pull/242)) and a third arena (arena03, [#238](https://github.com/sv-tmueller/claudeline-champions/issues/238), [PR #250](https://github.com/sv-tmueller/claudeline-champions/pull/250)), which makes three arenas; now: [batch #269](https://github.com/sv-tmueller/claudeline-champions/issues/269), with the build order on [#176](https://github.com/sv-tmueller/claudeline-champions/issues/176): Wrenna's kit as data is on main ([#270](https://github.com/sv-tmueller/claudeline-champions/issues/270), [PR #274](https://github.com/sv-tmueller/claudeline-champions/pull/274), batch #269), which makes eight kits as data and still seven playable champions, and Ysmeer's kit ([#271](https://github.com/sv-tmueller/claudeline-champions/issues/271)) is parked behind the sim defect [#276](https://github.com/sv-tmueller/claudeline-champions/issues/276); next: their bot profiles and client entries, Ysmeer's model, the nine-kit balance report, and the presentation pass, which needs its design first (candidates below). The owner decided on 2026-11-13 that the roster freezes at nine |
| 6. Online | Protocol, match server, WebSocket transport, prediction, reconnect, deployment | designed ([spec](superpowers/specs/2026-10-17-online-design.md), [batch #134](https://github.com/sv-tmueller/claudeline-champions/issues/134)); in progress: the `protocol` package ([P1, #157](https://github.com/sv-tmueller/claudeline-champions/pull/157)), the server skeleton ([P2, #167](https://github.com/sv-tmueller/claudeline-champions/issues/167), [batch #177](https://github.com/sv-tmueller/claudeline-champions/issues/177)), the client net core ([P4a, #168](https://github.com/sv-tmueller/claudeline-champions/issues/168)), the server transport and processes ([P3, #433](https://github.com/sv-tmueller/claudeline-champions/issues/433)) and the client online match path ([P4b, #434](https://github.com/sv-tmueller/claudeline-champions/issues/434)) are built; the rest of the packages below are not |
| 7. Ladder | Accounts, matchmaking, casual and ranked queues, Glicko-2, seasons, leaderboard | planned |
| 8. Steam | Electron desktop package, Steamworks, three desktop platforms, gamepad support | planned |
| 9. Live | Replays, spectating, telemetry, balance tooling, more content and modes | planned |

## Candidate packages

### 1. Foundations (batch 1)

- Monorepo scaffold with the check suite and CI.
- Architecture reference docs and the living roadmap.
- Game rules and controls doc.
- Roster v1 doc.
- Blender pipeline bootstrap with arena 1 definition and placeholder models.

### 2. Walking in the arena

- Sim: champion entity, movement, obstacle and boundary collision, arena
  loading from JSON, replay fixtures.
- Client: scene bootstrap, arena model, placeholder champion, camera, input
  mapper, fixed step loop with interpolation, debug overlay.
- CI runs asset validation.

### 3. First blood

- Sim: effects toolkit, projectiles, areas, line of sight, statuses, health
  and death, energy, cooldowns and windups, match flow with sudden death.
- Client: HUD, projectile and area rendering, events to effects, two complete
  champions.

### 4. Bots 2v2, the first playable

- Bots: grid navigation, steering, utility intents, aim leading, difficulty
  tiers, bot-versus-bot integration tests.
- Content: champions three and four, bot profiles for all four.
- Client: champion select, match setup (team size, bot difficulty), result
  screen, first pass effects and sound.

### 5. Feel and breadth

- Carried from milestone 4: the Lumeth kit and bot profile, a team-size and
  difficulty choice in the client, first-pass sound (all in: the kit and the
  team-size choice in [batch #91](https://github.com/sv-tmueller/claudeline-champions/issues/91), the bot profile, the difficulty choice and the sound in [batch #105](https://github.com/sv-tmueller/claudeline-champions/issues/105)).
- Blender rigs and animation clips (one rig and Idle, Run, Cast and Death on
  every model, [batch #91](https://github.com/sv-tmueller/claudeline-champions/issues/91); Attack and Hit, [batch #105](https://github.com/sv-tmueller/claudeline-champions/issues/105)).
- Animation state machine in the client, with the Hit clip as the hit
  feedback (in, [batch #105](https://github.com/sv-tmueller/claudeline-champions/issues/105)).
- Menus and keybinding, settings persistence through the platform interface.
- Arenas and team sizes: arena02 ([batch #80](https://github.com/sv-tmueller/claudeline-champions/issues/80)), 3v3 in the select on
  both arenas ([batch #91](https://github.com/sv-tmueller/claudeline-champions/issues/91)) and arena03 (#238, [PR #250](https://github.com/sv-tmueller/claudeline-champions/pull/250)), all in
  the arena select.
- [Roster to six](design/roster-v2.md) (the Ondrel and Brimwick kits, models,
  bot profiles and client entries: [batch #147](https://github.com/sv-tmueller/claudeline-champions/issues/147), [#177](https://github.com/sv-tmueller/claudeline-champions/issues/177) and
  [#178](https://github.com/sv-tmueller/claudeline-champions/issues/178)), then [roster to nine](design/roster-v3.md), built in the
  steps of [#176](https://github.com/sv-tmueller/claudeline-champions/issues/176): seven kits are playable (Hargrim, Quillon, Lumeth,
  Skerrow, Ondrel, Brimwick and Durnhal) and the sim mechanics of Wrenna and
  Ysmeer are merged (the on-hit counter and its spend verbs, the fuse, the end
  area), Wrenna's model is on main ([#235](https://github.com/sv-tmueller/claudeline-champions/issues/235), [PR #242](https://github.com/sv-tmueller/claudeline-champions/pull/242)), and
  Wrenna's kit as data is on main ([#270](https://github.com/sv-tmueller/claudeline-champions/issues/270), [PR #274](https://github.com/sv-tmueller/claudeline-champions/pull/274), batch #269), which
  makes eight kits as data. Wrenna's bot profile and client entry
  ([#281](https://github.com/sv-tmueller/claudeline-champions/issues/281)), Ysmeer's kit ([#271](https://github.com/sv-tmueller/claudeline-champions/issues/271)), her model
  ([#273](https://github.com/sv-tmueller/claudeline-champions/issues/273)), and her bot profile and client entry
  ([#307](https://github.com/sv-tmueller/claudeline-champions/issues/307)) are on main, so nine kits are playable and in the balance
  harness, and the nine-kit balance report is committed
  ([#327](https://github.com/sv-tmueller/claudeline-champions/issues/327)). The owner decided on 2026-11-13 that the roster
  freezes at nine.
- The energy orb: the sim ([#218](https://github.com/sv-tmueller/claudeline-champions/issues/218)), the client and the bots
  ([batch #223](https://github.com/sv-tmueller/claudeline-champions/issues/223)) and the balance harness playing the standard match
  with it ([#244](https://github.com/sv-tmueller/claudeline-champions/issues/244)).
- A balance pass with a recorded bot-versus-bot win-rate report (the harness,
  the baseline report and the first tuning pass are in, [batch #105](https://github.com/sv-tmueller/claudeline-champions/issues/105);
  the seven-kit report with the orb on is in, [batch #251](https://github.com/sv-tmueller/claudeline-champions/issues/251); the
  nine-kit report is in, [#327](https://github.com/sv-tmueller/claudeline-champions/issues/327); the rules candidates
  [#214](https://github.com/sv-tmueller/claudeline-champions/issues/214) to [#217](https://github.com/sv-tmueller/claudeline-champions/issues/217) are open, and
  so is any balance change the report suggests).
- The presentation pass, needs design and a spec section 5 amendment (no
  package is filed before its design is approved). The camera that follows the
  champion, with wheel zoom out to the former whole-arena view (no rotation, no
  free panning), is designed and approved on 2026-12-03 and built in [#336](https://github.com/sv-tmueller/claudeline-champions/issues/336)
  (batch [#357](https://github.com/sv-tmueller/claudeline-champions/issues/357)), with the
  spec section 5 amendment of 2026-12-07; the stored default zoom and the two rebindable zoom keys are built in
  [#344](https://github.com/sv-tmueller/claudeline-champions/issues/344) (settings
  version 4). Candidates still open: lighting and ability
  effects; distinct champion silhouettes from the Blender scripts (the art
  stays script-generated); a redesign of the menu and the select.

### 6. Online

Designed in the [online design](superpowers/specs/2026-10-17-online-design.md)
and [ADR-006](architecture/decisions/ADR-006-online-first-cut.md)
([batch #134](https://github.com/sv-tmueller/claudeline-champions/issues/134)).
The candidate packages are P1 to P9 in
[its package map](superpowers/specs/2026-10-17-online-design.md#13-the-package-map):

- `protocol` package, match server, WebSocket transport.
- Lobby and ready flow.
- Snapshot interpolation, client prediction and reconciliation, reconnect.
- Server-side bots filling empty slots.
- Docker image and a first deployment.

| # | Package | Size | Blocked by |
|---|---------|------|------------|
| P1 | `protocol`: workspace, types, version, codec, round-trip tests, the protocol and client lint blocks, typecheck and Vitest project | M | the design |
| P2 | Server skeleton: `Room`, lobby and ready flow, bot fill, 60 Hz loop, input queue, snapshot cadence, headless loopback test | M | P1 |
| P3 | Server transport and processes: `ws`, the router and a fork per room, room codes and tokens, `npm run server`, socket test | M | P2 |
| P4a | Client net core, no DOM: socket, snapshot buffer, render clock, event release, input sender, the anims time base | M | P1 |
| P4b | Client online match path (built, #434): `main.ts` split into a local and an online start, any local id and team, the views fed from the buffer, menu without pause and Leave, checked by a client unit through a fake transport | M | P4a |
| P4c | Client lobby: address parameters and lobby screen, the e2e and the CI server start | M | P3, P4b |
| P5 | Reconnect: grace period, bot takeover, input-counter reset, client backoff | M | P3, P4c |
| P6a | Prediction and reconciliation of the local champion, movement | M | P5 |
| P6b | Prediction of the local champion's casts | M | P6a |
| P7 | Delta snapshots, behind a protocol version bump | M | P4c |
| P8 | Docker image | S | P3 |
| P9 | First deployment | parked: outward-facing, needs the owner's host and cost decision | P8 |

Item by package: `protocol` package P1; match server P2 and P3; WebSocket
transport P3 and P4a; lobby and ready flow P2 and P4c; snapshot interpolation
P4a and P4b; prediction and reconciliation P6a and P6b; reconnect P5;
server-side bots P2; Docker image P8; first deployment P9 (parked).

### 7. Ladder

- Accounts and sessions, profiles.
- Matchmaking service, casual and ranked queues: designed in
  [the matchmaking design](superpowers/specs/2026-12-29-matchmaking.md) (#525),
  with its build order, packages A to O. Nothing is built.
- Glicko-2 ratings, seasons, leaderboard, match history.
- Account level, champion mastery, titles, borders and achievements: designed in
  [the progression design](superpowers/specs/2026-12-29-player-progression.md)
  (#536), with its build order, packages A to I. Nothing is built.

### 8. Steam

- `desktop` package with Electron.
- Steamworks platform implementation (identity, achievements, rich presence).
- Builds for macOS, Windows and Linux.
- Gamepad support, store-ready packaging.

### 9. Live

- Replays from input streams, spectating.
- Telemetry, balance tooling.
- More champions and arenas, additional modes such as 1v1.
- After progression, each with its own design first: ability sidegrades, champion
  recolours, weapon variants, champion skins, victory animations, optional weekly
  challenges. Purpose, prerequisites and costs are in
  [section 9 of the progression design](superpowers/specs/2026-12-29-player-progression.md#9-roadmap-after-the-mvp).
