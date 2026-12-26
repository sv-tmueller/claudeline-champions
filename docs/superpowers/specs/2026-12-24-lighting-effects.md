# Lighting and Effects

Milestone `lighting-effects`. Status: **revised on 2026-12-26 after a pre-review by Claude Fable 5.2, waits for Thomas's approval. Astra's review is still owed.** Nothing is built.

**Start:** only when the larger arenas, the three rebuilt courts and `realistic-arenas` are on `dev`. The nine realistic champions are there since 2026-12-25.

**Result for players:** every ability shows what it did and where. Realistic champions stand on the ground. It stays clear who shot what.

## Review status
**Astra's independent review of this design is still owed.** Astra had no usage left, so Thomas asked for a pre-review by Claude Fable 5.2 and wants Astra's review later, even if building has started by then. A pre-review is Claude reading Claude and does not replace Astra's.

- **Versions for Astra:** Fable read commit 0c2b086 on `design/lighting-effects`. The next commit on the branch has everything that changed because of it.
- **Pre-review of 2026-12-26:** ready after ten named changes, no blocker. The report is [FABLE-PRE-REVIEW.md](../../reviews/lighting-effects/FABLE-PRE-REVIEW.md). Its section 7 says where Astra should look first. The scripts it names are outside Git, in `claudeline-alpha-assessment/Lighting-Effects-Review/fable-pre-review/`, and mine are in `lead-check/` beside it.
- **All ten changes are in the text below,** four of them in another form:
  1. **The reflection is out,** not only limited. Fable measured it on test colours with full metal. No champion has that: the highest metal value painted in any of the nine is 0.46 of 1, because their colours were tuned for a game without reflections. On the real models the map made metal 21 to 37 steps of 255 brighter and everything else 23 to 31. That lightens the champion and does not look like metal.
  2. **The suggested rule for finding a circle's ability has a gap.** Durnhal casts Aegis Line on the tick his Bulwark Charge ends. Both circles then come in the step of one `castFired`, and the harmful one would be drawn as helping. The order of the events in the step tells them apart. The test holds this as a fourth case.
  3. **No check of the kits while loading.** The nine kits are fixed files, so the ability test covers them.
  4. **No frame time baseline before plan 1.** `effects=off` in the same build is the baseline.

Questions for Astra:
1. **Enemy orange on warm stone.** Measured on pictures of the old courts, today's orange is 96 or more from terracotta, copper and brass, where the repo asks for 80. A darker rim would be closer to copper than the orange is, so it is gone. Does the hue still merge to your eye?
2. **Is dropping the reflection right?** The alternative is to paint and tune all nine champions again for a game with reflections.
3. **The heavy shot limit.** Four abilities count as heavy only because of their size: Quillon's Snare Orb, Lumeth's Soothing Surge, Ondrel's Undertow and Ysmeer's Gravity Well. Wrenna's Heartseeker turns heavy with one Focus.
4. **Signs beside a realistic health bar,** which sits further north than a classic one.
5. **The circle's ability is worked out in the page.** Is that better than one more field on the sim's event, which would mean recording every recorded match again?
6. **Fog.** Is there another event that says more than the team may know? Fable checked the swing, the fused landing, the pulse, the teleport and the dash.
7. **Are 30 draw calls and 1 ms the right limits?**
8. **The rebuilt courts carry baked shading for today's sun.** This milestone adds no light and changes no court. Do you agree that they need no second look after it?

## Decisions for Thomas
1. **No effects online for now?** I recommend yes, and Fable agrees. A match with friends then looks plainer than a match against bots, until a later change to the server. The server hides an unseen attacker by sending its swing from the arena's centre, and it does not send every landing, so some effects would show in the wrong place or not at all.
2. **Drop the reflection on realistic champions?** I recommend yes. You chose "new light only for realistic champions". The ground shadow stays, the reflection goes, for the reason under "Review status". `lead-check/reflect.png` shows all nine with and without it. Real shining metal needs new textures from the Mac and goes to `docs/later.md`.
3. **Does "cannot be hurt" show?** I recommend yes, with the shield's rim. It is Skerrow's Vanish Step only, for half a second. The rim then always means: something takes the hits for this champion right now.

Decided by Thomas on 2026-12-24:
- Daylight. The three accepted courts keep their look.
- Effects by type for all nine champions, in Classic and Realistic. New light only for realistic champions.
- Individual effects per ability come later.

