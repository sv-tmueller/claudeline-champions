# Combat Visual Language

Design for #514. It revises parts of [Lighting and Effects](2026-12-24-lighting-effects.md) (#495). Nothing is built.

**Result for players:** at a glance you know who owns an effect, what it does, how strong it is and where it hits. Every champion still looks like nobody else.

**In one line:** the rim belongs to the team, the middle belongs to the champion.

The rules have numbers (V1 to V52), so that later issues can name them. A tick is 1/60 s. A **lamp** is a real light in the scene. **Air** is everything that flies or floats: chips, sparks, petals, dust.

## The concept sheets

| Sheet | Shows |
| --- | --- |
| [1 Hargrim](2026-12-28-combat-visual-language/01-hargrim.webp) | Weight, broken stone, rubble, cracks |
| [2 Quillon](2026-12-28-combat-visual-language/02-quillon.webp) | Exact energy, trails, light in flight |
| [3 Lumeth](2026-12-28-combat-visual-language/03-lumeth.webp) | Healing, protection, help beside harm |
| [4 Brimwick](2026-12-28-combat-visual-language/04-brimwick.webp) | Explosion, sparks, soot that fades |
| [5 Ysmeer](2026-12-28-combat-visual-language/05-ysmeer.webp) | The fuse, the late landing, one lamp |
| [6 Four levels of strength](2026-12-28-combat-visual-language/06-ability-hierarchy.webp) | Basic, regular, EX, ultimate |
| [7 Ally and enemy](2026-12-28-combat-visual-language/07-team-comparison.webp) | The same effect from both sides, also without colour |
| [8 A crowded 3v3](2026-12-28-combat-visual-language/08-crowded-3v3.webp) | With and without the rules for a crowded fight |

Every sheet shows Classic and Realistic.

**What the sheets are:** artistic targets. They were drawn for this design in a separate page that is not in the repo. It uses the game's camera, sun, champions, clips and arena layout, and the radii of the kits.

**What they are not:** game screenshots. Three things differ from the game:
- The stone surface in Realistic is a stand-in. The accepted realistic courts are not public yet, so no sheet shows them.
- They are stills. The movement is described here, but nobody has seen it move.
- They leave out the yellow impact ring and the white hit flash. Both stay in the game as they are.

If a sheet and a rule disagree, the rule counts.

![The hierarchy sheet](2026-12-28-combat-visual-language/06-ability-hierarchy.webp)

## Art direction

**Real materials, honest movement, drawn signs.** Stone breaks like stone, sparks brake in the air, petals drift. On top lies a flat, clean sign that says what the sim does. The material may be beautiful. The sign must be right.

An effect has up to five layers and sometimes a lamp:

| Layer | What it is | Job |
| --- | --- | --- |
| 1. Sign | Edge, teeth or arcs, tint, clock, shot shell, rim | Says who, what and where. The same in Classic and Realistic |
| 2. Body | The champion's material: slabs, chart, petals, gate | Says which champion |
| 3. Core | The small bright heart of a shot or hit | Says where to look |
| 4. Air | Chips, sparks, petals, dust | Says how strong |
| 5. Mark | Cracks, soot, ripples on the floor | Says what just happened |
| Lamp | A short real light, Realistic only | Extra strength, never information |

- **V1.** The sign alone is enough to play. Take away layers 2 to 5 and the lamp, and no player loses a fact about the fight.
- **V2.** The sign is at full strength on its first frame. It never grows, slides or fades in.
- **V3.** The sign leaves first, then core and body, then air, the mark last. A sign that stays would claim a danger that is over.
- **V4.** Drawing order on the floor, from below: marks, tints and clocks, bodies, ally edges, enemy edges. So no body covers an edge, and no ally edge covers an enemy one.

## Signs: who, what, where

### Who

