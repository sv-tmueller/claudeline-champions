# Game rules and controls

Status: v1 rules, pre-implementation
Source of truth for numbers: [design spec](../superpowers/specs/2026-10-01-claudeline-champions-design.md), sections 4, 5, 6 and 10
Companion document: [arena design principles](arenas.md)

This document defines how a match plays and how it is controlled. The sim, the client and the bots implement it. Champion kits and arena layouts are not covered here.

## 0. How to read the numbers

- `[spec]` marks a value copied from the design spec. It does not change here.
- `[tuned]` marks a value this document chose, either inside a range the spec gives or where the spec is silent. These values may move in balance passes.
- The sim counts time in integer ticks at 60 Hz (`TICK_RATE = 60`, `DT = 1 / 60`). Seconds in this document convert to ticks once, at match creation: `ticks = seconds * 60`.
- Where this document and the issue acceptance criteria seem to disagree, the spec governs. One such case is in section 3.2.
- Difficulty tiers for bots (easy, normal, hard) change only reaction delay,
  aim error and dodge probability. They do not change any rule in this
  document `[spec]`. In a match against bots each team has its own tier: the
  champion screen offers the three tiers as "Ally bots" and as "Enemy bots",
  both normal by default, and the address picks them (`?difficulty=` for the
  enemy bots, `?allydifficulty=` for the ally bots, which play the enemy tier
  without it) `[tuned]`. In a 1v1 (section 9) there are no ally bots, so "Ally
  bots" is greyed. A room has one tier for all its bots.

## 1. Match and round flow

A match is a state machine: `warmup -> round -> roundEnd -> (warmup | matchEnd)` `[spec]` (amended 2026-12-26 by the larger arenas design).

| Phase | Length | What happens |
|-------|--------|--------------|
| Warmup | 3 s (180 ticks) `[spec]` | The countdown before every round: champions stand at their spawn points. They can aim; movement and casting are locked. |
| Round | 90 s (5400 ticks) `[spec]` | Normal play. The round timer counts down from 90 s. |
| Sudden death | 30 s of shrinking, then a hold | Starts when the round timer reaches 0. See section 1.1. |
| Round end pause | 3 s (180 ticks) `[spec]` | Starts on the tick a round is decided. Then the reset happens and the countdown starts, or the match ends. |
| Match end | n/a | The match is over once a team has 3 round wins and the round end pause has finished. |

Notes on the flow:

- Every round starts with the warmup, the 3 s countdown, round 1 and every later one `[spec]`. Between rounds there are 3 s of round end pause and then 3 s of countdown. The round number goes up when the countdown ends, and the round clock shows the full time until then.
- During the round end pause, movement and casting are locked. Projectiles and areas are removed on the tick the round is decided, an armed fused area (section 2.7) included. No damage, healing or status effect is applied during the pause `[tuned]`.
- The match has no cap on the number of rounds. Draws score nothing, so a match can run longer than five rounds.

### 1.1 Sudden death

- When the round timer expires, a ring centred on the arena starts to shrink.
- The ring radius goes linearly from 25.2 m to 3 m over 30 s (1800 ticks) `[spec]` (amended 2026-12-26, larger arenas). That is 37/3000 m per tick, 0.74 m/s. The small test arenas start at 18 m.
- A champion outside the ring takes 10 damage per second `[spec]`. The sim applies this every tick as 10 / 60 damage.
- "Outside" means the centre of the champion circle is farther from the ring centre than the current radius `[tuned]`. The champion radius is 0.5 m `[spec]`.
- After 30 s the ring holds at 3 m until the round is decided `[spec]`. There is no further time limit.
- Ring damage ignores shields and gives no energy to anyone `[tuned]`. The invulnerable status blocks it. It never fills the recoverable band, so what it takes cannot be healed back (section 5).
- The ring values (`startRadius`, `endRadius`, `damagePerSecond`) are stored per arena in the arena definition. The values are 25.2, 3 and 10 (amended 2026-12-26, larger arenas), and 18, 3 and 10 on the small test arenas.

### 1.2 What resets between rounds

At the end of the round end pause, before the countdown of the next round, the sim does this `[spec]`:

- Every champion is fully healed to its max health, and its recoverable band (section 5) is emptied.
- Every cooldown is reset to 0.
- Energy is set to 0.
- Every champion respawns at its team's spawn point.

The sim also does this `[tuned]`:

- Every status is removed.
- A cast in progress is dropped.
- The round timer is set to 90 s and the ring is removed.
- With the energy orb on, the orb is up again, untaken (section 3.3).
- A kit's on-hit counter is set to 0 (section 2.6).

Round wins are the only thing that carries over.

### 1.3 Win conditions and draws

- A team wins a round when every enemy champion is dead `[spec]`.
- A team wins the match when it reaches 3 round wins `[spec]`. The value is the `roundsToWin` field of `MatchConfig`.
- Draw rule `[spec]`: if both teams lose their last living champion on the same tick, the round is a draw. Nobody scores. The next round starts after the normal round end pause and the countdown.
- Dead champions stay dead until the round ends. There is no respawn during a round. A dead champion does not collide with anything and cannot be hit `[tuned]`.
- There is no win by timer. If both teams are alive when the timer expires, sudden death decides the round.

### 1.4 Vision (fog of war)

Fog of war is decided in the fog of war design (`docs/superpowers/specs/2026-12-07-fog-of-war-design.md`) and built in packages. The sim answers the question the rest needs, "what does a team see". The local client hides what the human's team does not see, darkens the floor it does not see and marks where an enemy was last seen (section 7, section 8; the local game, F3 and F4); the bots and the online path follow in the later packages `[tuned]`.

- **The rule.** A point is seen by a team when any living champion of the team has a clear segment from its centre to the point. Clear means the segment touches no obstacle with `blocksProjectiles`; a tangent counts as blocked and the arena boundary does not matter. It is the sim's line of sight: the centre segment against the obstacles a projectile stops on, so the answer is the same as `hasLineOfSight`. A projectile's own path is stricter, since it sweeps its radius. There is no range limit, and a dead champion gives no sight `[tuned]`.
- **What is tested.** A champion, a projectile or an area of the other team is seen by its centre. An area of the other team is also seen when a living champion of the team is within reach of it, the area's radius plus the champion radius (the reach at which the area applies its effects), whatever hides its centre. A team always sees its own champions, projectiles and areas, and a dead champion of the other team is tested by its position like a living one `[tuned]`.
- **Symmetry.** The segment from A to B is the segment from B to A, so a lone champion sees an enemy exactly when that enemy sees it back `[tuned]`.
- **When the fog applies.** Only in the `round` phase of a match with match flow. In free play (no `state.match`), in the warmup (the countdown before every round), in the round end pause and after the match everything is seen. The sudden death ring is public and reveals nothing `[tuned]`.
- **The map is public.** Obstacles, spawn points, the ring and the orb point are not hidden, and neither are the scores, the deaths and the orb pickups.

