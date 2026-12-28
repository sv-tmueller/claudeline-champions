# Fable pre-review: Larger Arenas and Realistic Arenas

> **Remark for later: this is not Astra's review.**
> Fable (Claude Fable 5.2) did this pre-review on 2026-12-26 in Astra's place, because no Astra usage was left.
> Astra reviews both designs later, even if building has started by then.
> Section 6 lists where Astra should look first.

- **Reviewed:** the two designs at commit `3a11b73` on `design/realistic-arenas`, with their "Proposed on 2026-12-26, not approved" sections.
  1. `docs/superpowers/specs/2026-12-24-larger-arenas.md` and its drawing `2026-12-24-larger-arenas.svg`
  2. `docs/superpowers/specs/2026-12-24-realistic-arenas.md`
- **Code read:** `dev` at `5889319`.
- **Changed:** nothing in any repository, worktree or intake folder. Nothing was built, merged or pushed.
- **Not reviewed, because Thomas fixed it:** 42 × 28 m, the 3-second countdown before every round, and the art direction of the three courts.
- **Evidence:** `fable-pre-review/` next to this file (six small scripts, what they printed, and how to run them again).
- **Limits of this review:** there is no Blender on this machine, and nothing here says how real graphics hardware performs. I read the court scripts but did not run them. I ran no tests of the game and no bot matches.

## 1. Verdicts

| Design | Verdict |
|---|---|
| Larger Arenas | **Ready after named changes.** No blocker. The changes are text in the design, listed in 1.1. |
| Realistic Arenas | **Ready after named changes, and not startable yet.** No blocker in the design itself. It waits for the rebuilt courts and for one decision about the menus, listed in 1.2. |

### 1.1 Larger Arenas: changes before building

1. **Approve proposals 1 to 4 of 2026-12-26 and move them into the body.** I checked each against the code and they are right (section 4). Proposal 2, the countdown reset for online matches, is needed. Without it an online match would show the fault the design describes for the test build.
2. **Say which start zoom the small test arenas get.** The design makes 0.24 the default for everyone. The small arenas stay in the browser tests and the memory probes. At 0.24 they would be seen from 16.5 m instead of 19.5 m, and every test that maps pixels would move (section 3.5, point a).
3. **Say what is frozen once the courts are rebuilt.** The design names moved blocks only. The courts also bake in the order of the blocks, their sizes, the spawns, the orb point and the end circle (section 3.3).

### 1.2 Realistic Arenas: changes before building

1. **Decide the order with the new menus first.** The design now holds two versions of the graphics choice, the Escape menu entry and the failure choices: the body, and proposal 1. Plans 3 and 4 cannot be written until one of them goes.
2. **Treat 150,000 triangles, 10 MiB and 40 draw calls as targets until one court is rebuilt.** Nothing in Larger Arenas depends on them. The validator that enforces them is plan 1 of this design, and it needs the rebuilt files anyway.
3. **Move proposals 2 to 5 into the body** once Thomas agrees. I have no objection to any of them.

## 2. Blockers

A blocker is something that would make the build fail, produce a wrong game, or force a rebuild of the courts.

**Larger Arenas: none.**

**Realistic Arenas: none.**

Two things come close. I list them so that nobody has to guess why they are not blockers.

- **The courts cannot be rebuilt by running the scripts again** (section 3.3). That is more work than the design says, but the design already puts the rebuild after Thomas's playtest and gives each court its own brief. It costs time. It does not break either design.
- **The layouts of Arenas 2 and 3 are more open than today's in two places** (section 3.2). A layout change after the courts are rebuilt would force a second rebuild. The design guards against that with the playtest before the rebuild. Keep that order strictly.

## 3. The six questions

### 3.1 Are 150,000 triangles, 10 MiB and 40 draw calls right?

**Mostly yes as targets, with two reservations: 40 draw calls is too tight for two of the courts, and nobody can call any of the three numbers "right" before a court has run uncapped on real hardware.**

What I checked:

- **The author's 170,000 is plausible.** I split the three accepted files into floor, walls with backdrop, and blocks (`output/glb_split.txt`). Scaling the floor by its area and counting the new blocks gives 147,000 to 175,000 per court. The lower end assumes the backdrop keeps its triangle count.
- **The draw calls are exact.** By the split, the new layouts need 38 (Quarry Court), 26 (The Lockworks) and 38 (The Meridian), as the design says.
- **10 MiB fits.** Geometry costs 35 to 42 bytes per triangle today, and the pictures inside the files are 3.3 to 4.0 MB. At 150,000 triangles a court is about 8.9 to 9.6 MB, which is 8.5 to 9.2 MiB. Note that the design's table is in MB and the limit in MiB: 10 MiB is 10.49 MB, so even the table's 10.4 MB would pass.
- **Keeping 120,000 and 8 MiB** would need about 30% less detail per square metre than today. I agree that this would show.