- **V5.** Your team is blue `#5cd6ff`, the enemy is orange `#ff8a5c`, as today, whoever the champion is. The colour sits on the edge, the tint, the shot's shell and the rim around a champion. A hit without an area shows it in one narrow fan of sparks along the shot.
- **V6.** Champion colours never change with the side, and never take the place of the team colour.
- **V7.** No champion colour comes closer than 80 to ally blue, enemy orange or the orb's deep blue `#2f4bff`. That is the repo's own colour distance. Three champions therefore leave a colour of their clothes out of their effects: Brimwick her orange, Durnhal and Ysmeer their blue.
- **V8.** The outer 0.27 m of a harmful circle, its edge and teeth, belongs to the team. Only champions, obstacles, bars, signs and thin air may cover it.

### What

| | Harms | Helps | Does both |
| --- | --- | --- | --- |
| Circle | Closed edge, teeth pointing in, tinted floor | Open arcs, free floor | Toothed and smooth arcs in turn |
| Shot | Filled shell | Hollow ring, trail of two open lines | Filled shell |
| Movement | Falls, breaks, bursts, shuts | Rises, opens | Its champion's own |
| Mark on the floor | Yes | Never | Never |

- **V9.** Harm and help differ by shape, so they differ without any colour (sheet 7, last row).
- **V10.** A shot that can hurt anyone is filled, even if it can also heal. Mend Bolt is filled, Soothing Surge is hollow.
- **V11.** A blue or orange line on the floor always means a hit area. A hit without an area gets no line and no tint, however big it looks: Grand Finale, Starshell, Sunspear and Lance burst in the air. A burst without a line is safe to stand beside.
- **V12.** Dashes and teleports are not hits. They leave a streak or a print of the champion's material with a thin team line, without closed edge, teeth or tint.
- **V13.** A rim around a champion is made of open arcs, because it helps. As decided in #495, it means: something takes the hits for this champion right now.

### Where

- **V14.** The outer limit of the edge is the sim's own radius and angle. Nothing is rounded up for beauty. A shot's shell has the shot's own radius.
- **V15.** Nothing that looks like an edge or a wave leaves the circle. A shock wave runs outward and stops at the edge. Rubble lands inside.
- **V16.** Measures, in metres on the floor:

| Part | Size |
| --- | --- |
| Harmful edge | 0.10 wide, teeth 0.17 deep (a tenth of the radius if that is less), one about every 0.46 |
| Helping arc | 0.14 wide, one about every 2.1, a fifth of that is gap |
| Dark line | 0.05 along the outer side of a harmful edge, 0.035 on an arc, inside the radius |
| EX line | 0.06 wide, 0.16 inside the teeth |

- **V17.** Every edge has a thin neutral dark line on its outer side. It keeps enemy orange readable on warm stone and in grey. When the camera is far, the dark line gives way before the colour does.
- **V18.** The tint is at most 30%, strongest at the edge and weaker toward the middle. An armed circle starts at 12%, and a filling disc is its clock, as today.

At the widest zoom on a 42 m arena, one metre is 20 to 28 pixels in a window of 1280 × 720. The edge is then 2 to 3 pixels wide, a tooth 3 to 5, an arc 3 to 4.

## Four levels of strength

| | Basic (M1) | Regular (M2, Space, Q, E, R) | EX | Ultimate (F) |
| --- | --- | --- | --- | --- |
| Feels | Crisp | Solid | Empowered | The payoff |
| Pieces of air | 6 | 40 | 60 | 160 |
| Drawn | Sign, one stroke or core, a few chips | Sign, body, some air | The regular shape, more of it, and the EX line | Everything, with a second beat |
| Sign gone after the hit | 12 ticks | 22 | 22 | 24 |
| Core, body and air gone | 12 ticks | 24 | 30 | 45 |
| Mark gone | No mark | 90 ticks | 120 | 180 |
| Lamp | Never | Never | 5 cd, 18 ticks | 8 cd, 30 ticks |

All numbers are upper limits.