## 2. Abilities

### 2.1 Slot layout

| Slot | Button | Role |
|------|--------|------|
| M1 | Left mouse | Basic attack |
| M2 | Right mouse | Secondary attack |
| SPACE | Space | Mobility |
| Q | Q | Utility |
| E | E | Offense |
| R | R | Defense |
| F | F | Ultimate |

`[spec]` The roles follow the Bloodline layout from the spec: Q, E and R are utility, offense and defense.

### 2.2 EX variants and the ultimate

- Holding Shift with a slot casts that slot's EX variant, where the kit defines one `[spec]`.
- Each kit defines exactly two EX variants `[spec]`. They sit on two of the slots M1, M2, SPACE, Q, E and R `[tuned]`. The ultimate has no EX variant.
- An EX variant costs 25 energy `[spec]`.
- The ultimate is on F and costs 100 energy `[spec]`.
- Shift with a slot that has no EX variant is ignored, and the normal ability casts `[tuned]`.
- If energy is below the cost of the EX variant, the cast is rejected. It does not fall back to the normal ability `[tuned]`. The client plays a "not enough energy" cue.
- Energy is paid when the cast starts, not when the windup ends. An interrupted cast does not refund energy `[tuned]`.

### 2.3 Cooldowns and casting

- Every ability has a cooldown in ticks, a windup in ticks (0 for instant), a movement rule during the windup and a list of effects `[spec]`.
- There is no global cooldown `[spec]`. Using one slot never puts another slot on cooldown.
- The cooldown starts when the cast starts, and it keeps counting down during the windup `[tuned]`.
- An EX variant and the normal ability of the same slot share one cooldown `[tuned]`.
- Casting is blocked `[spec]`:
  - while another windup is in progress,
  - while the champion is stunned,
  - while the champion is silenced. This includes the mobility slot.
- Casting is also blocked while the champion is dead, during warmup and during the round end pause, while the slot is on cooldown, and while energy is too low `[tuned]`.
- A rooted champion cannot start a cast of an ability that contains a `dash` effect. The cast is rejected and costs nothing `[tuned]`.
- If root lands during the windup of such a cast, the cast continues, but its `dash` effect is skipped. The cast's other effects still apply `[tuned]`.
- A `teleport` effect stays allowed under root `[tuned]`.
- Buttons are held, not pressed once. On every tick where a button is held and its slot is ready, the cast starts `[tuned]`. Holding M1 repeats the basic attack.
- If several slots are ready on the same tick, one cast starts. The order is F, R, E, Q, SPACE, M2, M1 `[tuned]`. While the preview key is held (section 6) the client sends no slot button, so no cast starts, and it previews the first slot in that order among those held `[tuned]`.
- Effects fire when the windup ends. They use the aim position from that tick `[tuned]`.

### 2.4 Windup and movement rules

Every ability picks one movement rule for its windup `[spec]`:

| Rule | Effect during the windup |
|------|--------------------------|
| free | The champion moves at its normal speed. |
| slowed | The champion moves at 50 percent of its current speed `[tuned]`. This multiplies after slow and haste. |
| locked | The champion cannot walk. Its walking velocity is zero. |

A windup is interrupted when `[tuned]`:

- the champion is stunned,
- the champion dies,
- the round is decided.

Silence, root, slow and knockback do not interrupt a windup. Root skips only the `dash` effect of a cast that is already winding up, as described in section 2.3. Knockback still moves a champion with a locked windup, because it is an outside impulse and not walking.

An interrupted cast fires no effects. Its cooldown stays running and its energy cost is not refunded.

### 2.5 The self-cast rule

When a cast fires a projectile that has ally effects, and the aim position of that tick lies within the caster's own circle (a distance of at most 0.5 m from the caster's centre, the boundary included), the projectile does not spawn. Its ally effects land on the caster instead `[spec]`.

- A heal, and each pulse of a heal over time, restores 60 percent of its amount `[tuned]`. The other ally effects, such as a shield or a haste, land in full.
- The effects meant for enemies do nothing, because no projectile exists to meet one.
- Energy is unchanged: healing yourself gives nothing (section 3.1), and the cast pays no more than any other cast of that slot.
- A wound status, which cuts healing, multiplies the reduced amount: the self-cast factor comes first, then the wound cut.
- A player who holds the mouse on their own champion triggers the rule, as the aim position alone decides it.

### 2.6 The on-hit counter `[tuned]`

