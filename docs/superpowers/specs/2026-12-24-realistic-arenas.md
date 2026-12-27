# Realistic Arena Integration

Milestone `realistic-arenas`. Thomas approved this design on 2026-12-24. **Later that day Thomas chose larger arenas. The parts marked "New" follow from that, from online play and from a pre-review on 2026-12-26. They are not approved yet.** Nothing is built, claimed or merged yet.

**Review status:** Astra's independent review is still owed. The pre-review by Claude Fable 5.2 on 2026-12-26 found no blocker and all six points under "Where I disagree with the brief" justified. [Larger Arenas](2026-12-24-larger-arenas.md#review-status) has the details and the questions for Astra.

## New: the arenas grow to 42 × 28 m
Thomas played a test and chose 42 × 28 m instead of 30 × 20 m, with a countdown before every round. [Larger Arenas](2026-12-24-larger-arenas.md) has the layouts, the reasons and the plans. For this milestone it means:

- **It starts later:** first `larger-arenas`, then the three courts are rebuilt on the Mac and accepted again.
- **The accepted court files are out of date.** Their hashes in `accepted.json` no longer apply. The art direction stays.
- **The courts get new ids:** `quarry`, `lockworks` and `meridian` instead of `arena01` to `arena03`.
- **The limits for a court go up:** 150,000 triangles, 10 MiB and 44 draw calls instead of 120,000, 8 MiB and 36. Textures stay at 64 MiB. They are targets until the first rebuilt court is measured on the Mac.
- **The loading design stays as it is.** Packed courts grow from 5.4 to 5.9 MB to about 6.2 to 7.0 MB, which adds 1.4 to 1.8 s at 5 Mbit/s. The download times below were measured with the old files and are measured again with the new ones.

**Result for players:** offline they choose Classic, Balanced or Realistic. Realistic adds the three accepted courts. A failed or slow optional download never keeps them out of a match.

## Decisions
1. **Pack the realistic files in the production build?** I recommend yes. It is lossless, and it is the only change here that makes a slow link faster at the same quality.
2. **Replace the champions' 20 s download limit?** I recommend yes: give up after 10 s without data, and after 60 s in total. This changes behaviour from the champions milestone.
3. **New: build the new menus before this milestone?** I recommend yes. Online play has taken the room beside Start, and the menus would replace the selection, the Escape menu and the result anyway. Their champion screen already has a graphics choice, and "Change champion or arena" does what "Back to selection" was for. Otherwise this part is built twice. The menus have their own design (`design/menus`), which Thomas has not approved yet.
4. **Should "Start now" keep what has already loaded?** I recommend yes. The alternative is to switch everything to Classic.
5. **Start only when everything it needs is on `dev`?** I recommend yes. The nine champions are there since 2026-12-25. **New:** the larger arenas, the three rebuilt and accepted courts and the new menus are still missing.

## Where I disagree with the brief
- **Loading the court in parallel does not help a slow link.** I downloaded the real files at 5 Mbit/s: four champions plus the Meridian took 40.1 s all at once and 40.3 s one after the other.
- **With today's 20 s limit, parallel loading does harm.** At 5 Mbit/s every champion and the court failed at 20 s, after 12.4 MB. At 10 Mbit/s with four champions, the court failed.
- **The limit already hurts today.** In the real client at 5 Mbit/s, the default 3v3 lost its realistic Hargrim. A Brimwick match lost all four realistic champions.
- **Packing helps.** Gzip shrinks the files by 25 to 38%. The same downloads took 26.8 s instead of 40.3 s, and 13.5 s instead of 20.4 s at 10 Mbit/s. The unpacked Meridian still has the accepted SHA-256.
- **Old matches can stay in memory.** Chromium kept the previous match page alive after a link to another match, and our code skips the release in that case. By calculation, a court and four champions hold about 130 MB of textures.
- **A retry inside the page is not needed.** One page is one match today, so a reload cannot start a second one.

