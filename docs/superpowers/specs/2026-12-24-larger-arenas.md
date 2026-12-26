# Larger Arenas

Milestone `larger-arenas`. Status: **approved by Thomas on 2026-12-26 with the four decisions below, after a pre-review by Claude Fable 5.2 and before Astra's review. Nothing is built yet.** Decided so far: Thomas played four versions of Arena 1 and picked 42 × 28 m with a countdown before every round ("feeling way better").

**Result for players:** all three arenas are 42 × 28 m instead of 30 × 20 m, and every round starts with a 3, 2, 1. The champions look as big on screen as today.

It comes before [realistic-arenas](2026-12-24-realistic-arenas.md), because the three accepted realistic courts are made for the old size.

![The three layouts today and new, to scale](2026-12-24-larger-arenas.svg)

## Review status
**Astra's independent review of this design and of [realistic-arenas](2026-12-24-realistic-arenas.md) is still owed.** Thomas wants a pre-review by Claude Fable 5.2 while Astra has no usage left, and Astra's review later, even if building has started by then. A pre-review is Claude reading Claude and does not replace Astra's.

- **Versions for Astra:** Fable read commit 3a11b73 on `design/realistic-arenas`. The next commit on the branch has everything that changed because of it.
- **Pre-review of 2026-12-26:** both designs are ready after named changes, no blocker. The report and its scripts are in `claudeline-alpha-assessment/Realistic-Arenas-Review/`, outside Git: `FABLE-PRE-REVIEW.md` and `fable-pre-review/`. Its section 6 says where Astra should look first.
- **Where I correct the report:** lighting does have a design (`design/lighting-effects`), and it leaves the courts as they are. The block order in the court scripts is not harmless, see "Realistic courts".
- **What the report did not name:** the new arenas could not have been loaded until their models came from the Mac in the last plan. The Mac step is now first.
- **Changed on `dev` since these designs were written:** the nine champions and online play with friends are there. Both designs were checked against `dev` at 5889319 by reading the code, and the result is in the text below.

Questions for Astra:
1. Are 150,000 triangles, 10 MiB and 44 draw calls per court right? If not, where would you save?
2. Do the layouts of Arenas 2 and 3 have problems with cover, sightlines, empty areas or the fight around the orb? Only bots have played them.
3. Can the courts be rebuilt from the existing scripts, or does the backdrop need new art work?
4. Is the order right: champions, larger arenas, rebuilt courts, realistic arenas, lighting?
5. Is anything missing or unclear that would stop the build?
6. In `realistic-arenas`: do you agree with the points under "Where I disagree with the brief"?

## Decisions
Thomas approved all four as recommended on 2026-12-26.

1. **Keep the small arenas for tests only?** I recommend yes. About 185 files name them, and recorded matches on them prove that the rules have not changed. Players no longer see them.
2. **Name the new arenas after the accepted courts?** I recommend yes: Quarry Court (`quarry`), The Lockworks (`lockworks`) and The Meridian (`meridian`). They need new ids anyway.
3. **Countdown in every match, without a setting?** I recommend yes, online too. A setting would mean testing two sets of rules.
4. **New limits for the realistic courts?** I recommend 150,000 triangles, 10 MiB and 44 draw calls each, as targets until the first court is rebuilt and measured on the Mac. Today it is 120,000, 8 MiB and 36. The texture limit stays. **Question for Astra**, see "Realistic courts".

## Approaches
- **Chosen: three new arenas next to the small ones.** The recorded matches stay valid, and most tests stay as they are.
- **Rejected: change the size in the existing files.** Every recorded match and many test positions would have to be redone, with nothing gained for players.
- **Rejected: scale everything by 1.4.** Blocks would grow too. Gaps and cover are tuned to a champion 1 m wide.

## Layouts
`±` means one on each side. Tall blocks are 2 m high and stop shots, low ones are 0.6 m high and do not. Sizes are width × depth, or radius r. The files list the blocks from top to bottom of this table, west before east and north before south.

| | Quarry Court (Arena 1) | The Lockworks (Arena 2) | The Meridian (Arena 3) |
| --- | --- | --- | --- |
| Spawns 1, 2, 3 | (±17, 2), (±17, -2), (±17, 0) | (±16, 2), (±16, -2), (±17.5, 0) | (±16, 2), (±16, -2), (±17.5, 0) |
| Centre | pillar (0, 0) r 1.5 | open | divider (0, 0) 1 × 4 |
| Walls | (±13, 0) 1 × 4 and (0, ±10) 5 × 1 | (±7, 0) 1 × 5.5 | none |
| Corner pillars | (±14.5, ±8.5) r 1.2 | (±16.5, ±7.5) r 1.2 | (±16.5, ±7.5) r 1.2 |
| Other pillars | (±7, -7) r 1.2, (±6.5, 2.5) r 0.8 | (±9, ±8.5) r 1, (0, ±10.5) r 1 | (±8.5, ±8.5) r 1, (0, ±10.5) r 1 |
| Low blocks | (±8, 7) 4 × 1 | (±4, ±5.5) 3.5 × 1 | (±6, ±5.5) 3.5 × 1, barrels (±5.5, 0) r 0.9 |
| Energy orb | (0, 2.5) | (0, 0) | (0, 2.5) |
| Blocks, cover | 15, 5.5% | 16, 5.3% | 17, 5.1% |

