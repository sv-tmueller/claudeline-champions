# Nine Realistic Champions

Milestone `realistic-champions`, from `dev` at 6f6a926 (PR #488 merged). Add Lumeth, Skerrow, Durnhal, Wrenna, Ondrel, Brimwick and Ysmeer to the shared realistic system that Hargrim and Quillon already use.

Thomas approved this design on 2026-12-23, with the six changes from Astra's review (R1 to R6 below).

## Done means
- With `?graphics=realistic`, all nine champions can be picked and played offline with their realistic look. Classic stays the default, and online stays classic.
- A missing, broken or stalled export costs only that champion its realistic look. A browser test shows the fallback for each of the nine.
- Every cast and EX of the seven plays its own clip and releases on its kit tick.
- R1 to R5 hold, each with the tests it names. The checks of R6 are reported as they ran.
- Landing (on time and early at a wall), interrupt, death and round reset are tested for each of the seven.
- Nothing changes in `packages/sim`, `bots`, `protocol`, `server`, `data/` or `.github`. `pose-fixture.test.ts`, `profile-quillon.test.ts` and `e2e/hargrim.spec.ts` pass unedited.
- Every new champion has a browser test over all its casts and a picture sheet. One more sheet shows all nine at the same scale, light and camera angle.
- `npm run check` and `npm run build` pass, and `ASTRA-HANDOFF.md` is in the evidence directory.

## Astra's required changes
**R1, weapon visibility.** Durnhal's hammer and Wrenna's arrow are hidden by a scale track. Tests read the exact ticks: hidden and back in a full clip, a cast cut off in its windup, the next cast cutting in while the weapon is hidden, death and round reset. A weapon is never drawn partly scaled because of a blend. Only the ramp inside a clip is played as authored (half a tick for the arrow, three ticks for the redrawn hammer).

**R2, launch points.** The launch point is the midpoint of `launch.midpoint_of` when the manifest has it, else `launch.anchor`, read from the final blended pose. The validator and the loader check that every named joint exists. All 25 casts that fire a projectile flash at that point, and no other cast flashes. The list in a profile is checked against the kit's effects.

**R3, teleports.** Offline, for classic and realistic champions, a teleport that succeeded is drawn at its resolved destination from its own tick on. The simulation's `teleport` event drives it. Unchanged: a blocked teleport, walking, dashes, knockback, the health bar's place over its champion, fog, and all online drawing. Tests cover Quillon, Skerrow (both teleports) and Brimwick.

**R4, animation exceptions.**
- Skerrow's ultimate frees the legs at tick 30.
- Ysmeer's shield cast may exceed the joint-step limit by the measured amount only, as a named exception in the test, with a tick-by-tick picture strip and the numbers.
- Wrenna's fingers stay within 5 mm of the string after blending, outside her authored release intervals.
- Last Bastion is tested both ways: played to its end, and ended early because he walks after the hit.
- The health-bar sweep runs at full resolution (25 by 41 positions, two zooms, eight facings) for all nine, limit 25%.

**R5, performance.** Cold and warm startup, downloaded bytes, median and p95 frame time, draw calls, triangles, textures, geometries and disposal, for classic, the default line-up, and matches with four different exports. A stalled download is tested while the other champions load. A script in the repo repeats the measurement on Thomas's Mac (M5 Pro).

**R6, allocation checks.** All existing limits stay. A failed check in a full run is reported, with its isolated rerun next to it. After two failed fix attempts on the same check, work stops.

## Approach
- **Chosen:** one small profile per champion on the shared player, and one test table that runs over all seven.
- **Shared additions:** launch from the midpoint of two joints, a fade length per clip, weapon visibility that is never blended, and any champion as the pick in the developer sandbox. The builder check added two small profile fields: a limit on the hip turn and a place for the bar (see the lead's calls).
- **Rejected:** one plan per champion (the same files seven times, about 490,000 tokens each), and the packages' example players (a separate player per champion).

## Plans, in order
1. **champion-base:** the seven original GLBs with the repaired manifests, the shared additions, the test table, and Lumeth. Tests that used Lumeth or Skerrow as the classic champion get another way to a classic one.
2. **five-champions:** the teleport fix, then Skerrow, Brimwick, Ondrel, Ysmeer and Durnhal. Three checkpoints, each verified by the lead before the developer goes on: (a) teleports, Skerrow, Brimwick, (b) Ondrel, Ysmeer, (c) Durnhal.
3. **wrenna:** fingers on the string and arrow on its rest after blending, longer fades from a free hand, and her own allocation scene.
4. **nine-proof:** fallback for all nine, the stalled download, the benchmark, the measurements, the picture sheets, the known limits.

## Not now
- Arena and environment, online realistic models, realistic by default, quality settings, Blender work, changes to a GLB, CI changes.
- Wrenna's floor correction. Her feet dip at most 5 cm (Durnhal's 8 cm) below the floor for a few ticks when a dash is cut off, under 3 pixels in the game. The numbers and a picture go into the known limits.
- A flying hammer or arrow model. Projectiles keep their look.
- Feet skating on turns, weapons through walls and cloth clipping stay known limits.

## Review focus
- A failed export must never block a match.
- Nothing may leak or allocate per frame.

## Roles
The lead works on Opus 5.6. Each plan has one Sonnet 5.6 developer at medium effort and one separate Opus 5.6 reviewer. Astra reviews the whole range before anything reaches `dev`. A Claude pass is never reported as the independent review. Nothing goes to `main`.

## Lead's calls
These are the lead's readings, not Thomas's words. The last five answer the builder check, in which a fresh reviewer read this design.
- **Hidden weapon during a fade:** when the frozen pose hides the weapon, it stays hidden until the fade ends, then it is there at full size. Wrenna's package asks for this. Durnhal's asks for the hammer to grow back during the fade, and R1 overrules that.
- **Wrenna's release intervals:** the manifest's `string_free_ticks`, plus the fade that starts inside one (6 ticks into the next cast, 10 after an interrupt, both from the manifest's `fade_ticks`). In that fade the hand is on its way back to the string, so it cannot hold it. The test also proves that the interval is never longer than that.
- **The same reading for Ondrel's harness loop:** his package says the hand travels back while a clip with a free hand fades.
- **Frames on a server without a graphics card** compare setups with each other. They say nothing about real hardware.
- **Slow networks:** a match with four exports needs about 7 Mbit/s for the 20-second limit per download. Below that, champions fall back to classic. This goes into the known limits.
- **Evidence directory:** `/home/claude/github/claudeline-alpha-assessment/Realistic-Champions-Review/`, outside Git.
- **Files:** the packages come from `roster-intake-390db85/`. The GLBs are the ones in the Source archives, the manifests the repaired files next to them. Both are pinned by the SHA256 values in Astra's `repaired-validation-d9b4d4c.log`. No script from an archive is run.
- **What the bar may not hide:** the end of the weapon that strikes or launches, as the test already counts it for Hargrim (0.3 m) and Quillon (0.2 m): Durnhal's hammer head and Skerrow's blade tips (0.3 m each), Durnhal's shield, Wrenna's arrow and bow limbs, and the right hand of the four who cast with it.
- **Durnhal's bar sits 1.6 m north of him, not 1.4 m.** At 1.4 m it covers up to 35% of the hammer head in Breaker Throw near the north edge. At 1.6 m it covers none. The other eight keep their place. The first figure given to Thomas, 20%, counted the whole hammer.
- **Legs after a locked cast** follow movement again from the release tick, as they do for Quillon (Starshell, its EX, Grand Finale, Drowned Ground, Arrow Storm). The packages keep the legs planted to the end of the clip, but the simulation lets the champion walk from the release on, so it would glide. Reaper's Dance (30) and Last Bastion (58) keep the ticks their packages name.
- **Hip turn:** a gait that is fading out turns the hips at most 53 degrees, as four of the packages ask and all seven example players do. It is a profile field, so Hargrim and Quillon keep their numbers.
- **A dash without an end event.** The simulation sends none when the round ends in mid-dash. The seven do not hold their carry pose, so the clip lands by itself. A test proves it.
