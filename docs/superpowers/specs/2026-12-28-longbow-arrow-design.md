# Wrenna's arrow in chained shots

Approved by Thomas on 2026-12-28, by eye from pictures of the running game. Part of milestone `realistic-champions` (#492).

**Why:** a Longbow that starts as another shot fires shows no arrow and no full draw. The blend from a free string hand takes 6 ticks, a hidden arrow stays hidden through it, and at tick 6 Longbow fires.

**Design:** the blend into Longbow takes 2 ticks, as for Tumble and Fade Step: `fadeIn` of `profile-wrenna.ts` gets `Longbow: 2`. The arrow is then drawn from tick 2 to the shot, with the fingers on the string. The package asks for 6 ticks from a free hand and 3 otherwise; this departs from it on purpose. The hand moves at most 18 cm in a tick after a shot and 29 cm after a Tumble. Longbow's own clip has a step of 34 cm.

## Approaches

- **2 ticks into every Longbow (chosen):** one entry of a setting that exists. A single shot blends in one tick faster, too.
- **2 ticks only from a free hand:** single shots stay as they are, but the shared player needs one more rule.
- **The arrow follows the new clip at once:** it would show in a hand that is still on its way.

## Done means

- After Barbed Arrow, Pinning Shot and Heartseeker, their EX, and Arrow Storm, a Longbow on the tick they fire shows its arrow at full size from tick 2 until it fires, with the fingers on the string.
- A single Longbow and one after a Tumble show the arrow from the first tick, as before.
- The tests of the other champions pass unedited. `npm run check` and `npm run build` pass.

## Not now

The feet below the floor (Thomas decided on 2026-12-28 to leave them), a flying arrow, blends into her other clips, `animator.ts`, the export and its manifest, the sim.
