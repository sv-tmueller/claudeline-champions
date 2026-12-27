# Fable pre-review: Lighting and Effects

> **Remark for later: this is not Astra's review.**
> Fable (Claude Fable 5.2, at maximum effort) did this pre-review on 2026-12-26 in Astra's place, because no Astra usage was left and Thomas wants to go on.
> Astra reviews this design later, even if building has started by then.
> Section 7 lists where Astra should look first.

- **Reviewed:** `docs/superpowers/specs/2026-12-24-lighting-effects.md` at commit `0c2b086` on `design/lighting-effects` (also on GitHub as `origin/design/lighting-effects`). I also read the draft `c393ab6` and what changed between the two.
- **Code read:** `dev` at `c0b21f9`. The design was written on `86febf8`, which is 118 commits older.
- **Changed:** nothing in any repository, worktree or intake folder. Nothing was built, merged or pushed.
- **Not reviewed, because Thomas fixed it:** daylight, effects by type for all nine champions in Classic and Realistic, new light only for realistic champions, effects per ability later, and the order after both realistic milestones.
- **Evidence:** `fable-pre-review/` next to this file: six small scripts, what they printed, and how to run them again.
- **Limits of this review:** nothing is built, so no picture of any effect exists. There is no Mac and no graphics card here: every render in this review is software rendering. I ran no test of the game, since I changed nothing. The court colours are measured on pictures of the 30 × 20 m courts, which will be rebuilt.

## 1. Verdict

**Ready after named changes. No blocker.** The approach is right, and every claim about the code that I could check is true. The changes are text in the design. By its own rule the milestone cannot start yet: it waits for both realistic milestones, and `realistic-arenas` now waits for the larger arenas and the rebuilt courts.

What holds, checked against the code and by playing every ability in the sim:

| Claim in the design | Result |
| --- | --- |
| 16 of 63 abilities have a ground hit that is never drawn | **True.** 15 in their base form, and Hargrim's Rush in its EX form only (`output/sim_probes.txt`, probe `areas`). |
| Two more show only part: Reed Fence, EX Comet for one tick at most | **True.** EX Comet's circle is in the state for one tick when the shot ends by its lifetime, and never when it ends at a wall. |
| `delivered` passes an unseen enemy's swing with the attacker's exact place | **True** in a match against bots: origin (0.90, 0.00) of an attacker the team does not see (probe `swing`). |
| A fused circle's landing is usually not `delivered` | **True, and stronger:** not even to the caster's own team (probe `fused`). The extra rule is needed. |
| The server sends an unseen attacker's swing from the arena's centre | **True:** origin (0, 0) `[packages/sim/src/redact.ts:112]`. |
| A heal that restores nothing shows nothing | **True:** no `heal` event `[packages/sim/src/health.ts:152]`, probe `heal`. |
| Four abilities are heavy only by size, Heartseeker with one Focus | **True** (section 3.3). |
| The reflection can be set on the champions' materials only | **True** in three.js 0.186.1: `material.envMap || environment` `[node_modules/three/src/renderers/WebGLRenderer.js:2380]`. |

### 1.1 Changes before building

Each is a sentence or a few in the design. The reasons are in the sections named.

1. **Say how an instant circle finds its ability.** The event names the owner, the place and the radius, not the cast. A simple rule draws a harmful circle as a helping one (section 4.1).
2. **Say that the reflection brightens cloth and skin too, and limit it.** In my render light cloth turns white at full strength (section 3.2).
3. **Make the pulse and the bursts the same whether or not somebody was hit.** Otherwise a circle tells the team that an unseen enemy stands in it (section 4.2).
4. **Name the switch that hides the effects, and say how "as before" is proven.** Two boxes of "Done means" need it, and the repository has neither the switch nor a picture comparison (section 4.4).
5. **Give the draw call and frame time limits one scene and a baseline.** No frame time of the Mac is recorded anywhere (section 4.3).
6. **Put the new files into the allocation probe, and say what happens if a limit cannot hold.** Today the probe would not count them (section 4.3).
7. **Reword the colour test and the first question for Astra.** A darker rim does not separate orange from copper. It is copper (section 3.1).
8. **Bring the design up to date with 2026-12-26:** larger arenas, the countdown, rebuilt courts (section 4.5).
9. **Split plan 1, and build the ability test from plan 1 on** (section 4.6).
10. **Eight small text fixes** (section 4.7): the swing's wedge, "cannot be hurt", the hurt ally in the test, the one-tick circle, a full pool, how dark the ground shadow may be, shot trails, and the hits that stay invisible.

