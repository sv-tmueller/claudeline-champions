import type { CDPSession, Page } from '@playwright/test';

// The heap probe's machinery, shared by the two probe specs: combat.spec.ts (the
// sandbox, a steady state of eight shots in flight) and live-probe.spec.ts (the
// default match, where the hooks and the HUD change in every window). It is not
// a spec, so Playwright does not collect it, like support.ts. Each spec keeps its
// own scene, its driving and its end assertions; this file counts the bytes.

// The functions whose allocations the heap probe counts: every combat render
// module, the pose and overlay helpers that run each frame, the loop clock, the
// input sampler, the pointer aim (camera.ts), the HUD writer with its views, the
// tooltip hover of the ability boxes (hud-tooltip.ts) and the kill feed, the scoreboard writer (scoreboard.ts), the text tables of the hooks and the
// HUD (hook-text.ts), the champion names, the result screen's writer, the client's
// bot-driving glue (bot-driver.ts), the count of the scoreboard's numbers (local-numbers.ts, after every step),
// the sound (audio.ts: routeSounds and play run on every step's events, and both
// probe specs unlock the audio with a real gesture before the first measured window),
// the fog of war (fog.ts: the sight record's writer, the event gate that routeEvents and routeSounds call, and the
// champion views' visibility; it runs in every tick and frame of a fog-on scene, which e2e/fog.spec.ts measures;
// the unseen floor, floor-overlay.ts, whose refresh runs in every third tick; and the ghost markers,
// ghost-markers.ts, whose update runs in every tick and whose draw in every frame),
// the champions' clips (champion-anim.ts, the state machine, and clip-sampler.ts, the
// sampler that poses the bones: both run for every champion in every frame, and the
// clip time is read from fields inside them), the aim preview (preview.ts, which picks the cast's
// plan, runs in every frame; preview-plan.ts and preview-views.ts, which place and draw it, run only in the frames
// of a windup, and the probes' held M1 has one, which is why `prime()` warms them at startup) and every function in match-scene.ts and local-start.ts, which hold what main.ts held before the
// start split (stepSim, sampleAim, draw and the hook writers; main.ts is still counted, though it runs once). The
// HUD builder, hud-dom.ts, the scoreboard's builder and its Tab listener,
// scoreboard-dom.ts, the result screen's builder, menus/result.ts, and the setup
// modules run once at startup or on an event and are not counted.
// The realistic champions' per-frame files (src/realistic/: animator.ts, rig.ts, hand-constraint.ts, motion.ts and
// each champion's profile file, whose rule runs on every clock step) are counted too, and so is launch-flash.ts, whose draw
// runs in every frame and places a flash from the rig's pose.
// The bots package is not in COMBAT_CODE: its bytes are the sixth figure of the probe
// line, and the live scene bounds them apart (LIVE_BOTS_LIMIT_BYTES below). Its files
// get the prefix bots/ in `summarise`, as the sim's get sim/, so a bots file such as
// bot.ts never matches a client entry. Bytes of an inlined callee land on its caller,
// so bots bytes inlined into the glue still show in bot-driver.ts or stepSim, which are
// counted.
// The measured windows run through the client's dev-only hook, window.__runProbeFrames
// (frameMany in local-start.ts), which calls frame directly. No frame of a measured
// window runs through three's animation callback or the fake clock's
// requestAnimationFrame, so onAnimationFrame is not counted. It was counted
// while the windows ran on the fake clock, and then it held the bytes of frame
// (inlined into it by V8) next to the boxed timer ids of the fake clock, which
// no change of the client controlled (see testing.md). The hook's own function,
// frameMany, is counted like every function of local-start.ts, and the bytes of every
// callee V8 inlines into it land on it, so excluding it would hide a regression
// (the escaping array in frame passed with the hook excluded).
export const COMBAT_CODE =
  /^(entity-views|health-bars|impact-rings|champion-look|feedback|interpolate|debug-overlay|loop|input|hud|hud-views|hud-tooltip|scoreboard|hook-text|kill-feed|roster|bot-driver|result-screen|camera|audio|champion-anim|clip-sampler|orb-view|fog|floor-overlay|ghost-markers|preview|preview-plan|preview-views|match-scene|local-start|local-numbers|launch-flash|animator|rig|hand-constraint|motion|profile-hargrim|profile-quillon|profile-lumeth|profile-skerrow|profile-brimwick|profile-ondrel|profile-ysmeer|profile-durnhal|profile-wrenna|string-hand)\.ts:|^main\.ts:/;