- **Each arena keeps its idea:** a central pillar, an open centre behind two walls, and two lanes around a divider.
- **Rules:** all three pass the checks in `tools/blender/test_arena_principles.py` except the spawn distance. That rule changes from 20 to 26 m to 30 to 36 m (they have 32 to 35 m). The exceptions of today's Arena 1 are no longer needed.
- **Sudden death:** the ring starts at 25.2 m instead of 18 m, so it still reaches the corners. It ends at 3 m after 30 s as today, so it closes at 0.74 m/s instead of 0.5 m/s. Champions walk 5.5 m/s.

### Two places to watch in the playtest
Measured on the layouts. Bots cannot answer this: they played 2v2 only, and the matches do not record the fight for the orb. Both alternatives below already pass every arena rule.

- **The Lockworks, the orb in the centre.** The nearest cover is 6.5 m away instead of 4.5 m, and 78% of the floor within 14 m sees the orb instead of 61%. If that plays badly, the two walls move from ±7 to ±5.5: cover at 5.0 m, seen from 68%.
- **The Meridian, the middle between spawn and divider.** From 9.9% of the floor it takes over a second to reach cover, against 4.3% today. If that plays badly, one pillar of radius 0.8 goes to each of (±10.5, 0): 2.0%.

## Bot matches
2v2, normal bots, 1,008 matches per column, all finished. The bots play without the countdown.

| | Arena 1 today | new | Arena 2 today | new | Arena 3 today | new |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| First hit after | 2.1 s | 3.3 s | 2.0 s | 3.0 s | 2.2 s | 3.1 s |
| Round length, mean | 20.9 s | 26.5 s | 21.2 s | 24.3 s | 18.6 s | 21.1 s |
| Rounds that reach sudden death | 2.3% | 6.5% | 3.4% | 4.4% | 0.7% | 1.1% |
| Win rate of Hargrim, Skerrow, Durnhal | 15.8% | 13.5% | 13.8% | 13.1% | 13.7% | 13.4% |

The size neither causes nor fixes the balance problem: the differences in win rate are within the noise. **Nobody has played the new Arenas 2 and 3 yet.** Thomas chose to skip a test page, so his playtest at the end of this milestone is the first time.

## Design
- **Order of the arenas:** Quarry Court, The Lockworks, The Meridian, everywhere. A new match and a new room start on Quarry Court. Sorted by name, as today, rooms would open on The Lockworks.
- **Countdown:** after today's 3 s pause the champions are reset and stand at their spawns for 3 s, as before round 1. They can aim, but not move or cast. A large 3, 2, 1 shows, before round 1 too. There is no fog during the countdown, so everyone sees where the enemies start. The round number goes up when the countdown ends, and the round clock shows the full time until then.
- **What moves to the start of the countdown:** the client resets poses and the start view when the round starts. With the countdown that is 3 s too late. In the test build, a champion who had died lay at the spawn until the round began. The round clock and the start sound stay at the end. **This applies to matches against bots and online.** They start in two different places in the code, and both need it and a test.
- **No new network message:** every snapshot already carries the phase of the match, and the page sees the countdown there. If the build needs a new event after all, the protocol version goes up, so that an old page is refused instead of showing a broken match.
- **Same view as today:** the default zoom becomes 0.24, which is the same camera distance as 0.4 on the old size. The start zoom follows the width of the arena, so the small test arenas keep 0.4 and their tests keep their picture. A saved zoom is multiplied by 0.6 once, except 1, which stays "the whole arena". The saved settings get version 5 for that. Without that, the view would be 25% further away for everyone who ever saved a setting.
- **Small arenas:** they move to `data/test-arenas/`. The development build still opens them by address for the browser tests, but never lists them. An old link to one opens Quarry Court. Everything that reads `data/arenas` follows: the page, the server, the asset check, the arena rules, the balance tool and the lint rules.
- **Simple models:** `gen_arena.py` already reads size and blocks from the layout file. There is no Blender on the server, so Thomas runs three commands on the Mac and the files are committed. **This comes first:** without its model an arena cannot be loaded, and Quarry Court is where every new match starts.
- **Unchanged:** champions, bots, ranges, speed, round time, fog rules.

## What it costs
- **Tests:** with the countdown on, 34 of about 3,300 rule, bot and server tests change, in 9 files. Two recorded matches that run over several rounds are recorded again. All 1,888 client tests still pass, which means that none of them notices the late reset above, so it gets new ones. These numbers are from before online play, so plan 1 counts again first. The browser tests were not measured. Some of them wait for fixed moments in later rounds and will need new numbers.
- **Speed:** the bots and the rules take 44 to 47 µs per tick instead of 34 to 36 µs. The fog floor has 4,704 cells instead of 2,400. Both get a check at the new size.