- **V19.** The level comes from the slot and from EX, never from the damage. It changes how much is drawn and for how long. It never changes the edge, the team colour or the timing.
- **V20. EX is the same shape, doubled.** It keeps the regular silhouette and adds one thin inner line in the champion's bright colour, or a pair of fine lines along a shot's trail. The pair ends behind the shot's head, so the shot does not look wider than it hits. A player learns this once for all 18.
- **V21.** An ultimate has two beats: the hit, then an echo in the champion's own way, such as rubble landing, a last crackle or rising petals. The echo is only air and never looks like a second hit.
- **V22.** Light and heavy shots stay as #495 sorts them, by damage and radius. A heavy shot with a radius of 0.4 m or more has the round core. A narrow heavy shot such as Lance keeps the dart, with a longer core and trail, because a round halo would look wider than it hits. The level comes on top, so EX Comet is a dart with the EX pair.
- **V23.** While a lasting circle lives, its sign stays and its body moves calmly. Its pulse is one soft step of the body, not a new hit.

## Shared rules of movement and material

- **V24. Particles.** They fly on real arcs with a gravity of 9.8 m/s². Rubble stays under 1 m high, so it does not hide champions. Sparks start fast, brake hard and droop. Dust hugs the floor. Nothing swirls for decoration.
- **V25. Trails.** A trail shows the last 6 ticks of a light shot, 10 of a heavy one and at most 18 of an ultimate, so a faster shot has a longer trail. It narrows and fades toward the tail, and it starts where the team first saw the shot.
- **V26. Impact shapes.** Four families, and each champion keeps to one or two: **break** (slabs, cracks, bars), **burst** (star, sparks), **cut** (thin line along the attack), **swell** (rings, ripples).
- **V27. Direction.** A hit by a shot or swing opens along the attack. A circle opens from its middle. So you see where it came from, as far as the team saw it.
- **V28. Energy.** On our light floors, brightness turns to white and vanishes. Energy is therefore strong colour on a slightly darker seat, with a small bright core. White is the smallest part of any effect and always sits inside colour.
- **V29. Transparency.** Edges, shells and cores are opaque. Tint is at most 30%, soft air at most 45% at its thickest. Champions stay visible through all air.
- **V30. Movement.** Full speed on the first frame, then slower. Nothing builds up after the sim's event, since a late picture would lie about the time.
- **V31. Fading.** Realistic fades. Classic shrinks or snaps away in steps. Nothing blinks, nothing fills the screen, and no spot flashes more than three times a second.

## Classic and Realistic

- **V32.** The sign, the timing, the levels and the palette are identical. Only layers 2 to 5 change their finish.

| | Classic | Realistic |
| --- | --- | --- |
| Stone, metal, wood | Flat facets, one colour per piece | The court's stone, worn edges |
| Dust and smoke | Solid little puffs | Soft and shaded |
| Cracks, soot, ripples | Angular, one tone | Fine branches with a light broken edge |
| Light | Painted glow only | Painted glow, and up to two lamps |

## The nine champions

Each champion has three colours, one bright colour for cores and the EX line, and a material nobody else has. The colours come from their clothes and menu pictures.

| Champion | Colours | Bright | Material and shapes | Movement | Mark |
| --- | --- | --- | --- | --- | --- |
| **Hargrim**, the quarry foreman | Limestone `#cdbfa6`, iron `#3f444e`, foreman's red `#9e2b2b` | `#efe6d2` | Floor slabs that tilt up, rubble, chalk-white strokes. Break | Up in 3 ticks, down by weight, then still | Branching cracks |
| **Quillon**, the surveyor | Lacquer teal `#159982`, ivory `#f4ecd6`, old brass `#a9842f` | `#e9fbf4` | Straight thin lines with the tick marks of her rods, sextant rings. Cut | At full speed at once, never curls | A scored line with tick marks |
| **Lumeth**, keeper of the dawn | Dawn light `#f6efa0`, new leaf `#b1d942`, petal `#fff6dc` | `#fffbe6` | Lamplight, petals, crosses, open rings. Swell, and burst for Lantern Burst | Opens like a flower, everything rises | None |
| **Skerrow**, the cut shadow | Dusk violet `#665099`, ink `#241e33`, cold steel `#d9d2f0` | `#efeafb` | Thin crescents in pairs, torn ink cloth. Cut | Two beats close together, then gone | Two parallel scratches |
| **Ondrel**, the canal warden | Reed `#46864b`, peat `#4a3b28`, marsh mist `#cbd3ae` | `#eaf0d2` | Dark water, reeds that bend, uneven rings. Swell | Slow and heavy, sways | Wet floor that dries from the rim |
| **Brimwick**, the signal maker | Spark gold `#ffe27a`, carmine `#b3193f`, soot `#2b2725` | `#fff4e0` | Hair-thin sparks, paper scraps, powder smoke. Burst | A bang at once, then crackle, then falling paper | A star of soot |
| **Durnhal**, the brass gate | Brass `#a79b43`, pale enamel `#ece6d4`, iron `#4b5058` | `#f7efc4` | Gate bars, rivets, right angles. Break | Slams shut in 3 ticks and stands | The print of the gate |
| **Wrenna**, the highland courier | Heather `#b44b7a`, goose feather `#f3e7d3`, yew `#8a6b4a` | `#fbeef2` | Arrows and fletching, which stay stuck in the floor. Cut | One clean line, a short shiver at the end | Stuck arrows, then small holes |
| **Ysmeer**, the night astronomer | Star violet `#a99bff`, night `#2b2a6b`, gilt `#f0dc9c` | `#f0f1ff` | Star chart lines, four-pointed stars, orbits. Burst | The chart is complete when the fuse ends, then everything at once | The chart, burnt in |