### 1.2 Decisions that are Thomas's

- **No effects online for now.** I agree with the lead. It means a match against bots and a match with friends look different until the server changes.
- **May cloth and skin of the nine champions get brighter?** The reflection changes the look of the champions that are on `dev` since 2026-12-25 (section 3.2).
- **Does "cannot be hurt" get a sign?** Skerrow's Vanish Step is the only case (section 4.7).

## 2. Blockers

A blocker is something that would make the build fail, show a wrong game, or leak what the fog hides.

**None.**

Three things come close. I list them so that nobody has to guess why they are not blockers.

- **The allocation limits** (section 4.3). They have about 100 B of room. A plan that cannot hold them after two attempts must stop under the workflow's rule. That costs time and does not make the design wrong. Change 6 deals with it.
- **The ability lookup** (section 4.1). A wrong guess breaks "outline means it helps". The test in "Done means" would catch it, if it holds the three cases I name.
- **The reflection on cloth and skin** (section 3.2). It can be tuned down, so it is a matter of saying it and judging pictures.

## 3. The four questions for Astra

These are Astra's to answer. Here is what I found for each.

### 3.1 Enemy orange on warm stone

**By the repository's rule the orange already passes. The darker rim is the wrong tool.**

I measured the three accepted courts on pictures from the pilots (`output/image_colours.txt`). The script reads the enemy shot as exactly `#ff8a5c`, so the method is sound. Distances are the repository's rule: Euclidean in 8-bit sRGB, at least 80 `[tools/blender/test_champion_models.py:97]`.

| Surface, as drawn | Colour | Enemy orange today | Enemy orange at 60% brightness | Ally blue today |
| --- | --- | ---: | ---: | ---: |
| Quarry floor, seen | (145, 144, 143) | 121 | 107 | 142 |
| Quarry floor, unseen | (65, 65, 64) | 205 | 90 | 244 |
| Quarry terracotta cap | (162, 114, 88) | 96 | **46** | 207 |
| Lockworks floor, seen | (137, 145, 149) | 131 | 114 | 134 |
| Lockworks floor, unseen | (61, 65, 68) | 209 | 95 | 241 |
| Lockworks copper drum top | (139, 98, 73) | 124 | **27** | 221 |
| Lockworks copper block top | (110, 79, 60) | 160 | **43** | 238 |
| Meridian floor, seen | (118, 114, 126) | 143 | 85 | 165 |
| Meridian floor, unseen | (50, 48, 54) | 227 | 109 | 264 |
| Meridian brass top | (127, 106, 74) | 133 | **40** | 214 |

- **Today's orange is 96 or more from every surface.** Terracotta and copper are drawn much darker than the shot, which is unlit and at full brightness. The hue is the same family, so the eye may still merge them. That is the part for Astra, on pictures.
- **A darker orange lands on the stone.** At 60% brightness it is 27 to 46 from copper, terracotta and brass. At 40% it fails on the unseen floors instead (`output/colour_table.txt`). No darker shade of the orange passes everywhere. So the sentence "The darker rim should separate them" is the wrong way round: **brightness separates the shot from warm stone.** A dark rim helps only on the light floors.
- **The test in "Done means" passes with today's ball.** It asks for "the body or the rim" to be 80 away, and the body already is. It guards against a later mistake. It does not show that the new parts are readable.
- **Translucent parts can never pass.** Today's disc at opacity 0.3 is 29 to 69 from the floor it lies on. The test can only hold opaque, unlit parts: the core and the edge line.
- **Blocks are never darkened.** The unseen floor is a plane 2 cm above the ground `[packages/client/src/floor-overlay.ts:24-26]`. Terracotta and copper sit on top of blocks, above it. "Terracotta and copper, unseen" exists only for inlays in the floor.
- **Ground circles lie on the grey floor, not on terracotta or copper.** The warm colours matter for shots, which fly 1 m up `[packages/client/src/entity-views.ts:15]` and are seen against the faces and tops of blocks.

**Proposed wording for the test:** every effect has one opaque part that is at least 80 from every surface of the list, as drawn. The surfaces are measured from pictures of the courts and written into the test, and measured again after the courts are rebuilt. New colours also go into `CLIENT_COLOURS` `[tools/blender/test_champion_models.py:109]`, whose own comment asks for that, and they must then be 80 away from the classic champions' colours too. Choose them against that list first.

### 3.2 Metal brightness