// Three's own animation callback. It is logged and never counted.
const ON_ANIMATION_FRAME = /^three\.module[^:]*:onAnimationFrame$/;
// The sweep files of the sim. Their garbage was huge (about 790 KB per window, in
// projectile.ts and geometry.ts) until #62 removed most of it: now 5.7 to 18 KB
// per window (total minus outside the sweep files, 9 windows of a local run on
// 66f4828). The sanity floor below leaves them out, so it does not depend on
// them.
const SWEEP_FILES = /^sim\/(projectile|geometry|area)\.ts:/;
// The sandbox's limit, 580 B, on the second-lowest of the counted bytes of windows 1 to 4
// (`pickSteadyLow`). Window 0 is left out, since it always holds the first frame's acquire of
// the volley's 8 views (720 to 1176 B counted in the 15 local attempts of #378, and as much on
// the runner), and a compile, an install or a collection lands as a one-off in one window or
// two (9540 B in `hud.ts:updateRing`, 16 756 B on the runner, 4824 B in `entity-views.ts:find`
// on the failed attempt). Of the other four the second-lowest decides, so one or two spiked
// windows do not move it and three high windows fail it, while a mutation raises every window.
// In a warm steady state every counted function reads 0 B but the hook's frameMany, which reads
// 252 to 552 B per window (9 to 18 B per frame, one boxed number per frame, whatever its
// argument: it stayed with the timestamp as an argument, as an integer, in a field of the loop
// clock and with no argument at all) and counts the bytes of the callees inlined into it.
// The statistic was the median of five, with a limit of 600 B, until #378: a CI attempt read
// 712 B (run 48995896254, windows 1004, 360, 4824, 384 and 712 B: window 0 and one more window
// high, so the median is the largest of the other three, here one `hud.ts:updateShield` of 208 B
// in window 4 above a `frameMany` of 504 B), and no limit of the median fit the limit rule.
// Read at 1 B with `expect.soft` (15 local attempts in 5 batches of 3 repeats on af330db, none
// blind) and on the runner attempts of the temporary workflow runs 49081646398 and
// 49082182101. The largest clean value of the statistic, per source:
// - 480 B over the 24 plain runner attempts (windows 1008, 480, 16 756, 504 and 384 B; its
//   median of five was 504 B),
// - 456 B over the 45 runner attempts with V8's `--trace-deopt --trace-opt`,
// - 432 B over the 10 CI attempts before the temporary workflow runs, named in testing.md (312
//   to 432 B),
// - 408 B over the 15 local attempts (288 to 408 B; the median of five read 336 to 480 B),
// - 384 B on the failed attempt (1004, 360, 4824, 384 and 712 B).
// The limit is 100 B above the largest, 480 B. (500 B is 20 B above a runner value, so it was
// not used.) The attempts also read `hud.ts:updateShield` at 180 or 208 B in window 4 of 7 of
// the 51 local attempts (never in windows 0 to 3), which is not steady code (a Maglev install
// landing in a window), and `hud-tooltip.ts` at 0 B in every window.
// Eleven mutations are gated, each failing the limit alone as the second-lowest of windows 1 to
// 4 over 3 local attempts (af330db; the ranges are of the three attempts), the smallest 412 B
// over the limit: a template string per Hud.update call (992 to 1088 B, the smallest, and the one
// that failed the real assertion in 3 of 3 attempts, 968 to 1168 B), a template per
// Scoreboard.update call (1028 to 1056 B), an escaping array per BotDriver.think call (1136 to
// 1240 B), a closure made per call in routeEvents (1224 to 1364 B), an escaping array in frame
// (1440 to 1464 B), clip time as an argument of the clip updates (1728 to 1852 B), a fresh
// literal from toPlayerInput (1968 to 2088 B), a template string written to data-p0x on every
// writeHooks call (2240 to 2312 B), an escaping object in the entity views' draw (2760 to
// 2940 B), a binding table built per poseChampion call (3084 to 3228 B) and an escaping object
// per poseChampion call (3096 to 3364 B).
// NOT GATED BY EITHER BROWSER PROBE: the template string per ResultScreen.update call. The live
// probe never gated it (see below), and the sandbox no longer does: it reads 544 to 704 B over 6
// attempts (672, 704 and 640 B, then 544, 568 and 652 B on the real spec), and at 580 B the real
// assertion missed it in 2 of 3 attempts. The mutation adds 128 to 448 B a window in
// `result-screen.ts:update` on a `frameMany` of 192 to 552 B, so it sits 64 B above the largest
// clean runner value, and no statistic and limit of those windows keeps about 100 B on both
// sides (the lowest of the four: 464 B against 432 B clean; the mean of the middle two: 622 B
// against the 548 B of the failed attempt; the median of five: 672 B against its 712 B). It was
// gated at 892 to 944 B as the median of five against 600 B. IT IS GATED since #391 by a Node
// test of its own, packages/client/src/result-screen-allocation.test.ts (a `heapUsed` delta per
// steady call on fake elements: 24.2 B a call for the mutation against a limit of 4 B, failing 3
// of 3 attempts, and 0.14 to 0.26 B clean, passing 15 of 15), which runs in the `client` project
// of `npm run test`. See testing.md.
// The per-change writes of the human's position and facing (336 to 408 B) and the canvas rect
// asked from the DOM on every sampleAim call (336 to 504 B) are the live scene's (see
// LIVE_ALLOCATION_LIMIT_BYTES): the sandbox's pointer never moves, so here they pass.
// See testing.md.
export const COMBAT_ALLOCATION_LIMIT_BYTES = 580;
// The realistic sandbox's limit (e2e/realistic-probe.spec.ts): 5524 B, on the second-lowest of windows 1 to 4
// (`pickSteadyLow`), 100 B above the largest of about 30 clean local attempts (4824 to 5424 B; it was 5476 B after the first
// 20). The bytes are the boxed
// doubles of the player's per-frame maths, as in the Hargrim-only code it replaced, which read 4872 to 5592 B in the
// same scene (a51a01d, 20 attempts). See testing.md.
export const REALISTIC_ALLOCATION_LIMIT_BYTES = 5524;
// The same scene as Quillon, where TWO realistic champions play: her, walking and striking, and Hargrim, her sandbox
// ally, standing idle (`graphics=realistic` has no form that leaves him classic): 9368 B, 100 B above the largest of 24
// clean local attempts (8528 to 9268 B, on a shared 6-core host at a 1-minute load of 4 to 7). One rig's limit does not
// hold two: each rig samples, blends and solves its own left hand. Quillon alone, with Hargrim left out by a temporary
// edit of the roster, read 3696 to 4272 B in 3 attempts, inside one rig's limit.
export const REALISTIC_PAIR_ALLOCATION_LIMIT_BYTES = 9368;
// The live match's limit: 780 B, its own literal, on the median of five measured
// windows. The measured windows hold the first projectiles and hits of round 3, whose
// event paths (the view acquire, routeEvents, the impact rings) cost 24 to 330 B in a
// window, so the base is higher than the sandbox's, and a moving pointer is present
// in every window, so `sampleAim` and the camera module are counted. On 1670d1b the
// median of five was at most 684 B over 15 local attempts at limit 1 B (5 batches of 3
// repeats; none blind; a worst clean window of 780 B, and 3 spikes in 75 windows:
// `feedback.ts:hit` 1548 B, `hud.ts:updateRound` 1944 B, `health-bars.ts:update` 1944
// B), and `main.ts:sampleAim`, `camera.ts:*` and `entity-views.ts:draw` read 0 B in all
// 75 windows. The earlier shape (8d80073, no pointer, `draw` excluded) read at most 684 B
// over 21 local attempts and medians of 588, 540 and 660 B on the runner (7b80afd, run
// 37442967554). The limit is 96 B above the largest clean local median (684 B), 120 B
// above the largest of those runner medians (660 B) and 228 B under the smallest
// live-gated mutation (1008 B, below). A runner live median above 780 B reopens it
// (about 100 B above the largest clean median, below the smallest live-gated mutation;
// if none fits, stop and report). Live mutations (3 attempts each, same lines as the
// sandbox's), medians: 1008 to 1176 B for x.toFixed(0) in data-p0x, the smallest
// live-gated one (228 B over the limit), 1020 to 1148 B for the canvas rect asked from
// the DOM in every sampleAim call, 1300 to 1388 B for (facing / 1000).toFixed(3) in
// data-f0, 1352 to 1468 B for the Hud.update template, 1536 to 1568 B for the array in
// BotDriver.think, 1720 to 1876 B for the array in frame, 1800 to 1988 B for the closure
// in routeEvents, 2216 to 2320 B for the toPlayerInput literal, 2428 to 2628 B for the
// p0x template and 3068 to 3348 B for the escaping object in the entity views' draw
// (which fails on both scenes). The template per ResultScreen.update call is not a live
// gate (836 to 860 B here over 3 attempts, all red, but only 56 B over the limit, and
// 704 B and 752 B passed under 780 B in the earlier 12), and since #378 the sandbox does
// not gate it either; the Node test of #391 does (see COMBAT_ALLOCATION_LIMIT_BYTES).
// See testing.md.
export const LIVE_ALLOCATION_LIMIT_BYTES = 780;
// The fog-on live scene's limit (e2e/fog.spec.ts): 780 B, its own literal, on the median of five measured windows.
// The scene is the live match with the fog of war on (the same address, keys, pointer and windows as the live scene;
// since F9 its bots think on their team's sight, so the match itself differs, and so do the ticks of the windows), so
// every step computes the sight of both teams (the second is the bots'), every event routed asks the gate, and every frame reads the marks of the views, the bars and the clip hooks (a write only when one changes).
// On a90c903 four local attempts read medians of 480, 536, 480 and 528 B (the windows: 480 336 432 504 552, 712
// 504 584 536 360, 552 480 488 432 480 and 528 504 528 504 600 B; `frameMany` at 288 to 480 B and
// `entity-views.ts:acquire` at 48 to 216 B account for the figures, `fog.ts` and the sight code read 0 B in every
// window), against 560 B for the live scene with the fog off in the same run (windows 624 456 560 384 624). The
// fog's frame path therefore adds nothing measurable, and the limit is the live scene's, 780 B (96 B above the
// largest clean local median of that scene, 684 B): the same match shows the same noise, so a figure 100 B above
// the four fog-on medians (536 B) would be inside it. It is 244 B above the largest clean median here and 436 B
// under the smallest mutation it gates: a two-element array made in every `Fog.update` call read 1216, 1296 and
// 1344 B (3 of 3 attempts failed; 640 to 768 B of it in `main.ts:stepSim`, where V8 inlines `update`). In the
// measured windows (ticks 3389 to 3509 before F9, 2999 to 3119 after it, where the five readings are 456 336 432 480
// 552 B, median 456 B, and the bots' median is 6840 B against 18 000) all four champion views are drawn at the end of each
// (the hooks are read once, after a window, so that is all the reads show), so the hide and show path (a view's
// visibility, a bar, a clip hook and a ghost marker that change) is not measured there (13 of the 117 reads of an
// attempt found one hidden, which only warms those writes; `ghost-markers.ts:show` read 132 B in window 1 of the attempt of F4,
// a ring that began and ended between two reads, in code that had run a few times): FOG_HIDE_ALLOCATION_LIMIT_BYTES
// below gates it. The windows hold the steady path of the fog: the sight, the floor's refresh, the marks read by the
// views and the markers' draw. A runner median above
// 780 B reopens it, as the live scene's does. See testing.md.
export const FOG_ALLOCATION_LIMIT_BYTES = 780;
// The fog-on hide and show scene's limit (e2e/fog.spec.ts): 580 B, its own literal, on the median of five measured
// windows. The scene is the sandbox with the fog on, and the human walks south for a window and north for the next,
// so every window holds one change of what the team sees: Lumeth's view, her bar, her clip hook, `data-seen`,
// `data-ghosts`, the floor's refresh and the start or the end of her ghost marker (the three even windows hide
// her, the two odd ones show her; the engine is warmed up on 12 such cycles first). Read by the limit rule (the
// limit at 1 B, `expect.soft`, logged windows) on the F9 head (F9 merged), 15 local attempts in 5 batches of 3; the
// V3 head (the aim preview merged) was then read at the committed 580 B with a plain `expect`, 15 local attempts in
// 5 batches of 3 as well (the windows are logged before the assert, so no figure is lost). F9 head: medians of 336, 384 (7 times), 408 (4 times), 432, 456 and 480 B;
// V3 head: 336 (3 times), 360 (5), 384 (3) and 408 B (4); runner attempts, F9 head 360, 432 and 312 B and V3 head 432,
// 384 and 360 B (one on the head before F9 read 412 B). `frameMany` accounts for 192 to 552 B a window and everything
// else counted reads 0 B bar the spikes below. The limit is 100 B above the largest clean median (480 B, local, on the
// F9 head; the runner's largest is 432 B). Spikes of one window, none of which moves a median (all local):
// `champion-look.ts:set` of 976 and 3744 B, `clip-sampler.ts:slerpFlat` of 3532 B, `main.ts:writeCombatHooks` of
// 3752 B and `camera.ts:followCamera` of 864 B; on the runner `kill-feed.ts:expire` of 680 B in a window of 944 B.
// The window of 2332 B of the first review round (head 85d9a8e, a local `npm run check`, not a runner window) was
// a local spike in `main.ts:writeCombatHooks` (1948 B, plus `frameMany` 384 B), this function's second (3752 B on
// the V3 head).
// What it gates and what it does not: an array of 64 numbers made in the visibility write of `showChampions`
// (280 B a window) read medians of 640, 688 and 712 B in 3 of 3 attempts and fails it. An array of 24 numbers
// (120 to 136 B a window) read 456, 576 and 576 B locally (520 and 520 B before) and is NOT gated: no limit fits beside it,
// since the largest clean median is 480 B and the margin the rule accepts is 96 to 120 B, so the limit is not pulled
// down to fail it (the rule's "if none fits, stop and report"). A change path that allocates under about 200 B a
// window is below what five windows of 30 frames, with the hook's own 192 to 552 B, can tell. A runner median above
// 580 B reopens it. See testing.md.
export const FOG_HIDE_ALLOCATION_LIMIT_BYTES = 580;
// The live match's bots limit: 18 000 B, its own literal (the bots stay out of
// COMBAT_CODE), on the median of the five measured windows' own bots figures, not on the
// bots figure of the window that is the median by counted bytes. On bc1d6f1 the bots read
// a median window of 39 to 44 KB over 15 local attempts and 52 and 40 KB on the runner
// (windows from 25 to 132 KB): the plan search's garbage (about 53 KB a plan) and the
// calls V8's Maglev tier boxes (Number.isFinite, hypot2), see bots.md, Allocation. With
// both fixed (#93) the median window read 3.2 to 3.9 KB, on windows 5 to 9 of round 3
// (6.4 KB once, where `sight.ts:lineOfSight` read 2732 B after a deopt, clean by decision
// 12 of #91, which set 9600 B). #98 moved the windows: the dash hold shortens rounds 1
// and 2, round 3 begins by tick 2609 and the measured windows are windows 4 to 8 of it,
// in the chase, where plans and cold kite and escape code read more. On the head of #98
// the median window read 6404 to 7996 B over 15 local attempts (6404, 6876, 7092, 7100,
// 7108, 7128, 7148, 7180, 7192, 7196, 7292, 7372, 7652, 7740, 7996), 6952, 7348 and 7200
// B in three runner jobs (4ea802d) and 7176 to 7568 B in the tester's twelve attempts;
// main's bots on the same windows read 5744 to 6416 B in 3 local attempts. The limit is
// 50 percent above the largest clean median of the three sources, 7996 B, a local one
// (11994, rounded up to 100), the rule of decision 12, and it also satisfies the other
// clause, at most a quarter of the smallest revert median: reverting the plan search and
// the Maglev fixes (`packages/bots/src` as on bc1d6f1) reads 61.9, 65.8 and 66.7 KB on
// these windows (a quarter of 61.9 KB is 15.5 KB) and fails 3 of 3 local attempts; so
// does the -0 deopt of `aim` (bots.md), 72.3 to 74.2 KB in 3 of 3, the second positive
// control. The 50 percent clause is the lower one here, so it sets the limit. It does not
// catch one reverted Maglev fix alone: `bot.ts:aim` adds about 1.2 KB, the distance of
// `steerTowardInto` and the finite test of `cellIndexAt` up to 5 KB a window together,
// and the median window stays under 12 KB then. A runner median above the limit reopens
// the limit. See bots.md and testing.md.
//
// Moved to 18 000 B by #137 (12 000 B before; the paragraph above with the figures of #98
// is the earlier derivation). The dodge lengthens the rounds before round 3, which now
// begins by tick 4289, and the lead is 2 windows, the window of the first projectile
// (live-probe.spec.ts), so the measured windows are windows 2 to 6, ticks 4349 to 4499, and
// hold the first plans of the round's chase. The median window of the 15 local attempts
// reads 8908, 9012, 9056, 9056, 9200, 9296, 9296, 9368, 9388, 9416, 9480, 9484, 11 720,
// 11 844 and 11 980 B. The last three have one interpreted call of 2.5 to 2.9 KB in window 3
// (`distanceInto`, `segmentClear`, `openPop`), a first-time deoptimisation that falls back
// to the interpreter, which decision 12 of #91 counts as clean: the limit has to tolerate
// it. The bytes of windows 2 and 3 are mostly the cold plans of the chase: `splitPath`
// 13.3 to 13.9 KB and 6.4 to 6.7 KB, `plan`, `findPath`, `needsPlan`, `cellCenter`, all in
// follow.ts, path.ts and grid.ts, and `dodge.ts` is in no window. A control with the dodge
// off (chance 0, 3 attempts) is a different match, with round 3 begun by tick 2609, and
// reads 14.5 and 14.6 KB in its windows 2 and 3 (`splitPath` 10.4 to 10.9 KB) against 17.5
// to 20.6 KB and 8.9 to 11.9 KB with the dodge here: a replan after a sidestep lands in
// follow.ts too, so the dodge may add to them. The rule is the one above: 50 percent above
// the largest clean median, 11 980 B, is 17 970, rounded up to 100: 18 000 B. Its other
// clause is not the lower one: reverting the plan search and the Maglev fixes
// (`packages/bots/src` as on bc1d6f1) reads 208.2, 209.2 and 210.0 KB on these windows and
// fails 3 of 3 local attempts (a quarter of 208.2 KB is 52 KB). At the merge the rule is
// applied again over every source, the tester's attempts and the runner's three, and a
// median above the limit reopens it (decision 18 addendum of #91; the lead's step).
export const LIVE_BOTS_LIMIT_BYTES = 18_000;
// The profiler must see garbage outside the sweep files in every window: the
// sim's collision, step and sight code and three's render. About 265 KB per
// window was the lowest figure measured with the hook on a head that contains
// #62 (264,652 B, 9 windows of a local run on 66f4828), so the floor is about
// a third of it.
export const PROFILER_SANITY_BYTES = 80_000;