A kit may declare one on-hit counter (v3 design section 4.4, part 4.4a, #227): `counter: { from: <slot>, cap: <1 to 5>, windowTicks: <60 to 600> }`. It is the one exception to roster-v1's "a kit has no passive", and it is declared in the kit data and not hidden in code. A kit with no `counter` has none of the state and none of the rules below.

- **Build:** a hit by the `from` slot that lands on an enemy adds one, up to `cap`. The EX variant of the `from` slot counts as that slot. A hit lands as it does for energy (section 3.1): the target is an enemy, alive and not invulnerable before the effects, and the hit's effects include `damage`. A hit that a shield fully absorbs still counts. A status, a shield or a push alone does not.
- **Each hit counts:** unlike energy, the build ignores the once-per-target rule. Each pulse of an area that hits an enemy, and each enemy a piercing projectile or a melee arc hits, adds one.
- **At the cap:** a hit that lands at the cap adds nothing, but it still restarts the window.
- **Invulnerable:** a hit on an invulnerable champion adds nothing and does not restart the window.
- **What never builds:** damage over time pulses, ring damage, dev tool spawns, effects aimed at the caster, and the projectile of a caster who has died since firing it.
- **Decay:** the whole counter goes to 0 when `windowTicks` ticks pass with no qualifying hit. There is one timer per champion, not one per stack. A hit in tick T keeps the count through tick T + `windowTicks` - 1; it is 0 at the end of tick T + `windowTicks`, unless another hit lands in that tick. A dead champion's counter decays like any other.
- **Pause:** the window runs during a round and in free play, and it is frozen during the warmup, the round end pause and after the match ends; the count stays as it was.
- **Reset:** the counter is set to 0 at the start of each round, like energy (section 1.2).

**Spend** (v3 design section 4.4, part 4.4b, #161). An ability's top-level effects may carry one `consumeCounter`, which spends the caster's whole counter on the tick the cast fires and does nothing when the counter is 0 `[spec]`.

- **One verb per effect.** `{ bonusDamagePerStack: <n> }` or `{ cooldownTicksPerStack: <n>, slot: <slot> }`, never both and never neither. A kit may carry at most one `consumeCounter` per ability, and only a kit that declares a `counter` may carry one at all: the verb has nothing to spend without it. It sits at the top level of an ability, never inside a dash's `then`, which fires on a later tick than the cast.
- **The bounds.** `bonusDamagePerStack` is an integer from 1 to 30 (the catalog ceiling of one non-F hit), and `cooldownTicksPerStack` is an integer from 1 to 600 (the window's top bound). The `slot` is one of the seven, and it may name the casting slot's own cooldown, just set by this cast.
- **When.** The spend runs in the caster's turn, before the cast's own effects land and before the tick's decay. A windup cast spends when the windup ends (the fire tick); a cast whose caster dies mid-windup never fires and never spends. The cast's own immediate hits (a melee arc) land after the spend and build the counter back by the normal build rule.
- **The damage verb.** The damage effects of that cast deal `n` more per stack spent, and each damage effect in a hit list gets the bonus. The bonus rides on the projectile, area or melee arc the cast makes, so it lands with every hit of that cast whenever the hit lands, including a projectile that arrives later, each pulse of an area, and each enemy a piercing projectile or an arc touches; a projectile with `allyEffects` aimed at the caster (section 2.5) is a self-cast that spawns nothing, and the bonus lands with its ally list on the caster at once, exactly as it would on the ally hit. The damage range applies to the total, `base + bonus` `[spec]`: the sim checks no damage range itself (the catalog ranges of section 5 are held by the roster tests), so a kit that uses the verb must keep the landed total inside its catalog range. A damage over time applied by the cast gets no bonus; its pulses are a status, not a damage effect of the hit.
- **The cooldown verb.** The named slot's current cooldown is cut by `n` ticks per stack spent, never below 0; every other slot is untouched. There is no event for it: the spend shows in the cooldown value.
- **No new event.** The spend emits nothing of its own: the damage shows in the existing `damage` event, and the cooldown cut in the cooldown (decision 4 on #223).

### 2.7 The fuse on an area `[tuned]`

An `area` effect may carry `fuseTicks`, an integer number of ticks. It is a delayed detonation: the area is placed when the cast fires and does nothing until the fuse has burnt. The design is spec `2026-10-24-blc-feel-roster-v3-design.md` section 4.2.

- **Who may use it:** any `area` effect, including the one at the end of a dash. A kit file takes a whole number from 1 to 36000 (the generic tick bound of the kit format) and the roster test holds a kit to 15 to 120 ticks `[tuned]`. A fuse under 15 ticks reads as instant.
- **Armed means visible and inert.** From the tick it is placed until its first pulse the area is in the match and drawn, and deals, heals and applies nothing. It stays where it was placed, at the aim of the tick the cast fired: the fuse follows no one.
- **When it pulses.** The first pulse lands `fuseTicks` ticks after the tick the cast fired, on the same tick numbering as an area without a fuse, whose first pulse is the tick it is placed. It then pulses every `intervalTicks` for its `durationTicks`, so `ceil(durationTicks / intervalTicks)` pulses in all. A one-hit area pulses and ends on the same tick (an `endArea` spawned at a lifetime end does so a tick later, section 2.8).
- **Locked phases.** The warmup and the round end pause freeze the fuse like every area clock. Round end removes an armed area, so no pulse ever falls into the pause.
- **The linger rule counts the fuse.** `fuseTicks + durationTicks` stays under the cooldown of the slot, so a slot never has two of its own areas alive. This holds for a fused one-hit area too.
- **Control on a fused area.** A fused one-hit area may carry stun, root or silence: the ban on a pulsing area exists for repeated control, and a single delayed hit gives the target the fuse to walk out. A fused area that pulses more than once keeps the ban (roster-v2 section 0). The damage and heal totals of roster-v2 section 0 hold for a fused area as for any other.
- **No remote trigger.** The fuse is fixed at the cast. Nothing detonates an area early, and no area waits for a trigger.
- **The client** draws an armed area from the area entity, with no new event kind. The first `areaTick` of the area is the end of the fuse.
- Ysmeer's kit of roster-v3 (#271) is the first shipped kit with a fuse: Falling Star (45 ticks, base and EX) and Supernova (90 ticks).

### 2.8 A projectile that leaves an area where it ends `[tuned]`

A `projectile` effect may carry `endArea`: an `area` effect whose `placement` is ignored. The projectile spawns that area at its final position. The design is spec `2026-10-24-blc-feel-roster-v3-design.md` section 4.3.

- **When it spawns.** When the projectile reaches the end of its `lifetimeTicks`, and when it stops on an obstacle with `blocksProjectiles: true` or on the arena edge. The area is placed at the centre position the projectile reached on that tick, the same position the `projectileExpired` event carries.
- **When it does not.** When the projectile hits a champion. The hit effects fire as today, and no area is left. Keeping the two disjoint keeps both readable.
- **Pierce.** A projectile with `pierce` and an `endArea` is rejected by the validator: a piercing shot has no single end to leave an area at.
- **The area rules all hold.** The spawned area obeys every area rule, the fuse of an `endArea` (section 2.7) included, and the linger rules of roster-v2 section 0. It counts as an area of the projectile's slot, so the one-live-area rule holds across a slot's `area` and its projectile `endArea`. The roster walker keeps this per slot. Within one ability at most one area-producing effect may leave a lingering area (an area that outlives the step it spawns), so an `area` beside an `endArea` (or two `endArea`s) in the same ability is rejected. Across a slot the base ability and its EX share the cooldown, so the second can be cast once the cooldown is out and the first windup is over (`max(cooldownTicks, windupTicks)` after the first cast), on that tick or any later one. Each area is live (in the arena at the end of a step) from `windup + spawnDelay + flight` after its cast for `fuse + duration - 1` ticks (the walker counts every `endArea` at `fuse + duration`, its span when it spawns at a lifetime end, which is one tick longer than a plain area of the same fuse and duration, see Pulse timing; one that spawns on an obstacle or on the arena edge is live for `fuse + duration - 1` ticks, like a plain area, so the walker's figure is the upper bound), since `expireAreas` counts the spawn step, where the spawn delay is `dash.ticks - 1` for a `dash.then` area and 0 otherwise and the flight is the projectile's `lifetimeTicks - 1` for an `endArea` and 0 for a plain `area`. The walker prices both delays and rejects the pair when the second area, cast at the earliest start, appears before the first is gone; a later second cast only moves its area later, so the one bound holds for a cast on any tick, not for a held button alone: a first area that appears after the earliest second area is gone is still rejected, because a later second cast meets it, and the message names the first tick on which the two are both live. When the first area rides its dash and the second ability dashes too, the second dash cancels the first if it starts by `windup + dash.ticks - 1` of the first, and the area is never placed, so the earliest start is moved to the first tick that does not cancel. The model has no early stop of a dash or a projectile on a wall, no blocked or rooted dash, and only these two casts, not a third. Two plain one-hit areas, which end in the step they spawn, stay allowed, as they are today on Lumeth F. A one-hit `endArea` that spawns at a lifetime end does not end in the step it spawns (see Pulse timing), so the walker counts every one-hit `endArea` as lingering. The shipped Ondrel M2 (one lingering area on its base and one on its EX, both windup 24) stays accepted.
- **Who owns it.** The area is the projectile owner's and carries the projectile's cast, so its hits earn energy for that cast as the projectile's own hits do; a caster who died since firing still spawns the area, since a dead caster's projectile already lands its hit effects.
- **Round end.** A projectile cleared when the round is decided leaves no area: the round end pause takes the projectile away without an end tick.
- **The client** draws the spawned area from the existing `areaSpawned` event and the area entity, with no new event kind and no client source change.
- **Pulse timing.** An area spawned where a projectile stops on an obstacle or the edge pulses on the tick it spawns; one spawned at a lifetime end runs one tick behind: it first pulses the next tick (or its fuse ends a tick later) and it ends a tick later, so a one-hit one pulses and ends on the tick after it spawns. Nothing else differs.
- Ysmeer's kit of roster-v3 (#271) is the first shipped kit with an `endArea`: Gravity Well (a pulsing slow field) and the Comet EX (a one-hit area), both spawned where the projectile ends.

## 3. Energy economy

- Energy goes from 0 to 100 `[spec]`. Gains above the cap are lost.
- Energy is earned only by landing abilities on enemies and, for support kits, by healing allies `[spec]`. The energy orb (section 3.3) is the one other source, amended 2026-10-31 by #218.
- Energy resets to 0 at the start of each round `[spec]`.
- The sim applies the table in section 3.1 on its own whenever an ability lands. Kits do not carry `energyGain` for these standard hits `[tuned]`.
- A kit uses the `energyGain` effect only for an extra grant on top of the table. Kits add no other energy sources `[tuned]`; the orb is an arena source, named as the one exception.

### 3.1 Gain values `[tuned]`

| Event | Energy gained |
|-------|---------------|
| M1 hit on an enemy | 5 |
| Skill hit on an enemy (M2, SPACE, Q, E, R) | 10 |
| EX variant hit on an enemy | 10 |
| Ultimate hit on an enemy | 15 per enemy hit |
| M1 heal that restores health to an ally (support kits only) | 5 |
| Skill or EX heal that restores health to an ally (support kits only) | 10 |
| Ultimate heal that restores health to an ally (support kits only) | 15 per ally healed |

Detail rules:

- A shield or a status alone gives nothing. Only a hit that lands on an enemy, or a heal that restores health to an ally, gives energy.
- One cast gives energy at most once per target, however many of its effects or area pulses touch that target.
- A hit counts when it lands. A hit that a shield fully absorbs still gives energy.
- A hit on an invulnerable champion gives no energy.
- A heal gives energy only if it restores at least some health. Healing a full-health ally or healing yourself gives nothing. A heal that restores nothing because the ally's recoverable band is empty (section 5) gives nothing as well, however much health the ally is missing; a heal that the band cuts short restores what is left in it and gives the table value `[tuned]`.
- Damage over time and heal over time ticks give no energy. The cast that applied them gives energy once, when it lands.
- Ring damage gives no energy.
- Energy spent on an EX variant or the ultimate comes out of the same pool.

### 3.2 Worked example

The numbers below describe one typical kit. They are an illustration, not a balance simulation.

Assume that in every 10 s of active combat the player lands 2 basic hits and 1 skill hit on enemies.

- 2 basic hits give 2 x 5 = 10 energy.
- 1 skill hit gives 10 energy.
- That is 20 energy per 10 s, or 2 energy per second.
- The ultimate is ready after 50 s of active combat if no EX variant is cast.

| Round | Active combat | Energy at the end | Result |
|-------|---------------|-------------------|--------|
| 1 | 40 s | 80 | Ultimate not ready. |
| 2 | 55 s | 100 at 50 s | Ultimate cast at about 52 s. |
| 3 | 45 s | 90 | Ultimate not ready. |

Each EX cast costs 25 energy and delays the ultimate by about 12 s of active combat.

A support kit lands the same total: 2 M1 heals on hurt allies (10) plus 1 skill heal (10) per 10 s of active combat.

Note on the acceptance criterion "reaches its ultimate within two to three rounds of landed hits": the spec resets energy to 0 every round (sections 4.6 and 4.7), so energy cannot carry over between rounds. The spec governs. This document reads the criterion as follows. A typical kit reaches 100 energy in a round that holds about 50 s of active combat. The ultimate is available in roughly one round out of every two to three. Rounds that end early do not reach it.

### 3.3 The energy orb `[tuned]`

One contested pickup per round charges the ultimate. It rewards map control without deciding the round. It exists only in a match with flow whose config has `energyOrb` (amended 2026-10-31 by #218); free play and a config without it have no orb.

- **Where:** one point per arena, in `data/orbs.json` and not in the arena file (arenas.md section 9). The point lies on the mirror axis (x = 0), a disc of 0.5 m around it lies inside the ring's end circle and the arena boundary and overlaps no obstacle.
- **Warning:** on the step with the round clock at 17 s (1020 ticks) the sim emits `orbSpawn` with the round and the point, once per round.
- **Collectible:** from the step with the round clock at 20 s (1200 ticks). Before that nobody can take it, whoever stands on the point.
- **Pickup:** a living champion whose circle touches the orb (centre distance at most 0.5 m plus 0.5 m, touching counts) takes it. The champion gains 25 energy, capped at 100, and the orb is gone for the rest of the round. A champion at 100 still takes it and gains nothing. `orbTaken` carries the champion, the amount (it may be 0) and the energy afterwards.
- **Ties:** with two or more touchers on the same step, of any teams (a tie inside one team too), the match's seeded RNG draws once and picks one of them, with no bias by id. One toucher takes it with no draw.
- **Unclaimed:** an orb nobody takes stays until the round ends. A pickup on the step that decides the round stands.
- **Reset:** the next round starts with the orb up and untaken (section 1.2).
- **Shown:** the standard local match and the online server's match turn the orb on with the arena's point from `data/orbs.json`; free play has none (amended 2026-11-02 by #224). The client draws a warning ring at the point from `orbSpawn`, the orb itself while it is collectible, and removes both on `orbTaken` and at the round's end. The warning plays a sound, and the pickup adds a kill-feed line that names the taker.

## 4. Statuses

Every status has a remaining tick count `[spec]`. The catalog below is the v1 list `[spec]` plus `wound`, added by the roster v3 design (section 4.1 there, #158).

Stacking rules:

- The source of a status is the pair (casting champion, ability slot) `[tuned]`. An EX variant has the same source as its normal slot.
- Spec rule: the same status from the same source refreshes its duration rather than stacking, except `wound` (4.1) `[spec]`. A refresh also replaces the strength (percent, amount or impulse) with the new value `[tuned]`.
- Spec rule: different sources stack unless this document says otherwise for that status `[spec]`. The table gives the rule per status.
- No v1 ability removes statuses. A status ends when its time runs out, when the champion dies, or at a round reset `[tuned]`.

### 4.1 Catalog `[tuned]`

The ranges in the Duration range column bind kits. Every ability must pick its durations and strengths inside them.

| Status | Duration range | Blocks | Stacking across different sources |
|--------|------------------|--------|-----------------------------------|
| Stun | 0.5 to 2.0 s (30 to 120 ticks) | Movement and casting `[spec]`. Interrupts a windup. | Does not stack. The longest remaining time wins. Remaining stun is capped at 2.0 s. |
| Root | 1.0 to 2.5 s (60 to 150 ticks) | Movement only `[spec]`. That means walking and abilities with a `dash` effect. | Does not stack. The longest remaining time wins. |
| Silence | 1.0 to 3.0 s (60 to 180 ticks) | Casting only `[spec]`, including the mobility slot. Movement stays allowed. | Does not stack. The longest remaining time wins. |
| Slow | 20 to 60 percent, 1.0 to 3.0 s (60 to 180 ticks) | Nothing. It lowers move speed. | Stacks. Percents add, capped at 70 percent in total. Each source keeps its own timer. |
| Haste | 20 to 50 percent, 1.0 to 4.0 s (60 to 240 ticks) | Nothing. It raises move speed. | Stacks. Percents add, capped at 50 percent in total. Each source keeps its own timer. |
| Shield | 20 to 60 absorb, 3 to 6 s (180 to 360 ticks) | Nothing. It absorbs damage. | Stacks. Absorb amounts add. Damage uses up the oldest shield first. A shield that times out loses its remaining absorb. |
| Damage over time | 1.0 to 4.0 s (60 to 240 ticks), one tick every 0.5 s (30 ticks) | Nothing. | Stacks. Each source ticks on its own. |
| Heal over time | 2.0 to 5.0 s (120 to 300 ticks), one tick every 0.5 s (30 ticks) | Nothing. | Stacks. Each source ticks on its own. |
| Knockback | 1 to 4 m of push over 6 to 15 ticks (0.1 to 0.25 s) | Nothing. It moves the champion. Root does not stop it. | Stacks. Impulses add. The total remaining push is capped at 6 m. |
| Invulnerable | 0.5 to 2.0 s (30 to 120 ticks) | No actions; blocks incoming damage and hostile statuses, see below | Does not stack. The longest remaining time wins. |
| Wound | 10 percent less healing per stack, up to 3 stacks, 2.0 to 5.0 s (120 to 300 ticks) | Nothing. It cuts the healing the holder receives. | Stacks from every source, the same source included, up to 3. One stack count and one timer per holder: the timer takes the longer of what is left and the new duration, and all stacks fall together. |

Per-status details:

- Move speed: base speed is 5.5 m/s `[spec]`. Speed is `5.5 * (1 + haste - slow)`, where haste is at most 0.5 and slow is at most 0.7. The result is never below 30 percent or above 150 percent of base speed.
- Stun: a stunned champion cannot move or cast. A stun that arrives during a windup cancels the cast. A stunned champion is still pushed by knockback `[tuned]`.
- Root: a rooted champion can still aim and can cast anything without a `dash` effect. A `teleport` effect is not blocked. Root cannot start a dash cast, and it skips the `dash` effect of a dash cast that is already winding up (section 2.3). A rooted champion is still pushed by knockback.
- Silence: a silenced champion can still move. A windup already running when silence arrives is not interrupted.
- Shield: damage goes to shields before health.
- Damage over time: the total damage of one application stays inside the 8 to 30 per hit range `[tuned]`. The range is from the spec, but applying it to the total of a damage over time is a choice made here. A refresh resets the remaining time and takes the new damage per tick. It keeps the current tick timer.
- Heal over time: the total healing of one application also stays inside 8 to 30 `[tuned]`. Refresh works like damage over time.
- Knockback: a champion moves along the push direction with a linearly decaying speed. An obstacle or the arena wall stops the push. Pushes deal no damage.
- Invulnerable: blocks all damage, including ring damage. Blocks new stun, root, silence, slow, wound, damage over time and knockback. Does not block healing, shields or haste. It does not remove statuses that are already running (a wound that is already running stays and keeps cutting heals), but damage over time deals no damage while it lasts.
- Wound `[tuned]`: every `heal` effect and every heal-over-time pulse that lands on the holder is cut when it lands, before the maximum-health clamp. The restored amount is `amount * (100 - 10 * stacks) / 100`: 10 percent per stack, so 30 percent at 3 stacks. The percent per stack is a catalog constant, not a kit field. An application carries `stacks` from 1 to 3 (default 1) and adds that many, whoever applies it, up to a total of 3. Shields are not healing and are not cut. A cut heal that still restores health pays support energy under 3.1 as before.

## 5. Health

- Max health is 120 for ranged and support kits and 160 for melee kits `[spec]`. A kit that mixes roles may use a value between the two, in steps of 10 `[tuned]`. The roster document decides.
- Health does not regenerate during a round. Only healing effects restore it `[spec]`.
- Healing cannot raise health above max health `[tuned]`.
- Only part of the damage a champion takes can be healed back, the recoverable band, as in Bloodline Champions (#215, decided 2026-12-15, option A) `[tuned]`. Each champion has a `recoverable` amount of health, 0 at the start of a round. Damage that removes health from a champion adds what it removed to the band, up to 40 percent of the champion's max health (48 of 120, 64 of 160); damage past the cap is permanent for the round. The cap percent is the sim constant `RECOVERABLE_PERCENT`, and the balance pass may move it to 40 to 50.
- What fills the band: damage that removes health, from abilities and damage over time alike. What a shield absorbs removes no health and adds nothing. Ring damage (section 1.1) never adds to the band, so what the ring takes is permanent.
- What drains the band: healing. A heal, or a heal over time pulse, restores at most what the band holds, and the health restored comes out of the band. The wound status (section 4.1) cuts the heal first, then the clamps come: the cut amount, the band and max health decide what is restored. A heal that restores nothing because the band is empty emits no heal event and pays no energy (section 3.1), as for a champion at full health. Heals that exceed the band are wasted.
- The band is empty at the start of every round (section 1.2). The recoverable amount is part of the champion's state: the checksum covers it, a snapshot carries it, and a champion the receiver cannot see has it hidden with its health (section 1.4). The HUD health bar and the world bars draw it as a lighter segment that starts where the health ends (section 8; `docs/architecture/client.md`).
- Health is a number with a fraction. A champion dies when health is 0 or lower. The HUD shows health rounded up `[tuned]`.
- Ability damage is 8 to 30 per hit, and ultimates go up to 60 `[spec]`.

## 6. Controls

Default controls `[spec]`:

| Input | Action |
|-------|--------|
| W, A, S, D | Move. W is screen-up, which is `+y` in the sim. |
| Mouse | Aim. The aim point is where the mouse ray hits the ground plane. |
| Mouse wheel | Zoom. Wheel up zooms in, wheel down zooms out, one step of 0.1 per event, from 0 (close) to 1 (the whole arena). Not while a screen is open. Section 7. |
| = and - | Zoom in and zoom out, one step of 0.1 per press, as the wheel steps. Rebindable. Not while a screen is open. Section 7. |
| Left mouse button | M1 |
| Right mouse button | M2 |
| Space | Mobility |
| Q, E, R | Q, E and R slots |
| F | Ultimate |
| Shift (held) | EX variant of the slot that is cast |
| C (held) | Self-cast |
| V (held) | Preview. The slot buttons do not cast while it is held: the slot the cast order of section 2.3 would try first among those held is previewed, and Shift selects its EX variant. |
| Tab | Scoreboard |
| Escape | Menu |

- Rebinding arrives in milestone 5 `[spec]`. The thirteen keys of the movement, the slots, the self-cast, the zoom and the preview can be rebound in the settings: W, A, S, D, Space, Q, E, R, F, C, = and -, and V `[tuned]`. The mouse buttons, Shift, Tab, Escape and the debug keys stay fixed `[tuned]`. A key that another action already uses is refused, and so is a reserved key (Escape, Tab, F3, F4, Shift, Control, Alt and Meta) `[tuned]`. Reset restores the table above `[tuned]`. The bindings are saved through the platform and read back on the next launch `[tuned]`. A set saved before the zoom keys existed keeps its bindings and gains = and - for the two zoom actions, unless it already binds one of them to another action: that set reads as the defaults, whole, as any other duplicate does `[tuned]` (amended 2026-12-12 by #344). A set saved before the preview key existed keeps every binding and gains V for the preview action, unless it already binds V to another action: the preview key then starts unbound, shown as "unbound" in the settings, and nobody loses a binding `[tuned]` (amended 2026-12-14 by #436, on the owner's sign-off of batch #431/#432).
- Hold C to self-cast `[spec]`. Hold it and cast a slot: while C is held the aim is the champion's own position, so a projectile with ally effects lands on her at once (section 2.5). Releasing C before the cast fires returns the aim to the mouse. Shift, C and a slot self-cast the EX variant. The rule reaches every ally projectile that ships: Lumeth's Mend Bolt (M1), Soothing Surge (M2) and its EX; there is no exception. The ally effects of an area or on the caster already include her, so C changes nothing for Aegis Veil, Dawnbloom, Hargrim's haste circle or any shield or haste the champion puts on herself. Any other aimed ability cast with C lands at her feet, which is the player's choice. C sets no button bit.
- Sound is generated in code, with no sound files and no music `[tuned]`. It
  plays a hit (a projectile that touches a champion, and a melee arc with at
  least one target), a cast (the local champion's casts only), a death
  (every death), a round start, a round end and the energy orb's warning,
  and nothing for the match end or the orb's pickup `[tuned]` (amended
  2026-11-02 by #224). The browser starts it on the first key press or mouse press
  `[tuned]`. The sound switch of the settings mutes all of it, and the mute is saved
  through the platform with the bindings and read back on the next launch
  `[tuned]`.
  The settings also have a volume slider for the master volume, from 0
  to 1 and 1 by default `[tuned]` (amended 2026-12-07 by #339). The sound
  follows the slider while it moves, and the volume is saved with the
  bindings and the mute when the slider is released `[tuned]`. The mute is a
  separate switch: a muted sound is silent at any volume, and unmuting
  returns to the slider's volume `[tuned]`.
- Tab shows the scoreboard while it is held `[tuned]`. The scoreboard lists every champion with its team, its champion, alive or dead, kills, deaths, damage, healing and hit rate.
  The kills and deaths are totals of the match, not of the round `[tuned]`. A
  death always counts for the champion that died; a kill counts for the
  champion that dealt the last damage, so a death by the sudden death ring
  counts a death and no kill `[tuned]`. It shows in every phase, over the
  result screen too, where the final tally is the useful one `[tuned]`, and
  not under any other screen (Tab then moves focus there) `[tuned]`.
- The damage, healing and hit rate of the scoreboard are totals of the match too (#508) `[tuned]`:
  - **Damage** is the health the champion took from enemies, damage over time included. Damage that a shield
    absorbs does not count, and the damage of the sudden death ring counts for nobody.
  - **Healing** is the health it gave back to allies and to itself, healing over time included. Healing that
    restores no health does not count.
  - **Hit rate** is hits of attempts in whole percent, "–" before the first attempt. An attempt is a cast that
    takes effect, of an ability that deals damage (a projectile, a melee swing or an area, also at the end of a
    dash) or that fires a healing shot; the basic attack and the EX variants count. It is a hit when it reaches at
    least one enemy, or for a healing shot one ally, and one hit at most, however many it pierces or pulses on. A
    hit that a shield absorbs, or that an invulnerable enemy takes, is a hit. An interrupted windup, a self-cast and an
    ability with no damage and no healing shot are no attempts.
  - The numbers of the local team run live. Those of the enemy team change only when a round ends, a draw
    included: they show "–" until the first round has ended, and then the totals up to the end of the last round.
- In local matches the menu pauses the sim `[tuned]`. It opens in every phase
  and has these actions: Resume (Escape again does the same), Restart the
  match with the same champion, difficulty, arena, team size and, in a 1v1,
  opponent, change
  champion or arena, settings and leave the match `[tuned]`. Online play never
  pauses: Escape opens the menu over the running match, and the menu offers
  Leave the room in place of Restart
  ([batch #134 decision 1](https://github.com/sv-tmueller/claudeline-champions/issues/134#issuecomment-6232034441), designed in the
  [online design](../superpowers/specs/2026-10-17-online-design.md#9-client-rendering)).
- The browser context menu is suppressed on the game canvas so the right mouse button can cast M2 `[tuned]`.
- The input mapper turns this into one `PlayerInput` per tick: `moveX` and `moveY` in -1, 0 or 1, the aim in whole centimeters, and a button bitmask for M1, M2, SPACE, Q, E, R, F and SHIFT `[spec]`. While C is held the aim is the champion's own position in whole centimeters, on every tick, and C sets no bit `[spec]`. While V is held the mask has no slot bit (M1, M2, SPACE, Q, E, R or F); the movement, the aim and the SHIFT bit go as before, and V sets no bit `[tuned]`.
- The debug overlay toggles with F3 `[tuned]`. It is a developer tool and not a gameplay control.

## 7. Camera

- The camera follows the local champion `[spec]` (amended 2026-12-07 by #336). There is no rotation and no free panning `[spec]`.
- It is tilted about 55 degrees from horizontal, with a vertical field of view of 40 degrees, at every zoom `[spec]`.
- Zoom is a number from 0 to 1. At 1 the camera is the former fixed one, placed so the whole arena fits the viewport with margin. At 0 it is 12 m from its look-at point, which is the champion's drawn position. In between, the look-at point is her position times (1 - zoom) and the distance runs linearly between the two `[spec]`.
- A match and every round of it start at zoom 0.12 `[spec]`, the camera about 15.7 m from the champion and about 20 m of ground across at 16:9 on a 42 x 28 m arena `[tuned]`, or at the default zoom of the settings, which is 0.12 until the player sets another `[tuned]` (amended 2026-12-12 by #344, 2026-12-26, larger arenas: 0.4 before, the same camera distance on 30 x 20 m, and 2027-01-01 by #552, closer: 0.24 before, about 19.4 m and about 25 m). A default zoom saved before the larger arenas reads multiplied by 0.6, the same view, except 1, the whole arena, and exactly 0.4, the default then, which reads as 0.12 `[tuned]`. One saved after them and before #552 (version 5 of the settings) reads as it is, except exactly 0.24, the default then, which reads as 0.12; one saved since (version 6) reads as it is, 0.24 too `[tuned]`. The small test arenas start at the zoom divided by 0.6, at most 1, the same view there `[tuned]`. The settings have a slider for the zoom at the start of a round, next to the volume slider, from 0 to 1, saved with the bindings, the mute and the volume when it is released and read back on the next launch `[tuned]`. It applies from the next countdown and does not move the zoom of the round that is running `[tuned]`. The address parameter `zoom` (0 to 1) overrides the start zoom of every round of that match, whatever the settings hold `[spec]`. The wheel and the zoom keys change the zoom until the next countdown begins, where it is the start zoom again; a change made in a countdown stays for its round. Nothing stores it `[tuned]`.
- The mouse wheel steps the zoom by 0.1 per event, clamped to 0 and 1, whatever the size of the wheel's delta, and does nothing while a screen is open `[tuned]`. A wheel with Ctrl or Cmd held is the browser's own zoom `[tuned]`.
- The zoom keys step the zoom as one wheel event does: the zoom-in key as wheel up, the zoom-out key as wheel down, clamped to 0 and 1, and nothing while a screen is open `[tuned]`. They are = and - until rebound (section 6). With Ctrl or Cmd held the key is the browser's own zoom, and with Alt held it is ignored `[tuned]`. A key held down repeats its step as the system repeats the key `[tuned]`.
- While the local champion is dead the view is the whole arena `[spec]`, and the zoom is back from the countdown that revives her `[tuned]`. The fog of war is drawn from her living allies then, so the dead player sees what the team sees, and a dead champion adds no sight (amended 2026-12-14 by #410) `[spec]`.
- The fog does not follow the camera: what the team sees is decided by the sim's positions and the line of sight (section 1.4), whatever the zoom or the framing, so a zoomed-out view or the whole-arena view of a dead player shows no more than a zoomed-in one `[spec]`. The address parameter `fog=off` (a dev build only) draws everything, as `zoom=1` frames the whole arena for the specs that map pixels `[tuned]`.
- The pointer aim is the ground under the pointer for the camera of that frame `[spec]`.
- Rendering uses resolution-independent camera framing and a device-pixel-ratio aware canvas, so it scales from a browser tab to a fullscreen 4K window `[spec]`.

## 8. HUD

The HUD is an HTML and CSS overlay `[spec]`. It has these elements:

| Element | Content |
|---------|---------|
| Health bar | Current and max health of the local champion, in detail. A shield shows as an extra segment. |
| Energy bar | Energy from 0 to 100. Marks at 25 (EX ready) and 100 (ultimate ready). A champion with an on-hit counter (section 2.6) shows it as pips under the bar: one slot per point of the kit's cap, the first `count` filled. A kit with no counter shows none. |
| Cooldown icons | One box per slot: M1, M2, SPACE, Q, E, R, F (amended 2026-12-14 by #414). Each shows a glyph drawn from the effects of its ability, the ability's name, the key bound to the slot and the remaining cooldown, and whether it is blocked by silence or low energy. M1 and M2 show their mouse button, the other five show the key the player bound (section 6), and the label changes when a key is rebound. The two slots of the kit's EX variants carry a small EX mark; an EX variant has no glyph of its own. The glyph is built at startup in the HUD text colour. |
| Round score | Round wins of both teams, with the 3 needed to win the match. |
| Round timer | Time left in the round. After it reaches 0 it shows sudden death. |
| Countdown | A large 3, 2, 1 during the countdown before every round (section 1) `[spec]`. |
| Ring warning | A countdown from 10 s before sudden death starts `[tuned]`. During sudden death a red edge warning shows when the local champion is outside the ring. |
| Kill feed | A line per death, showing the killer (or "ring") and the victim, and a line per orb pickup, showing the taker and "Energy orb" (amended 2026-11-02 by #224). Shows up to 5 lines. Each line stays for 5 s `[tuned]`. |
| Debug overlay | Draws collision circles, obstacles, projectiles and line of sight `[spec]`. Off by default. |

The fog of war (section 1.4, amended 2026-12-14 by #410) applies to what the HUD draws in the world, in the `round` phase only `[spec]`. An enemy champion that the local team does not see is not drawn, with its world-space bar and its counter pips, its shield and status marks and its hit flash; an enemy projectile or area is not drawn while its centre is unseen, and an area is also drawn when a living teammate stands in reach of it; a hit ring or a hit flash at an unseen place or on an unseen enemy does not start; and an enemy hit that the team is not told of makes no sound `[spec]`. A view that comes into sight is drawn at once and one that leaves it is cut at once, with no fade `[tuned]`. The death, the round start and end and the orb warning sounds stay global, and the kill feed, the round score and timer, the ring, the orb and its warning are never hidden `[spec]`. The scoreboard is not hidden either, but the damage, healing and hit rate of the enemy team wait for the end of the round (section 6, #508) `[tuned]`. The debug overlay draws the collision circle of a champion only while that champion is drawn, so it cannot be used to see through the fog; its outlines of the arena and the obstacles are public and stay `[spec]`.

The floor the local team does not see is darkened (amended 2026-12-14 by #412): the floor is divided into cells of 0.5 m, the bots' grid, and a cell is dark when no living champion of the team has a line of sight (section 1.4) to its centre, so the dark floor is the shadow of the blockers from the team's living champions, and a dead local champion's team sees through her living allies `[spec]`. The darkening is a texture with a soft edge about a cell wide, refreshed 20 times a second `[tuned]`; it only paints, and what is drawn is decided by the exact test of section 1.4, so a champion may be hidden a hair inside a lit area `[spec]`. An enemy that leaves the team's sight alive leaves a ghost marker, a ring at the place it was last seen, that fades out over 2 s and is gone at once when the enemy is seen again or dies `[tuned]`. The marker is where the champion was and not where it is, it has no bar and no model, and an enemy that was never seen in the round, or a corpse, leaves none `[spec]`. Neither the floor nor the marker is drawn outside the `round` phase or with the fog off `[spec]`.

Every champion also carries a world-space health bar above its model. It is green for allies and red for enemies `[tuned]`. A champion whose kit declares an on-hit counter (section 2.6) shows that counter as a row of pips under the same bar, one slot per point of the cap, the first `count` filled. The row follows the bar: it shows while the champion is alive and hides, with the bar, when the champion dies. The HUD health bar is the detailed view of the local champion only.

## 9. 1v1, 2v2 and 3v3

`MatchConfig` sets the team size to 1, 2 or 3 `[spec]` (1 added 2026-12-29 by #535). Both teams always have the same size `[tuned]`.

| Aspect | 1v1 | 2v2 | 3v3 |
|--------|-----|-----|-----|
| Champions per team | 1 | 2 | 3 |
| Spawn points used | The first of the team's spawn points | The first two of the team's spawn points | All three of the team's spawn points |
| Spawn assignment | The one player takes it | Players take spawn points in team order | Players take spawn points in team order |
| Where it is offered | Local matches only | Local matches and rooms | Local matches and rooms |
| Everything else | Same | Same | Same |

- Arena definitions list up to three spawn points per team; a 2v2 uses the first two `[spec]` and a 1v1 the first `[tuned]`.
- The round and ring timings, the win conditions and draws, the energy orb, the fog of war, energy values, health values and status rules are the same in all three.
- The scoreboard shows one entry per champion. The kill feed keeps its five lines and the HUD layout is the same `[tuned]`.
- Local matches offer the three sizes on the champion screen and in the address (`?teamsize=`), and the default is 2v2 `[tuned]`. A 3v3 is the human with two ally bots against three enemy bots, so five bots play. An arena with two spawn points per team plays 2v2, and its 3v3 choice is greyed `[tuned]`.

### 9.1 Local 1v1 `[tuned]`

A 1v1 is the human against one bot. It differs from the larger sizes in this only:

- The player picks both champions, each from the whole roster, so both may play the same one. In a 2v2 and a 3v3 the game picks the bots' champions.
- "Enemy bots" sets the opponent's tier. "Ally bots" has no effect and is greyed.
- The address names the opponent too: `?teamsize=1&opponent=<champion>`. Without a known one it is Hargrim. The larger sizes ignore `opponent`.
- The first death ends the round, since it eliminates a team. If both die on the same tick, the round is a draw (section 1.3).
- Nobody else gives a team sight, so each champion sees only what she sees herself (section 1.4).
- An ability that needs an ally keeps its rules and finds none: an effect on allies reaches the caster only where its own rule includes her, as in the self-cast rule (section 2.5), and healing yourself gives no energy (section 3.1).