- **V33.** No champion borrows another one's material. Smoke is Brimwick's, petals are Lumeth's, water is Ondrel's. A little dust from a broken floor is common to all.
- **V34.** Dark bodies, Ysmeer's night and Ondrel's peat, have a clear hue and lie only inside a living edge. Unseen floor is a neutral dark without an edge, so the two can be told apart.

## What the floor does

The floor answers, and then it heals. The arena itself never changes.

| Answer | Who | Rule |
| --- | --- | --- |
| Cracks, slabs, rubble | Hargrim, and bars for Durnhal | Slabs are back in the floor after 26 ticks |
| Dust | Everyone who hits stone hard | Low, inside the circle |
| Sparks | Brimwick, Durnhal's metal | Go out in the air |
| Scorch | Brimwick, Ysmeer | Thin rays, soft middle |
| Ripples | Ondrel | While the circle lives |
| Scores, holes | Quillon, Skerrow, Wrenna | Thin, along the attack |

- **V35.** Only harm leaves a mark, and only regular abilities and up.
- **V36.** A mark has no edge, no team colour and no tint. A wide mark darkens the floor by at most 15%, which is #495's limit for the ground shadow. Only lines thinner than 0.15 m may be darker. So a mark never looks like a danger or like unseen floor.
- **V37.** Rubble that has come to rest counts as a mark and is gone by tick 90.
- **V38.** At most 12 marks lie at once. The oldest one fades first. All marks are cleared when the countdown before a round starts.
- **V39.** Marks lie under everything else, also under the unseen-floor layer. They darken with the floor, block nothing and never touch the arena's own model.

## Lamps

**Light is a material, not a reward.** Four champions work with light: Quillon, Lumeth, Brimwick and Ysmeer. The other five never get a lamp, also not for an ultimate. Their strength is weight, steel, water, brass and arrows.

- **V40. Who.** The ultimates Sunspear, Dawnbloom, Grand Finale and Supernova. An EX of Brimwick or Ysmeer may have one where it hits an area. Basic and regular abilities never. Only Sunspear carries its lamp in flight.
- **V41. How long.** Up within 2 ticks, full for at most 4, out by tick 18 for an EX and tick 30 for an ultimate. Sunspear's lamp lives as long as the shot is seen.
- **V42. How far.** One metre more than the circle's radius, at most 5 m. For a shot 4 to 4.5 m. It hangs 1.2 m above the floor. At most 8 cd for an ultimate and 5 cd for an EX. No shadows.
- **V43. Colour.** Quillon `#c8f4e8`, Lumeth `#fff0b0`, Brimwick `#ffe0a0`, Ysmeer `#c9c0ff`. Never a team colour: a lamp says nothing about sides.
- **V44. Overlap.** At most two lamps at once. If both are busy, or the last one started less than 20 ticks ago, the new effect gets the painted glow instead. Nothing is queued or replaced.
- **V45. Fallback.** Every effect is finished without its lamp, with a painted glow on the floor. Classic always looks like that. So does Realistic in a crowded fight, and everywhere if the lamps miss their limits. Sheets 2 and 5 show both.
- **V46. Limits for keeping them.** Two lamps cost at most 0.4 ms of the 1 ms that all effects have, in the median and the p95. At the lamp's peak, at least 99% of the floor inside its reach stays 80 or more from both team colours. If a limit fails, go down to one lamp, then to none.

