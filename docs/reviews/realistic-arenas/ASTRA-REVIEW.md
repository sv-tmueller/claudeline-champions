# Astra review of the arena and environment integration

27 December 2026 · Thomas · Independent follow-up to Fable 5.2

**Keep the merge on dev. Fix the countdown display before signing off the larger arenas. Play the layouts before committing to the art. The realistic integration design is sound after the recovery and acceptance changes below.**

I reviewed the two arena parts of the handover together because they share the court briefs and a report destination. I fetched origin and checked the larger-arena design at 5d4e8d6, the change from 90a47b9 to merge 7293e95, the four plan outcomes and dev at 21a873f. The intervening change affects room CSS and tests. The realistic design remains on design/realistic-arenas at 5d4e8d6. The menus and simple courts have shipped to dev. The rebuilt textured courts and their loader have yet to land. This review gives no release approval.

## Part 2 · Larger arenas

**Fine to continue development. One acceptance failure in the merged client.** No reason to revert the layouts, size, countdown length or menu merge.

### Required for countdown acceptance

**1. The first 3 can show players at their previous positions.** In Chromium I ran the normal 2v2 Quarry match with idle Hargrim, one simulation tick per frame. At tick 1701, round 1, warmup tick 0, the draw used an interpolation fraction effectively equal to zero. Here are the coordinates immediately after interpolation, in metres.

| Champion index | Simulation spawn | Drawn position |
|---|---|---|
| 0 | −17, 2 | −17, 2 |
| 1 | −17, −2 | −6.91, −0.58 |
| 2 | 17, 2 | −18.54, −11.01 |
| 3 | 17, −2 | −1.68, 7.07 |

The countdown removes fog, so a player can briefly see an opponent on the wrong side. Locally this lasts up to one simulation step. The game rules and next round remain intact. This is separate from the long network stall already in docs/later.md.

- packages/sim/src/flow.ts:128–134 moves everyone at the transition. packages/client/src/local-start.ts:75–94 retains pre-step poses. feedback.ts:271–286 resets animations and zoom. match-scene.ts:424–426 still blends positions and follows the interpolated local player. The existing e2e/countdown.spec.ts:89–100 reads player 0's state, then advances again before the picture. That player stayed home in my run.
- Online, online-start.ts:198–214 uses the older snapshot for every previously visible player when the newer one enters warmup. net/snapshot-buffer.ts:91 interpolates across that pair. The normal spacing is three ticks. This is the same risk by inspection. I did not capture online pose values.
- **Cost today** is a small client fix and two transition tests. Snap previous poses to the new positions on entry to warmup locally and across that snapshot boundary online. Check all drawn players and the camera with a moved local player at fractions 0 and 0.5. Keep interpolation within a phase. No protocol, simulation, model or layout change is needed.

### Required before accepting rebuilt courts

**2. A radius change alone selects the wrong Meridian art.** docs/realistic-courts/meridian.md:35 says to raise the threshold in mr_browser.py:712. In data/arenas/meridian.json, blocks 5–8 and 9–10 all have radius 1. A threshold admitting the two axial drums also admits four corner drums. The optional pair at ±10.5 would have radius 0.8 and already passes the old test. Select the two blocking circles on x = 0 explicitly. Check exactly two slits and scale their cap UVs at line 586 and the barrel lids at 697. The brief's west/east case and barrel remapping is correct for today's order. This is a small generator edit now, another export and visual review if missed.

**3. The old browser proof cannot run from the accepted source packages alone.** All three briefs' “How it is checked” sections depend on a working preview. In all three accepted Source trees, arena_src/browser_lib.mjs:12–21 launches a root play.py absent from those trees. Meridian's START.md describes a separate game from 390db85. That old client does not know these layouts. The current client already loads a named GLB via models.ts:7 and load-views.ts:23. Use an isolated current build and substitute only the selected model response in the preview. Keep a second untouched control. Assert the requested ID, returned hash, advancing tick and live camera position before trusting screenshots. This lets art acceptance happen before the optional loader exists. It costs one shared preview setup, with no production change.

