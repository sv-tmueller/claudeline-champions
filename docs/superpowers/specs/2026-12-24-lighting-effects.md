# Lighting and Effects

Milestone `lighting-effects`. Thomas chose daylight and this scope on 2026-12-24. Astra checks this design, then Thomas approves it. Nothing is built.

**Start:** only when `realistic-champions` and `realistic-arenas` are on `dev`.

**Result for players:** every ability shows what it did and where. Realistic champions look like metal and cloth and stand on the ground. It stays clear who shot what.

## Why
- Every shot is the same blue or orange ball. Swings, dashes, teleports, shields, heals and stuns show only the clip or a white flash.
- **16 of the 63 abilities have a ground hit that is never drawn.** It is spawned, applied and removed in one `step`, so the area views never see it. Examples: Ground Slam, Firecracker, Grounding Slam, Last Bastion, Lantern Burst, Dawnbloom. Two more show only part of it: Reed Fence, and Ysmeer's EX Comet for one tick at most.
- Realistic armour has metal maps, but nothing to reflect, so it looks dull.

## Decisions by Thomas
- Daylight. The three accepted courts keep their look.
- Effects by type for all nine champions, in Classic and Realistic. New light only for realistic champions.
- Individual effects per ability come later.

## Approaches
- **Chosen: effects by type, drawn as simple meshes from the sim's events.** Covers all nine at once, needs no download, and costs little. The glow is part of the shape.
- **Rejected: full-screen glow, wall shadows and an evening mood**, the UPSCALE look. Glow fades to white on our light floors. Wall shadows would look like the dark floor that means "your team can't see here". The courts would need a new review.
- **Later: one design per ability**, from the art direction. It has the most character, but is many times the work, and it can build on this.

## Light, realistic champions only
- **Reflection:** one small soft-sky map, made at startup without a download, set on the realistic champions' materials only. Courts, classic champions and online keep today's light.
- **Ground shadow:** a soft dark spot under each living realistic champion, about as wide as its body. It is clearly lighter than unseen floor and disappears with its champion.
- No new lights, shadow maps or full-screen passes.

## Effects, Classic and Realistic

| Type | What players see | Source in the sim |
| --- | --- | --- |
| Light shot | A dart with a bright core, team colour, darker rim and short trail | projectile |
| Heavy shot: 20 or more damage with any Focus bonus, or radius of 0.5 m or more | A round core with a halo and a longer trail | projectile |
| Swing | The swept wedge, fading | `meleeArc` |
| Instant circle | A clear edge and a short burst | `areaSpawned` for the place; the kit for harm or help |
| Lasting circle | Today's disc with a clear edge, and a soft pulse when it hits | area, `areaTick` |
| Fused circle | Today's filling circle, plus the burst when it lands | the drawn area, `areaTick` |
| Dash | A trail from the start, fading | `dashStarted`, `dashEnded` |
| Teleport | One mark where it left and one where it arrived; none if blocked | `teleport` |
| Shield | A rim around the champion while a shield holds | shield status |
| Heal | Small crosses rising from the healed champion | `heal` |
| Stun, silence | A sign beside the health bar; stun wins if both | status |
| Root, slow | A sign at the feet; root wins if both | status |

Impact rings, hit flashes, launch flashes, the aim preview and the orb stay as they are.

## Fairness rules
- **The drawn edge is the sim's own radius and angle.** Whoever's body circle touches a drawn circle is hit, as today.
- **Filled means it harms, outline only means it helps.** Dawnbloom does both and shows both.
- Blue is your team, orange is the enemy, whoever the champion is. Deep blue stays the orb's. Signs are neutral and differ by shape, not colour.
- **Fog:** an effect starts only if the event is `delivered` **and** the caster is an ally or the team sees the point it starts from. `delivered` alone is not enough: it passes the swing of an unseen enemy that hits an ally, with the attacker's exact place. Then nothing new is drawn, and the ally flashes as today.
- **A fused circle bursts if the team saw it on the tick before it landed.** Its `areaTick` is usually not `delivered`, because the area is gone by then. A circle removed by the round's end does not burst.
- What is attached to a champion vanishes with it, and a trail never points to an unseen place.
- No effect covers a health bar, its counters or a ground warning. Nothing blinks and nothing fills the screen.
- No effect announces an enemy cast earlier than today.