// A window is one page.evaluate call of the client's dev-only hook, which runs
// 30 frames 16.67 ms apart, one sim tick each, with no hook read between them.
export const WINDOW_FRAMES = 30;
// A sixteenth of the pixels of the 1280x720 viewport that the screenshots need.
export const PROBE_VIEWPORT = { width: 320, height: 180 };

export interface ProfileNode {
  id: number;
  callFrame: { functionName: string; url: string };
  selfSize: number;
  children: ProfileNode[];
}

/** One sampled allocation: the node it belongs to, its bytes and its place in the session's order. */
export interface ProfileSample {
  nodeId: number;
  size: number;
  ordinal: number;
}

/**
 * The CDP's sampling profile: the tree of nodes and the samples it sums up. `HeapProfiler.stopSampling`
 * gives each sample a time-ordered ordinal; the array itself is not ordered, so read the ordinals and
 * never the positions.
 */
export interface SamplingProfile {
  head: ProfileNode;
  samples: ProfileSample[];
}

export interface Allocations {
  total: number;
  /** Bytes outside the sweep files of the sim, for the sanity floor. */
  outsideSweep: number;
  combat: number;
  /** Bytes in the bots package. Not in `combat`: the live scene bounds them apart (LIVE_BOTS_LIMIT_BYTES). */
  bots: number;
  /** Bytes in three's onAnimationFrame. Logged, not counted: no measured frame runs through it. */
  onAnimationFrame: number;
  /** Bytes in the fake clock's own requestAnimationFrame. Logged, not counted; it reads 0 B when no frame uses it. */
  fakeRequestAnimationFrame: number;
  /** Bytes per "file:function" for the combat code, for the failure message. */
  combatByFunction: Record<string, number>;
  /** Bytes per "bots/file:function", for the log. */
  botsByFunction: Record<string, number>;
}

