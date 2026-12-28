# Countdown snap

Approved by Thomas on 2026-12-28. Part of milestone `larger-arenas` (#489). Finding: item 1 of
`docs/reviews/realistic-arenas/ASTRA-REVIEW.md`.

**Why:** when a countdown begins, the sim puts everyone back at the spawns in one step, but the client still blends
from the places before it. For a moment champions and camera are drawn away from the spawns, and since the countdown
has no fog, enemies show where they never were.

**Design:** when a new countdown has begun between the two states a draw blends, the places before are set to the new
ones, so nothing is left to blend. The camera follows the drawn local champion, so it snaps too. One function in
`interpolate.ts` says how often everyone was put back; `local-start.ts` compares it around `step`, `online-start.ts`
between the two snapshots of a pair. It compares a count and not the phase, so a stall that skips the whole countdown
snaps as well.

## Approaches

- **Snap at the boundary (chosen):** movement within a phase stays blended.
- **No blending during the countdown:** simpler, but champions who aim would turn in visible steps.

## Done means

- From the first frame of every countdown all champions and the camera are drawn at the spawns, offline and online, at
  the start of the blend and halfway through it.
- Online the same holds when a stall skips the countdown.
- Within a phase the blending is as before.
- `npm run check` and `npm run build` pass.

## Not now

The sim, the protocol, the arenas, the menus, and the corpse at a spawn after a stall of more than about 3.4 s
(`docs/later.md`).