The two lamps are in the scene from loading on, at strength 0, and only their strength changes. A lamp added during a fight makes the browser build new shaders, and that frame stutters.

## Fairness

- **V47. No earlier warning.** No effect, lamp or mark appears before the event that the game shows today. A fuse has no lamp. The falling star is seen only over a circle that is already drawn.
- **V48. Fog.** Every layer follows the game's [vision rules](../../design/rules.md#14-vision-fog-of-war).
  - Live shots and circles follow the team's current sight marks (`projectileMarks` and `areaMarks`), even if the team missed the spawn event. A living ally within reach of an enemy circle sees its edge and clock even behind a wall. Show them at once, with the time left on the fuse. Cut the live effect as soon as sight is lost, including any travelling lamp. Start the trail afresh when the shot comes back into sight.
  - For a separate event such as a swing or a pulse, #495's rule holds. The event must be `delivered` and either the caster is an ally or the team sees the point it starts from. The two exceptions stay too. A fused circle bursts if the team saw it one tick earlier, and EX Comet bursts from the spawn the team saw. A lamp or mark can start only with an effect the team may see.
  - No layer shows whether a circle hit somebody. Crosses show only heals the team may see.
  - A lamp shines through walls, since it casts no shadow, but only from an effect the team sees. It never makes an unseen champion visible, because that champion is not drawn.
  - A mark in unseen floor stays as it was when the team last saw it, and fades on time. No new mark appears there.
- **V49. Health bars.** Bars, their counters and the signs beside them are drawn over everything. No air is thicker than 45%, so names and bars need no extra background.
- **V50. Colour-blind players.** Harm, help, EX and levels work without colour. Ally and enemy differ by colour, and blue is also the lighter one in grey. No rule may rely on telling two champion colours apart.

## A crowded 3v3

What can hurt you stays. What decorates goes.

**Order, from what always stays to what goes first:**
1. Bars, signs, unseen floor, harmful edges, clocks, shot shells. Never reduced.
2. Helping arcs, rims, enemy tint.
3. Enemy bodies.
4. Ally bodies.
5. Air, ally before enemy.
6. Marks.
7. Lamps.

**How full is it?** Every effect that your screen draws counts: basic 1, regular 2, EX 3, ultimate 5. Marks do not count.

| Points | Name | What changes for new effects |
| --- | --- | --- |
| 0 to 9 | Calm | Nothing |
| 10 to 15 | Busy | Ally air is halved. Regular abilities leave no marks. Only one lamp |
| 16 and more | Crowded | No air and no lamps. Ally bodies shrink to one sign of their champion. Tint goes from 30% to 18%. Only ultimates leave marks |

- **V51.** The level is chosen when an effect starts and can only go down while it lives, so nothing pops back. An effect that starts over your own champion, or mostly over another living effect, is drawn one level calmer. Ultimates keep their body in every level.
- **V52.** Only drawn effects count. If unseen effects counted, a calmer screen would betray a hidden fight.

**Where the numbers come from.** In 449 bot matches of 3v3, 693 minutes of rounds, a team saw 3 points in the median, 13 at p95, 17 at p99 and never more than 32. So 88% of the time is calm, about 10% busy and 2% crowded. Players may crowd together more than bots, so the limits are a start and experiment 6 checks them. Sheet 8 shows 41 points on purpose, more than any of these matches had.

## Performance