**Not answerable before it is built. But the reflection does more than the design says: it brightens every part of the champion.**

In three.js 0.186.1 a reflection map on a standard material adds light to the matte part as well as the mirror part `[node_modules/three/src/renderers/shaders/ShaderChunk/lights_fragment_maps.glsl.js:17]`. The client has no tone mapping, so nothing stops a bright colour from turning white.

I rendered a flat disc under the client's two lights `[packages/client/src/main.ts:129-130]` with the repository's own three.js (`output/envmap_brightness.txt`). Values are 8-bit sRGB. The map is a soft sky, 1.0 straight up and 0.3 at the horizon.

| Surface | Today | Strength 1 | Strength 0.5 | Strength 0.25 |
| --- | --- | --- | --- | --- |
| Cloth, mid grey | 131 | 169 | 151 | 142 |
| Cloth, light | 203 | **255, white** | 233 | 219 |
| Skin | (228, 177, 155) | (255, 227, 200) | (255, 204, 179) | (246, 191, 168) |
| Steel, roughness 0.4 | 126 | 217 | 179 | 156 |
| Steel, roughness 0.8 | 115 | 183 | 154 | 136 |

- **Metal and cloth move together.** Steel gains about two to three times as much as cloth. A strength that makes steel shine also lightens every cloak and face.
- **A dimmer map is the better lever than a lower strength.** With 0.4 above and 0.1 at the horizon, mid cloth gains 16 and steel 44 at full strength.
- **Each of the nine models is one material with metal and roughness painted in** (`output/glb_materials.txt`). So there is no way to give the map to the armour only, short of changing the shader.
- **Making the map costs under 100 ms** in software rendering. Make it once per page when realistic graphics load, not at every start and not per match.

**Proposed for the design:** say that the map changes cloth and skin, add to "Done means" a before and after picture of each of the nine champions, and ask Astra and Thomas to judge both the metal and the rest. Astra still owes the review of the nine champions as they look today. That review should come first, or name this change.

These numbers are from a flat disc in software rendering. They show the direction and the size of the effect, not the final look.

### 3.3 The heavy shot limit

**The limits are sound, and the rule can be read from the shot itself.**

- **The four by size are exactly these:** Snare Orb (radius 0.6 m, 8 damage), Soothing Surge (0.5 m, heal only), Undertow (0.5 m, 10) and Gravity Well (0.5 m, 9) (`output/roster_static.txt`).
- **Heartseeker:** 16 damage and 4 for each Focus spent, of at most 3 `[data/kits/wrenna.json:7]`. One Focus makes 20. Its EX form does 20 without Focus and is heavy too.
- **Heavy by damage:** Starshell, Grand Finale, Lance, Sunspear, and the EX forms of Bind Shot and Breaker Throw. Comet stays light at 18.
- **No leak:** an enemy sees Wrenna's Focus as pips under her bar already.
- **One case to decide: Soothing Surge.** It cannot hurt an enemy and flies through them `[packages/sim/src/projectile.ts:340-343]`. By the table an enemy's Soothing Surge would be the heaviest-looking orange shot on screen. I propose to carry "outline means it helps" over to shots: a shot with no effect on enemies is drawn as an outline.

### 3.4 Signs beside a realistic health bar

**Beside is the better place. It adds width, not height.**

- The bar is 1.3 m wide and drawn over everything. A realistic champion's bar sits 1.6 m up and 1.4 m further north `[packages/client/src/health-bars.ts:13-24]`.
- A known note says a raised bar can lie over a champion further north and slip under the round timer `[docs/realistic-champions-playtest.md:33]`. A sign above the bar would make that worse. A sign beside it does not.
- The sign should take its place from the bar's own anchor, so it moves with the bar in Classic and Realistic, and it should be drawn over everything like the bar.
- **The rule "No effect covers a health bar" cannot hold between two champions.** Bars of champions standing side by side overlap today. Write "its own bar".
- **Judge the shapes at the widest zoom on a 42 m arena.** There the camera stands 40% further away than today. A sign of 0.3 m, about twice a counter pip, is then about 9 pixels wide in a window of 1280 pixels, and the four signs differ by shape only. The size is my guess, since the design gives none.

## 4. Findings behind the changes

### 4.1 How an instant circle finds its ability

The table says: "`areaSpawned` for the place; the kit for harm or help". The event carries the circle's id, owner, place and radius, and nothing else `[packages/sim/src/state.ts:176]`. An instant circle is gone from the state before the client reads it, so the client cannot look at the circle either. It has to work out the ability from the other events of the step. Probe `lookup` shows where simple rules go wrong:

- **"The owner's last cast" is wrong for a dash.** Durnhal starts Bulwark Charge. During the dash he casts Aegis Line, which helps. Nine ticks later the dash ends and its circle spawns, which harms. The last cast is Aegis Line.
- **"The owner's kit and the radius" cannot tell Lumeth's circles apart.** Aegis Veil helps in 5 m. Dawnbloom spawns two circles of 5 m at one place in one step, the first helps and the second harms.
- **A shot's end circle has no cast in its step at all.** EX Comet's circle spawns when the shot ends, 39 ticks after the cast fired in the probe.

A rule that works: a circle in the step of the owner's `castFired` belongs to that cast, a circle after the owner's `dashEnded` belongs to the cast that started the dash, and a circle at the place of a shot that ended belongs to that shot's cast. The builder may find a better one.

**Proposed for the design:** name the problem, leave the rule to the builder, and require two things. The ability test holds these three cases. Loading fails loudly if the kit data makes two circles of one champion impossible to tell apart.

**Why not add the cast to the event?** It would be the clean fix. But the checksum of a recorded match covers the events `[packages/sim/src/checksum.ts]`, so every recorded match would have to be recorded again, and the server's filter would need a look for what the new field tells an enemy. The design's limit "no change to `sim`" is right. Astra may weigh this differently.

### 4.2 Fog

The fog rule is right, and it is the stricter one of two possible. I found one gap and one thing to know.

- **Gap: the pulse.** In a match against bots the client reads the sim's own events. An `areaTick` names every champion that was hit, also enemies the team cannot see. `delivered` only says yes or no and does not trim the list `[packages/client/src/fog.ts:188-189]`. Probe `pulse`: the team's own Mire lies over an enemy behind a wall, the event names him, and the server would send an empty list. The table says "a soft pulse when it hits". If that is built as "when it hits somebody", the circle shows that somebody stands in it. **Write: the pulse and every burst look the same with and without a hit, and no effect reads the list of targets except to place something on a champion that is drawn.**
- **To know: some hits stay invisible.** An enemy's instant circle is drawn only if the team sees its centre `[packages/client/src/fog.ts:215-217]`. A lasting circle is also drawn when a teammate stands in it. Circles hit through walls, so a hit through a wall by Last Bastion or Lantern Burst still shows only the flash on the victim. That follows from the lead's call and protects the caster's place, since these circles are centred on the caster. I would keep it and say it in "Why", so that nobody expects all 16 to be visible in every case.
- **Shot trails need no sight test.** "A trail never points to an unseen place" is written for dashes. A shot flies straight, so its trail shows nothing that its flight does not. Say that the rule is for dashes. Otherwise the builder tests sight along every trail in every frame.
- **Round end:** it removes circles without a pulse `[packages/sim/src/flow.ts, endEntities]`, so "a circle removed by the round's end does not burst" needs no extra code if the burst hangs on the pulse.

### 4.3 Limits: allocation, draw calls, frame time

- **The allocation probe counts only the files on its list** `[e2e/heap-probe.ts:49-50]`. A new effects file is not on it. Then "all existing allocation limits stay" is true even if the new code allocates in every frame. **Write: the new files join the list.**
- **The limits have about 100 B of room** `[e2e/heap-probe.ts:116-205]`: 580 B in the sandbox, 780 B in a live match, 5,524 B with a realistic champion, where clean runs already reach 5,424 B. Effects run in all of these scenes. Code that reads positions from events in rarely-run handlers is exactly what has cost bytes here before `[packages/client/src/feedback.ts:40-41]`.
- **Proposed:** the first task of plan 1 wires one effect type and runs the probes. If the limits cannot hold with the known patterns, the plan stops with a measured number for Thomas, as the realistic champions got their own limits. Decide that now, so it is not found in the middle of a plan.
- **Draw calls: there is no limit today, only measurements.** 44 to 50 per frame in a 3v3 on Arena 1, with the human standing still `[docs/realistic-champions-playtest.md:9-19]`. "At most 30 more in a crowded 3v3" needs the fight defined: which champions, which casts, which ticks. The same scene should serve the draw calls, the frame time and the allocation probe.
- **The limit decides "mesh or instancing".** With one mesh per effect a crowded 3v3 is over 30 quickly: six ground shadows, up to twelve rims and signs, and a core, rim and trail for every shot. So 30 means one batch per effect type. The design leaves the choice to the builder. Say that the limit makes it.
- **Frame time: no baseline exists.** No frame time of Thomas's Mac is in the repository or in the evidence folder. "At most 1 ms higher" needs the number before, measured with the same command on the same day. A p95 over 600 frames can move by more than 1 ms between two runs on a warm laptop. That is my expectation, not a measurement. Proposed: three runs each, effects off and on in turn, and compare the middle ones. Measure the baseline before plan 1.