/** Sorts a profile into the figures of a window: counted code, bots, sweep files and the rest. */
export function summarise(root: ProfileNode): Allocations {
  const result: Allocations = {
    total: 0,
    outsideSweep: 0,
    combat: 0,
    bots: 0,
    onAnimationFrame: 0,
    fakeRequestAnimationFrame: 0,
    combatByFunction: {},
    botsByFunction: {},
  };
  const pending = [root];
  for (let node = pending.pop(); node; node = pending.pop()) {
    result.total += node.selfSize;
    // The sim has an input.ts of its own (resolveInput) and the bots a bot.ts, so
    // their files get a prefix and never match a client module of the same name.
    const url = node.callFrame.url;
    const bots = url.includes('/packages/bots/');
    const prefix = url.includes('/packages/sim/') ? 'sim/' : bots ? 'bots/' : '';
    const key = `${prefix}${url.split('/').slice(-1)[0]}:${node.callFrame.functionName}`;
    if (!SWEEP_FILES.test(key)) result.outsideSweep += node.selfSize;
    if (key === ':requestAnimationFrame') result.fakeRequestAnimationFrame += node.selfSize;
    if (ON_ANIMATION_FRAME.test(key)) result.onAnimationFrame += node.selfSize;
    if (node.selfSize > 0 && bots) {
      result.bots += node.selfSize;
      result.botsByFunction[key] = (result.botsByFunction[key] ?? 0) + node.selfSize;
    }
    if (node.selfSize > 0 && COMBAT_CODE.test(key)) {
      result.combat += node.selfSize;
      result.combatByFunction[key] = (result.combatByFunction[key] ?? 0) + node.selfSize;
    }
    pending.push(...node.children);
  }
  return result;
}