| | Limit | Compared with #495 |
| --- | --- | --- |
| Frame time | Median and p95 at most 1 ms more than `effects=off` on Thomas's Mac, lamps included, Classic and Realistic | Same |
| Draw calls | At most 30 more than `effects=off` in the crowded fight. Target 12 | Same limit |
| Allocations | None per frame. All pools are filled while loading | Same |
| Download | None. At most one picture of 1024 × 1024, drawn by code while loading | Same |
| Lamps | 2 in Realistic, 0 in Classic | **New** |
| Air | 512 pieces in all, 160 of them lit stones. Soft pieces at most 1.5 m wide | New limit |
| Slabs | 48 | New limit |
| Marks | 12 | New limit |
| Signs | 32 shots, 24 circles and wedges | New limit |

When a pool is full, the oldest piece gives way. If there is still too much, marks go first, then air, then bodies. A harmful edge, a wedge and a shell always get a place.

The target of 12 is one batch each for marks, tints, bodies, edges, shells with trails, rims, hard air, soft air, lit stones, slabs, signs with crosses, and ground shadows. It is an estimate.

## Targets and facts

**Only the first table is verified.** It was checked on 29 December 2026 in a separate page and in scripts outside the repo, on an Apple M5 Pro with three.js 0.186.1. It does not prove anything about the game with effects, because they do not exist yet.

| Checked | Result |
| --- | --- |
| Ally blue to enemy orange | 243. Simulated: 178 protan, 168 deutan, 295 tritan |
| Champion colours to ally, enemy and orb | 93 or more everywhere. Closest: spark gold and brass to orange |
| Floors without a lamp, four places each: the three accepted courts, Classic, the stand-in | 99% of pixels are at least 116 from blue and 95 from orange. Single pixels go down to 74 from orange, hence V17 |
| The same floors under a lamp of 8 cd in the four lamp colours | 99% are at least 98 from blue and 91 from orange. Single pixels go down to 55 from orange |
| Two lamps in a Realistic scene with six champions | 0.2 ms at 3456 × 1944, nothing measurable at 1920 × 1080. The cost is there even at strength 0 |
| Four lamps, same scene | 0.4 to 0.5 ms at 3456 × 1944 |
| 512 soft pieces up to 1.35 m wide | 0.1 to 0.2 ms at 3456 × 1944 |
| First lamp added to a running scene | New shaders, one frame of 19 ms. Changing its strength later: none |
| How often two lamps are enough, counting every EX of the four | An effect wants a lamp 8 times a minute, and one in five comes less than 20 ticks after the last. A third at the same time: 0.05% of the time |
| 512 pieces of air | Enough 99.96% of the time in the bot matches |

**Known from earlier work, not checked again:** the crowded fight of #495, the pixel sizes at the widest zoom from Astra's review, and about 100 bytes of room in the allocation test.

**Artistic targets, not verified:** everything on the sheets, all movement, all fade times, the look on the real courts, the number of draw calls, and that real people read it as intended.

## What this changes in #495

**Stays:**
- Daylight and the look of the three courts. No reflections, no shadow maps, no full-screen passes, no evening light.
- One set of rules for all nine champions, worked out from the sim's events. No change to `sim`, `bots`, `protocol`, `server` or `data/`.
- Blue and orange, the sim's own edges, filled for harm and open for help.
- All fog rules, the rule that a circle never tells whether it hit, and clearing at the countdown.
- Light and heavy shots, the rim, the crosses, the signs for stun, silence, root and slow, the ground shadow, impact rings, hit and launch flashes, the aim preview, the orb.
- Bars over every effect, a fading mark gives way first, the switch `effects=off`, 30 draw calls, 1 ms, no allocation per frame.
- No effects online for now.
- The bright edge without a darker orange rim, as Astra asked.

**Changes:**

