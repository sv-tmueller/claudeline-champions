# Online fog, view, implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: 599dae1262ea1bb3718a0213db94d4fb6ade5e64

**Goal:** An online match looks like an offline one behind walls: unseen enemies are gone, the unseen floor is darker, and a ring marks where an enemy was last seen.

**Architecture:** The page keeps its one `Fog` record and fills it from what the server marked as hidden instead of computing it. Everything that reads the record (views, bars, circles, rings, floor) stays as it is. Events come filtered, so online every event is told.

**Spec:** `docs/superpowers/specs/2026-12-25-online-friends.md` (Fog), on top of `2026-12-07-fog-of-war-design.md` sections 5, 8, 11 (row 9) and 12 (F8).

## Done means

- An unseen enemy has no model, bar, circle, flash or clip online. The floor and the ring work as offline.
- An enemy who comes into view stands at the right place in the first frame and does not slide there. One who leaves view is gone in the frame that shows the snapshot without them.
- An enemy who comes into view shows what they are doing: a running wind-up plays its clip, a dash its run, and neither sticks after it ended out of sight.
- Outside the round phase everything is drawn, as offline.
- An offline match draws and allocates exactly as before.

## Not now

The aim preview online, prediction, a fade when an enemy appears.

## Review focus

- A hidden champion's zeroed record must never reach a view: not as a position, not as the start of an interpolation, not as the memory of a ring.
- After a return the ring memory starts empty.

## Global constraints

- Nothing new allocates per frame. The heap probe's limits do not rise.
- `delivered` in `fog.ts` keeps its answers for the offline game.

### Task 1: The record from the snapshot

**Files:** Modify `packages/client/src/fog.ts`, `ghost-markers.ts`, `online-start.ts`, `local-start.ts` (the ghost call) and their tests.

```ts
// Fog
/** Online: the marks of a state the server has redacted. `hidden` names the unseen enemies, and every projectile and area in it is seen. */
fromServer(state: GameState): void;
// GhostMarkers
update(state: { readonly tick: number; readonly champions: readonly ChampionState[] }, marks: Uint8Array | undefined): void;
```

- `fromServer`: `sight.fog` is true in the `round` phase only, as the sim decides it. A champion is 1 unless `hidden` names it, every projectile and area is 1.
- `GhostMarkers` reads the champions of the state it is given and keeps none from its constructor: online every snapshot brings new objects.
- `online-start.ts`, when the pair changes: `fog.fromServer(b.state)`, `floorOverlay.update`, `ghosts.update` with the tick of B, then the entity views with the marks.
- The start of the interpolation: for a champion that A hides, the pose before is B's own. `frameRecord.previous` becomes one array made at the start and refilled per pair with A's or B's record.
- Events online are routed with a view that tells everything. `routeEvents` and `routeSounds` keep their signature.
- The server does not send what an unseen enemy starts or ends, so the clips take it from the state, once when the pair changes: a champion that B hides gets `feedback.dash(tick, id, 0)`, and a living one that the pair before hid and B shows gets `feedback.resumeChampion` (plan online-return). A dead one is left alone: `death` is public, so its clip has run already, and the realistic clip would fall a second time. `resumeChampion` takes the dash for running only in the `round` phase: the end of a round freezes a dash and leaves it in the state (left over from the review of online-return). Offline nothing changes, because there every event is routed.
- [x] Failing tests first, over the scripted server of `online-start.test.ts` with `redactFor` in its snapshots:
  - `an enemy who comes into view does not slide`: hidden in A at (0, 0), seen in B at (8, 3). At alpha 0, 0.5 and 1 the drawn pose is (8, 3).
  - `an enemy who leaves view is not drawn from B on`, and the ring lies at the last seen place, not at (0, 0).
  - `the ring follows a champion object that every snapshot replaces`.
  - `an enemy who dashed out of sight does not run on the spot`: `dashStarted` arrives, `dashEnded` does not, the enemy stands still when they come back. The clip is Idle.
  - `an enemy who comes into view during a wind-up plays its clip`, for M1 and for another slot.
  - `a page that starts in the pause after a round shows nobody running on the spot`: a frozen dash in the state, phase `roundEnd`, the clip is Idle.
  - `a corpse that comes into view does not fall again`: `death` arrives while the enemy is hidden, later B shows them dead, and no second death is triggered.
  - `outside the round phase every mark is undefined`.
  - `an event the server sent is told`: a bolt of an ally that hits an unseen enemy (`targetId` -1) makes its ring and sound.
  - `the offline ring is the old one`: the ghost tests of today pass unchanged but for the call.
- [x] Implement. Commit.

### Task 2: Look at it