/**
 * The window whose figure a spec asserts: the median of an odd count by counted
 * bytes, so that one spiked window does not decide the attempt (decision 12 of
 * batch #63, as the spike isolation of #77 decided it; see testing.md).
 */
export function pickAsserted(windows: readonly Allocations[]): Allocations {
  const sorted = [...windows].sort((a, b) => a.combat - b.combat);
  if (sorted.length === 0) throw new Error('no windows to pick from');
  if (sorted.length % 2 === 0) throw new Error(`the median needs an odd count of windows, got ${sorted.length}`);
  return sorted[(sorted.length - 1) / 2] as Allocations;
}

/**
 * The window whose figure the sandbox asserts: the second-lowest by counted bytes of windows 1 to
 * 4, so of exactly five windows (the 580 B limit was derived for that statistic only, and fewer or
 * more windows would read another one). Window 0 is left out, since it holds the volley's
 * first-frame acquire, and of the others one or two spiked windows do not move the figure, while a
 * regression, which raises every window, does (#378; see COMBAT_ALLOCATION_LIMIT_BYTES). The live
 * probe keeps `pickAsserted`.
 */
export function pickSteadyLow(windows: readonly Allocations[]): Allocations {
  if (windows.length !== 5) throw new Error(`the steady pick needs exactly 5 windows, got ${windows.length}`);
  const sorted = windows.slice(1).sort((a, b) => a.combat - b.combat);
  return sorted[1] as Allocations;
}