Reservations:

- **40 draw calls leaves a margin of 2.** One more pair of blocks after the playtest costs 2 to 4 and breaks the limit on Quarry Court and The Meridian. Either set 44, or save as below.
- **No hardware evidence exists for any of the numbers.** Astra's Mac timings were capped by the display at 8.3 ms [Meridian-Astra-Review.md:38]. For scale: six realistic champions alone are about 212,700 triangles and 47 draw calls (figures from the champions pre-review). A court at the new limits brings a match to roughly 360,000 triangles and 87 draw calls.

Where I would save, in this order:

| Where | Today | Why here |
|---|---|---|
| **Pillars** | 3,716 to 6,802 triangles each. The Lockworks has ten pillars in the new layout, about 68,000 triangles, which is 45% of the limit | The four corner pillars stand 16 m or more from the centre. Taking them to about 60% saves around 11,000 on The Lockworks alone |
| **Backdrop** | The north side alone is 15,954 to 38,850 triangles. On The Meridian it is a third of the court | Keep its triangle count as it is. It is the farthest thing from the fight |
| **Draw calls** | The Lockworks uses one per block. Quarry Court and The Meridian use two for most blocks | One texture sheet per block would bring those two courts to about 25 |
| **Not the floor** | 9,930 to 16,964 triangles | It is what players look at most, and it is the smallest part |

By my estimate The Meridian reaches 150,000 with an unchanged backdrop alone. Quarry Court and The Lockworks need the pillar saving as well, about 5,000 to 10,000 each. These are calculations from the accepted files, not builds.

### 3.2 Do the layouts of Arenas 2 and 3 have problems?

**No rule is broken and I found no defect, but both are more open than today's in one place each. Thomas should look at exactly these two places in the playtest.**

What holds (own probes, `output/check_principles.txt`, `output/layout_probe.txt`, `output/svg_check.txt`):

- All three drafts pass every arena rule of `dev` once the spawn distance is 30 to 36 m. They have 32 to 35 m. Cover is 5.46%, 5.27% and 5.10%, as the design says.
- The table in the design, the drawing and the draft files agree block for block.
- No spawn sees an enemy spawn. Every gap is at least 1.5 m. The end circle is as open as today.
- The walk to the orb is 3.0 to 3.6 s instead of 2.1 to 2.6 s. The orb can be taken after 20 s, so this changes nothing.

What to watch:

| | Today | Draft | Meaning |
|---|---|---|---|
| **The Lockworks: the orb at the centre.** Nearest block that stops shots | 4.5 m | 6.5 m | The two walls moved from ±5 to ±7 |
| The Lockworks: the orb is seen from this share of the floor within 14 m | 61% | 78% | Whoever takes the orb is a target from most of the map |
| The Lockworks: standing points within 4 m of the orb that are near hard cover | 16% | 0% | There is nowhere to duck beside the orb |
| The Lockworks: largest circle with no block, in front of each spawn | r 4.75 m | r 6.39 m | An empty apron between spawn and wall |
| **The Meridian: the middle band.** Floor more than one second of walking from hard cover | 4.3% | 9.9% | Between the spawns and the divider only two low barrels stand |
| The Meridian: largest circle with nothing that stops shots | r 5.75 m | r 7.70 m | At (±11, 0) |
| The Meridian: farthest floor point from hard cover | 7.16 m | 7.70 m | The rule allows 8 m, and the rule's own measure gives 7.93 m |
| The Meridian: pairs of points within a 14 m shot that see each other | 82% | 84% | It was already the most open arena |

- **The Lockworks.** Its idea is an open centre, so some of this is wanted. But the ranged champions already win 70 to 90% of the bot matches on Arena 1, and an orb with no cover within 6.5 m helps them further. If it plays badly, the smallest change is to move the walls back towards ±6.
- **The Meridian.** It sits on the limit of the cover rule. One blocking pillar on each side of the middle band, or barrels that stop shots, would fix it. Both change the idea a little, so decide by playing.
- **Quarry Court** is the one Thomas played. Its numbers are better than today's (4.2% of the floor far from cover instead of 19.7%).

What the bots do not tell us:

- The bot table in the design is correct. I recomputed all six columns from the stored match files (`output/bot_table.txt`, `output/bot_table_arenas23.txt`).
- The bots played 2v2 only. Nobody, not even a bot, has played 3v3 on the new arenas.
- The match files record no orb pickups. So there is no evidence at all about the fight around the orb.
- The match files for Arenas 2 and 3 are only in another session's scratch folder, not in `Arena-Size-Test/bot-matches/`. They may disappear.

### 3.3 Can the courts be rebuilt from the existing scripts?

**Not by running them again. The scripts need changes in each court, and two of the three backdrops are placed with fixed numbers. No new textures or materials are forced, but a few pieces outgrow their texture.**

The design says the scripts read positions and size from the layout file. That is true [lw_core.py:10-13]. It is not the whole picture. I read the scripts of all three courts and did not run them.

| What | Evidence | Consequence |
|---|---|---|
| **Quarry Court's backdrop follows the court size by itself** | Its rings are distances out from the wall [qc_scenery.py:18-21, 49] | Better than the design says. It should move without hand work |
| **The Lockworks and The Meridian backdrops use fixed coordinates** | [lw_scenery.py:15-19], [mr_scenery.py:15-17]. The Lockworks' far bank is at x 21.3, and the new court wall is at x 21 | As the design says: these must be moved by hand, about 500 lines of script each |
| **The Lockworks gate is built for a wall 4 m long** | Fixed lengths of ±2 m and 1.90 m [lw_browser.py:429, 433]. The new wall is 5.5 m | The gate needs rework, not a re-run |
| **The Meridian picks a pillar's look by its radius** | Under 0.9 m it is the "axial" drum with the slit, otherwise the corner pier [mr_browser.py:712-713]. The two pillars on the axis grow from 0.75 to 1.0 m | Unchanged, the script would drop the axial drum. Astra's review names its slots as part of the court's identity [Meridian-Astra-Review.md:14]. Its cap texture is made for 1.5 m [mr_core.py:186] |
| **Some pieces outgrow their texture** | The Meridian's barrel lid is 1.40 m for a barrel that becomes 1.8 m wide, its case top 3.0 m for a case that becomes 3.5 m [mr_core.py:183, 187] | Stretch, or bake again. Baking is part of the rebuild anyway |
| **Looks depend on the position of a block in the file** | `k == 1`, `k - 8` [lw_browser.py:725-727], `k - 7`, `k - 11` [mr_browser.py:710-711] | Harmless if the order of the design's table is kept. The draft files have another order |
| **The floor has a fixed number of stone rows** | 14 and 15 rows, stretched to the depth [lw_core.py:216], [qc_core.py:225-226] | Without more rows every floor stone becomes 44% deeper |
| **The floor shading picture is 768 × 512** | [build_browser.py:162] | It drops from 25.6 to 18.3 pixels per metre. The design is right that Quarry Court has no room for a larger one |
| **File names and ids are fixed** | `arena02.json`, `arena02.glb` [lw_core.py:10-11] | To change for the new ids |

Two more points for whoever writes the three briefs:

- **The courts bake in more than the blocks.** Spawn medallions, the orb mark, the end circle and the centre line are modelled into the floor [lw_browser.py:267-303]. A later change to a spawn, the orb point or the end radius forces a rebuild as much as a moved block does.
- **The backdrop may have to reach further, not only move.** At "whole arena" zoom the camera stands at 42.9 m instead of 30.7 m (16:9). A dead player always gets this view. The Lockworks' backdrop ends 66 m from the centre, which is 45 m beyond the new wall instead of 51 m. Whether the background colour shows at the edge on wide screens can only be seen in pictures. I could not check it.

### 3.4 Is the order right?

**Yes: champions, larger arenas, rebuilt courts, realistic arenas, lighting. And yes to the new menus before the realistic arenas. Build the menus while the courts are being rebuilt on the Mac.**

- **Larger arenas before the courts** is forced. The courts bake in the layout.
- **Menus before realistic arenas** is right. On `dev` the Start button already shares its line with "Play with friends" [select-dom.ts:49], and the menus design replaces the selection, the Escape menu and the result. Building the graphics choice first would mean building it twice.
- **Menus after larger arenas, not before.** Both change the start zoom setting and the arena list. The menus design already expects this ("Until the larger arenas are in, you see Arena 1 to 3").
- **Lighting has no design.** The two arena designs name it only in the question. The courts carry baked floor shading and were composed for the game's sun [Source/REBUILD.md, "REFERENCE holds ... the game sun"]. If lighting moves the sun or the brightness, the courts need new pictures and another look by Astra. Decide whether lighting may do that before the rebuilt courts are accepted.
- **The balance report** should wait for the larger arenas, as the size test already says. First hits come about a second later on the new size.