## Limits
- No change to `sim`, `bots`, `protocol`, `server` or `data/`. The same inputs give the same match.
- Fixed pools, no allocation per frame. All existing allocation limits stay.
- At most 30 more draw calls than the same tick without the effects, in a crowded 3v3.
- On Thomas's Mac, without the frame limit: median and p95 frame time at most 1 ms higher, in Classic and in Realistic.

## Done means
- [ ] Each type in the table shows in a match, in Classic and in Realistic, with a picture strip.
- [ ] A test plays every ability and EX of the nine and finds an effect of the right type at the right place and size. Healing is tested on a hurt ally, since a heal that restores nothing shows nothing.
- [ ] Tests prove the fog rules, including a teleport and a dash into unseen floor, an unseen enemy's swing that hits an ally, and fused circles landing seen and unseen.
- [ ] Rims, signs, ground shadows and running dash trails end with their champion's death or when it goes out of sight. A swing or burst that has landed fades out, in half a second at most. A round reset clears everything. Shots and lasting circles live as long as the sim's.
- [ ] Ally and enemy effects stay distinct on all three courts, in Classic and Realistic. A test holds the body or the rim of each to the repo's colour distance of 80 from the average floor, terracotta and copper, seen and unseen. Astra and Thomas judge pictures of the same, one set in a simulated red-green colour-blind view.
- [ ] With effects hidden, the courts are drawn pixel for pixel as before, apart from the champions and their ground shadow.
- [ ] The allocation and draw call limits hold. `npm run check` and `npm run build` pass.
- [ ] `npm run bench:realistic` has a crowded fight with effects on and off. The command for the frame time limit is in the handoff, since only Thomas's Mac can measure it.
- [ ] A Mac playtest and `ASTRA-HANDOFF.md` are ready. Nothing reaches `dev` before Astra's review and Thomas's decision.

## Plans, in order
1. **effects-ground:** the shared pool, instant, lasting and fused circles, swings, dashes, teleports. First, because it shows the hits that are invisible today.
2. **effects-shots:** light and heavy shots with trails.
3. **effects-status:** shield rims, heal crosses, the four signs.
4. **champion-light:** reflection and ground shadow.
5. **effects-proof:** crowded fights on all courts, colours, fog, speed, pictures, Mac playtest, handoff.

## For Astra to check
- **Enemy orange on warm stone.** Quarry's terracotta and the Lockworks' copper are close to it. The darker rim should separate them.
- **Metal brightness.** The reflection must not make a highlight that looks like a shot.
- **The heavy shot limit.** Four abilities count as heavy only because of their size: Quillon's Snare Orb, Lumeth's Soothing Surge, Ondrel's Undertow and Ysmeer's Gravity Well. Wrenna's Heartseeker turns heavy with one Focus.
- **Signs beside a realistic health bar**, which sits further north than a classic one.

## Lead's calls, not Thomas's words
A fresh reviewer read this design as its builder. The answers are in the text above and here.
- Courts get no reflection, although their copper and bronze would gain from it. It would change what Astra accepted.
- Haste, wounds, bleeding and healing over time get no sign, to keep fights readable. Each tick of healing still shows its crosses.
- The numbers for heavy shots, draw calls and frame time are my proposals.
- **No effects online yet.** The server hides an unseen attacker by sending its swing from the arena's centre, and does not send every landing. Effects there need a change to the server or its messages first.
- An unseen enemy's hit on an ally shows only today's flash. A mark on the victim would be possible later.

## Left to the builder
Names and files, mesh or instancing, exact shapes, fade lengths, opacities, and how the layers above the floor are ordered.

## Not now
Effects online, individual ability effects, evening light, wall shadows, light from shots, camera shake, new sounds, flying weapon models, an effects setting, larger arenas, and any artwork.

## Review focus
- Effects must not leak what the team cannot see, or stay after their cause has ended.
- No allocation per frame, and everything is released when leaving a match.