In each validate_*.py:123–126 point to the current simple GLB and regenerate the bundled original_court.json from it. Otherwise a standalone run falls back to the old, shorter pivot list. Lines 243–247 still enforce 8 MiB, 120k and 36. Record old and target results for the first rebuild, then pin the agreed limits without weakening geometry checks. Keep the 2048 px and 64 MiB limits.

### Layout decision and advice

I repeated the cover calculations using Fable's segment and distance functions against the merged JSON and orb table. I also halved the sample spacing. Only positions a radius-0.5 player can occupy count.

| Question | 0.5 m grid | 0.25 m grid | Recommendation |
|---|---:|---:|---|
| Lockworks, clear shot to orb from 1–14 m | 77.7% | 77.4% | Try a contested pickup in 3v3 before moving either gate. |
| Meridian, nearest shot blocker over 5.5 m away | 9.9% | 9.8% | Try crossing the middle against a ranged opponent from both sides. |

I confirm Fable's exposure concerns. Distance to the nearest solid surface is a proxy. It cannot say how long it takes to break a particular attacker's sightline. I found no reason to change either layout from geometry alone. The Lockworks centre is exposed by design. Meridian's low barrels impede walking but allow fire. The divider makes approaches from north and south different even though teams mirror east to west. Test the orb from the south too. Fable's probe and the alternatives show no direct opposing spawn sightlines on these two layouts.

If play confirms a problem, the measured alternatives are gates at ±5.5 m (68.2% orb exposure) or the pair of r 0.8 pillars at ±10.5 m (2.0% distant from cover). Recheck the new routes, simple GLB, menu map and affected fixtures before freezing. After art production a change also costs a fresh bake, pivots, captures, hash and acceptance. Freeze ordered shapes, shot blocking, spawns, pickup, end circle and centre line together.

### Art, budgets and sequence

- Keep **150,000 triangles, 10 MiB raw, 44 primitives and 64 MiB decoded with mipmaps** as provisional ceilings. I prefer 44 to Fable's 40 because a 38-primitive court plus two two-primitive pillars reaches 42. A primitive count alone cannot guarantee frame time. Record actual renderer calls, memory and uncapped frame intervals at player sharpness on the first Mac rebuild with six fighters. Repeat on each final court. The projected 167–170k triangles need savings of roughly 10–12%.
- Reuse the scripts and art direction. Quarry needs longer fixed rows and kerb, more floor courses and corrected r 1.2 top UVs. Its 1024-wide shading falls to about 24 px/m, not 18. Keep it within the existing 63.55 MiB footprint. Lockworks needs the entire gate extended by 0.75 m at each end, including posts and shoe. Simplify repeated capstan detail first. Move the banks, barge and spare gate. Meridian should spend fewer triangles on distant galleries and dome detail before cutting playfield detail. Preserve the silhouettes of shot cover. Both latter courts have about 18 px/m shading. I see no evidence yet that new art direction is needed.
- Test the default **0.24** as well as 0, 0.4 and 1. The pilot sightline script samples the old zoom and old corners. Include living edge players, death view, 4:3 through 32:9, a positive control for background holes and a separate occlusion test. At 16:9 default camera distance is approximately 19.42 m versus 19.46 m before. At 4:3 it is about 2.5% closer. Version 5 and the small-map zoom rule address Fable's migration concerns.
- Keep the order now in docs/later.md. Champions, larger courts and menus are available. Next comes Thomas's Mac playtest, then rebuild and review one court before repeating the other two, then integration, then lighting. Lighting has its own design. Recheck readability under final lighting. The captured order of obstacles matters to appearance even where the type selects the generator.

## Part 3 · Realistic Arena Integration

**Fine after named changes. Hold implementation until the new courts are accepted and Thomas approves the revised decisions.** The current design's claims about missing menus and larger arenas are stale. The baseline is the new champion screen in packages/client/src/menus/champions.ts:151–188.