## Why
- Every shot is the same blue or orange ball. Swings, dashes, teleports, shields, heals and stuns show only the clip or a white flash.
- **16 of the 63 abilities have a ground hit that is never drawn.** It is spawned, applied and removed in one `step`, so the area views never see it. Examples: Ground Slam, Firecracker, Grounding Slam, Last Bastion, Lantern Burst, Dawnbloom. Two more show only part of it: Reed Fence, and Ysmeer's EX Comet for one tick at most.
- **Some hits stay invisible on purpose.** Circles reach through walls. When an unseen enemy's Last Bastion or Lantern Burst hits an ally, only the ally flashes, as today, because the circle would show where the enemy stands.

## Approaches
- **Chosen: effects by type, drawn as simple meshes from the sim's events.** Covers all nine at once, needs no download, and costs little. The glow is part of the shape.
- **Rejected: full-screen glow, wall shadows and an evening mood**, the UPSCALE look. Glow fades to white on our light floors. Wall shadows would look like the dark floor that means "your team can't see here". The courts would need a new review.
- **Later: one design per ability**, from the art direction. It has the most character, but is many times the work, and it can build on this.

## Effects, Classic and Realistic

| Type | What players see | Source in the sim |
| --- | --- | --- |
| Light shot | A dart with a bright core and a short trail, in the team colour | projectile |
| Heavy shot: 20 or more damage with any Focus bonus, or radius of 0.5 m or more | A round core with a halo and a longer trail | projectile |
| Swing | The swept wedge, fading | `meleeArc` |
| Instant circle: hits once and has no fuse | A clear edge and a short burst | `areaSpawned` for the place; the ability for harm or help |
| Lasting circle | Today's disc with a clear edge, and a soft pulse at each `areaTick` | area, `areaTick` |
| Fused circle | Today's filling circle, plus the burst when it lands | the drawn area, `areaTick` |
| Dash | A trail from the start, fading | `dashStarted`, `dashEnded` |
| Teleport | One mark where it left and one where it arrived; none if blocked | `teleport` |
| Shield, cannot be hurt | A rim around the champion while it holds | shield and invulnerable status |
| Heal | Small crosses rising from the healed champion | `heal` |
| Stun, silence | A sign beside the health bar; stun wins if both | status |
| Root, slow | A sign at the feet; root wins if both | status |
| Ground shadow, realistic champions only | A soft dark spot under each living champion, about as wide as its body | the drawn champion |

Impact rings, hit flashes, launch flashes, the aim preview and the orb stay as they are. There are no new lights, reflections, shadow maps or full-screen passes.

**Finding the ability behind an instant circle.** `areaSpawned` names the owner, the place and the radius, but not the ability, and the circle is gone before the page can look at it. The page has to work it out from the other events. Simple rules go wrong, so the ability test holds these cases:
- Aegis Line cast during Bulwark Charge: the later circle belongs to the dash and harms.
- Aegis Line cast on the tick that dash ends: two circles in one step, one helps and one harms.
- Dawnbloom: two circles with the same place, radius and tick. The first helps, the second harms.
- EX Comet: its circle comes when the shot ends, long after the cast.

## Fairness rules
- **The drawn edge is the sim's own radius and angle.** Whoever's body circle touches a drawn circle is hit, as today. A swing hits a champion whose centre is inside the angle, so a body can touch the side of the wedge without being hit. Do not widen the wedge for that. Swings and circles reach through walls and are drawn through them.
- **Filled means it harms, outline only means it helps,** for circles and shots. Dawnbloom does both and shows both. A shot that cannot hurt an enemy is an outline: Soothing Surge.
- Blue is your team, orange is the enemy, whoever the champion is. Deep blue stays the orb's. Signs are neutral and differ by shape, not colour.
- **Fog:** an effect starts only if the event is `delivered` **and** the caster is an ally or the team sees the point it starts from. `delivered` alone is not enough: it passes the swing of an unseen enemy that hits an ally, with the attacker's exact place. Then nothing new is drawn, and the ally flashes as today.
- **A circle never tells whether it hit somebody.** Pulses and bursts look the same with and without a hit. The sim's list of targets also names enemies the team cannot see, so no effect reads it.
- **A fused circle bursts if the team saw it on the tick before it landed.** Its `areaTick` is usually not `delivered`, because the area is gone by then. A circle removed by the round's end does not burst.
- What is attached to a champion vanishes with it. A dash trail never points to an unseen place. A shot's trail needs no such test, since a shot flies straight.
- **Health bars and their counters are drawn over every effect,** and no effect hides a ground warning. A sign takes its place from its champion's own bar and moves with it. Bars and signs of champions who stand close together can overlap, as bars do today. Nothing blinks and nothing fills the screen.
- The ground shadow is at most 15% black. That keeps the colour distance of 80 to unseen floor on all three courts.
- No effect announces an enemy cast earlier than today.