### 4.4 Done means: what cannot be proven as written

- **"With effects hidden" and "effects on and off" need a switch.** `npm run bench:realistic` measures the production build `[tools/realistic-benchmark.mjs:1-3]`, and a production build drops the development switches `[packages/client/src/dev-launch.ts:37-39]`. "An effects setting" is under "Not now". **Write: an address parameter like `graphics=realistic`, kept in the production build, in no menu.** Say also whether it hides the champion light, since the benchmark wants the two costs apart. The new menus are being built now, so say that this does not become a menu entry.
- **"Pixel for pixel as before" has no "before".** The repository compares no pictures today. Proposed: once, in the proof plan, the same scene with the champions hidden from a build of `dev` and from the branch with effects hidden, on the same machine. With the champions hidden, "apart from the champions and their ground shadow" needs no mask.
- **"Healing is tested on a hurt ally" is not enough.** A hurt ally whose recoverable band is empty gets no heal and no event (probe `heal`, rules.md section 5). Write "a hurt ally with health to recover".
- **The ability test is cheap.** Probe `areas` plays all 63 abilities and 18 EX forms in three scenes in about a second. It can be the start of the test.

### 4.5 What changed since the design was written

The design is from 2026-12-24. On 2026-12-26 Thomas approved the larger arenas (`c9f08d0`, on `plan/larger-arenas/round-countdown`), and they come before the realistic arenas.

- **"The three accepted courts keep their look"** now means the rebuilt 42 × 28 m courts, which Astra accepts again. The colour test and the "as before" proof run on those.
- **"Larger arenas" under "Not now"** reads as if they were open. Write the order into "Start" instead: larger arenas, rebuilt courts, realistic arenas, then this.
- **"A round reset clears everything"** needs its moment. With the countdown the client's reset moves from the round's start to the countdown's start, three seconds earlier. Effects must clear there. The larger arenas' own review focus says: "A round reset must not leave a shot, an effect or a fallen champion from the last round in play."
- **There is no fog during the countdown,** so nothing new for the fog rules.
- **Draw calls rise without this milestone:** a rebuilt court may have up to 44. The limit of 30 is relative, so it still works.
- **Online play is on `dev`** since 2026-12-25 and is always Classic `[packages/client/src/realistic/roster.ts:17-18]`. "No effects online" is then a difference players see. See section 1.2.

### 4.6 Plans

- **Plan 1 is too large** for the rule of one to three hours. It holds the shared pool, six effect types, the fog rule and the ability lookup, and it meets the allocation limits first. Proposed: split it into the circles (with the pool, the lookup and the fog rule) and the movement (swings, dashes, teleports).
- **The ability test belongs in plan 1,** not in the proof plan at the end. Each plan adds its own rows and its own fog cases. The repository works test-first anyway.
- **Before plan 1:** the baseline on the Mac (section 4.3), and the new colours checked against the colour lists (section 3.1).
- **`effects-proof` then keeps** the pictures on all courts, the benchmark, the playtest and the handoff.

### 4.7 Small text fixes

1. **The swing's wedge.** The fairness rule speaks of circles. A swing hits a champion whose centre is inside the angle and within the radius plus half a metre `[packages/sim/src/melee.ts:66-78]`. So at the sides of the wedge a body can touch it without being hit. Add one sentence, so that nobody widens the wedge to "fix" it. A swing also reaches through walls, so a wedge drawn through a wall is correct.
2. **"Cannot be hurt".** Skerrow's Vanish Step makes her invulnerable for half a second `[data/kits/skerrow.json:123]`. The table has no sign for it, and the lead's list of statuses without a sign does not name it. Say which it is.
3. **The hurt ally** (section 4.4).
4. **The one-tick circle.** EX Comet's circle is in the state for exactly one tick when the shot ends by its lifetime, and it hits one tick after it spawns. A rule "spawned and gone in one step" misses it. Treat a circle that hits once and has no fuse as instant.
5. **A full pool.** "Fixed pools" needs one sentence on what happens when one is full. Today the area views grow `[packages/client/src/entity-views.ts:267-268]` and the hit rings take the oldest `[packages/client/src/impact-rings.ts:35]`. Proposed: the edge of a harmful circle and a wedge are never dropped. A fading mark gives way first.
6. **The ground shadow.** "Clearly lighter than unseen floor" can be a number. A black spot at opacity 0.15 keeps the distance of 80 to the unseen floor on all three courts. At 0.2 the Meridian is at 77 (`output/colour_table.txt`).
7. **Shot trails** are not meant by "a trail never points to an unseen place" (section 4.2).
8. **The hits that stay invisible** belong in "Why" (section 4.2).