/** One line per attempt, so every log shows the figures of all its measured windows. */
export function probeLine(scene: string, attempt: number, windows: readonly Allocations[]): string {
  const figures = windows.map(
    (w) => `${w.total}/${w.onAnimationFrame}/${w.fakeRequestAnimationFrame}/${w.outsideSweep}/${w.combat}/${w.bots}`,
  );
  return `heap probe ${scene} attempt ${attempt}: bytes per window, total/onAnimationFrame/fake requestAnimationFrame/outside the sweep files/counted code/bots: ${figures.join(' ')}`;
}

/**
 * The function that marks the borders of a window in the profile (see `runMarkedWindow`). It
 * allocates one array whose elements are over MARKER_MIN_BYTES, so the sampler (interval 16 B)
 * records it every time, under this name, with an ordinal between those of the window's own samples.
 */
export const MARKER_FUNCTION = 'probeWindowMarker';
/** A marker's elements array is 4 KB in the browser; the array object beside it is 16 B and is not a border. */
export const MARKER_MIN_BYTES = 2048;
const MARKER_ELEMENTS = 1024;

/** A CDP session with the heap profiler enabled, for the page. Open it after the clock is paused. */
export async function openProbe(page: Page): Promise<CDPSession> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('HeapProfiler.enable');
  // The marker function lives in the page. The loop stores at a variable index, which escape analysis
  // cannot track, so the optimizer keeps the allocation. It runs twice per measured window.
  await page.evaluate(
    ({ name, elements }) => {
      const body = `return function ${name}() { const a = new Array(${elements}); for (let i = 0; i < a.length; i++) a[i] = i; return a.length; }`;
      (window as unknown as { __probeMarker?: () => number }).__probeMarker = new Function(body)() as () => number;
    },
    { name: MARKER_FUNCTION, elements: MARKER_ELEMENTS },
  );
  return cdp;
}

