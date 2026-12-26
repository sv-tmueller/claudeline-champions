# realistic-champions

Design: `docs/superpowers/specs/2026-12-23-realistic-champions.md`

Plans

- champion-base
- five-champions
- wrenna
- nine-proof

## Review status

**Astra's independent review is still owed.** The design says that Astra reviews the whole range before anything reaches `dev`. On 2026-12-25 Astra had no usage left, and Thomas decided to merge on a pre-review by Claude Fable 5.2 and to have Astra re-review later. Everything so far is Claude reviewing Claude.

- **Range for Astra:** `6f6a926..3994f39` (61 commits), and the merge into `dev`, `74036a9`, for its one conflict.
- **Pre-review:** ready for `dev`, no critical finding, nothing to fix before the merge.
- **Review files,** in `docs/reviews/realistic-champions/`: `ASTRA-HANDOFF.md` to start from, `FABLE-PRE-REVIEW.md` with all findings. The pictures, measurements and probes they name are outside Git, in `claudeline-alpha-assessment/Realistic-Champions-Review/`.

Where Astra should look first:

1. **The hidden arrow (I1), by eye.** Longbow shows no arrow and no draw when it starts on the tick another shot fires: 85 of 383 Longbows in bot matches. It follows the approved rule for hidden weapons.
2. **The feet below the floor (I2), by eye.** All nine dip, by the player's blending and not by the clips. Is the measure fair?
3. **Fast single ticks inside the packages (M1),** such as Wrenna's right arm in Longbow at tick 14. The tests for joint jumps allow them by construction.
4. **The merge with the online milestone (I5):** `routeEvents` in `match-scene.ts`. Offline passes the previous poses on, online must not.
5. **Memory with six different exports (I4),** which no scene covers, and the first CI run (I3).
6. **The hips of Hargrim and Quillon (M3)** and the side a fade keeps (983c243). Both touch champions Astra already passed.

Open for Thomas: I1 and I2, best decided at the playtest on the Mac. `docs/later.md` lists the rest.
