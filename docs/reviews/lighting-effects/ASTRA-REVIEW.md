**Verdict — Fine after named changes.** Specify how delayed EX Comet lands, correct the sign-size estimate and compare equivalent stretches of play in the benchmark.

# Astra review of Lighting and Effects · 27 December 2026

Part 4 only. I reviewed Thomas's approved `2104865:docs/superpowers/specs/2026-12-24-lighting-effects.md` against `origin/dev` at `21a873f`. Line numbers below refer to that design unless another file is named. Both remote tips were checked after fetching. The larger arenas and countdown are on dev. The rebuilt realistic courts, realistic arena integration and these effects are still ahead. Keep the agreed order and all three decisions. The changes below cost design text now and test coverage in the existing plans. No art, replay or server work is needed.

## Blockers

No reason to reopen the direction or hold the arena work. **Resolve the following ambiguity before implementing circles in plan 1.** It affects whether a visible landing depends on a hit.

### EX Comet has two landing clocks

Lines 59, 72–76 and 82–84 cover a delayed shot and make a delivery exception for fused circles only. In `packages/sim/src/step.ts`, obstacle impacts run before areas pulse, while lifetime expiry runs afterwards. `packages/sim/src/projectile.ts:96–129,399–413` gives the latter circle an extra tick. In `packages/client/src/fog.ts:164–179,215–225`, the removed area has neither a live record nor a same-step spawn to establish ownership or visibility. An allied target can still make its pulse pass the filter.

I reproduced this on current dev in a round with fog and clear sight. Using Fable's open Quarry and fogMatch helpers, place Ysmeer at (−6,0), her ally at (−6,1.4), the far opponent at (10,−8), and give Ysmeer 100 energy. Fire Shift+E toward (4,0) on the first input. Vary only the other opponent's position. Steps count from that input.

| Other opponent | Step 58 | Step 59 | Caster team receives areaTick | Opposing team receives areaTick |
| --- | --- | --- | --- | --- |
| (6,8) | Area 6 spawns | Expires empty | No | No |
| (6,2) | Area 6 spawns | Damages and expires | No | Yes |

Both teams see the spawn. Bursting on spawn is a tick early. Requiring delivery again on landing makes a visible enemy burst depend on a hit and loses the caster's own burst. This is a design hazard observed in the event stream. No renderer for it exists yet.

**Add one rule.** Authorize the instant burst from the visible or allied spawn, remember its area ID and geometry, then burst once on the matching simulation pulse, even if the pulse fails delivery. Never read targets to decide. Drop the pending mark on expiry without a pulse or round reset. Process each sim step even when several precede a frame. Test the two rows above for identical burst timing and shape, an unseen spawn, a same-step wall impact, a direct champion hit with no end area, and a round ending before the pulse. Keep the existing previous-tick visibility rule for fused landings.

## Eight answers and suggestions

1. **Keep the orange.** In the old Quarry fight the solid ball reads clearly. The thin orange ring in the Lockworks crowd is less conspicuous. Neither view proves a new hollow shot crossing copper. I checked individual pixels in Fable's three warm patches against `#ff8a5c`. Minimum distances were 85.3 on terracotta, 95.5 on the drum and 95.5 on the block. None of 3,050 samples fell below 80. The 96 figure is for patch means. Keep the bright edge and skip the darker orange rim. For lines 101–105, show Soothing Surge and a narrow dart crossing the brightest caps at widest zoom, including the red-green simulation. A passing material colour can still produce a faint antialiased line.

2. **Drop reflection.** In `lead-check/reflect.png` the soft sky lifts Ondrel's hat and clothing as visibly as Durnhal's armour. The measured ranges in `reflect.txt` overlap, and `metal.txt` peaks at 0.46. Fable's full-metal experiment establishes the risk, while the actual models make the decision clearer. Keep the existing light and the contact shadow. Leave shining armour deferred.

3. **Keep ≥20 direct shot damage after Focus or ≥0.5 m radius.** In `data/kits/` the four size-only families are Snare Orb, Soothing Surge, Undertow and Gravity Well. Heartseeker goes from 16 to 20 with one Focus and EX starts at 20. Use the bonus carried by the shot, since the caster has spent the stacks. EX Comet stays light at 18. Its separate ground hit does not add to direct damage. Keep both Soothing Surges hollow, including the heavy core. Mend Bolt can hurt, so keep it filled. Treat heavy as size or force, never as a promise of damage.

