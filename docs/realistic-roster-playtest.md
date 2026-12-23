# Realistic roster offline playtest, 23 December 2026

Open `/?graphics=realistic&teamsize=3` for a match in which Hargrim and Quillon are drawn realistic and the other champions stay classic. Without the parameter everything is classic. Online matches are always classic.

## Evidence

The evidence directory is `claudeline-alpha-assessment/Realistic-Roster-Review/`: 1280×720 screenshots, tick strips, their canvas hooks in `frames.json`, every run in `measurements.json` and `measurements.md`, and `capture.cjs`, which made them. The strips come from a client altered for the capture where needed: the stun strip adds a stun to Hargrim's M1 and switches the hit flash off. To repeat, start the dev server and run `node capture.cjs <server url> <output directory> <checkout>`.

## Measurements

Commit `ea612af`, offline 3v3, arena01, seed 1, follow camera, zoom 0.4, 240 timed frames of the same ticks, three runs each in rotating order. Chromium 153 with SwiftShader software rendering on a shared 6-core Linux host at a load average of 5 to 6. These numbers say nothing about a graphics card. The frame intervals are multiples of 16.7 ms, the beat of the browser's frame timer, so a small difference between two setups would not show.

| | Classic | Hargrim realistic | Hargrim and Quillon realistic |
| --- | ---: | ---: | ---: |
| Median frame interval | 50.0 ms | 116.7 to 116.8 ms | 183.3 to 183.4 ms |
| p95 frame interval | 66.7 ms | 133.4 to 150.0 ms | 200.1 ms |
| Draw calls per frame, median | 51 | 49 | 47 |
| Triangles per frame, median | 5,584 | 85,998 | 159,727 |
| Model and manifest bytes | 256,292 | 4,597,399 | 8,621,676 |
| Model maps in texture memory, estimated | 12,800 B | 16.8 MB | 33.6 MB |

The "Hargrim realistic" column is the roster with Quillon's export withheld. Two realistic champions of one kind share geometry, materials and textures and have their own skeletons. Leaving the page releases each once.

## Known limits

- **Walls.** A champion standing at a block or wall reaches into it: the body, the maul and the rod pass through (`14c-wall-block-hargrim-cast.png`, `14c-wall-block-quillon-cast.png`). At the north wall the champion is drawn over the wall (`14a-wall-north-hargrim-guard.png`, `14a-wall-north-quillon-guard.png`).
- **Cloth.** The cape and the coat follow bones and nothing keeps them out of limbs or walls. No still here shows a limb intersection clearly, so judge it in motion.
- **Foot sliding.** Feet slide on turns and direction changes (Outcome of `docs/superpowers/plans/2026-12-22-hargrim-motion.md`). Stills cannot show it.
- **A teleport slides for part of one tick.** A frame drawn inside the tick of Quillon's Skip shows her somewhere between start and landing, so she can stand inside a low wall. From the next tick on she stands where the simulation has her. A classic Quillon does exactly the same (`skip-slide/output.txt`): `interpolate.ts` has no case for teleports and is unchanged in this milestone.
- **Shots leave the simulated position, not the weapon tip.** Only the launch flash sits on the tip. A large projectile covers Quillon on the release tick (`09b-ex-bind-shot.png`, `11-sunspear.png`, and 6 ticks later `11-sunspear-after.png`).
- **A raised health bar can lie over a champion further north** in a crowd (`15b-round-reset.png`: Hargrim's bar across the teammate north of him at the start of a round), and at the top centre of the arena it can slip under the round timer (Outcome of `docs/superpowers/plans/2026-12-22-bar-readability.md`).
- **The left hand moves up to 22 cm in the first tick** after Snare Orb or Hush Ward is cut off, on its way back to the rod (hard to see at strip size in `strip-snare-orb-stun.png`; measured in the Outcome of `docs/superpowers/plans/2026-12-22-quillon-play.md`).
- **Offline only.** An online match draws the classic models (`docs/superpowers/specs/2026-12-22-realistic-roster.md`, "Not now").