Two notes for the builder, not for the design: a teleport that finds no free place can report "not blocked" with both ends at the same point, and `rules.md` section 8 already says that shield and status marks vanish with an unseen enemy `[docs/design/rules.md:416]`, though no such marks exist yet.

## 5. The lead's calls

| Call | My view |
| --- | --- |
| Courts get no reflection | **Agree.** It would change what Astra accepted, and the baked floor shading is made for today's light. |
| Haste, wounds, bleeding and healing over time get no sign | **Agree.** Add "cannot be hurt" to this list or to the table (section 4.7). |
| The numbers for heavy shots, draw calls and frame time | **Heavy shots: agree.** Draw calls and frame time: keep the numbers, add the scene and the baseline (section 4.3). |
| No effects online yet | **Agree.** The reason is true. Effects that read only what is drawn, such as the look of a shot, might work online without a server change. I did not check what the snapshots carry, and half a set would look worse than none. |
| An unseen enemy's hit on an ally shows only today's flash | **Agree.** It is the safe choice (section 4.2). |
| The open question on the handover page: do the rebuilt courts need a second look after this milestone? | **No, if the "as before" proof holds.** This milestone adds no light and changes no court. The ground shadow is the only new dark thing on the floor. |

## 6. What I checked and what I did not

| Checked | How | Where |
| --- | --- | --- |
| The count of 16, and the two in part | every ability and EX form played in the sim, three scenes each | `output/sim_probes.txt`, `output/roster_static.txt` |
| What an `areaSpawned` event carries, and three lookup cases | sim run | `output/sim_probes.txt`, probe `lookup` |
| Who is told of a fused landing | sim run with the server's filter | probe `fused` |
| The unseen attacker's swing, local and from the server | sim run with the server's filter | probe `swing` |
| A lasting circle over an unseen enemy | sim run with the server's filter | probe `pulse` |
| Heal events | sim run | probe `heal` |
| The materials of the nine realistic champions | read from the files | `output/glb_materials.txt` |
| The colours of the three courts and the distances | measured on pictures, then calculated | `output/image_colours.txt`, `output/colour_table.txt` |
| What a reflection map does to cloth, skin and steel | rendered with the repository's three.js | `output/envmap_brightness.txt` |
| The fog gate, the server's filter, the views, the health bars, the allocation probe, the benchmark | read | references in the text |

| Not checked | Why |
| --- | --- |
| How any effect looks | nothing is built |
| Frame times, draw calls with effects, any graphics card | no Mac here, software rendering only |
| `npm run check`, the browser tests | I changed nothing, and other sessions share the machine |
| What the online snapshots carry for each effect | online is out of scope for now |
| The colours of the rebuilt 42 × 28 m courts | they do not exist yet |
| The Meridian's colours at full size | its only match picture here is 840 × 360 pixels |
| Whether the new colours clear the classic champions' colour list | the colours are not chosen yet |

## 7. Where Astra should look first

1. **Section 4.1, the ability lookup.** Are my three cases right, and is "no change to the sim" still the better deal than one more field on the event?
2. **Section 3.2, the reflection on cloth and skin.** This changes the nine champions that you have not reviewed yet. Say what order you want.
3. **Section 3.1, orange on warm stone.** My numbers say the body passes and a darker rim does not help. Your eye decides whether the hue still merges.
4. **Section 4.2, the fog.** The pulse rule, and whether you find another event whose fields say more than the team may know. I checked the swing, the fused landing, the pulse, the teleport and the dash.
5. **Section 4.3, the limits.** Is 30 draw calls the right number once it means one batch per effect type? Is 1 ms the right number for a Mac?
6. **Section 3.3, Soothing Surge as an outline.** It extends "outline means it helps" from circles to shots.
7. **Section 1.2, the three decisions.** They are Thomas's, and your view will count.
8. **What I could not see at all:** every picture. The design promises "it stays clear who shot what". Only a built fight on all three courts can show that.