### 3.5 Is anything missing or unclear for the developer?

**Yes, but nothing large. Nine points, the first three matter most.**

Larger Arenas:

- **a. The start zoom of the small arenas.** I confirm the camera claim: 0.24 gives 19.4 m at 16:9 against 19.5 m today, and the factor 0.6 is right to within 1% from 16:9 to 32:9 (`output/zoom.txt`). At 4:3 it is 0.63. But 19 browser test files use the zoom, and the memory probes run on the small Arena 1 with margins of about 100 bytes. Simplest: derive the start zoom from the arena's width, so 30 m keeps 0.4 and 42 m gets 0.24.
- **b. Everything that reads `data/arenas` has to follow the move of the small arenas.** The design names the move only. Readers are the page [main.ts:43], the server [data.ts:60-62], the asset check, which finds a model's layout only there [validate_glb.py:289], the arena rules test, which pins Arena 1's exceptions and changes Arena 2 by block number [test_arena_principles.py:16-47], the balance tool and the lint config. The default arena is the fixed word `arena01` [launch.ts:26].
- **c. Browser tests were not measured**, as the design says. Plan 3 holds them together with the zoom, the fog and the bot cost in one hour. Under the two-attempts rule that plan is the likeliest to stop. Measure them with the countdown on before the plans are sized, or give them their own plan.
- **d. When the round number goes up.** The state says "0 in warmup" [state.ts:418]. In the test build the number rose after the countdown, and the bots clear their memory when it changes [memory.ts:95-104]. Say which it is, and what the display shows during the countdown.
- **e. The one-time zoom change needs a settings version.** The stored settings are at version 4 [platform.ts:40]. "Multiplied by 0.6 once" means version 5.
- **f. The count of files.** I count 177 files outside the docs that name the small arenas, 212 with the docs. The design says 185 and "about 165". It does not matter, since plan 1 counts again.

Realistic Arenas:

- **g. Two versions of the menu parts** (verdict 1.2, point 1).
- **h. All measured times are from the old files.** The 25% goal in "Done means", the "11 to 18 MB" sentence and the 1.4 to 1.8 s are to be measured again with the rebuilt courts.
- **i. Who writes the three court briefs, and from what.** Plan 4 of Larger Arenas produces them. Section 3.3 is the list they need.

### 3.6 Are the points under "Where I disagree with the brief" justified?

**Yes, all six. I could confirm four by calculation or in the code. I did not repeat the timed downloads.**

| Point | Verdict | How I checked |
|---|---|---|
| Loading in parallel does not help a slow link | **Justified** | Arithmetic: 24 MB at 5 Mbit/s is 39 s either way. The brief says the same itself ("the bandwidth limit remains"). The 40.1 s and 40.3 s were not repeated |
| With the 20 s limit, parallel loading does harm | **Justified** | The limit is in the code [load.ts:33]. Five downloads share 0.625 MB/s, so each has 2.5 MB after 20 s, and no file is that small. Together 12.5 MB, which matches the measured 12.4 MB |
| The limit already hurts today | **Plausible** | Follows from the same arithmetic. Not repeated in the real client |
| Packing helps | **Justified** | My own gzip: courts shrink by 25.5 to 29.4%, three champions by 36.6 to 37.9% (`output/gzip.txt`). The packed courts are 5.38 to 5.96 MB. The three files match the hashes in `accepted.json` |
| Old matches can stay in memory | **Justified in the code** | The release is skipped when the browser keeps the page [match-scene.ts:502-508]. The 130 MB is the author's calculation, not checked |
| A retry inside the page is not needed | **Justified** | A match starts from a link [select-dom.ts:57], so a reload starts the same match once. The brief asks for "a useful retry", and a reload is one |

Two remarks:

- **The design also leaves the brief in one way it does not list.** The brief asks to start the court "alongside" the champions. The design starts it after them. I think the design is right: the brief also asks not to starve the champion downloads, and on a slow link the order decides what a player has when they press "Start now".
- **Fable's earlier figure was wrong, the author is right.** A match against bots has at most four different champions [match-setup.ts:42-45, 100-106], not six. Proposal 6 says so correctly.

## 4. The proposals of 2026-12-26