**Files:** `e2e/online.spec.ts`, `docs/architecture/online.md`, `client.md` (the table of Starts), `testing.md`, `AGENTS.md` (screenshot list).

- [x] The spec: two players on opposite teams in arena01. While both stand at their start behind the middle block, `data-fog` is on, `data-seen` names only the own team on either page, `data-bar` of the enemies reads `x`, and `data-floor` is `on`. The host walks into the open: `data-seen` on the guest's page names the host's champion. The host walks back: it no longer does, and `data-ghosts` names it. The place itself is the unit tests' job, no hook holds it. Screenshots `online-fog.png` with the enemy in view and `online-fog-ring.png` with the ring.
- [x] Compare one picture offline and online of the same standing place by eye: floor, bars, rings.
- [x] The heap probe specs (`combat.spec.ts`, `fog.spec.ts`) pass with their limits unchanged, run alone.
- [x] Documents: only what this plan built. The last paragraph of "Fog of war" in `online.md`, which says that the page does not draw the fog yet, goes.
- [x] Run lint, typecheck, `npx vitest run --project client`, then the three specs above. Commit.

## Outcome

Built as planned, in two tasks. An online match now looks like an offline one behind walls: unseen enemies are gone, the unseen floor is darker, and a ring marks where an enemy was last seen.

The review found two acceptance failures. Both are fixed in dd8e83e, each with tests that failed before.
- **An enemy ran on the spot after a dash.** The end of a dash is told only to a team that sees it. When it fell between two snapshots that both showed the enemy, nothing ended the run. Now the clips take a dash from the two snapshots of a new pair wherever both agree, after the events of the frame. The call is made only when something changes, because "the dash ended" makes a realistic clip skip to its landing.
- **Rings of the round before.** The rings go in the pause after a round, which a tab in the background never draws. Now a new round clears them.

The reviewer's check plays 30 seeded 3v3 matches in each of five situations: a steady connection, one snapshot in four lost, gaps of half a second, a page that stalls for 3 s, and 10 frames a second. It compares every drawn frame with the whole state. Before the fix it counted 3, 4, 8, 18 and 2 enemies running on the spot. After the fix it counts none, over 11,361 arrivals into view, with no wrong place, bar or ring. Its test of a tab in the background found wrong rings in 4 of 5 matches before and in none now.

**Checks** on dd8e83e: every part of `npm run check` and the production build pass, with 5,865 unit tests (23 skipped), 225 asset tests (3 skipped) and 106 Playwright tests without a retry. Afterwards only this file changed.

**Heap of the frame path**, offline, five windows in bytes: with the fog on 552, 480, 456, 576, 528 before and 432, 528, 456, 408, 432 after (limit for the median 780), hide and show 360, 384, 408, 384, 432 before and 360, 1392, 288, 360, 384 after (limit 580). Single high windows showed up with the old code too.

**Rulings**
- The browser test plays arena02, not arena01 as planned, because in arena01 the two teams see each other at the start along y = 2. Two extra players without a page fill the room, so that no bot walks into sight.
- Events online go through a view with the fog off, made once: the server has already left out what the team may not hear.
- The floor still computes the line of sight from the allies' positions, as offline. The server sends no floor.
- A dash follows the snapshots only where both of a pair agree, and only during a round. Between them the events keep the exact tick.
- A champion is resumed when the pair before or the current A hid them, which covers skipped pairs. At worst a cast clip starts again.
- `resumeChampion` marks the last position of the clip as fresh, so that no movement is measured from the zeroed record.
- An unseen enemy reads `x` in `data-anim`, as offline. The older test for two players therefore accepts `x` or `Idle` before the walk.

**Deferred**
- No test needs the `hiddenA` half of `resumeClips`. It matters only when the page skipped the snapshots in which the enemy went out of sight, and then for one wind-up clip.
- `client.md` cites a line number of `online-start.test.ts` that has moved.

**Not verified:** a heap probe of the online path, realistic champions online, browsers other than headless Chromium.

**Measurements:** plan started 18:37 UTC, developer 18:37 to 18:55, review 18:56 to 19:10, fix 19:14, check done 19:24. Interruptions 0. Agent runs 2: developer Sonnet 5.6 (40 answers, 59,465 output tokens, 8,385,580 input tokens with 8,104,840 from the cache, peak input 280,660), reviewer Opus 5.6 (22 answers, 30,484 output tokens, 3,693,436 input tokens with 3,472,847 from the cache, peak input 220,547), both at medium effort. Review findings: 2 acceptance failures, both fixed, and 1 gap in the tests, closed by the tests of the fix. Scope changes none. Added lines: source 120, tests 541, documents 101 without this section.