## Limits
- No change to `sim`, `bots`, `protocol`, `server` or `data/`. The same inputs give the same match.
- **One switch, `effects=off` in the address,** turns off everything in this milestone. It works in the production build like `graphics=realistic`, because the benchmark measures that build. It is in no menu and no setting.
- **No allocation per frame, and all existing limits stay.** The new files join the list that the allocation test counts, otherwise it would not see them. There are only about 100 bytes of room, so plan 1 first wires a single effect and runs that test. If a limit cannot hold, the plan stops and Thomas gets the measured number.
- **Full pools:** the edge of a harmful circle and a wedge are always drawn. A fading mark gives way first.
- **At most 30 more draw calls** than the same tick with `effects=off`, in the crowded fight below. That decides one batch per type instead of one mesh per effect.
- **On Thomas's Mac, without the frame limit: median and p95 frame time at most 1 ms higher,** in Classic and in Realistic. `npm run bench:realistic` plays the same match with effects on and off in turn, three runs each, and compares the middle ones. The match has a fixed seed, so it is the same fight.
- **The crowded fight,** for draw calls, allocation and pictures: a scripted 3v3, Ysmeer, Ondrel and Lumeth against Wrenna, Brimwick and Durnhal. Within half a second it shows at least 9 shots, 6 lasting or fused circles and 3 instant circles. Those are the highest numbers I saw in 24 bot matches.

## Done means
- [ ] Each type in the table shows in a match, in Classic and in Realistic, with a picture strip.
- [ ] A test plays every ability and EX of the nine and finds an effect of the right type at the right place and size, harming or helping. It includes the four cases above. Healing is tested on a hurt ally with health to recover, since any other heal shows nothing.
- [ ] Tests prove the fog rules, including a teleport and a dash into unseen floor, an unseen enemy's swing that hits an ally, fused circles landing seen and unseen, and a lasting circle over an unseen enemy that looks the same as an empty one.
- [ ] Rims, signs, ground shadows and running dash trails end with their champion's death or when it goes out of sight. A swing or burst that has landed fades out, in half a second at most. Shots and lasting circles live as long as the sim's. **Everything is cleared when the countdown before a round starts,** not when it ends.
- [ ] Ally and enemy effects stay distinct on all three courts, in Classic and Realistic. At full strength each of them has one opaque, unlit part, and a test holds it to the repo's colour distance of 80 from the floors, seen and unseen, and from terracotta, copper and brass. The test uses colours measured on pictures of the rebuilt courts. A new colour also joins the repo's list of client colours. Astra and Thomas judge pictures of the same, one set in a simulated red-green colour-blind view.
- [ ] With `effects=off`, one scene per court is drawn pixel for pixel like the last `dev` before this milestone, on the same machine. A test proves that effects on add no light and change no court material.
- [ ] The allocation and draw call limits hold. `npm run check` and `npm run build` pass.
- [ ] The command for the frame time limit is in the handoff, since only Thomas's Mac can measure it.
- [ ] A Mac playtest and `ASTRA-HANDOFF.md` are ready. Nothing reaches `dev` before Astra's review and Thomas's decision.

## Plans, in order
Each plan adds its own rows to the ability test and its own fog cases.

1. **effects-circles:** the switch, the shared pool, the ability behind a circle, the fog rules, and instant, lasting and fused circles. First, because it shows the hits that are invisible today and meets the allocation limits.
2. **effects-moves:** swings, dashes, teleports.
3. **effects-shots:** light and heavy shots with trails.
4. **effects-status:** rims, heal crosses, the four signs, the ground shadow.
5. **effects-proof:** the crowded fight on all courts, colours, speed, pictures, Mac playtest, handoff.

## Lead's calls, not Thomas's words
- Haste, wounds, bleeding and healing over time get no sign, to keep fights readable. Each tick of healing still shows its crosses.
- The numbers for heavy shots, draw calls and frame time are my proposals.
- An unseen enemy's hit on an ally shows only today's flash. A mark on the victim would be possible later.
- Signs are at least 0.3 m wide, about twice a counter pip. They are judged at the widest zoom on a 42 m arena, where that is about 9 pixels in a small window.

## Left to the builder
Names and files, exact shapes, fade lengths, opacities, the rule that finds a circle's ability, and how the layers above the floor are ordered.

## Not now
Effects online, individual ability effects, reflections and new champion textures, evening light, wall shadows, light from shots, camera shake, new sounds, flying weapon models, an effects setting in the menus, and any artwork.

## Review focus
- Effects must not leak what the team cannot see, or stay after their cause has ended.
- No allocation per frame, and everything is released when leaving a match.