| Proposal | Verdict | Evidence |
|---|---|---|
| Larger 1: Quarry Court first everywhere | **Right, approve** | The server sorts by id and opens a room on the first [data.ts:60-62], [lobby.ts:51-56]. With the new ids that is The Lockworks. The page falls back to the first loaded id too [launch.ts:26, 53] |
| Larger 2: countdown reset online too | **Right, needed** | The page has a second match start for online play, and the view reset hangs on the round start event [match-scene.ts:536] |
| Larger 3: no new network message | **Right** | The phase is in every snapshot [messages.ts:55] |
| Larger 4: test figures out of date | **Right** | See 3.5 f |
| Larger 5: the champions are on `dev` | **Right** | Commit 74036a9 |
| Realistic 1: build the menus first | **Right, decide it** | See 3.4 |
| Realistic 2: loading panel online | **Reasonable** | Not checked in the code |
| Realistic 3: measure at the players' sharpness | **Right** | The game draws at up to ratio 2 [match-scene.ts:241] |
| Realistic 4: a picture of all nine on each court | **Right** | Cheap, and it answers a known weakness |
| Realistic 5: the 5 s wait in a test | **Right** | [e2e/realistic.spec.ts:42] |
| Realistic 6: Decision 2 stands | **Right** | See 3.6 |
| Realistic 7: Decision 5 partly met | **Right** | |

## 5. What I checked and what I did not

**Checked myself:**

| What | How | Result |
|---|---|---|
| The three layouts against the arena rules | The rules file of `dev`, run on the draft files (`check_principles.py`) | Pass with 30 to 36 m. Only the spawn distance fails with today's 20 to 26 m |
| Table, drawing and draft files | By eye, and `svg_check.py` | Identical, 15, 16 and 17 blocks |
| Cover, sightlines, empty areas, orb | `layout_probe.py`, today's arenas against the drafts | Section 3.2 |
| The bot table | `bot_table.py` on the stored matches, 1,008 per column | All six columns as in the design |
| Start zoom 0.24 and factor 0.6 | The camera formula of `dev`, five window shapes (`zoom.py`) | Right from 16:9 up, 5% off at 4:3 |
| Ring: 25.2 m, 0.74 m/s | The floor corner is 25.24 m from the centre. The sim reads the start radius from the file [flow.ts:139-150] | Right |
| Fog floor: 4,704 cells | 84 × 56 cells of 0.5 m | Right |
| Triangles, draw calls, bytes of the accepted courts | `glb_split.py` on the three files | As in `accepted.json`. Split in 3.1 |
| Packed sizes | `gzip -9` | Section 3.6 |
| Court scripts | Read, all three courts, with Quarry Court's art pass | Section 3.3 |
| Code claims of both designs | Read in `dev`, references given above | All I checked hold |
| No size limit in the game | Arena reading in the sim, the messages, the server | None. Positions travel as plain numbers |

**Not verified:**

- **Anything that needs Blender or a graphics card.** No court was rebuilt. Triangle and size figures for the new courts are calculations, the author's and mine.
- **Frame times and memory on real hardware.** Nothing here can say whether 150,000 triangles are fine on a weak laptop or a phone.
- **The download times** (40.1 s, 26.8 s and the others). I checked the arithmetic and the packed sizes only.
- **The test counts**: 34 changed tests in 9 files, 1,888 client tests, 44 to 47 µs per tick. I ran no tests.
- **The browser tests with the countdown on.** The author did not measure them either.
- **How the layouts play.** My numbers describe geometry. They cannot say whether a fight is fun.
- **The menus design**, beyond the parts the arenas touch.
- **Safari, Firefox, a Mac.**

## 6. Where Astra should look first

1. **The Meridian's two pillars on the axis.** They grow from 0.75 to 1.0 m. Is the axial drum kept at the new size, and does its cap hold up? [mr_browser.py:712]
2. **The Lockworks gate at 5.5 m** instead of 4 m [lw_browser.py:429], and the two backdrops with fixed coordinates.
3. **Does the backdrop still fill the picture** at whole-arena zoom and for a dead player, at 21:9 and 32:9? The camera stands 40% further away.
4. **The limits, on the first rebuilt court,** with the frame cap off and at the sharpness players see. Then confirm or change 150,000, 10 MiB and 40.
5. **The floor shading at 18 pixels per metre** instead of 25.6, on Quarry Court most of all, where the texture budget is full.
6. **The two open places of section 3.2,** after Thomas has played: the orb on The Lockworks and the middle band of The Meridian.
7. **The countdown online:** the second round of a match with two players.
8. **My own estimates in 3.1.** They are the weakest part of this review, because they stand in for a build.