/**
 * Runs one window of frames in one call, through the client's dev-only hook
 * (frameMany in local-start.ts). The hook calls the frame function directly with
 * synthetic timestamps, so neither the fake clock nor three's animation loop
 * runs a frame, and the clock stays paused.
 */
export async function runWindow(page: Page): Promise<void> {
  await page.evaluate((frames) => {
    const hook = (window as unknown as { __runProbeFrames?: (frames: number) => void }).__runProbeFrames;
    if (!hook) throw new Error('the dev-only frame hook is missing');
    hook(frames);
  }, WINDOW_FRAMES);
}

/**
 * Runs single frames through the client's dev-only hook until the aim preview draws a shape (`data-preview`
 * above 0) and returns how many frames it took, or -1 when `limit` frames drew none. The probes hold M1, whose
 * windup draws a preview, so this is the proof that the counted preview code runs in the scene; it runs outside
 * every measured window, since a read between frames is no part of one.
 */
export async function framesUntilPreview(page: Page, limit: number): Promise<number> {
  return page.evaluate((max) => {
    const hook = (window as unknown as { __runProbeFrames?: (frames: number) => void }).__runProbeFrames;
    if (!hook) throw new Error('the dev-only frame hook is missing');
    const canvas = document.querySelector('canvas');
    if (!canvas) throw new Error('no canvas');
    for (let frames = 0; frames <= max; frames++) {
      if (Number(canvas.dataset['preview']) > 0) return frames;
      hook(1);
    }
    return -1;
  }, limit);
}

/**
 * Runs one window like `runWindow`, between two marker allocations in the same call, so that
 * `splitWindows` can tell the window's samples from every other sample of the session.
 */
export async function runMarkedWindow(page: Page): Promise<void> {
  await page.evaluate((frames) => {
    const w = window as unknown as { __runProbeFrames?: (frames: number) => void; __probeMarker?: () => number };
    if (!w.__runProbeFrames) throw new Error('the dev-only frame hook is missing');
    if (!w.__probeMarker) throw new Error('the window marker is missing: openProbe installs it');
    w.__probeMarker();
    w.__runProbeFrames(frames);
    w.__probeMarker();
  }, WINDOW_FRAMES);
}

/**
 * Starts the sampling heap profiler, which counts garbage as well as live objects. A plain heap
 * delta cannot be used: the sim allocates inside `step` on every projectile sweep, far more than
 * any view. Every window of the attempt runs inside this one session (`runMarkedWindow`), and
 * `stopSampling` ends it: the profiler forces a full collection at every stop, and a collection
 * throws optimized code back to baseline code, which allocates (#304), so a session per window
 * would make the next window's functions read bytes that the shipped code does not allocate.
 */
export async function startSampling(cdp: CDPSession): Promise<void> {
  await cdp.send('HeapProfiler.startSampling', {
    samplingInterval: 16,
    includeObjectsCollectedByMajorGC: true,
    includeObjectsCollectedByMinorGC: true,
  });
}