### Resolve before writing the recovery and proof plans

1. **Online exit has different consequences.** The design at 5d4e8d6, lines 39–40 and 50, promises “Back to the lobby” and includes “Start now” online in acceptance. During a live match packages/server/src/room.ts:433–438,529–545 gives a departing seat to a bot and invalidates the token. main.ts:300–303 returns to the friends entry screen. Offer retry by reload while a seat can be resumed, and an explicit leave action explaining the loss of the seat. Test a failed required GLB with a second connected player, expiry and match end during loading. Keep Start now offline only. A copy and test change fits the current scope. A guaranteed return to the same live lobby would need a separate server decision.
2. **Bound the required path as well.** Lines 36–41 give optional work 60 seconds total including decoding. I agree with that shared deadline and a 10-second inactivity timer starting before headers, reset by actual bytes. Required files have only the inactivity rule. One chunk every nine seconds or a decoder that never settles can keep the panel indefinitely. Provide a finite required-load deadline or an always available way out, including online. Test trickling bodies, missing headers, a pending decode, late success after cancellation and simultaneous failures. An abort signal alone cannot stop a decoder already running. Settle the panel once and dispose late results. This is local loader and panel work.
3. **Define the 25% comparison before judging it.** Lines 26–31 and 51 describe timings with the smaller pilots. Current dev never fetches a textured court. Use the same rebuilt bytes, lineup, court, cold cache and link in an unpacked sequential reference with enough time to finish and the packed candidate. Compare navigation to advancing round at both 5 and 10 Mbit/s. Report current dev, early starts and degraded runs separately. Include warm runs, transferred bytes, requested and achieved quality, raw outliers and repeat loads. Compression ratios alone cannot prove this end-to-end target.

### Decisions and comparison with Fable

- **Menus first** was the right call and is already done. Add Balanced there and carry the choice through links, failure, rematch and reselection. Classic, Balanced and online must never request the textured court. Preserve the legacy Hargrim path.
- **Champions first** is reasonable on a saturated link. Start the selected court when champion transfers settle, overlapping decode. Today's load-views.ts:16 waits for complete assets, so distinguish transfer completion from decode. The reported near-equal total times support prioritizing champions on that link. They do not prove the same for all networks.
- **Keep usable assets on Start now.** Draw only fully decoded, validated assets ready at the decision. Cancel outstanding optional work and fetch only necessary classic replacements. Keep healthy champions if the court fails and vice versa. Show what changed. One click must never start two games or cast.
- **Reload to retry** is appropriate offline. Preserve URL choices and release the previous scene on page exit, including browser history restoration. Online retry depends on the seat. **Lossless production packing** is justified. Verify unpacked bytes against the new accepted hashes, support plain assets, test subfolder hosting and avoid unpacking twice when HTTP already decoded the response.
- I agree with Fable on replacing today's 20-second timeout, remeasuring on the rebuilt files, and preserving the layout playtest. I differ on the completeness of the recovery rules and the readiness of the pilot proof. I also agree with Opus that indices change decorative variation. The Meridian radius collision remains after the brief's proposed adjustment.

## Evidence and limits

In an isolated local clone of 21a873f, 362 tests in seven focused Vitest files passed, including sim flow, camera, settings, arenas, feedback and both start paths. Asset validation passed for all three simple models. Three Chromium checks passed in 59.5 seconds with one worker, covering the local countdown, two hosted players through a second round and match, and a production old link opening Quarry. I separately observed draw coordinates using a Playwright response hook immediately after interpolatePoses, with the dev frame hook advancing one tick at a time. No game files were edited. All three archived pilot GLBs matched accepted.json.

I did not run the entire check suite, repeat the bot campaign, time downloads, use Blender or a physical Mac/GPU, play across two machines or inspect rebuilt art. Thomas's playtest remains open. The champion, lighting, full friends-mode and alpha reviews are separate. I recommend a focused friends-mode review before main because seat recovery directly affects the loading design.
