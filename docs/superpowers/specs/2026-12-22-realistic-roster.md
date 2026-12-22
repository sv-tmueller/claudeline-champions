# Realistic Roster Integration

Milestone `realistic-roster`, from `dev` at a51a01d. Move Hargrim onto one shared realistic system, add Quillon as the second champion, and leave room for the other seven.

## Done means
- `?graphics=realistic` shows every finished realistic champion offline. The others stay classic. `?hargrim=realistic` works as today, and classic stays the default.
- Hargrim's poses are bit-identical to today's across all 14 clips, movement, interrupts, landings, death and reset.
- Quillon plays all 16 clips. All nine casts release on their kit ticks, her left hand holds the rod outside the release ranges, and Skip adds no movement of its own.
- A missing or broken asset costs only that champion its realistic look. The match still starts.
- Health bars no longer hide the weapon tip at release, at either camera distance.
- `npm run check` and `npm run build` pass. Evidence and `ASTRA-HANDOFF.md` are in `Realistic-Roster-Review/`.

## Approach
- **Chosen:** one shared loader and animation player that reads each manifest, plus a small profile per champion for its special rules.
- Shared: download, checks, cloning, disposal, directional movement, masked blending, fades, death, reset.
- Profile: file fingerprints, ability and EX clips, full-body clips, split joint, launch anchors, optional hand constraint, optional landing rule.
- Hargrim's older manifest gets a small adapter, and his file stays untouched. Quillon's format is the one the other seven must deliver.
- Rejected: a copy of Hargrim's code per champion (every fix nine times), and all rules in the manifest (guesses about unseen champions).

## Plans, in order
1. **realistic-assets**: add Quillon's unmodified GLB and manifest. Generalise the validator, check release ticks against `data/kits`, and test it with both real exports and broken copies. Write the import guide: hashes first, no archive scripts run.
2. **realistic-core**: record Hargrim's current poses as a fixture, then build the shared system and move him onto it. Extend the allocation probe, which does not cover the realistic code today.
3. **quillon-play**: her profile, the left-hand correction after blending, fallback per champion, and `?graphics=realistic`. The select and result screens must keep that setting, because their links drop it today.
4. **bar-readability**: raise the bar for realistic champions only, and draw a short launch flash above it on the sim's `castFired` event, hidden by fog. Check counters, the recovery band, team colours and crowded fights.
5. **roster-proof**: 3v3 browser tests, the three-way performance comparison, screenshots, known limits and the Astra handoff.

## What I measured for the health bar
- At today's 2.1 m, the bar hides all of Quillon's rod tip when Lance fires north, and 88% of Hargrim's hammer head in north-facing guard.
- Raising it by 0.2 to 0.6 m hides more casts, not fewer. At the feet, it hides Hargrim's south-facing heavy strike.
- At 3.1 m, it hid no weapon tip at release in any of eight directions, at both distances. The bar sits about 33 pixels higher in the follow view.
- This was a projection of standing poses. Plan 4 confirms it in the real game before keeping it.

## Decisions
- Thomas approved this design on 2026-12-22, with the three proposals below.
- **Review gate:** a separate Claude reviewer passes each plan before the next one starts. Astra then reviews the whole range once, in a separate session, before anything reaches `dev`. A Claude pass is never reported as the independent review.
- **Roles:** the lead works at XHigh effort. One Sonnet 5.6 developer per plan works at medium. Both differ from or refine `AGENTS.md` for this milestone only.
- **Bar height:** 3.1 m for realistic champions, unchanged for classic ones. In a mixed match the bars sit at two heights.

## Not now
- The other seven champions, Blender work, online realistic models, realistic by default, quality settings, and any gameplay, balance or CI change.
- Wall penetration, cloth intersections and foot sliding are documented, not fixed. Frame rates here come from software rendering and say nothing about real graphics cards.

## Review focus
- A failed optional asset must never block a match. Nothing may leak or allocate per frame.

## Left to the builder
- File and type names, the fixture format, the flash's exact look and the test layout.
- The brief's sections 5 to 9 give the full lists for validation, measurements, tests, screenshots and the handoff. The lead copies the applicable list into each plan.