## Design
- **Presets:** `graphics=balanced` is realistic champions on the original court. `graphics=realistic` adds the textured court. Anything else is Classic. `hargrim=realistic` and online play do not change, and no setting is stored.
- **Choice (new):** it moves to the champion screen of the [new menus](https://claude.ai/artifact/97ND93vBUHmJQErfxJJvny), beside "Start match", with one sentence on the look and the download (packed, about 5 to 10 MB for Balanced and, **new**, 11 to 18 MB for Realistic). Every link keeps it.
- **Order:** champions load first, together. The court starts when their downloads have finished or failed, while they are being decoded. The total time is the same, but at 5 Mbit/s four champions are in after 27 s instead of 34 s, so an early start keeps more.
- **Limits:** the 60 s cover all optional files, decoding included. Required files get only the 10 s rule. A fallback file is requested as soon as its realistic file fails.
- **Packing:** the build packs the files under the same names and checks each one. The loader accepts packed and plain files and checks the fingerprint after unpacking. The repo keeps the accepted files.
- **Loading panel:** it shows the parts, the megabytes loaded and "Start now". After a fallback, a short line in the match says what was replaced. **New:** online it has no "Start now", because nothing there is optional and the match already runs on the server.
- **Required file fails:** the panel offers "Try again" (reload) and, **new**, "Change champion or arena", or online "Back to the lobby". Today the screen just freezes.
- **Late results:** "Start now" is one cancel signal. Whatever arrives after it is released and never drawn.
- **Memory:** the original court is loaded only if the textured one fails. Leaving a realistic match always releases it, and the browser's Back button loads it afresh.
- **Simulation:** it is created before loading, no longer receives the graphics setting, and takes its first tick after loading.
- **Validation:** `assets/realistic-arenas/` gets its own validator with the hashes of the rebuilt courts, the limits above (**new**) and the layout from `data/arenas`. The texture ban for classic models stays.

## Done means
- [ ] The three presets work by mouse and keyboard and survive start, rematch and a change of champion or arena. Classic is the default.
- [ ] Classic, Balanced and online request no textured court, and no match requests another map's court.
- [ ] A court or champion that is missing, refused, cut off, corrupt, stalled or undecodable loses only its own realistic look, and the round advances.
- [ ] "Start now", "Try again" and the way back work, against bots and online, and no click or key on the panel becomes a cast.
- [ ] From page load to an advancing round, Realistic is at least 25% faster at 5 and 10 Mbit/s than today's order at the same quality. Today's client with its 20 s limit is reported separately, with the quality it really showed.
- [ ] The complete simulation state is identical in Classic and Realistic after the same inputs.
- [ ] Repeated arena changes do not add up in memory.
- [ ] `npm run check` and `npm run build` pass. `ASTRA-HANDOFF.md` and a Mac playtest are ready. Nothing reaches `dev` before Astra's review and Thomas's decision.

## Plans, in order
1. **arena-assets**, about 45 min: the three files, the validator, damaged copies as tests, the import guide.
2. **arena-loading**, about 1.5 h: first more time for a browser test that fails on a busy machine (`cast` in `e2e/realistic.spec.ts`, 5 s to 60 s), then presets in the address, one download function with the new limits, court loader, fallback, release, packing.
3. **loading-recovery**, about 1 h: the panel, "Start now", the failure choices, the fallback line, keyboard and clicks.
4. **graphics-options**, about 45 min (**new**): "Balanced" and the text about look and download on the champion screen, all links.
5. **arena-proof**, about 3 to 5 h: every court in 2v2 and 3v3, all nine champions, slow links, cold and warm cache, memory, state comparison, the brief's picture list, a production build in a subfolder, Mac commands. It extends `npm run bench:realistic` with the three presets. **New:** the Mac script measures at the sharpness players see and not only at the lowest one, and one picture per court shows whether all nine champions stand out from the floor, Wrenna first.

That is 7 to 10 hours of agent work. The first version said 6 to 7. Since then the last two champions plans finished in 3 and 5 hours, and the 5 hours were a proof plan like the last one here. Astra's review and the Mac test come on top. Roles follow `AGENTS.md`, with no exceptions.

## Risks
- **Weak hardware:** a court adds up to 150,000 triangles, 44 draw calls and 64 MiB of textures (**new**, before about 110,000 and 22 to 30). Astra's Mac frame times are capped by the display, so the new Mac script measures without the cap. A phone and a laptop with integrated graphics need a person to test.
- **Slower browser tests:** the existing realistic tests move to Balanced, so only new tests draw a textured court.
- **Lost graphics context:** it would still freeze the match. This is not new and goes to `docs/later.md`.
- **Not verified yet:** Safari, Firefox, real networks, and actual graphics memory. My download tests used a simulated link on this server.

## Not now
Online realistic graphics, hardware detection, a stored setting, loading ahead on the selection screen, new textures or Blender work (the rebuilt courts come before this milestone), an orb marker, HUD redesign, CI changes, deployment, and any change to `sim`, `bots`, `protocol`, `server` or `data/`.

## Review focus
- A failed load or retry must not leave the match stuck or create a second one.
- Cancelling, leaving and late results must release unused assets, and never one still in use.