/** Ends the session and returns one figure per window, `count` of them, in the order they ran. */
export async function stopSampling(cdp: CDPSession, count: number): Promise<Allocations[]> {
  const { profile } = await cdp.send('HeapProfiler.stopSampling');
  return splitWindows(profile as unknown as SamplingProfile, count);
}

/**
 * Cuts a session's profile into its windows: the samples that lie between the two marker
 * samples of a window (by ordinal), summed per node of the tree and sorted by `summarise`.
 * Samples between two windows, before the first and after the last are not in any window, and
 * neither are the marker function's own samples.
 */
export function splitWindows(profile: SamplingProfile, count: number): Allocations[] {
  const byId = new Map<number, ProfileNode>();
  const pending = [profile.head];
  for (let node = pending.pop(); node; node = pending.pop()) {
    byId.set(node.id, node);
    pending.push(...node.children);
  }
  const isMarker = (sample: ProfileSample): boolean => byId.get(sample.nodeId)?.callFrame.functionName === MARKER_FUNCTION;
  const borders = profile.samples
    .filter((sample) => isMarker(sample) && sample.size >= MARKER_MIN_BYTES)
    .map((sample) => sample.ordinal)
    .sort((a, b) => a - b);
  if (borders.length !== 2 * count) {
    throw new Error(`found ${borders.length} window markers, expected ${2 * count}: a marker was not sampled, or a window did not run`);
  }
  const copy = (node: ProfileNode, bytes: Map<number, number>): ProfileNode => ({
    id: node.id,
    callFrame: node.callFrame,
    selfSize: bytes.get(node.id) ?? 0,
    children: node.children.map((child) => copy(child, bytes)),
  });
  const windows: Allocations[] = [];
  for (let index = 0; index < count; index++) {
    const from = borders[2 * index] as number;
    const to = borders[2 * index + 1] as number;
    const bytes = new Map<number, number>();
    for (const sample of profile.samples) {
      if (sample.ordinal > from && sample.ordinal < to && !isMarker(sample)) {
        bytes.set(sample.nodeId, (bytes.get(sample.nodeId) ?? 0) + sample.size);
      }
    }
    windows.push(summarise(copy(profile.head, bytes)));
  }
  return windows;
}

export interface Measured {
  windows: Allocations[];
  /** The window whose counted bytes the spec asserts: the median. */
  asserted: Allocations;
  lowestOutsideSweep: number;
}

/**
 * Measures `count` windows in a row with nothing between them, in one sampling session, logs
 * the probe line of the attempt and, for every window with counted bytes, its functions
 * (counted and bots), so every runner log names the function of any spike,
 * whether the attempt passed or failed. A spec that must read or drive between
 * windows starts the session itself, runs `runMarkedWindow` for each window, and ends with
 * `stopSampling` and `conclude`.
 */
export async function measureWindows(
  page: Page,
  cdp: CDPSession,
  scene: string,
  attempt: number,
  count: number,
): Promise<Measured> {
  await startSampling(cdp);
  for (let i = 0; i < count; i++) await runMarkedWindow(page);
  return conclude(scene, attempt, await stopSampling(cdp, count));
}

/** Logs the probe line and the per-function figures of measured windows and picks the asserted one. */
export function conclude(
  scene: string,
  attempt: number,
  windows: readonly Allocations[],
): Measured {
  console.log(probeLine(scene, attempt, windows));
  windows.forEach((w, index) => {
    if (w.combat > 0) {
      console.log(
        `heap probe ${scene} attempt ${attempt} window ${index}: counted ${JSON.stringify(w.combatByFunction)} bots ${JSON.stringify(w.botsByFunction)}`,
      );
    }
  });
  return {
    windows: [...windows],
    asserted: pickAsserted(windows),
    lowestOutsideSweep: Math.min(...windows.map((w) => w.outsideSweep)),
  };
}

// The heap probe once had two modes on the CI runner, which retries could not
// cover (batch #53, decisions 5 and 13 to 16). Playwright's fake clock hands out
// timer ids of 1e12 and up, which are not small integers, so each
// requestAnimationFrame call boxed about three heap numbers (36 B per frame).
// Which function held them depended on Maglev's inlining: the fake clock's own
// requestAnimationFrame (a clean figure, 0 to 72 B in onAnimationFrame), or
// three's onAnimationFrame, where the bytes land when Maglev inlines the fake
// clock's callback into it (the bad mode, about 1100 B per window, which the
// runner entered in every attempt once the sandbox scene was heavy). The totals
// were equal in both modes. The windows now run through the dev-only hook and
// no frame goes through the fake clock, so neither function shows a byte and the
// fake requestAnimationFrame figure of the log line reads 0 (a nonzero figure
// means a window ran frames through the clock). The log line keeps its four
// older figures, total, onAnimationFrame, fake requestAnimationFrame and outside
// the sweep files, and adds the counted combat bytes of the window as a fifth and
// the bots bytes as a sixth.