4. **Beside the bar, aligned with its fixed end.** Use the background anchor in `packages/client/src/health-bars.ts:13–26,175–177`, clear of the pip row and independent of remaining health. Keep stun priority and bars above signs. Correct line 123. With `packages/client/src/camera.ts:44–69`, 1280 × 720, zoom 1, 42 × 28 m and the realistic anchor, a camera-facing 0.3 m sign projects to **8.5, 7.0 and 6.0 CSS pixels** at champion y = −13, 0 and +13 m. Judge the far row beside another bar and under the timer. If nine pixels is the intended minimum, use a screen-space minimum or about 0.46 m there. Test two distinct silhouettes before committing to that extra width.

5. **Keep classification in the offline client for these kits.** `packages/sim/src/area.ts:104–111` omits the cast. Use live area data when available and process ordered events by owner and source for vanished circles. Preserve both Dawnbloom parts and distinguish a dash ending from a new cast. I reproduced step 15 with R on input index 14, giving R fire → helpful radius 4 → dash end → harmful radius 1.5. A single last-cast lookup fails. Check Gravity Well and EX Comet together at radius 2, including both expiry paths. Keep the four design tests. A new event field would affect whole-state checksums in `packages/sim/src/checksum.ts` on affected steps. I found no basis for assuming every recording needs replacement.

6. **Fog needs the Comet clarification above.** I found no additional confirmed disclosure of an unseen attacker's coordinates under the revised rules. Keep both teleport endpoints gated and never project a dash to its requested destination. For shots entering sight, start the trail at first visibility and clear history on loss of sight. Straight travel gives direction, but a short trail clipped to a hidden spawn can also give the launch point. Test two otherwise identical visible shots with different hidden histories. For lasting areas keep the existing reach-based disc visibility in `packages/sim/src/vision.ts:199–207` separate from permission to add a new pulse. Keep crosses on the visible recipient only. I agree with leaving online effects off and sharing the protective rim for Skerrow's half-second immunity.

7. **Keep +30 calls and +1 ms as provisional ceilings.** Lines 95–97 need matched work. `tools/realistic-benchmark.mjs:81–112,187–193,237–257` collects a fixed frame count from tick 360 with a stationary player. Faster and slower runs can cover different ticks even with the same seed. Extend the production benchmark to measure the same scripted tick interval in each mode, including the busy window. Compare the maximum paired call increase at matched ticks. Record actual simultaneous counts since nine launches in half a second need not yield nine live shots. Alternate off/on three times, report each uncapped median and p95 frame interval, and compare the middle result for each metric separately. Show run spread if it approaches 1 ms. Keep the new files in `e2e/heap-probe.ts` and the early allocation check. Only Mac measurements can validate the budget.

8. **No second court art approval.** The sun and materials stay fixed. Keep the planned effects-on readability review and effects-off pixel comparison on all rebuilt courts. Line 87's 15% shadow is a cap based on old surfaces. Recheck the darkest playable patches against unseen floor, including near a fog edge. If contrast fails, tune the shadow first.

## Cross-check and limits

I confirm Fable's 16 of 63 plus two partial cases, real-heal requirement, raw target-list risk, hidden swing, fused exception, need for the switch, allocation coverage and incremental tests. I prefer Opus's removal of reflection, ordered dash handling and same-build off baseline. The revisions address the original concerns, with the qualifications above.

I read the handover, development history, milestone and later notes, Fable's report and probe material, and the lead's measurements. I reran the roster and colour tables, all six simulation probes and the lead's same-step case. For the simulation scripts I substituted `quarry.json` for retired `arena01.json` in memory. Fable's simulation output matched exactly. The paired Comet run and projection calculation were additional checks.

I inspected old Quarry and Lockworks pictures and the supplied reflection comparison. I relied on recorded Meridian samples and the supplied material measurements. I did not rebuild assets, rerender the reflection, run the full game suite, measure a Mac or GPU, or verify new effects, colour-blind readability, pool capacity, memory or timing in a built fight. Those remain implementation checks.