## Realistic courts
They are rebuilt on the Mac after this milestone, one brief per court, and reviewed again by Astra. The art direction, materials and textures stay.

- **What the scripts already do:** they read block positions and size from the layout file and place the stones by it.
- **What needs work, for the three briefs:**
  - **Backdrops:** Quarry Court's follows the court size by itself. The Lockworks' and The Meridian's have fixed positions and must move out by 6 m on the sides and 4 m at the top and bottom. At the widest zoom the camera stands 40% further away, so check that they still fill the picture, also at 21:9.
  - **The Lockworks' gate** is built for a wall of 4 m. The new one is 5.5 m.
  - **The Meridian's drum with the slit** is chosen for pillars under 0.9 m radius. The two on the middle line grow to 1.0 m and would lose it.
  - **Crates and barrels** are found by a fixed number in the block list. Four more pillars now come before them, so those numbers go up by 4.
  - **Floor:** it needs more rows of stones, or each stone gets 40 to 44% deeper. The floor shading covers a larger area with the same picture, 18 instead of 26 pixels per metre.
  - **Fixed in the old size:** the master scene, a few cap and lid textures, file names, validators and test routes.
- **What a finished court freezes:** blocks with their order and size, spawns, the orb point, the end circle and the centre line. A later change to any of them means rebuilding the court.
- **Why the limits do not fit:** if today's detail simply repeats, I calculate the following.

| | Triangles, now and new | File, now and new | Packed, now and new | Draw calls, now and new |
| --- | --- | --- | --- | --- |
| Quarry Court | 108,000 / 170,000 | 8.0 / 10.3 MB | 5.9 / 7.0 MB | 26 / 38 |
| The Lockworks | 110,000 / 167,000 | 7.5 / 9.4 MB | 5.4 / 6.2 MB | 22 / 26 |
| The Meridian | 116,000 / 169,000 | 8.2 / 10.4 MB | 5.8 / 6.9 MB | 30 / 38 |

Fable calculated 147,000 to 175,000 from the accepted files. 150,000 should be reachable without a visible loss: keep the backdrop's count, then save on the pillars at the edge (the ten of The Lockworks alone are about 68,000), and not on the floor. Keeping 120,000 would mean plainer stones. 44 draw calls instead of 40 leave room for one more pair of blocks after the playtest. The textures are reused. Quarry Court already sits at 63.6 of 64 MiB, so its floor shading must not get larger.

## Done means
- [ ] Players can choose exactly the three new arenas, offline and in the online lobby data. An old link still starts a match.
- [ ] Every round starts with 3, 2, 1, against bots and online. Champions stand upright at their spawns, the view is the start view, and nobody can move or cast. A browser test with two players covers a second round.
- [ ] A new match and a new online room both start on Quarry Court.
- [ ] All three layouts pass every arena rule without an exception.
- [ ] Champions are as big on screen at the start as today, also with settings saved before.
- [ ] Bots finish matches on all three arenas in 2v2 and 3v3.
- [ ] Every recorded match except the two named above still gives the same result.
- [ ] `npm run check` and `npm run build` pass. Thomas has played all three arenas on the Mac.

## Plans, in order
**First, on the Mac (Thomas, a few minutes):** three commands make the simple models from the three layout files. I prepare the files and the commands at the start, and plan 1 runs meanwhile. Plan 3 needs the result.

1. **round-countdown**, about 2 h: count the affected tests again, the rule, the number on screen, the earlier reset in both match starts, the changed rule, server and browser tests, `rules.md`.
2. **large-layouts**, about 1 h: the three files with their orb points, the arena rules with the new spawn distance, the commands for the Mac. The game does not offer the new arenas yet.
3. **large-switch**, about 2 h: the models from the Mac, the new arenas and their order in the game and on the server, the move of the small ones with everything that reads them, the start zoom and the saved one, fog and bot cost, browser tests.
4. **large-proof**, about 2 h: matches on all arenas in 2v2 and 3v3, a playtest for the Mac with the two places to watch, and the three briefs for the realistic courts.

That is about 7 hours of agent work instead of the 5 I wrote first. The browser tests were missing from the first figure. Reviews, the steps on the Mac and the playtest come on top.

## Risks
- **Arenas 2 and 3 may not feel right.** Moving a block later means one file and one simple model, but also a rebuilt realistic court. So the courts are rebuilt only after Thomas's playtest.
- **Longer rounds.** The countdown and the longer way add about 6 to 9 s per round.

## Not now
Balance changes, the open rule changes (#214, #216, #217) and the new balance report, other sizes, new ranges or speeds, a choice between small and large, deployment.

## Review focus
- A round reset must not leave a shot, an effect or a fallen champion from the last round in play.
- An old saved setting or an old link must never keep a match from starting.