| #495 says | Now | Why |
| --- | --- | --- |
| No new lights. "Light from shots" is not now | Up to two lamps in Realistic, for four champions. In flight only Sunspear | An ultimate should be felt beyond its circle. Two lamps cost 0.2 of the 1 ms, and nothing depends on them |
| A test proves that effects add no light | Classic: still none. Realistic: exactly two lamps. With `effects=off` they are not in the scene, so its picture stays pixel for pixel the same | Follows from the lamps |
| The courts need no second look | They need one with lamps on, in all three | Astra's answer rested on "no light is added" |
| Everything landed is gone after half a second | True for all signs, and for everything up to EX. An ultimate's air may take 45 ticks. Marks may take up to 180 | An ultimate needs its second beat. Marks have no edge and no team colour, so they claim no danger |
| Filled harms, outline helps | Same, and harm gets teeth, help gets open arcs | A tint alone is weak on light stone and in a full fight |
| One bright edge | Same edge, with a neutral dark line inside the radius | Single floor pixels come within 74 of orange. The line is not the dark orange rim that was dropped, which was close to copper |
| Every heavy shot has a round core with a halo | Only the wide ones. Narrow ones keep the dart | A halo would look wider than the shot hits |
| One look per type, designs per ability later | The type gives the sign. The champion gives body, air and mark | This is the art direction that #495 waited for |

**Astra's open findings** on #495 stay with #495: the landing of EX Comet, the size of the signs and the matched benchmark. This language fits them: EX Comet bursts once, on its own pulse, and a trail starts where the shot was first seen (V25).

**Order:** #495 can be built first. Its effects take their signs from this document. Bodies, marks and lamps come later, each in its own issue.

### Needs an experiment before it is built

| # | Question | Good if | If not |
| --- | --- | --- | --- |
| 1 | Do lamps work on the real courts, with their baked shading? | V46 holds, and unseen floor under a lamp stays clearly darker than seen floor | One lamp, then none |
| 2 | Do all layers fit in the draw calls? | At most 30 more in the crowded fight | Merge hard and soft air, then drop slabs |
| 3 | Does it fit in about 100 bytes per frame? | The allocation test passes with one full effect | Stop and show Thomas the number, as in #495 |
| 4 | How long does drawing the 1024 × 1024 picture take while loading? | Under 50 ms | Half the size |
| 5 | Do slabs look like the court's own stone? | Thomas accepts a picture on each court | Cracks and rubble only |
| 6 | Are 10 and 16 points right for people? | Thomas never loses sight of their champion in a full 3v3 | Lower the limits |
| 7 | Do teeth, arcs and the EX line read at the widest zoom, also with colour blindness? Is night or peat ever taken for unseen floor? | Someone who has not read this names harm, help, EX and unseen floor correctly | Wider teeth and lines, lighter bodies |
| 8 | Does the movement feel right? | Thomas accepts Quarry Break and Supernova in motion | Change the times inside the limits |
| 9 | Does the yellow impact ring fit beside the new hits? | It does not look like a hit area | A separate decision, since #495 keeps the ring |

## Rules for the next designs

Every later design starts from V1 to V52. To break one, it names the number and the reason, and Thomas decides.

### Casting: windup, release, interruption

- Before the release there is no edge, tint, EX line, lamp or mark. The circle of a fused ability starts with the area, as today.
- A windup is made of the champion's material, at the hands or the weapon, inside the champion's own outline plus 0.5 m.
- It shows only on a champion the player can see, and vanishes with it.
- It tells the enemy nothing the clip does not tell today: not that it is an EX, not where it will land. More warning would be a gameplay change and needs Thomas's decision.
- An interrupted cast ends within 12 ticks and leaves nothing. It must not look like a release.
- Its air counts as basic: at most 6 pieces.

### One ability

A design for an ability answers these questions, in this order:

1. **Sign:** which sim events, which shape, harm, help or both?
2. **Level:** basic, regular or ultimate? What does its EX double?
3. **Body:** which material from the champion's row, which impact family?
4. **Air:** how many pieces, within the level's limit?
5. **Mark:** which one, or none?
6. **Lamp:** only if V40 allows it. How does it look without?
7. **Times** in ticks, within the level's limits.
8. **Fog:** what does a team see that cannot see the caster?
9. **Crowded:** which one sign of the champion is left?
10. **Pictures:** Classic and Realistic, ally and enemy, calm and crowded.

It is ready when a person can tell the ability from the champion's other six, and the champion from the other eight, in a still picture without names.

## Not now

Building any of this, playable prototypes, changes to gameplay, balance, sim or network, the detailed movements of casting, designs for all 63 abilities and 18 EX, new champion models or arenas, lasting damage to arenas, sound, camera shake, effects online, and building #495 or its open review findings.
