# Bots

`packages/bots`. Source: spec section 6. Bots import `sim` only. See
[packages](packages.md).

## API

`createBot(playerId, difficulty, seed) -> { think(state: GameState, sight?: TeamSight): PlayerInput; inspect(): { intent, targetId } }`.
Bots run inside the same process as the sim (browser locally, server online).
With no second argument a bot reads the full state, and fairness comes from
difficulty tiers, not hidden information.

- The sight record (fog of war F5a, #397; the design is
  `docs/superpowers/specs/2026-12-07-fog-of-war-design.md`, section 7, option
  4C). `sight` is the `TeamSight` of the sim (`teamSight(state, team, out)`,
  `packages/sim/src/vision.ts`) written for the bot's own team and for this
  state. The promise: with a record whose `fog` is on, a bot reads an enemy
  champion, a projectile or an area of the other team only when the record
  marks it (the mark is 1, by champion id and by index in `state.projectiles`
  and `state.areas`), and an unmarked enemy does not exist for it: the target,
  the finisher, the reach tests, the team sums of a retreat, the dodge, the orb
  contest and the acted target (the target of `delay` thinks ago, which may
  have stepped out of sight since) skip it, but for what the bot remembers of an enemy it
  saw (the memory, below), which is its own state. Allies, the arena, the match state,
  the orb and the ring are never hidden. With a record whose `fog` is off the
  bot reads everything, as with no record, whatever the marks say. The record
  is read, never written and never kept, and `think` allocates nothing with or
  without one. The promise is tested by a metamorphic test
  (`packages/bots/test/fog.test.ts`): a twin bot that thinks on the state with
  every unseen enemy champion, projectile and area replaced by random values
  gives the same input and the same intent and target as the bot that thinks on
  the state, tick after tick, for every kit's profile in 2v2 and 3v3. The client's
  driver passes one since F9 (#413: the local game with the fog on, each bot the record of its
  champion's team, [client.md](client.md#fog-of-war)). The server passes one too (F7: each bot, a
  stand-in included, the record of its champion's team, [online.md](online.md#fog-of-war)). The harness of
  `tools/balance` plays with the sight since F6, unless run with `--vision full`.
  The readers and what stays ungated are listed under Fog of war below.
- The memory and the search (fog of war F5b, #409; the section Fog of war: the memory and the
  search, below). A bot with a record whose `fog` is on keeps, for each enemy it has seen, where it
  saw it last, how it was moving and when, for 300 ticks (5 s). With no enemy seen and one
  remembered it walks to the place it was last seen (or to where it would be a few tenths of a second
  on), and drops a place a living champion of its team sees with no enemy at it (#439), going on to
  the next remembered place; the orb contest counts a remembered enemy as near; the dodge reads only
  projectiles the record marks, and a searching bot dodges. When the memory has run out a bot that sees no enemy explores (#460,
  Fog of war: the exploration): it walks round the arena's centre, and keeps its aim, presses nothing and dodges as a searching bot does;
  it stands idle, as it does when no enemy is alive (Decisions, Idle), only when no enemy is unseen or no cell is left to walk to, and it still walks to an orb
  that is up. With no record, or with `fog` off, none of it exists and a bot decides what it decided before.
- `think` returns the bot's own `PlayerInput` record and the bot's next `think`
  overwrites every field of it (the dead and idle paths too). A caller that keeps
  an input past the next think copies it; `step` already does, since it reads the
  record and keeps no reference to it. Two bots never share a record.
- Call `think` once per tick, before `step`; it never mutates the state or
  touches `state.rng`. A champion with a kit in `state.kits` presses at most one
  slot per think, plus SHIFT for an EX variant (see Casting). A champion without
  a kit never presses: `buttons` is 0. Casting needs the kits passed to
  `createMatch`.
- `inspect()` is read-only and returns a fresh copy of the intent and target the
  bot is acting on. It exists so tests and dev tools can observe decisions. It
  allocates by design and is not on the frame path.
- `createBot` throws `Error('Invalid bot: ...')` for a `playerId` that is not a
  non-negative integer, a `difficulty` that is not an own key of the tier table,
  or a `seed` that is not an integer. `think` throws when the state has no
  champion `playerId`. A dead champion gets the neutral input with its stored
  aim.

## Navigation

A-star over a coarse grid (0.5 m cells) baked from the arena definition, plus
local steering to avoid champions and projectiles.

- Cells: a cell is blocked when its centre lies inside an obstacle inflated by
  the champion radius or outside the boundary shrunk by it. Touching counts as
  free, and so does a position within 1e-9 m of the edge (`TOUCH` in
  `geometry.ts`: the sim's collision push leaves a champion at the edge with
  rounding noise, one ulp inside was seen, and a champion that read as inside
  had no plan). Every obstacle blocks whatever its `blocksProjectiles` flag. A
  free cell can still lie partly inside an inflated obstacle, so every path
  edge also passes an exact segment test against the inflated obstacles and
  the boundary.
- Search: eight neighbours, no corner cutting, octile heuristic. The open set
  breaks ties by f, then h, then cell index, so a grid and two endpoints
  always give the same path, whatever the layout of the heap: the open set is
  three arrays (f, h, cell) with room for 8 entries a cell, and it throws when
  it is full. The tables, the closed set (stamped with the search's
  generation) and the open set are scratch shared by every bot and kept between
  searches (see Allocation), so a search allocates its path only. String
  pulling keeps the farthest waypoint still in line of walk.
- Arrival: a bot has reached a waypoint within 0.1 m, more than one tick of
  walking (about 0.092 m), so it always stops.
- Drift: eight-direction steering toward a far waypoint drifts up to about 10
  percent of the segment's length off the straight line. The path follower
  (`packages/bots/src/follow.ts`) caps it by splitting each segment into points
  at most one cell apart.
  - Following: the follower plans once, then walks the points in order and
    stops after the last one. It plans again when it has no plan, when the goal
    is more than one cell from the goal it planned for, when the segment to the
    next point is no longer clear, or when the plan is 30 ticks old. A moved
    goal and a blocked segment count only from 6 ticks of age on, so a
    shoved bot does not plan every tick. At most one plan per call. The bot
    controller starts a fresh follower when the acted intent, the target or the
    goal kind (target, spawn, sight cell) changes, and after a think that did
    not follow a path: the follower ages only when it is called, so without
    this a plan made before a run of kite steps would be walked stale.
  - Fallback: when the bot's own cell or the goal's cell is blocked (a legal
    position can lie in a blocked cell), the follower searches the cells within
    4 cells for the nearest free cell whose centre a clear segment reaches. Ties
    go to the lower cell index. A bot with no such cell stands and tries again
    on the next trigger. It never throws.
  - Local avoidance is not built yet. Being pushed by another champion is
    handled by planning again when the next segment is blocked.

## Decisions

Utility scoring over candidate intents: engage, kite, retreat, peel for an ally,
hold position, use the ultimate; dodging a predicted projectile is no intent but
an override of the move (see Dodge). Each
champion has a small bot profile with a preferred range. The kit does not ship
it: the bots derive the range from the kit data (see Profiles), and the openers
and
escapes are stateless slot conditions of the profile (see Openers and escapes).
The one
finisher is the rule under Finisher below; per-slot finishers are not built.

Built so far: engage, kite, retreat, plus idle, casting (see Casting), the
openers, escapes, dash hold and wait of a profile (see Openers and escapes) and
the advance of a retreating bot (see Deadlock), the dodge (see Dodge) and the
contest of the energy orb (see The energy orb). Idle means no enemy is alive:
the bot stands and keeps its aim. With a sight record (see API, and Fog of war below), an enemy
that the record does not mark does not count as alive for this: idle means no enemy is seen. A bot
that is idle for that reason and remembers an enemy searches for it instead of standing (see
Fog of war: the memory and the search); a searching bot drops a place its team sees empty and dodges
the projectiles the record marks; once the memory has run out it explores (Fog of war: the
exploration, #460) and stands only with no cell to walk to.

Target: the bot keeps its current target while it is alive, unless another
alive enemy is more than 1 m nearer. Otherwise the target is the nearest alive
enemy by centre distance; the scan runs in id order and a tie goes to the lower
id.

With `d` the distance to the target, `h` health over maximum health, and
`[rangeMin, rangeMax]` from the profile, scores are clamped to 0 to 1:

| Intent  | Score                                                | Movement                                                                                                                                                                                |
| ------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| engage  | 0.5                                                  | stand when `d <= standReach` and the target is in clear shot, or in the wait of the profile (see Openers and escapes), otherwise follow the path to the target                          |
| kite    | `rangeMin > 0 ? 0.6 + (rangeMin - d) / rangeMin : 0` | step away, leave a corner or regain line of sight, see Kite movement                                                                                                                    |
| retreat | `0.6 + (0.3 - h) / 0.3`                              | follow the path to the bot's own spawn point (slot = teammates with a lower id) and stand there, unless a finisher qualifies, see Finisher, or the deadlock rule advances, see Deadlock |

Hysteresis: the bot switches only when the best other intent scores more than
the current one plus 0.1. Ties go to retreat, then kite, then engage. This
makes kite start at `d < rangeMin` and end at `d > 1.2 rangeMin`, and retreat
start at `h < 0.3` and end at `h > 0.36`. After idle the next decision starts
again from engage.

Finisher: a bot that would choose retreat, or is retreating, does not retreat
while an alive enemy is within `rangeMax` of the profile, has a clear shot of
0.5 m (see Clear shot) and has a health fraction at or below the bot's own
(`health / maxHealth`, equal counts). The nearest such enemy, the lower id on a
tie, becomes the target, and the scores are taken against it with retreat at 0,
so the bot engages or kites it by the rules above and casts at it. Why: at low
health every champion of the kit headless run retreated to its spawn and the
match froze with no kill; a bot that can win the trade should take it. The rule
is a pure function of the state and draws no random number, and it runs inside
`decide`, so the reaction delay applies to it like to any decision. When no
enemy qualifies, retreat is as above. The engage or kite a finisher think
decides is what the next think reads as the current intent. After an engage
finisher, once that enemy leaves reach, the bot engages again instead of
resuming the retreat in the 0.30 to 0.36 band, and the retreat starts again
below 0.3. After a kite finisher the current intent is kite, which scores 0 once
the enemy is beyond `rangeMin`, so the retreat resumes while the retreat score
ties or beats engage (health up to about 0.33). The rule also runs for a bot
with no kit, which never presses: such a bot stands within `rangeMax` of a weak
enemy instead of retreating.

Deadlock: when every champion of a match is below 36 percent health, each one walks to its spawn
and stands there, nobody is in reach of anybody and the match never ends (the kit headless run of
#58 froze this way with health 3, 27, 26 and 13). A retreating bot therefore advances on its target
instead of walking to its spawn when both hold on the current state:

- no alive enemy is within its deadlock reach (see below) of the profile with a clear shot of 0.5 m
  (it is not in reach of anybody, the finisher test without the health filter);
- its team is not ahead: the sum of `health / maxHealth` over the alive champions of its team, the
  bot included, summed in id order, is at most the same sum over the alive enemies. Equal sums are
  not ahead, so on a tie both teams advance; the team that is ahead stays, so the leading team's
  low bot waits at its spawn by design.

The deadlock reach (#222). The entry test above and the latched stand read `latchReach`, a new
profile double written in `refreshKitCache` like `standReach` (the `standReach` precedent; one more
double of the kit cache, starting at 0.5, no allocation). It is `rangeMax` for every champion that
keeps its range and 1.25 of it (`LATCH_FRACTION`) for the champions with rangeMin 0, Hargrim,
Skerrow and Durnhal, with their kit and without: 2.5 m, 1.875 m and 3.75 m with the shipped kits,
3.75 m, 3.125 m and 4.375 m from the table. `enemyInReach` itself is untouched: the finisher and the
orb threat test (see The energy orb) keep `rangeMax`. The value and the screen are recorded under
The rule of #222 in Testing. Why the latched stand is a real stand and not a dead zone: `rangeMax`
is by construction the top of the base M1 band less the 1 m range margin (`abilityReach(M1).max -
RANGE_MARGIN`, see Profiles), so when `latchReach` is above it the bot stands past the top of its M1
band; the probe shows it still casts its other slots there (a latched Hargrim presses M2 and R at
2.4 m, a latched Skerrow presses Q, E and M2), which is what the stall oracle in `helpers.ts` now
documents as a stand (it reads `latchReach`, not `rangeMax`, for the retreat stand).

The advance uses the sight logic of a kite beyond `rangeMin`, toward the acted target: it stands
while the target is within `latchReach` with a clear shot (the cast logic is not tied to the intent,
so a standing bot casts), else walks to the nearest sight cell (see Kite movement), else along the
path to the target. The intent and the finisher rule do not change: the bot still retreats, and a
finisher still takes over when an enemy that qualifies comes into reach.

The advance is latched. Once begun it goes on, and the bot stands in reach to cast, until the acted
intent is not retreat, the acted target is another champion, the team gets ahead or the bot dies (a
bot revived at a new round starts afresh). Why: without a latch a bot behind on health, say a
Quillon against a Hargrim ahead and standing at its spawn, advances until the target is within
reach, then the first rule no longer holds, so it steps back out of reach, and again, and its
cast run restarts on every other think and nothing ever lands. The latch is per bot state and is
rewritten in place, so the think stays allocation free.

A stand needs a clear shot of a champion's width, not only a line of sight: see
Clear shot. Wherever this document says a stand needs line of sight, it means
that.

Kite movement, from the acted intent, with `rangeMin` from the profile:

- Closer than `rangeMin`: the first of five points 1 m away (straight away, then
  45, -45, 90, -90 degrees) that lies in a free grid cell and is reached by a
  clear segment.
- Cornered, all five points failing: the bot follows the path to its own spawn,
  as retreat does. Once it has started, it keeps walking that path while it is
  closer than `rangeMin` and the path gives a move; the five points are not
  tried again meanwhile. Trying them on every think made the bot alternate
  between one step along the wall and the step back into the corner, so it
  never left. At the spawn, or when no path exists, it stands for one think and
  then tries the five points again. The escape has no progress bound until local
  avoidance exists: a champion standing on the route, or within 0.9 m of the
  spawn cell centre, keeps the bot pushing with a non-zero input and no kite
  retry for as long as the chaser stays inside `rangeMin`.
- At `rangeMin` or farther: stand when the target is in clear shot. Without a
  clear shot the bot follows the path to the nearest sight cell: a free cell
  within 8 cells (4 m) of the bot, not the bot's own, whose centre has a clear
  shot of 0.5 m at a distance in `[rangeMin, rangeMax]`. Ties go to the smaller
  squared
  distance from the bot, then the lower cell index. With no such cell it follows
  the path to the target, which ends in line of sight.
  - No randomness in the step itself. The bot's rng has the aim draw and the
  dodge's coin (see Dodge) and no other use.

Profiles live in `packages/bots/src/profile.ts`, keyed by champion id:
`profileFor(championId, kit?)`. Without a kit the table applies. Hargrim, Quillon,
Skerrow, Lumeth, Ondrel, Brimwick, Durnhal, Wrenna and Ysmeer have a rule: with a kit whose id
equals the champion id, `rangeMax` is the top of the base M1 reach band minus the 1 m range
margin (see Casting), and `rangeMin` is the rule's literal, because no kit field
holds it: roster-v1 words it as backing away from an enemy inside 6 m (Hargrim
and Skerrow never kite, 0), and roster-v2 as 5 m for Ondrel and 7 m for Brimwick.
The table applies instead when the champion has no rule, there is no kit or the
kit id differs, M1 has no band, or the derived `rangeMax` is at most 1 or at most
`rangeMin`. Other ids keep the table even with a kit. Lumeth's M1 reaches 12 m,
so her `rangeMax` with her kit is 11; Ondrel's reaches 10 m (20 m/s for 30
ticks), so hers is 9, and Brimwick's 11 m (33 ticks), so hers is 10, the
roster's 9 and 10, and Wrenna's 14 m (24 m/s for 35 ticks), so hers is 13 (roster-v3 has no bot
sketch for her, so her 10 to 13 m follows roster-v2's recipe: the low end of her intended 10 to
14 m, and Longbow's reach less the margin), and Ysmeer's 11 m (20 m/s for 33 ticks), so hers is 10
(roster-v3 has no bot sketch for her either: her 8 to 10 m is the low end of her intended 8 to 12 m and
Starbolt's reach less the margin). `KitDef` has no profile field and `createMatch` copies only
the kit contract, so profiles stay in bots; the kit JSON must carry no bot
fields.

| Champion | rangeMin | rangeMax | rangeMax with a kit   | Note                                |
| -------- | -------- | -------- | --------------------- | ----------------------------------- |
| hargrim  | 0        | 3        | M1 band top minus 1 m | melee, never kites                  |
| quillon  | 6        | 13       | M1 band top minus 1 m | ranged, backs away inside 6 m       |
| lumeth   | 6        | 10       | M1 band top minus 1 m | support, keeps range, heals allies  |
| skerrow  | 0        | 2.5      | M1 band top minus 1 m | assassin, closes in and never kites |
| ondrel   | 5        | 9        | M1 band top minus 1 m | zone controller, kites inside 5 m   |
| brimwick | 7        | 10       | M1 band top minus 1 m | burst caster, kites inside 7 m      |
| durnhal  | 0        | 3.5      | M1 band top minus 1 m | guardian, closes in and never kites |
| wrenna   | 10       | 13       | M1 band top minus 1 m | marksman, kites inside 10 m         |
| ysmeer   | 8        | 10       | M1 band top minus 1 m | star caster, kites inside 8 m       |
| default  | 4        | 8        | the table             | any other champion id               |

Every `rangeMax` exceeds 1 m, so a bot never needs to stand inside another
champion. With the test kits Hargrim's rangeMax is 2 m and Quillon's 13 m; Skerrow's
of the shipped kit (an arc of 2 m, band top 2.5 m) is 1.5 m.

The stand reach (#213). A profile also has `standReach`, the distance at which an
engaging champion stops walking in: it stands once its target is within it and in
clear shot, and walks while it is not. It is `rangeMax` for every champion that
keeps its range (rangeMin above 0) and 0.8 of `rangeMax` for the champions with
rangeMin 0, Hargrim, Skerrow and (since #211) Durnhal, with their kit and without
(`STAND_FRACTION` in profile.ts): 1.6 m, 1.2 m and 2.4 m with the shipped kits,
2.4 m, 2.0 m and 2.8 m from the table. All of them stay above 1.1 m, so the walk
ends before the bodies touch (they
touch at 1 m). The melee champion thus stops a step inside its reach and no
longer on the edge of it, where a target that stepped back a little put it out
of reach and made it walk in again (a re-close, see Testing, the approach and
retreat of #213). Only the engage stand reads it: the finisher and the sight
logic of an advancing or kiting bot keep `rangeMax`, so what counts as reach for
them is unchanged (the deadlock check reads `latchReach` since #222, see
Deadlock). The field is one more double of the profile record of the kit cache
(it starts at 0.5, like the other two) and costs no allocation.

The deadlock reach (#222). A profile also has `latchReach`, the distance the deadlock rule measures
an enemy against and at which a latched advance stands to cast (see Deadlock). It is `rangeMax` for
every champion that keeps its range and 1.25 of `rangeMax` (`LATCH_FRACTION` in profile.ts) for the
champions with rangeMin 0, Hargrim, Skerrow and Durnhal, with their kit and without: 2.5 m, 1.875 m
and 3.75 m with the shipped kits, 3.75 m, 3.125 m and 4.375 m from the table. `enemyInReach`
itself keeps `rangeMax` for the finisher and the orb threat test. The field is one more double of
the profile record of the kit cache (it starts at 0.5, like the other two) and costs no allocation.

The rule table of the profile (`RULES` in profile.ts, applied under the same
condition as `KIT_RULES`: a kit of the champion's own id) adds what no kit field
holds. Roster-v1's bot profile sketches are its source, and for Ondrel and
Brimwick roster-v2's (sections 2 and 3); see Openers and escapes for what each
row means. A row also has `escapeWithin`: null for Hargrim, Quillon, Skerrow,
Ondrel, Brimwick, Durnhal, Wrenna and Ysmeer, who keep the common escape trigger, and 3 for Lumeth, whose
trigger is her own; `allies`, the slots the champion presses at an ally
(Lumeth's F, R, M2 and M1, the others none: see Ally slots under Casting); and
`escapeOnly`, the escape slots the walk never presses on their own band (Durnhal's
SPACE, the others none: see Openers and escapes, and Testing, the rules of #211); and
`spendBase`, the EX slots that hold their EX variant back while the champion has counter stacks
(Wrenna's E, the others none: see Order and variants under Casting, and Testing, the rules
of #281).

| Champion | Openers                                                                                                                                               | Escapes                                                 | Ultimate F                        |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | --------------------------------- |
| hargrim  | SPACE (Rush, the dash band); E (Chain Hook), 4 to 7 m, target walking away                                                                            | R (Iron Hide)                                           | pressed in reach                  |
| quillon  | Q (Snare Orb), kit band, target walking toward her                                                                                                    | SPACE (Skip), then R (Hush Ward)                        | pressed in reach                  |
| skerrow  | SPACE (Lunge, the dash band); Q (Quiet Dart), kit band, target with an escape ready; waits at 6 to 8 m while SPACE has 2 to 90 ticks of cooldown left | R (Vanish Step), then SPACE (Lunge away)                | held for a low or cornered target |
| lumeth   | Q (Binding Sigil), kit band, target within 6 m of an ally                                                                                             | E (Lantern Burst), then SPACE (Glide), on a 3 m trigger | allies only, see Ally slots       |
| ondrel   | E (Undertow), kit band, target walking away                                                                                                           | SPACE (Reed Step), then R (Reed Screen)                 | pressed in reach                  |
| brimwick | Q (Flash Powder), kit band, target walking toward her                                                                                                 | SPACE (Flare Step), then R (Smoke Pot)                  | held for a low or cornered target |
| durnhal  | E (Breaker Throw), kit band, target walking away                                                                                                      | SPACE (Bulwark Charge), then R (Aegis Line)             | pressed in reach                  |
| wrenna   | Q (Pinning Shot), kit band, target walking toward her                                                                                                 | SPACE (Tumble), then R (Fade Step)                      | pressed in reach                  |
| ysmeer   | none                                                                                                                                                  | SPACE (Drift), then R (Eclipse)                         | pressed in reach                  |
| other    | none                                                                                                                                                  | none                                                    | pressed in reach                  |

### Dodge

`packages/bots/src/dodge.ts`. Dodging a predicted projectile is a movement
override of the acted intent, not a fourth scored intent (spec section 6,
amended on batch #134 decision 3): a scored intent would go through the delay
ring and be 30, 15 or 6 ticks late, longer than most bolts fly, and would
reset the follower with every dodge. It is decided on the current state after
`aim()`, on the acting path only (no dodge on an idle or a dead think), and it
rewrites `moveX` and `moveY` alone: the intent, the target, the follower, the
casts, the aim, `inspect()` and the `Intent` type stay as they were.

Threat. A projectile is a threat to the bot when, with the bot standing where
it is (its own move is not in the prediction):

- it is not of the bot's team, it is not an ally bolt with no effect on
  enemies (`allyEffects` and empty `effects`, Lumeth's M2, which passes the
  other team) and the bot's id is not in its `hitIds`;
- with `D` the vector from the bot to the projectile, `V` its velocity and
  `R` the champion radius plus the projectile's radius (the sim's reach),
  `c = D.D - R^2` is above 0 (a projectile already overlapping hits on the
  next sweep whatever the bot does) and `b = 2 D.V` is below 0 (it closes
  in), and `b^2 - 4 a c` is not negative, with `a = V.V`;
- the contact time is `t = 2c / (-b + sqrt(b^2 - 4ac))`, the stable root, as
  the aim's lead takes it, and the hit sweep `ceil(60 t)` is at most the
  projectile's `remainingTicks` (champions move before the sweep, and
  `remainingTicks` counts the next one);
- `lineOfSight` holds from the projectile to its point of contact
  (`P + V t`). That is the centre line standing in for the swept circle, as
  Clear shot does for a shot: it may dodge a bolt that a pillar's edge would
  stop, and never misses a hit.

Reaction and the coin. The first think a projectile is a threat, the bot
writes it into a memo: eight entries of projectile id, the think count and
the coin (typed arrays, a ring that replaces the oldest entry). Once
`castDelay` thinks (15, 8, 3: which Difficulty already reads as a
reaction delay) have passed since that think and the hit is still predicted,
one coin is drawn for the projectile, kept in the memo and never drawn again:
a yes when it is under the tier's `dodgeChance` (0.25, 0.5, 0.75). A draw on
every threatened think would compound the chance over the thinks a bolt stays
a threat and shift the aim's stream on every one of them. The think count
counts the thinks that reach the dodge, so a reaction counts acting thinks.
The memo is cleared when the kit cache rebuilds, as the held ally is.

The step. Among the threats whose coin is a yes, the one that hits first, the
lower index on a tie, is dodged: one metre along the perpendicular
`(-vy, vx) / |V|` of its velocity, to the side the bot is already on (`(me -
P).n >= 0`, so the centre line itself takes +), else to the other side. A
side's point must lie in a free grid cell and be reached by a clear segment,
the two tests of the kite step; the move is `steerTowardInto` toward it. With
neither side free there is no override and the bot moves as its intent says.
The step is taken on every think while the hit is still predicted, so the bot
walks out of the lane and stops dodging once the prediction clears.

The rng. The bot's generator has two uses now: the aim error draw, and the
coin. Within a think the aim draw comes first (when the error is redrawn), then
the coins in projectile index order. The coin is mulberry32 written out in
`dodgeInto` over the same `Uint32Array` state, operation for operation, as the
draw in `aim` is (see Allocation). Nothing else draws.

What it does not do: it does not look at champions (a dodge may walk into one;
local avoidance stays unbuilt), it does not weigh the cost of leaving a stand,
and it does not dodge areas.

### The energy orb

`packages/bots/src/orb.ts` and the contest in `bot.ts` (#225, the walk from the warning #437).
Spec section 6 of roster v3: a bot contests the orb when it is up, no enemy is in its threat
range, it is closer to it than any enemy and no living ally of its team is closer (#476);
otherwise it ignores it. The rule
is generic: no profile or kit field has an orb entry. It needs the match flow
with `energyOrb`; in free play, and in a match without the orb, `state.match.orb`
is missing and the bot plays as it always did. The readings, the lead's calls
for #225 (batch #223 decision 12), with a dated amendment line under the spec:

- **Up** means warned or collectible (#437): the phase is `round`, `match.orb` is there and not
  taken, and `phaseTicks` is 1020 or more (`ORB_WARNING_TICKS`, the tick of the sim's `orbSpawn`).
  The sim lets a champion take the orb from 1200 (`ORB_COLLECTIBLE_TICKS`), and the bot never
  reads that tick: it walks from the warning, so a bot that the rule sends is on the orb when the
  sim's step at 1200 can take it, and not 180 ticks behind it. Until #437 "up" meant 1200 or more
  and the warning was no reason to walk. The rule itself is not changed by this: the threat test, the
  nearer test and the remembered enemy of #409 are evaluated on every think from tick 1020 exactly
  as they were from 1200. An enemy that threatens the bot during the walk ends it as it ends the
  walk at 1200: the contest flag is the same decision, and the bot does what it does with no orb
  (and walks again when the enemy leaves its reach, if it is still nearer). The function is still
  `orbUpInto`; no second "warned" test exists.
- **Threat range** is the bot's own reach: an enemy counts when it is alive,
  within the profile's `rangeMax` (inclusive) of the bot and in a clear shot of
  0.5 m, which is `enemyInReach`, the test the finisher uses (the deadlock rule
  used the same test before #222; since #222 its entry reads `latchReach`, see
  Deadlock). Why: it needs no new tuned constant and no new scan, it stays
  generic through the profiles, and bots.md already words it as "in reach". A
  melee champion (rangeMin 0, so a short reach) therefore contests whenever no
  enemy is within its 2 to 3 m; a ranged one (Quillon 12.9 m, Lumeth 11 m) seldom
  contests in mid-fight, since an enemy in a clear shot within its range ends it.
  The alternatives that were weighed and not built: a fixed 6 m danger radius, the
  roster's escape range (B, recorded for the owner's veto), and the enemy's reach
  covering the bot (C), which needs the profile of every enemy on every think and
  would stop nearly every contest on these arenas.
- **Closer than any enemy** is strict, by centre distance to the orb point
  (compared squared): the bot's is less than that of every alive enemy. A mirror
  tie is not closer. Allies and the dead do not count in this test (`nearerThanEnemies`).
- **Nearest of its allies** (#476, decision 13 (a) of #432, `nearestOfAllies` in orb.ts): of the
  allies of a team that are alive, only the one nearest the orb contests it, by the same squared
  centre distance, and an exact tie goes to the lower champion index. A bot with a living ally
  that is nearer, or as near with a lower index, keeps its normal think and does not walk to the
  orb, so two allies no longer walk to it together (before #476 both did, from 1200 and from the
  warning, and whoever stood on it at the sim's step took it). The test reads no sight record: an
  ally is always seen by its own team, so it is the same with the fog on. A human ally counts like
  a bot ally, since the bot cannot tell them apart: in the local game the player's bot ally does
  not walk to the orb while the player is nearer or level (champion 0, the player, wins the tie). A dead ally is not
  counted, and the bot is not its own ally; with no ally (a 1v1) it is true, so a 1v1 plays as it
  did. It is one more test beside the two above, in the same condition: the nearest ally walks only
  if it is also nearer than every enemy and none is in its reach, so when that ally is stopped by
  an enemy in its reach the orb is left to nobody, not handed to the next ally (the rule picks the
  one that may walk; it does not pass the orb on). The test runs on every think, so when the nearest
  ally dies the next one is the nearest on its next think and walks after the reaction delay.

Mechanics. `decide()` sets a flag `orb` in the decision on every path (the
idle path of a match with no enemy alive included), and the flag goes through
the delay ring with the intent and the target, so the contest is as late as any
decision: 30, 15 or 6 thinks by tier. At act time the bot walks only if the orb
is still up (`orbUpInto` again), so an orb that was taken inside the delay is
never walked to. Only the move is replaced: when the acted flag holds and the
orb is up, the move is the path follower toward the orb point (the goal kind
`orb`, a fresh follower on a change of kind, like the others) and the intent's
move is skipped. The intent, the target, the cast gates, the aim, the escapes,
the dodge and `inspect()` stand as decided, so a bot on its way to the orb still
presses what its intent and its kit say, and a dodge still sidesteps. The orb
point is a bot-owned record made in `createBot` that starts as doubles (0.5), as
the sim's geometry does, so an x of 0 (a small integer) on arena 2 does not box
the field. The rule draws no random number.

Measured, on the six shipped kits with the orb on: every one of the 21 pairings
(15 two-kit pairs and the 6 mirrors, with a filler of Hargrim or Quillon as
six-cells.ts has it), both arenas, seeds 101 to 104, match seed 7, normal tier,
played to matchEnd (a scratch, not committed, 42 matches; Durnhal of #211, the
seventh kit, was not in it). A round is an orb round when it reaches tick 1200,
and most do not: normal bots end a round at tick 1000 for most pairings, so the
orb is up in 21 of 79 rounds on arena 1 and 17 of 83 on arena 2 (the #225 scan
read 20 of 78 and 16 of 82; the re-read here is after #187 capped the lead of
the one-hit areas and before the deadlock reach of #222, which was not
re-scanned: the committed cells below are on the merged tree). The bots took it
in 13 of the 21 and 9 of the 17 (62 and 53 percent). The rest of this paragraph
is #225's scan, not re-measured here: with the contest switched off, that scan
has 3 of 18 and 1 of 18, which are the champions that stood on it by chance. The
orb flag (the decision's, before the delay) flips 117 times in those 20 orb
rounds and 70 times in the 16, four bots in each (one contest is a flip to true
and one to false at its end or at the next round). The flips are not spread
evenly: a cell with orb rounds reads 2 to 12 flips, but for the cells with
Lumeth, which read 0 to 46 (Lumeth against Brimwick on arena 1: 46 flips in 2
orb rounds of the 4 bots, about one flip every 74 bot-ticks; the Lumeth mirror
26 and 22; Quillon against Lumeth 28 and 8). A ranged kit's reach is 9 to 13 m,
and a champion that kites in and out of the reach of an enemy flips the threat
test with it, so the contest starts and stops as the distance crosses
`rangeMax`; this is reading A at work (an enemy in reach ends the contest) and
not a bug, and no hysteresis is built (see Not built yet).

Measured for the walk from the warning (#437), a scratch script not committed (`pkg437-measure.mjs`): the
harness's matches with the orb on (normal bots, the harness's match and bot seeds, 3 rounds to win, the
orb of `data/orbs.json`), the 8 pairings of kit i against kit i+1 of the nine harness kits with the first
fill, both modes, the three arenas, seeds 1 to 6: 288 matches on main (b827398) and on this change. An orb
round is a round that reaches tick 1200. "Took it within 60 ticks of 1200" means the step that takes it ends
at phase tick 1260 or earlier; "on it at 1200" means a champion's circle touches the orb at phase tick 1200.

| Per orb round                                       | main       | #437       |
| --------------------------------------------------- | ---------- | ---------- |
| Orb rounds                                          | 349        | 388        |
| Taken by a champion                                 | 253 (72.5%)| 329 (84.8%)|
| Taken within 60 ticks of 1200                       | 70 (20.1%) | 287 (74.0%)|
| Taken on the first step that can (phase tick 1201)  | 27 (7.7%)  | 247 (63.7%)|
| Take delay after 1200, median (p75, p90)            | 104 (175, 247) | 1 (1, 111) |
| A champion on the orb at 1200                       | 29 (8.3%)  | 249 (64.2%)|
| A team on the orb by 1200, none / one / both        | 266 / 81 / 2 | 115 / 270 / 3 |
| First touch from the warning, per team that touches, median tick | 1290 | 1121 |
| Taker team A / B                                    | 133 / 120  | 168 / 161  |
| The team that touches it first from the warning took it | 243 of 253 | 325 of 329 |

By arena, taken within 60 ticks: arena01 29 of 117 against 91 of 128, arena02 17 of 127 against 102 of 133,
arena03 24 of 105 against 94 of 127. The pre-walk is what moves the taker: a bot that is nearer than every
enemy and has none in its reach is on the orb at 1200 and takes it on the first step, where before it started
to walk then and the orb stayed up a median 104 ticks. The count of orb rounds differs because the matches
differ once the bots move earlier; it is not a rate of the rule. The committed balance block
(`docs/design/balance.md`) predates this change: it was played with bots that walk at 1200, and the balance
batch after #432 regenerates it. Orb-off matches are unchanged: the per-step checksum digest of PR #417's
script over 96 matches with no `energyOrb` (both modes, 8 pairings, three arenas, seeds 1 and 2) is the same
on main and here.

The committed matches (`orb-match.test.ts`) are the Lumeth mirror of the six
kits (a Lumeth and a Hargrim against a Lumeth and a Hargrim), played to matchEnd
with the orb of `data/orbs.json`: the pairing whose rounds are long enough for
the orb rounds and whose bots take it in more than half. It was the Quillon v
Lumeth pair of #225 until #187 capped the lead of the one-hit areas, when that
cell read exactly half (2 of 4) on arena01; the scan above was then re-read with
the Lumeth mirror in place.

| Arena   | Ended | Longest ordinary round | Orb rounds | Taken | Taker team | Worst stall |
| ------- | ----- | ---------------------- | ---------- | ----- | ---------- | ----------- |
| arena01 | 8486  | 2687                   | 3          | 2     | A 0, B 2   | 41          |
| arena02 | 12736 | 4471                   | 4          | 4     | A 3, B 1   | 16          |

The arena02 cell was re-recorded by #437 (it read 9611, 2609, 4 rounds, 4 taken, A 3 and B 1, stall 15 before
the walk from the warning; 10029, 3596, 3 rounds, 3 taken, A 1 and B 2, stall 21 after it) and again by #476 (only
the nearer ally walks to the orb: the table above). The table is the `console.log` line of the test, read on the
head of #476 after #478 merged. On main at that merge (8ac846d, and the same on main with #475, 6608425) the line reads 9167, 1854, 4 rounds, 4 taken, A 2
and B 2, stall 25 on arena02 and 8486, 2687, 3 rounds, 2 taken, A 0 and B 2, stall 41 on arena01, which is the
arena01 row above and was not the row before (11085, 3658, 4, 3, A 1 and B 2, 15, the figures the cell's budget
was set from: `cellOf` takes the end tick and the longest round only for the budget, the test asserts neither). The
ally rule leaves the arena01 match as it was.

The mirror of the product's match (Hargrim and Quillon a side) is not that pair: its
rounds end before tick 1200 but for one of its 6, so it has 0 and 1 orb rounds on the two arenas. A cell
takes 6 to 8 s locally (the longer Lumeth mirror rounds), and the two cells are the
only committed matches of #225 (testing.md, Check suite: the unit job is near its
time).

### Fog of war: the readers of a record (#397)

`think(state, sight?)` (API above) passes the record to every place that reads an enemy champion
or a projectile of the other team. The test at each is the one of `packages/bots/src/view.ts`,
`seesChampion(view, c)` and `seesProjectile(view, index)`: true with no record, true with a record
whose `fog` is off, else true when the mark is 1. It is one cheap test at the reader and no second
code path, so the default path is the code it was, with one more comparison in each loop.

Gated, with where the record comes in:

- `chooseTarget` (bot.ts): the scan for the nearest enemy and the lookup of the current target
  through `enemyAlive`. An enemy that is not marked is no candidate, and the target of the last
  think, once it is out of sight, is replaced.
- `enemyAlive` (bot.ts): the one lookup of an enemy by id. `think` uses it for the acted target (the
  target `delay` thinks old), and `move` for the same target: a target that has stepped out of
  sight since it was decided is no target, so the bot idles on that think and the intent returns
  when the decision of a visible one reaches the front of the delay line.
- `finisher` (bot.ts): the scan of enemies in reach with a clear shot at low health.
- `enemyInReach` (bot.ts): the reach test that stops the orb contest.
- The deadlock entry loop in `move` (bot.ts): the reach test with `latchReach`, written out in
  place (see the comment there), gated like `enemyInReach`.
- `teamAhead` (bot.ts): the enemy's side of the health sums counts the alive enemies the record
  marks. A team that cannot see an enemy counts it for nothing, so it is ahead more often. The
  memory does not change this: it holds a place and a velocity, not a health.
- `nearerThanEnemies` (orb.ts): the orb contest's "nearer than every enemy" skips an unmarked
  enemy that the bot does not remember, and measures one it remembers at the place it last saw it
  (the memory, below).
- `dodgeInto` (dodge.ts): the threat scan skips a projectile of the other team that is not marked,
  by its index in `state.projectiles`, before it reads any field of it. The sidestep reads the
  projectile it chose, which is a marked one.

Read and left ungated, and why:

- `nearestOfAllies` (orb.ts): the orb contest's "no living ally is nearer" reads the allies of the
  bot's team from the state, not the record: an ally is always seen by its own team.
- Allies, whole: the ally scans of `casting.ts` (`nearAllyOf`, `allyForSlot`, the Lumeth rules), the
  own spawn, the own side of `teamAhead`, the held ally of the aim. The record marks every champion
  of the team, and the promise is about the other team.
- The `team` and the `id` of every champion, which each scan reads to tell an enemy from an ally
  before it tests the mark, and `alive`, which the ally scans of `casting.ts` (`nearAllyOf`,
  `allyForSlot`) read of every champion before the team test (`!c.alive || c.team !== me.team`).
  The roster is not what fog hides: the record is indexed by id and its marks are the sim's
  `c.team === team` rule. The `alive` read cannot change a decision, since a champion that fails the
  team test is skipped whatever it says, but it is a read of an enemy's field, and the metamorphic
  test replaces `alive` of an unseen enemy (and leaves `id` and `team` alone), so it would be caught
  if it ever did.
- The target. `decide`, `computeCues`, `updateRuns`, `chooseEscape`, `kiteStepInto`, `aim` and the
  seek-shot functions take a target that `chooseTarget`, `finisher` or `enemyAlive` returned on the
  same think, so it is a marked one, and read its position, velocity, health, cooldowns, statuses,
  cast and kit. Nothing in them looks up another enemy.
- `state.areas`: no bot reads an area. The dodge is built for projectiles (see Dodge). The
  record has the marks and the metamorphic test replaces the unseen areas, so a bot that reads one
  one day is caught by it; `view.ts` says where its test goes.
- The arena, the obstacles, the match state, the orb and the ring: never hidden. `state.kits`,
  the definitions of the game and not the state of a champion.

`packages/bots/test/fog.test.ts` is the proof. Its metamorphic test plays 7 matches of 1000 ticks
with the orb on, each on one arena (`INDICES` in the file: 4 in 2v2 and 3 in 3v3, which together
put every kit on the field in both modes; a test of the file says so), as full-vision bots, and on
every tick a twin pair of bots per champion: the first thinks on a clone with bolts and areas of
both teams added, the second on a second clone in which every enemy champion, projectile and area
the record does not mark is replaced by random values. The orb is shown up in alternate blocks of
30 ticks (two reaction delays of a normal bot), in the clone only (the clones are never stepped, the
match plays on without it), beside a champion of the block, so that the orb contest runs and its
reach tests read the enemies. Every champion of the clone carries full energy in alternate blocks of
60 ticks, in the clone only too: the ultimate costs 100 and the bars of a match rarely get there, and
with no F press a read that only feeds F (its band, the cues that gate it, the energy it holds back)
is invisible to the test. The bots press F on 3288 thinks in the geometry mode and 1574 in the sticky
mode (every kit presses it in both; the random mode shows none, as it shows no press), and the test
asserts the floor. The mutation of PR #400 review round 2, a read in `computeCues` that sets `fOk`
false when any other enemy, seen or not, is within 3 m of the target, was green before the energy
blocks and is red after them. What the scramble replaces: of a champion, everything but `id` and
`team` (`championId`, position, velocity, facing, aim, health, maximum health, the recoverable band, energy, `alive`,
statuses, dash, cooldowns, cast and counter); of a projectile, `id`, position, velocity, `radius`,
`remainingTicks`, `pierce`, `hitIds`, `effects` and `ownerId`, and it keeps `team`, `allyEffects`,
`endArea`, `bonusDamage` and `castId` (`dodgeInto` reads `allyEffects` of a bolt of the other team, and only after the mark test
of its own loop, dodge.ts: a read of it before the mark would go uncaught, because the scramble
keeps the field);
of an area, `id`, position, `radius`, `remainingTicks`, `intervalTicks`, `ticksToNextApply` and
`effects`, and it keeps `type`, `ownerId`, `team`, `targets`, `fuseTicks`, `bonusDamage` and
`castId`. The two bots must give the same input, intent and target on every think, which covers the
private state too, the memory of F5b included: a bot that read an unseen thing once would drift from
its twin from then on. The random and sticky modes have the bots search on 3818 and 4350 thinks (a
bot that stands idle and walks with no orb shown, which counts the exploration and the retreat hold of #460 as
well as the search: 1244 and 1662 before them (1084 and 1444 with a marked bolt), and 3903 and 3243 before search v2 of #439, which drops
the places the team sees empty), the geometry mode on 14, and the test asserts the floor (1000) for the
first two. Of those walks 3448 and 3891 (10 in geometry) have a bolt of the other team that the
record marks in the state, so the dodge of a walking bot has something to read, and the test asserts
more than 500 of them in the same two modes; the clones carry the bolts the record leaves out as random
ones, so a dodge that read one would drift from its twin. It
runs in three modes, because each catches reads the others miss: the record of `teamSight`
(geometry, where few enemies are hidden but the hiding is real), a record of coin-flip marks drawn
on every tick (any enemy is unseen on any tick, in every scene, but a target never stays seen for a
run of ticks, so the finisher and the deadlock loop show here and a press does not), and a record
whose marks of the enemy champions hold for 60 ticks before a new coin (staggered by champion id),
so a target stays seen, or unseen, for the length of a windup, a press run or a cast: the reads
that only feed a press are visible here (an ally scan of Lumeth's Binding Sigil that counted every
champion but the target went unseen in the first two and is red in this one). The same file checks
that a record that marks everything, and one with `fog` off and every mark 0, give every input of
`think(state)` over whole matches, and that a bot whose record marks no enemy, once its memory has
run out and with no cell to explore (a ring of no size, since #460: the bot explores otherwise), does what it
does with every enemy dead (the idle of Decisions), the walk to a collectible orb included.

### Fog of war: the memory and the search (#409, #439)

`packages/bots/src/memory.ts`, with the readers in `bot.ts` and `orb.ts`. The memory is what 4C of
the design adds beyond reading only what the record marks: a bot that has lost sight of every enemy
walks to the place it last saw one instead of standing, drops a place it sees empty and goes on to
the next (search v2, #439), and dodges on the way. It exists only for a bot with a record
whose `fog` is on; with no record, or with `fog` off, the bot sees everything, writes nothing and
decides what it decided before.

- What it holds, by champion id (six slots, a match has at most two teams of three): the tick of the
  last sighting (an `Int32Array`, -1 for none) and the position and the velocity, four
  `Float64Array`s, all made once in `createBot` and rewritten in place, so a think allocates nothing
  with it. It is per bot: two bots of one team do not share it. The two integer fields `round` and
  `tick` say which round and which tick the last write was.
- The write, on every think of a bot with a record whose fog is on (`observe`, after the dead bot's
  early return): every enemy the record marks and that is alive is written as it stands, with this
  tick; one the record marks and that is dead is forgotten; one it does not mark is left as it was,
  and none of its fields is read. So everything in the memory was seen when it was written, which is
  why the metamorphic test still holds.
- Kept 300 ticks (`MEMORY_TICKS`, 5 s, the design's starting value, not measured): an enemy last
  seen at tick T is remembered at every tick from T to T + 300 and forgotten from T + 301. The age
  is read from `state.tick`, so it is a function of the state and the memory.
- The round reset: a round starts with the champions at their spawns, and the record hides the
  other side on two of the three arenas (arena02 and arena03, in both modes: nothing is seen at the
  start of a round, measured), so a memory that started empty would leave a bot standing at its spawn
  for as long as it saw nobody. When the round of the match is another than the last think's (or the
  tick of the state is earlier than the last think's, which is another match), the memory drops every
  sighting and writes each enemy at its spawn point, standing, as of this tick (the spawn of a
  champion is its rank among its team by id, as `createMatch` places them, and as `ownSpawnInto`
  reads the bot's own). The spawns are the arena's and the roster's, public, and not a read of an
  enemy's field. It is the first think of a bot under fog that does this as well. The spawns are
  therefore a remembered place like any other: they run out 300 ticks later, and a sighting
  replaces them.
- The search (`searchPointInto`, and the branch in `think`): when this think's decision is idle (no
  enemy is seen, see Decisions) and the memory holds an enemy, the move of the bot is the path
  follower toward the place. The place is of the remembered enemies of the other team, those whose
  place the team does not see empty (the next bullet), the one nearest
  to the bot (a tie goes to the lower id), and is its last seen position moved along its last seen
  velocity for the ticks since, at most `PROJECT_TICKS` (30, half a second) of them, and clamped to
  0.5 m inside the arena: the velocity is what makes the bot head for where an enemy that rounded a
  pillar at a run is, and not for the pillar. The velocity is the walking one before the sim's
  collision, so an enemy last seen pushing along an obstacle projects into it: when the projected
  place is one a champion's centre may not stand at (`segmentClear` of a segment of no length), the
  place is the last seen position instead, which the sim had resolved clear. A goal inside an
  obstacle has no cell for the path planner, and the bot would stand for the rest of its memory. The goal kind is `search`, so the follower is fresh on
  the change from another kind, as for the orb. The search replaces the move only, as the orb contest
  does: the bot keeps its aim and presses nothing, because the acted decision is idle (an acted
  target that is out of sight is no target, see `enemyAlive`), and `inspect()` says idle, target -1,
  while it walks. It does not wait for the reaction delay: it acts on its own memory, which is not a
  change of the world to react to. The orb contest goes first when both apply: the bot walks to an orb
  it is nearer to than any enemy it sees or remembers and than any living ally (#476), as an idle bot did before.
- A place seen empty is dropped (#439, search v2; in `searchPointInto`). The search runs only on a
  think that sees no enemy, and an enemy standing where a living champion of the bot's team has a
  clear line would be marked: the record marks an enemy when any living champion of the team has a
  clear centre to centre segment to it, through the obstacles that block projectiles, with no range
  limit (`teamSight`, vision.ts). So the bot tests every remembered place, the one it would walk to
  (projected, as above), with the `lineOfSight` of sight.ts (the bot's own port, which gives the
  sim's answer and allocates nothing, over the bot's own scratch), from each living champion of its
  team, itself and its allies (the positions of its own side are never hidden), and writes -1 into
  the entry of a place that is seen: that enemy is forgotten until it is seen again. The search then
  goes to the nearest place left, which is the next remembered place. A bot that stands on the place
  sees it from there, so arriving is the same test, and the bot no longer stands at the place until
  the memory has run out: with no place left it explores (#460, the next section), and what it did
  before that, the idle of Decisions with the walk to a collectible orb, is what it falls back on when
  there is nothing to explore. Every remembered place is tested and not only
  the nearest, so a place that is seen empty goes whether or not it was the one the bot walked to.
  Nothing of an enemy is read for this, only the memory, the arena and the positions of the bot's side,
  which is why the metamorphic test holds. The store is made on every candidate, with the entry's own
  value when the place is kept, and not only in the branch of a drop: V8 compiles `think` long before
  the first drop, and a store that has not run has no type feedback (#346, `dodgeInto`). It still goes
  to one place at a time, with no sweep of several, and the 300 and the 30 ticks are unchanged. A
  place is dropped on a think that searches: a bot that walks to the orb (the contest goes first)
  tests nothing on that think, and the contest counts a remembered place until a search think drops
  it.
- The orb contest (`nearerThanEnemies`, orb.ts): an enemy the record does not mark counts as near
  when the memory holds it, measured at the place it last saw it (as written, not projected), and
  is not counted when it does not. The reach test that stops the contest (`enemyInReach`) is still
  of the enemies the bot sees: a remembered place is not a clear shot.
- The dodge stays on projectiles the record marks. The memory has no projectile and the dodge does
  not read it: a bolt of an enemy the bot does not see, and that the record does not mark, is not
  dodged, as in F5a. A searching bot dodges (#439): on a think that searched, `dodgeInto` runs after
  the follow as it does for an acting bot, with the same record and scratch, and the move is copied from
  `command` into the input on every searching think, whatever `dodgeInto` returns (it writes `command`
  only when it returns true, dodge.ts, so a false leaves the move as the follow made it): the two stores
  have feedback from the first search think and not from the first sidestep (#346). It draws its coin from
  the bot's own generator (the idle path drew none before) and, when it steps aside, rewrites the move
  alone: the follower, the goal kind and `inspect()` (idle, target -1) stay as they were, and the aim
  and the buttons too. A bot that does not search, with no record, with `fog` off or with nothing
  remembered and nothing to explore (#460: an exploring bot dodges as a searching one does), returns
  before the dodge as an idle bot always did, so with no record the code of the
  idle path is what it was (the per-step checksum digest of PR #417's script over 96 matches with no
  record is the same on main and with #439).
- The team sums (`teamAhead`), the finisher and the reach tests do not read the memory either: a
  remembered enemy has a place and a velocity, not a health or a clear shot.

Tests. `packages/bots/test/memory.test.ts` pins it: an enemy seen and then hidden is remembered for
300 ticks and forgotten after, a sighting refreshes it, a seen death or a round reset drops it, the
first think of a round writes the spawns, the memory is per bot and with no record writes nothing;
the place (nearest, tie, projected by at most `PROJECT_TICKS`, inside the arena, the last seen one when
the projected one is inside an obstacle; with the team's sight hidden, so that these test the choice
and not the drop); a bot that lost sight of its target walks to a place it cannot see, from the first
think and with no delay, and stops on the think where its line to the place clears, having dropped it
(the test checks every think: it walks if and only if the place is hidden from it); it stands as it does
with every enemy dead once the memory has run out; it fights an enemy it sees again; and the orb contest
with an enemy it remembers near the orb (it leaves the orb and searches, the place behind a wall) and
with one it remembers far from it (it walks to the orb whatever stands near it now). Search v2 (#439)
adds: a place the bot sees empty is forgotten and the search turns to the next one (a bot that has a
nearer place in view and a farther one behind a wall walks to the farther); a place no one of the team
sees is kept; an ally that sees it empty drops it, a dead ally does not; the bot on the place drops it;
the projected place is the one tested, and not the last seen one; a dropped place does not come back; a
bot that has dropped every place stands; and a searching bot steps aside from a bolt the record marks
(the sidestep is the bolt's perpendicular), does not from one it does not mark, and a bot with no record
or with nothing remembered does not dodge. The heap check has more scenes (below, Allocation).
(Since #460 a bot with nothing remembered explores, and dodges; the last clause and the bot that
"stands" above are as they were before it, see the next section.)

### Fog of war: the exploration (#460)

The stall it ends. Under fog, after the energy orb is taken and the ring has closed to its 3 m end
circle, an obstacle inside the circle can block the sight between the two sides: the pillar of
arena01 (1.5 m) and the wall of arena03 (1 by 4 m); arena02's end circle is open. The 5 s memory runs
out, nothing is left to search (a place that the team sees empty is dropped), and every living bot
idled for good. No rule ends such a round (the ring holds at 3 m, there is no win by the timer,
rules.md 1.1 and 1.3), and in a local game with only bots left alive it never ended: 253 of the 39 312
matches of the sight block of balance.md section 4 hit the budget of 60 000 ticks, all the same state
(207 on arena01, 46 on arena03).

The branch (`explorePointInto`, memory.ts, and the arm of the move in `think` after the search). The
order on a think of a bot with a record whose `fog` is on is: the orb contest; the retreat hold
(below); the search of a remembered place; the exploration; the move of the acted decision. The
exploration runs when this think's decision is idle (no enemy is seen), no place is left in the
memory that the team does not see empty, the record leaves at least one enemy champion unmarked
(`enemyUnseen`: it reads each champion's `team` and mark and nothing else, so a record that marks
every enemy explores no more than a bot with no record does), and the orb is no contest. It has the
search's shape: the goal kind is `explore` (a fresh follower on the change of kind), the move is the
path follower's, the aim and the buttons stay as an idle bot's, `inspect()` says idle and target -1
while it walks, and it dodges the bolts the record marks as a searching bot does (`searching` is
true: the same store of the move on every such think, #346).

- The goal. The bot walks round the centre of the arena, the ring's centre when there is a ring, at
  the radius it is at: the goal is the free cell of the navigation grid, inside the ring (a cell
  centre `EXPLORE_MARGIN`, a quarter metre, or more inside its edge, so the walk does not leave the
  circle where 10 damage a second wait), nearest to the bot's own position turned 45 degrees about
  the centre. Team A turns counter-clockwise and team B clockwise (cos and sin of 45 degrees are
  `Math.SQRT1_2`: no trigonometry), so two bots of different teams that an obstacle hides from each
  other come head on and see each other within half a turn, from whatever side each starts. A tie goes
  to the lower cell index (the scan runs in index order); no free cell inside the ring (a ring under
  `EXPLORE_MARGIN`) is no goal, and the bot stands as it did. The scan reads the ring's bounding box of
  cells (both bounds are included: 13 by 13 in the end circle of the 30 by 20 m arenas, columns 24 to 36 and
  rows 14 to 26), or the whole grid with no ring (before the sudden death), and does
  no line-of-sight test: a sum of squares and a comparison per cell, so the cost is no concern
  although the branch can run on every think of a bot. The goal is the free cell nearest to a point
  that moves with the bot, so the follower replans as the search's does (its plan allocates by design,
  a steady think does not).
- What it reads. The arena, the ring, the grid, and the bot's own position and team. Nothing of an
  enemy, so the metamorphic test of `fog.test.ts` holds, and it writes nothing of the memory: a walk
  is no sighting. It runs only for a bot with a record whose `fog` is on, so a bot with no record
  decides what it decided before, byte for byte (Verified, below). It keeps no state: the two doubles
  of the scan are fields of the bot's `SightScratch` (`from` takes the turned position and
  `bestDistance` the smallest squared distance, as `nearestSightCellIn` keeps them), and the rest are
  integers and locals of one function.
- Why not the nearest place the team does not see. That was the first build, and it fails twice. The
  nearest unseen place moves with the bot, since a step round an obstacle's side shows the cells behind
  it and hides the others: two bots at the ends of the wall of arena03 stepped back and forth for the
  budget. And on a pillar both bots turn the same way round, half a circle apart, at the same speed,
  and chase each other for good. A turn about the centre, one way for each team, needs no memory and
  has neither.
- What it is not: a search for the enemy. It does not know where the enemy is, drops no place and
  keeps no state; it ends when the bot sees an enemy (a target, Decisions) or remembers one (the
  search comes first).

The retreat hold. The exploration, once it moved the bots, showed a second stall in 2 of the 254
replays: two bots at low health meet at the edge of the pillar's shadow (the tangent), each sees the
other for one think, retreats a step, loses it, searches or explores a step back and sees it again.
Every sighting refreshes the memory, so the search never ran out either. Now a bot that was acting a
retreat from an enemy it saw, and has lost sight of it, goes on to its own spawn for
`RETREAT_HOLD_TICKS` (60 thinks, 1 s) while it remembers an enemy (`remembersEnemy`, memory.ts: with
every enemy seen dead the memory holds none, so a record that marks everything holds nothing), and
neither searches nor explores in them. `retreatHold` is an integer of the bot: set to 60 on each think
with a seen acted target whose intent is retreat, cleared on a seen target of another intent, on
death, on a think with the fog off and on a think that remembers no enemy, and counted down on the
thinks that walk. The clearing on a think that remembers no enemy is the guard of the hold: the hold
branch itself tests no memory, so a target seen dead ends the hold at once, and a later sighting of
another enemy, shorter than the reaction delay (15 thinks at normal), cannot resume the old hold. The walk is the
follower's, goal kind `spawn`, and the bot dodges the bolts it sees as a searching one does. A
retreat to the spawn leaves the end circle, and the ring takes 10 health a second from a champion
outside it: the cycle of retreat, hold and exploration costs health each time round, so the round ends
in the sim's own way, as it does with full vision. The value 60 is a flat one, and the 254 replays
below measured the range round it: with the hold at 0 one of them reaches the budget (Ondrel v Quillon
with Skerrow and Ysmeer, 3v3 arena01, seed 1) and the other 253 end, the longest at tick 24 424, and
with 20, 60 and 120 thinks all 254 end, the longest at tick 17 507, 18 344 and 18 890. (Before the merge
with #463, which changed the course of the replay, Brimwick v Lumeth with Ondrel, 2v2 arena01, seed 8, was a
second hit at 0; it ends at tick 5000 at 0 and at 60 now.) So 60 sits inside a range that works, and needs
no further measurement; it is not tuned within it.

Tests. `packages/bots/test/explore.test.ts`, written before the code: the scenes of the stall (two
bots in the 3 m end circle with the pillar of arena01 or the wall of arena03 between them, the memory
out, must see each other within 600 ticks, from four placements; the same two bots on arena02, where
the circle is open, see each other on the first tick); the tangent scene (arena01, Ondrel at 18 and
Brimwick at 7 health at the pillar's tangent, with the sim's ring taking health, the round must be
decided within 3000 ticks: red without the hold, green with it); the goal (the turn of each team, a
free cell inside the ring from seven positions, the same wherever the enemy stands, the whole arena
with no ring, none for a ring under the margin, the state unchanged); the walk (it walks where a bot
with every enemy dead stands, keeps its aim, presses nothing, dodges a bolt the record marks and not
one it does not); and the hold (a retreating bot at 24 health walks west to its spawn for exactly
`RETREAT_HOLD_TICKS` thinks after the enemy is hidden, where a search would walk east; a seen enemy of
another intent clears it; a target seen dead ends it, and the sighting of another enemy that is
shorter than the reaction delay does not resume it). `memory.test.ts` and the frozen scene of `fog.test.ts` that pin the idle of
Decisions give the bot a ring of no size, which leaves the exploration no cell, so they still pin the
search alone and the idle it falls back on. `fog-allocation.test.ts` has three scenes for it
(`nothing marked, nothing remembered, no place to explore`, `explore, nothing marked, nothing
remembered` and `explore, end circle with the pillar between`; Allocation, below). The hold has a
test of its own there, since a frozen scene read for 600 thinks would measure the search the hold ends in:
`allocates under the limit per think inside a retreat hold, re-armed every cycle` marks the enemy for 20 thinks
(the hold is set), hides it for 60 (the hold runs out), warms up for 20 000 thinks of such cycles and
reads the thinks 10 to 49 of each hold, after the follower is made and planned; every think read must walk
west, to the spawn, where a search walks east. A hold that made a follower on every think
(`follower = createFollower()` after `retreatHold--`) reads 2152 B a think there, red in the default
tier.

Verified. The 253 budget-hit configs of the committed block of balance.md section 4, and the one PR
#466 added (2v2 Lumeth v Quillon, fill Skerrow, arena01, seed 2), were listed from the block's
"Budget hits" list and played with the sight through `playMatch` of `tools/balance/harness.ts` (a
scratch loop, not committed). On main (91ae11a, with the heals on the band of #463) 210 of the 254
reach the 60 000-tick budget (218 on f00754c, before #463; the block is older than the heal cap of #354,
so the others end another way on main); with the exploration alone, measured on f00754c, 2 do (the
tangent stall above); with the exploration and the retreat hold none does, on f00754c and on the head
merged with main (the 254 played again after the merge), and the longest ends at tick 18 344 (Brimwick
v Ondrel with Wrenna, 2v2 arena01, seed 3), the same on both. `playCells` of `harness.test.ts` asserts
that every match of its 36 cells ends; the exception it named for #466 is gone. The per-step checksums
of the 96 seeded matches of PR #417's digest (every kit against the next of the nine kits, both modes,
seeds 1 and 2, the three arenas) are the same on main 91ae11a and on the merged head with no record
(full vision: 510 338 steps, `ab67ac5a…`, the 96 per-match lines equal; it was 517 723 steps,
`50d2adb7…`, on f00754c, before #463 moved the Lumeth matches); with each team's sight record the
digest moves, as it must (536 339 steps, `a0b47de8…` on main; 511 017, `fd56962b…` on the head; the
bots now explore and hold). The balance block is not regenerated here (the behaviour batch's
regeneration does that); it still lists the 253.

## Clear shot

`clearShot(state, from, to, c)` in `packages/bots/src/sight.ts`: the sim's
`hasLineOfSight` along the centre segment and along two segments shifted
sideways by `c`, one each side, so a shot of radius `c` fits. A zero-length shot
has only the centre segment. It is a pure function of the state and draws no
random number. Why: a position on the edge of an obstacle's shadow has a line of
sight, but every bolt with the smallest aim error hits the obstacle. Without the
test both Quillons of the kit headless run stood on the edge of the pillar's
shadow and never landed a bolt again. Three lines are a stand-in for the swept
circle of the sim, and a shot can still clip in two cases: an obstacle narrower
than `c` that lies between two of the three lines (a post of radius under `c` / 2,
or a thin wall parallel to the shot), and a flight line that the lead or the aim
error (up to 12 degrees on easy) moves off the centre-to-centre segment.

- A cast uses `c` = the radius of the first top-level projectile of the ability
  it would press, or the champion radius 0.5 m when the ability has none, with
  one exception: a press whose ability's first top-level effect is a `meleeArc`
  gets no clear-shot test at all (#186). The sim's arc ignores obstacles
  (`melee.ts`, and "A melee arc ignores obstacles" in simulation.md), so the bot
  presses what the sim lands, as a human does. Why: the test is for what an
  obstacle stops, and the reason above, a bolt that hits the obstacle at the
  smallest aim error, does not hold for an arc. The exception reads the first
  effect only: an arc after a dash (the EX Lunge, whose dash stops at an
  obstacle) or after a teleport (Reaper's Dance, whose teleport needs a line of
  sight, `motion.ts`) keeps the 0.5 m test, and so does every area (Hargrim's
  Ground Slam (M2), though the sim places an area through an obstacle too: the
  rule names the arc). The four melee presses are Hargrim M1, Skerrow M1, Rend
  (Skerrow E) and its EX variant; the cache holds the flag beside the dash flag
  (`baseMelee`, `exMelee`), and the press oracle of the tests keeps the same set
  (`MELEE`), which a table test works out again from the kit files. If the sim's
  choice about obstacles ever changes, this exception goes with it.
- A stand (engage, kite), the sight-cell search and the finisher use `c` = 0.5
  m, with one exception: a bot that could press F now stands, and searches for a
  sight cell, with `c` = the width of F's shot when that is wider than 0.5 m
  (`sight.standClearance`, a double field that starts at 0.5). "Could press F
  now" is the reserve test of Casting plus the full 100 energy. Why: a wide
  ultimate (Quillon's 0.6 m) waited behind cover that a 0.5 m shot clears and
  never cast; a Quillon at 100 energy stood on the edge of the pillar's shadow.
  The finisher, the reach test of the deadlock rule and the tests' stall oracle
  keep 0.5 m, and every other think of a kit whose F is wider changes nothing.
  These checks keep 0.5 m for a melee kit too (#186): they decide where a bot
  stands or whom it fights, not whether a press lands.

## Casting

`packages/bots/src/casting.ts` (not `cast.ts`: the sim has one) and
`packages/bots/src/reach.ts`. The bot finds its kit in `state.kits` by champion id
on every think and derives from it, once, what it needs (see Allocation): the reach
band and the shot width of each slot's base ability and EX variant, and the profile.
It keeps that cache for as long as the kit found is the same object and the champion
id is the same, and rebuilds it otherwise.

Reach band of an ability, from kit data (`abilityReach`), with `CR` the champion
radius 0.5 and `offset` starting at 0 along the top-level effects:

| Effect                           | Band                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------ |
| `projectile`                     | `[0, offset + speed * lifetimeTicks / 60]`, multiplied first; none when `effects` is empty |
| `meleeArc`                       | `[0, offset + radius + CR]`                                                                |
| `area` on enemies or all, `self` | `[0, offset + radius + CR]`                                                                |
| `area` `ahead d`                 | `[offset > 0 ? 0 : max(0, d - radius - CR), offset + d + radius + CR]`                     |
| `area` `aim R`                   | `[0, offset + R + radius + CR]`                                                            |
| `area` on allies                 | none                                                                                       |
| `dash D`                         | for its `then` effects, `[0, offset + D + b.max]`: a dash stops at the first body it hits  |
| `teleport R`                     | none; adds R to `offset` for the effects after it                                          |
| `applyStatus`, `shield`, `heal`  | none (they land on the caster)                                                             |

The band of an ability is the hull of its effects' bands, null when no effect has
one. A target is in reach when `band.min <= d <= band.max - RANGE_MARGIN`, both
ends inclusive, with `d` the centre distance and `RANGE_MARGIN` 1 m: a target
walking away at 5.5 m/s gains 0.825 m during a 9 tick windup.

Two keys of the sim add nothing to a band (#307, Ysmeer's kit): the `fuseTicks` of an area, which
delays the hit and does not move or resize it, and the `endArea` of a projectile, which spawns
where the projectile ends, so it lies at the top of the band the flight already has. The Falling
Star (M2, `aim` 11, radius 2, fuse 45) reads 13.5 m and Supernova (F, `aim` 12, radius 3.5, fuse 90)
16 m, as unfused areas would, and Gravity Well and the Comet EX read their flights, 10 m and 12 m.

Gates, copied from steps 3b to 3d of the sim's `step` and read on the state the
bot thinks on. Step 3b counts cooldowns down, step 3c fires a windup at 1, then
step 3d tries a new cast. For each slot, with the ability it would cast:

- the bot is alive, the acted intent is not idle and the acted target is an alive enemy;
- windup: none in progress, or `windupLeft` is 1;
- cooldown at most 1 (a 30 tick slot casts on ticks 0, 30 and 60);
- energy: F needs 100, an EX variant 25, otherwise 0;
- no `stun` and no `silence` (silence includes SPACE); under `root` an ability with
  a top-level `dash` is skipped;
- on an escape think no ability that starts with a dash: the dash hold, below;
- in reach, with a clear shot (see Clear shot) of the width of that ability
  (none for a melee arc), and the slot's condition if its opener rule has one
  (see Openers and escapes);
- the cast delay, below.

Order and variants: on an escape think (see Openers and escapes) the escape slots of the
profile go first, in the order of the rule; otherwise, and after them, the bot presses the first
slot in F, R, E, Q, SPACE, M2, M1 that passes, one slot per think, skipping the slots the escape
choice already tried. A slot listed in `kit.ex` casts its EX variant
(buttons plus SHIFT) when the energy is at least 25, the variant has a band and F
is not holding the energy back; otherwise it casts its base ability without
SHIFT. The escape choice reads the same rule (`exFor`, exported for it, #475): an escape slot
with an EX variant is pressed as one under the same energy and reserve conditions, with the
variant's own landing (Skerrow's EX Lunge away, 8 m), and as the base ability otherwise (also
where the variant finds no landing: the base's own landing is then checked); the
slot is still skipped by this walk. F always casts its base ability and is never sent with SHIFT. A slot on the `spendBase`
list of the rule (Wrenna's E, Heartseeker) casts its EX variant only with no counter stacks:
while `counter.count` is above 0 it is pressed as the base shot, which spends the stacks (4
damage a stack and no energy; the EX is 20 damage for 25 energy and spends nothing, so the base
shot ties it at 1 stack and beats it from 2). One more Uint8 column of the kit cache and an
integer read in `exFor`; nothing allocates.

Energy reserve: F holds the energy back while F is ready (its cooldown is at
most 1, as the cast gate reads it), its base ability has a reach band, the
energy is at least 75, which is the 100 that F costs less the 25 of one EX
press, the acted target is within F's reach (its band less the margin) and F's
own condition holds (always, unless the profile holds F, see Openers and
escapes). The EX variants are then not cast, and the band and the shot width the
slot is tested with are those of its base ability, so a slot whose base reach is
shorter than its EX reach waits for the target to come in. Why: greedy EX
spending kept the energy of the kit headless run under 66, so the ultimate never
fired. Only an ultimate with a band holds the reserve: a support ultimate that
reaches allies only (no band) would otherwise keep every EX variant held for
good at 75 energy or more (Lumeth's Dawnbloom, whose slow on enemies is no band:
see Ally slots). The reach clause lets a bot at 75 energy or more spend EX while
no enemy is in F's reach, and the condition clause lets a Skerrow do the same
while no target is low or cornered. For the shipped Hargrim and Quillon every EX
band top lies below F's, so the reach clause only changes a press where the
target is beyond F's reach.

Cast delay: per slot, a run counts the consecutive thinks, this one included, on
which the target was in reach with a clear shot (none for a melee arc) of the
ability the slot would cast (and the slot's condition held). On an escape think
the escape slots are gated on the escape streak instead, one run for the whole
order (see Openers and escapes), and their own runs go on counting the trigger,
with no band and no shot test: one cast-delay rule for every press. The slot may
be pressed when the run exceeds `castDelay`, so `castDelay` thinks after the
first think of the run. The run restarts when the test fails, on an idle or dead
think, and when the acted target changes. It ignores cooldown, energy, status
and windup, so a slot that comes off cooldown while the target stays in reach is
pressed on the first tick the sim would cast it. The run of an ally slot is the
one of Ally slots below.

Ally slots: a champion's rule lists the slots it presses at an ally (`allies` in
`RULES`; Lumeth's F, R, M2 and M1, the others none). The kit cache holds a kind,
a reach, a need and a shot width for each slot of the list and for no other, so
Hargrim's Rally Cry, an area on allies that he places on himself, is no ally
slot. The numbers come from the kit once, on a rebuild:

| Slot                | Kind            | Reach, less the 1 m margin | Need | Reads the band | Shot width |
| ------------------- | --------------- | -------------------------- | ---- | -------------- | ---------- |
| M1 (Mend Bolt)      | bolt            | 12 - 1 = 11 m              | 10   | yes (a heal)   | 0.35 m     |
| M2 (Soothing Surge) | bolt            | 10.133 - 1 = 9.133 m       | 14   | yes (a heal)   | 0.5 m      |
| R (Aegis Veil)      | area on herself | 5.5 - 1 = 4.5 m            | 30   | no (a shield)  | none       |
| F (Dawnbloom)       | area on herself | 5.5 - 1 = 4.5 m            | 30   | yes (a heal)   | none       |

- Kind 1 is a projectile with `allyEffects`: a bolt, which never hits its owner
  in flight and is never pressed at herself: bots do not self-cast (a bolt aimed
  at herself would land on her at 60 percent heal, the sim's self-cast rule).
  Kind 2 is an area on allies placed on self,
  which includes the caster. The reach is the bolt's speed times its lifetime
  over 60, or the area's radius plus 0.5.
- Hurt means able to take at least what the slot gives (decision 1 of batch
  #105): the sum of the `heal` amounts of what it does to allies, else its
  shield's absorb. There is no overheal, and M1 keeps damaging enemies when no
  ally needs it. For a heal the room an ally has is the health it is missing
  and no more than its `recoverable` band (rules.md section 5, #463): a heal
  restores at most what the band holds, so an ally that is missing 60 with an
  empty band, or with 13 in it for a slot that heals 14, is not hurt for that
  slot, and a heal there would spend the cast and the cooldown for nothing (and
  pay no energy). The cache's `allyBand` is 1 for a slot whose need is a heal
  (M1, M2 and F) and 0 for a shield (R), which restores no health, so the band
  does not limit it and the health missing alone decides. The wound status,
  which cuts a heal, is not read, as before. The band is read from the ally in
  the bot's own state: an ally is whole under fog (`redactFor` zeroes only an
  unseen enemy's band, and the scan filters on the team first), so it reads
  nothing the bot's view does not show. The same scan covers herself for the
  area slots, so F for herself needs 30 in her own band.
- A scan per ally slot runs in `updateRuns`, over the champions in id order:
  alive, on her team, not herself for a bolt, with room for at least the need
  (the bullet above: the band for a heal), within the reach less the margin, and
  for a bolt with a clear shot of the bolt's width (`clearShotWith`, the test of
  every cast). The lowest health fraction wins, and a tie goes to the lower id, because the comparison is strict. The
  id is a cue, `allyFor`, an Int32 per slot (-1 for none), so no object is made
  and no double crosses a call.
- A slot's run counts while some ally qualifies, whoever it is: switching to
  another ally does not restart it. A change of the acted enemy restarts it, as
  for every slot. M1 with no ally in need runs on its enemy band as before (the
  kit band less the margin, a clear shot of 0.35), so M1 goes to an ally first
  and to an enemy when none needs it.
- An area ally slot (kind 2) has no enemy band: Dawnbloom's slow on enemies is
  no reason to press it, so the cache sets its `hasBase` to 0, and the energy
  reserve reads no band for it, which is the support ultimate that reaches
  allies only. A projectile ally slot (kind 1, M1) keeps its band.
- Ally presses still need an alive acted enemy, so she never heals on an idle
  think. A press at an ally aims at the ally (see Aim), except R and F, which
  keep the acted enemy as the aim point. The EX variants of M2 and R have no
  enemy band and no ally row: they are never pressed.

Never pressed: an ability with no band that no rule presses (an ally ability no
rule lists: Hargrim Q, and the EX variants of Lumeth's M2 and R), and any slot
of a champion without a kit. The rules press three kinds of slot that have no
band: the base dash opener (Hargrim SPACE, Skerrow SPACE: its band is derived
from the dash), the escape slots (Hargrim R, Quillon SPACE and R, Skerrow R and SPACE,
Lumeth E and SPACE, Ondrel SPACE and R, Brimwick SPACE and R, Durnhal SPACE and R, Wrenna
SPACE and R, Ysmeer SPACE and R, on an escape think only), and the ally slots (Lumeth M2, R and F, at an ally that needs them). On
an escape think a dash opener is not pressed as an opener (see the dash hold under
Openers and escapes), but Skerrow's SPACE is pressed there by the escape choice
(`chooseEscape` marks the slot tried before any gate, the `scratch.tried` mark at the top of its loop; see Lunge away). Not every escape slot is without a band: Lumeth's E,
Ondrel's SPACE and R and Brimwick's R reach an enemy with an area around them
(Reed Step's 1 m, Reed Screen's 2.5 m and Smoke Pot's 3 m, each the kit band less
the margin), so the walk presses them on that band too, and on an escape think
the escape choice comes first. Flare Step has no band: a teleport reaches nobody.

## Openers and escapes

Openers and escapes are stateless slot conditions of a champion's rule (`RULES` in
`packages/bots/src/profile.ts`, see Profiles), read from the kit once into the kit cache and
tested on every think. They add no state to the bot and no random draw, and a think still presses
at most one slot. A champion with no rule, no kit or a kit of another id has none.

Openers: a slot with an opener rule is pressed on a condition narrower than its kit band.

- Band: a literal pair in metres, inclusive and with no range margin; or, for a base ability
  that has no band of its own and whose first effect is a dash of distance D, the band [D - 1, D]
  derived from the kit (`dashBand`): its windup is 0, so the target cannot walk out of reach before
  it fires, and at D the dash ends against the target's body. That gives Hargrim's Rush [4, 5],
  the roster's numbers, and Skerrow's Lunge [5, 6]; the roster's 6 to 8 m for
  Skerrow is where she waits for the opening, see the wait below. An EX variant
  keeps its kit band, and an EX press has no opener condition.
- Motion: a target walking away has `dot > 0`, one closing in `dot < 0`, with
  `dot = (target - bot) . (target velocity)` from the state, worked out once per think. A target
  that stands or walks across is neither, so `>` and `<` are strict.
- Hargrim E (Chain Hook) is the roster's 4 to 7 m, inside the kit band less the margin (0 to 8 m),
  and only while the target walks away: it restricts the press, where a condition that only added
  presses would change nothing. Quillon Q (Snare Orb) keeps its kit band less the margin and needs
  a target walking toward her; otherwise she goes on to M2.
- Quiet Dart (Skerrow Q) keeps its kit band less the margin and needs a target
  with an escape ready (the roster: "Q first if the target has an escape
  ready"): one of the escapes of the target's own rule (`rulesFor` with the kit
  of its champion id) has a cooldown of at most 1, and the target is neither
  stunned nor silenced. The target's rule decides, so a Quillon counts Skip and
  Hush Ward, a Hargrim Iron Hide, a Lumeth Lantern Burst or Glide, a Skerrow
  Vanish Step or Lunge away, and a champion with no rule (any champion without a
  kit, a kitless Lumeth included) never has one: Skerrow goes on to M2 there. It
  restricts the press the way Chain Hook's motion test restricts E, and it is
  worked out once per think into a cue, only for a champion that has such an
  opener. The point is the silence: Quiet Dart is what stops Skip and Hush Ward
  from being pressed, and at a target with nothing to stop it is only a slower
  M2.
- Binding Sigil (Lumeth Q) keeps its kit band less the margin and needs the
  acted target within 6 m, inclusive (`NEAR_ALLY`), of an alive ally of hers,
  herself not counted (the roster: "Q on a target inside 6 m of an ally"). The
  ally scan is a loop over the champions in `computeCues`, done once per think
  into a cue and only for a champion that has such an opener; it allocates
  nothing. With no ally alive she never presses Q.
- Undertow (Ondrel E) keeps its kit band less the margin (0 to 7 m: a bolt of 16
  m/s for 30 ticks reaches 8 m) and needs a target walking away: the bolt drags
  the target 3 m back into her zones (roster-v2, section 2). The EX variant keeps
  its band and, as every EX press, has no condition. At a target that stands or
  closes in she goes on to M2 (the Mire).
- Flash Powder (Brimwick Q) keeps its kit band less the margin (0 to 9 m: 24 m/s
  for 25 ticks reaches 10 m) and needs a target walking toward her, the one it
  stuns as it walks in (roster-v2, section 3); at a target that walks away or
  stands she goes on to M2 (Firecracker).
- The condition is part of the cast-delay run, so the delay counts from the moment it holds, as it
  does for reach, and the run restarts when it stops holding.
- With the reserve holding the EX variants, an opener is the base ability: Hargrim at 80 energy
  with F ready presses base Rush at 4.5 m, with no SHIFT.
- The shot test of a dash opener sees only the obstacles that block projectiles, so a low wall in
  the way can stop a Lunge that would be blocked in the sim; the EX dashes already work this way.

The wait: an engaging Skerrow stands, instead of walking in, while the target is
6 to 8 m away (both ends inclusive), the stand has a clear shot (the stand's
own, see Clear shot) and her SPACE has 2 to 90 ticks of cooldown left (the
`wait` field of her row: band [6, 8], slot SPACE, at most 90 ticks). At a
cooldown of 1 or 0 Lunge is ready and she closes to its band of 5 to 6 m; past
90 it is too far off to wait for. Why bounded (decision 3 of batch #91): a stand
of the whole 360 tick cooldown, 6 s under fire, just makes her a target, and 90
ticks stays inside the stall bound of 120. She casts from the stand like any
engaging bot, so Quiet Dart and M2 come from there. It is a slot condition of
the profile read from the kit cache's typed arrays (`waitsFor` in casting.ts,
which takes the distance as a measure, not a number), with no bot state, and the
stall tracker's oracle knows the stand in its own code.

Escapes: a retreat, or a kite inside the minimum range, presses an escape slot.

- An escape think is a think whose acted intent is retreat with the acted target within
  `ESCAPE_RANGE` = 6 m, inclusive, or kite with the acted target closer than `rangeMin`. One
  trigger serves Hargrim, Quillon, Skerrow, Ondrel, Brimwick, Durnhal, Wrenna and Ysmeer (their
  `rangeMin` is 0, 6, 0, 5, 7, 0, 10 and 8; roster-v2 words the trigger of Ondrel and Brimwick as the common
  one). For Skerrow it is decision 6 of batch #80: the roster words her escape as
  "health below 50 percent", which would vanish her in the middle of an engage and walk her
  straight back in; a retreat starts below 30 percent health, unless a finisher qualifies (then
  the acted intent is engage or kite, and no escape think starts from the retreat).
- Lumeth's trigger is her own (the `escapeWithin` field of her row, 3 m): any
  acted intent but idle, with the acted target within 3 m, inclusive. The roster
  words it as "an enemy inside 3 m". A kite inside her `rangeMin` of 6 m or a
  retreat within 6 m is no escape think for her unless the target is that close,
  so a kite at 5 m presses neither Lantern Burst nor Glide. Any intent counts
  because a dive can land inside her reaction delay (decision 1 of batch #105).
  The field is a Float64Array of the kit cache, -1 for the common trigger.
- On an escape think the escape slots count the trigger, with no band and no shot test, and
  `chooseEscape` (escape.ts) tries the slots of the rule in order before the usual order: Hargrim
  R; Quillon SPACE, then R; Skerrow R, then SPACE (Vanish Step, then Lunge away); Lumeth E, then
  SPACE; Ondrel SPACE, then R; Brimwick SPACE, then R; Durnhal SPACE, then R; Wrenna SPACE, then R (Tumble, then Fade Step: the order
  keeps Fade Step's cut of 120 ticks a stack for a Tumble that is on cooldown, and it spends all
  her stacks); Ysmeer SPACE, then R (Drift, then Eclipse: a dash with a landing, then a push and a
  shield; Eclipse also has a 2.5 m band, so the walk presses it too). "SPACE, then R" is a priority
  order, not a sequence: the first slot that passes the gates is pressed, and Hush Ward is pressed only when Skip is on
  cooldown, has no landing or is otherwise refused. The gates are the cast gates of Casting
  (windup, cooldown at most 1, stun or silence, root with a dash, the run over the cast delay). The
  slots it tried are skipped in the usual walk, so a teleport that found no landing is not pressed
  there.
- One trigger run for the whole order (#165). The run over the cast delay is the escape streak,
  the number of consecutive escape thinks, this one included (`EscapeScratch.streak`, an integer
  that `think` sets after `computeCues` and zeroes with the runs: on a dead think and when the
  acted target changes), and every escape slot is gated on it. It is not the slot's own run:
  for a slot with a band that run also carries the ordinary band run (Ondrel's Reed Screen has a
  band of 0 to 2.5 m, Brimwick's Smoke Pot 0 to 3 m), which arrives at the first escape think of
  a streak with a head start, so Reed Screen was pressed ahead of Reed Step, against roster-v2's
  "SPACE, then R" (found by the press oracle: 2 of 16 cells red on the seeds 101 to 104, "ondrel:R
  pressed with SPACE ready", ticks 4000 and 2871 on arena02, the target at 1.1 m). For the four
  kits before them the two readings are the same (an escape slot has no band, or Lumeth's E has
  one inside her 3 m trigger), and the 16 rows of the identity harness are unchanged. The rule
  it leaves: on the first thinks of a streak no escape slot is pressed, and the first press is at
  the think the streak passes the cast delay, whatever band run a slot carried in.
- A slot whose first effect is a teleport needs a landing. The bot tries the five kite directions
  from the acted target (straight away, then +45, -45, +90, -90 degrees, the constants of the kite
  step) and takes the first whose landing lies in a free grid cell and has a line of sight from the
  bot. The landing is the aim point `range` metres off in whole centimetres, worked out with the
  sim's own arithmetic (see Determinism), and it is that raw point whose cell must be free: a raw
  point in a blocked cell is skipped even where the sim would push its teleport clear of the wall
  (the press oracle tests the same raw point, decision 16 of batch #105), while a point in a free
  cell may still land within 0.5 m of a wall or on a champion, where the sim pushes the champion out
  after the teleport; the reach is the full range for a fixed teleport and
  `min(range, aim distance)` otherwise (Skip is 4 m and fixed, Vanish Step 5 m and Flare Step 6 m
  and not: the bot aims the whole range straight away, so the aim distance is the range). The line
  of sight is the one of Clear shot's `lineOfSight`: it sees only obstacles that block
  projectiles, as the sim's teleport does, so a teleport may cross a low wall. When no direction
  passes the slot is skipped and R comes next: a Quillon boxed in a corner shields herself, an
  Ondrel or a Brimwick raises Reed Screen or Smoke Pot.
- A slot whose first effect is a dash (Lumeth's Glide, a dash of 4 m; Ondrel's Reed
  Step, a dash of 4.5 m with a slowing area around her at the point she leaves) needs a
  landing too: the end of the dash, which goes its whole distance along the aim
  (the same arithmetic as a fixed teleport, so `landingInto` gives it with the
  dash distance as the range). The same five directions are tried in the same
  order, and the first whose end cell is free and whose straight path is clear
  (`segmentClear`, not the line of sight: a dash collides with low walls, which
  a teleport crosses) is taken, and the press is aimed at it. A body stops a
  dash early and the search ignores champions. Boxed in, Glide is skipped and
  the walk goes on. A root skips it, as every dash. The kit cache flags it per
  slot (`escapeDash`). It comes after Lantern Burst: Glide is pressed only when
  E is refused. Reed Step comes first in Ondrel's order, ahead of Reed Screen. Bulwark Charge
  (Durnhal SPACE, a dash of 5 m with a knock-away area of 1.5 m where he lands) is the third
  dash escape, and the first escape of his order, ahead of Aegis Line.
- Lunge away (#438): Skerrow's SPACE is the second escape of her order, after Vanish Step (R, which
  stays first), and is found like Glide: a dash of 6 m (the kit's distance, with its haste after)
  whose landing is the first of the five directions with a free end cell and a clear straight path,
  and the press is aimed at it, so the Lunge carries her away from the target and not along her aim
  toward it. It has no condition of its own, neither a cooldown nor a distance: the trigger
  (a retreat, health below 30 percent, with the target within 6 m) and the cast gates decide, as
  they do for Glide. It is pressed when Vanish Step is refused (on cooldown or with no landing),
  and the cost is her opener: a Lunge spent on leaving is on its 360 tick cooldown, so the wait
  and the dash opener come back 6 s later. The EX Lunge away (#475): the press is the EX Lunge
  (SHIFT, a dash of 8 m with an arc at the end) exactly when `chooseCast` would cast it as one,
  which is `exFor`, the one EX rule that both read: she has 25 energy (`EX_ENERGY_COST`, the energy
  gate: the escape row's base press costs nothing, an EX press costs 25) and F is not holding the
  energy back (the reserve). Without it the press is the base Lunge, 6 m and no SHIFT. The landing
  is the variant's: `findLanding` searches the five directions with the EX range (the cache holds
  `escapeExRange`, `escapeExFixed` and `escapeExDash` beside the base ones), so with 8 m the end of
  the dash may leave the free cells where 6 m would not, and the next direction is taken. When none
  of the five passes for an EX choice, the press falls back to the base Lunge with its own 6 m
  landing check, as on main (decision 9 on #474): an EX Lunge with no landing cannot be cast, so the
  base is what would be cast, and on an escape think a skipped escape can cost the champion (the dash
  hold of the walk skips an opener instead, where waiting costs only tempo). Measured under sight on
  3v3 Skerrow v Wrenna, arena01, seed 2: for 88 thinks every 8 m end was blocked and a 6 m end free,
  and she pressed nothing and died; with the fallback she Lunges at tick 501 (still so with the exploration of #460 merged: SPACE without
  SHIFT, 26 health and 40 energy, aimed at (4.45, -2.24)). The slot is skipped only
  when the base Lunge has no landing either. `chooseEscape` still marks the slot tried before
  any gate, so the walk never presses her SPACE on an escape think. The only escape row of a shipped
  kit with an EX variant is this one, so no other kit's press changes. Boxed in (no direction
  passes), it is skipped and the walk goes on. The slot is not
  escape-only: its dash band of 5 to 6 m for the opener (and the wait) is unchanged off an escape
  think. The committed balance block (`docs/design/balance.md`) predates Lunge away: its prose says
  "no Lunge away" for Skerrow, and her rows move at the next regeneration.
- The dash hold: on an escape think no slot whose ability starts with a dash is
  pressed, base or EX variant (the one that would be cast), for every kit:
  Hargrim's Rush, EX Rush and ultimate. A dash
  carries the bot along its aim, toward the target it is leaving: a cornered
  Skerrow with Vanish Step cooling down used to Lunge into the Hargrim she was
  fleeing, and Rush did the same. The kit cache holds a flag per slot for each
  (`baseDash`, `exDash`), and the gate is in `chooseCast`. Glide is an escape
  slot that starts with a dash: `chooseEscape` marks it tried and aims it away
  from the target (see the landing above), so the hold never reaches it, and it
  has no band, so nothing else presses it. Reed Step is the second (and Bulwark
  Charge the third): on an escape
  think `chooseEscape` marks it tried the same way, so the walk skips it before
  the hold; off one, its band of 1 m from its area lets the walk press it only
  at a target that touches her. Skerrow's Lunge is the fourth dash escape (Lunge
  away, above): `chooseEscape` marks SPACE tried, so the hold never sees it, and the
  case that gave the hold its name now Lunges away from the Hargrim and not into it;
  the walk skips her SPACE, and the EX Lunge, with the energy for it, is the escape choice's
  own press. What the hold
  withholds is Hargrim's Rush and ultimate. A dash escape for Hargrim (Rush away) is not
  built. A press the hold withholds leaves the slot unpressed on that think:
  the walk goes on to the next slot, and a dash with an EX variant that would be
  cast is not replaced by its base.
- Smoke Pot (Brimwick R) is the second escape of her order, with no landing: its
  area slows every enemy within 3.5 m by 40 percent for 90 ticks, and she
  herself gains 40 percent haste for the same time, which is the way out that a
  Flare Step without a landing does not give (roster-v2: "teleport away, then
  slow and haste"). The haste is not read: she presses it as the second escape,
  as Reed Screen (a shield of 40 and a slowing area of 3 m) is pressed second in
  Ondrel's. A sim step pins it: `statusApplied` of haste on her and of slow on a
  target inside 3.5 m.
- The aim: `aim()` runs on every think, so the draw cadence of the aim error does not change; an
  escape press with a landing then overwrites `aimX` and `aimY` with the landing's aim, with no
  error and no draw.
- The deadlock rule's latched advance is a retreat, so a latched Quillon that a target closes on
  within 6 m blinks away. The #58 scene of the Deadlock section passes with both kit sets; the
  fallback if that ever fails is to leave the latched advance out of the trigger, but that is not a
  narrow one: while the team is not ahead it would also mute every retreat escape outside
  `latchReach` (Hargrim at 4 m with a `latchReach` of 2.5, Iron Hide, Lumeth's and others), as the
  mutation of PR #266 showed by turning 13 rows red; a narrower fallback would have to leave out
  only the latched stand (a latched advance whose target is within `latchReach` with a clear shot,
  see Deadlock). `escapes.test.ts` pins the blink (`the escape of a latched advance`): a Quillon
  latched on a target 16 m off presses Skip, aimed 4 m straight away, from the latched stand once
  the target closes to 4 m, and the row goes red with the latched advance left out of the trigger,
  and with the latch dropped it alone goes red: she flees instead of standing.

The held ultimate: Skerrow's Reaper's Dance and Brimwick's Grand Finale are held for a target she
can finish or one that cannot get away (`holdF` of the row). The run of F counts only while the
target's health is at most F's damage, the sum of the `damage` amounts in F's effects as read from
the kit (40 for Reaper's Dance, 55 for Grand Finale), or the target is cornered. "Low" follows the
roster's finisher pattern (Quillon at 30 health for a 28 to 30 damage Lance, Skerrow at 28 for EX
Rend). Cornered means the kite step run from the target's side, away from the bot, finds none of
its five points 1 m off (free cell and a clear segment). The finisher rule does not change, and
the reserve requires the same condition (see Casting): Brimwick at 80 energy with F ready and a
healthy target at 10.2 m spends the EX Firecracker (`M2+SHIFT`), and at a target with 55 health
presses nothing and keeps the energy for F. Ondrel's Drowned Ground is not held (`holdF` false in
her row): the sum of the damage read from the kit is 10, one pulse of its five, so the reading
would hold it for a target at 10 health or less and so wait for one the zone does not finish, and
roster-v2 has it pressed on its band with 100 energy. The reading `damageIn` gives for it is left
unused on purpose (`lowHealth` is 0 for a row that does not hold F).

## Allocation

A steady-state think allocates **0 B in Maglev and TurboFan** in the Node heap guards.
In #318's default Chromium match no bot drop began after warm-up (3029–4289).
Both crossing stints are approved within the default rule. `needsPlan @94` extends
240–270 ticks at about 11.3 B/think (S 4.6–5.1 B, below 8 B). A compile race
left `segmentHitsBox @228` open in two of four runs and optimized again at once
in the others. Its cost cannot be separated or a fix reliably demonstrated by trace.

Other shipped configurations can drop after warm-up. The [#318 measurements](#the-drops-of-303-measured-318)
pair hook-free stint lengths in ticks with separate heap readings in B/think,
without a sampling profiler. The class decisions and source-slice tables below record the exits.

- **Warm-up (W) and collection (G).** Accept the two default exceptions above and the measured C3 collection row (E 0.5 B, S 0.1 B).
- **Post-warm-up (P).** #345 and #346 fixed cold feedback in `computeCues` and `dodgeInto`. #351 fixed C5 `findPath @79` (2670 ticks open to 0/3 drops) and the cold slot/team paths in `ownSpawnInto`. The Node guards below reproduce each source fix before it and pass after it. #347 found the three C3 drops absent in 3/3 local matches. In #348 C5 `followPathInto @101` was absent and `aim @810` recovered at 1649, before 2909.
- **Map changes (X).** #349 fixed the champion and generator representation changes reproduced by the Node guard. Other waves in the #352 screen require their own recheck.
- **Unattributed bytes (U).** #350 reproduced 36 B per frozen Sparkplug call to `kiteDirectionInto`. Attribution of live 24–48 B reads remains open. All four historical `chooseEscape @176` access rows exited at 0/3 per configuration. The separate @229 call cost remains unmeasured in C1 and Durnhal.
- **Coverage.** #352 screened six further champions and easy/hard Hargrim in 24 hook-free local matches. Its table retains the accepted, persistent and undetermined rows with their costs, durations and follow-ups. Online full-vision rooms are outside this screen.

What the optimized code does:

- Every record a think reads or writes is made once, in `createBot`, and rewritten
  field by field: the decision and the acted decision, the delay ring, the move
  command, the scores, the cast choice, the returned input, the scratch points of the
  shot test and the kit cache. Loops on the think path are indexed. Fields that hold
  doubles start as doubles (0.5), so no field changes representation and boxes.
- A double passed to a call that V8 does not inline, or returned from one, is boxed
  (16 B), and so is a double loaded from a field that holds a small integer in one
  object and a double in another. So the hot helpers take objects and write a field of
  one (`distanceInto`, `scoreIntentsInto`, `clearShotWith`, `nearestSightCellIn`,
  `steerTowardInto`, `followPathInto`), the numbers a scan reads come from typed
  arrays or arrays of doubles (the kit cache, `NavGrid.shapes`, the obstacle table of
  the shot test), and the aim is written out over locals. `scoreIntents`, `clearShot`,
  `nearestSightCell`, `steerToward` and `followPath` are wrappers over those forms, so
  there is one implementation of each and nothing to keep in step. The aim is the one
  place with two: `leadPoint`, `rotateByHalfTangent`, `roundAim`, `leadCapOf` and
  `clampLead` of aim.ts stay as the independent reference, and a seeded test compares
  `think`'s inlined aim with them. The cap (#187) is one more double local of `aim`,
  read the way `effect.speed` already is: `leadCapOf`'s scan (the first `aim`-placed
  one-hit area of the spec) is written out as a loop over the effects, the offset
  `lead − subject` is three double locals (`odx`, `ody`, `dd = odx*odx + ody*ody`), and
  the clamp scales by `leadCap / Math.sqrt(dd)` only when `dd > leadCap * leadCap`, with
  plain `sqrt` and never `Math.hypot` (which allocates in V8 by design).
  `packages/bots/test/allocation.test.ts` measures the capped branch in the "brimwick
  windup" scene (a frozen Firecracker windup), 0 B per think.
- The cache of the rules is typed arrays and double fields too: per slot
  `hasOpen`, `openMin`, `openMax`, `motion` (Int8), `needsNearAlly`, `isEscape`,
  `escapeRange`, `escapeFixed`, `escapeDash`, `escapeWithin` (one double) and
  `escapeOrder` (Int8 ended by -1), and `lowHealth` (a double field) with
  `holdF`. They are filled on a rebuild only; so are the ally arrays, `allyKind`
  (Int8) and `allyMax`, `allyNeed` and `allyClearance` (doubles), per slot. The
  cues of a think (`dot`, `escapeThink`, `reserve`, `fOk`, `nearAlly`, and
  `allyFor`, an Int32 per slot) are fields of one object, the landing is a
  record of seven doubles and a boolean, and the kite points, the cornered
  test's move and the landing are scratch the bot owns: the landing search and
  the cornered test allocate nothing. The escape scratch also holds the escape
  streak (#165), one integer field (`EscapeScratch.streak`): it counts up by 1,
  never by a double, so no field changes representation.
  The dodge's `DodgeScratch` is the same kind: two points that start as
  doubles, the tier's chance as a double field and its reaction as an integer,
  the think count and the ring position as integer fields, and the memo as an
  `Int32Array` of ids, an `Int32Array` of first thinks and an `Int8Array` of
  coins, all made in `createBot`; `dodgeInto` takes objects only, keeps every
  double in a local, passes no double to a call, writes the coin as mulberry32
  over the bot's `Uint32Array` state and uses `sqrt` and `ceil`.
  The orb contest (#225) is the same kind: the flag `orb` is a boolean field of
  every decision record (the ring entries, `decided`, `acted` and `lastActed`),
  the orb point is a `Vec2` made in `createBot` that starts as doubles, and
  `orbUpInto`, `nearerThanEnemies` and `nearestOfAllies` (#476) take objects,
  keep every double in a local and pass none to a call. Since #437 the walk starts at the warning with the same functions and no
  new field; the 'orb contest' scene of allocation.test.ts runs at tick 1100 (warned, not yet
  collectible) and 'orb ignored' at 1200, so both ticks of the one test are in the heap check and
  no scene was added.
  The sight record (#397) is the same kind: `think(state, sight)` reads the caller's `TeamSight`
  and never copies or writes it. The test at each reader is `seesChampion` or `seesProjectile`
  of view.ts, which take the record and an object (or an integer index) and return a boolean, so
  no double crosses a call, and the marks are `Uint8Array` loads. The heap check of a think with
  a record is `packages/bots/test/fog-allocation.test.ts`, a file of its own (it is in both heap
  projects of `vitest.heap.config.ts`) so that the pins of allocation.test.ts do not move (#290):
  23 scenes and a hold test of their own. Eleven have the enemy marked: `press`, `engage stand`,
  `path follow`, `kite, no clear shot`, `kite step`, `retreat`, the three deadlock scenes
  (`advance`, `flee`, `stand`), `dodge, two bolts marked and one not` (a bolt the record does not
  mark) and `orb contest`. Then `nothing marked, nothing remembered, no place to explore` (the bot
  stands); two of the exploration of #460, `explore, nothing marked, nothing remembered` (the whole
  arena to walk over) and `explore, end circle with the pillar between`; and `fog off`. Three are of the
  memory of #409: `search, enemy remembered` (behind the pillar, since a place in view is dropped),
  `search, remembered velocity into an obstacle` (the remembered velocity projects into the arena01
  pillar, so that `searchPointInto` takes the last seen place, #427; 0 B), and `orb contest, enemy
  remembered` (an orb contest that reads a remembered enemy). Three are of search v2 (#439):
  `search, a place seen empty is dropped, the next is searched`, `search, dodge bolts marked` (three
  bolts the record marks: it steps aside, the move is pinned at (1, 0) where the search walks (1, 1))
  and `search, bolts not marked` (the same bolts unmarked: the move is pinned at the search's), pinned
  so that a scene is red when the drop or the dodge is missing. Two are of the Lumeth heal on the
  band (#463): `lumeth heal, band full, enemy marked` presses Soothing Surge at an ally missing 60
  with 48 in its band, and `lumeth heal, band empty, enemy marked` rejects the same ally with 0 in it,
  so the bot does not press. The same warm-up, windows and limits as allocation.test.ts. The hold
  test (#460), `retreat hold, enemy remembered`, re-arms the retreat hold every 80 thinks and reads 40 of
  the 60 thinks of each hold, 0 B in the default tier and in Maglev alone.
  The memory (#409) is the same kind again: `createMemory` makes one `Int32Array` and four
  `Float64Array`s of six slots and two integer fields, once; `observe`, `isRemembered` and
  `searchPointInto` read and write them in place, keep every double in a local, pass none to a call
  (a champion's id and the tick are integers) and write the place into the `Vec2` of the bot. The
  round reset writes through the same arrays, and the spawn points it reads are the arena's, which
  are not all integers (arena02 and arena03 put the third spawn at 12.5). The obstacle test of the
  search writes the place into one module-level `Vec2` of doubles and hands it to `segmentClear`, and
  the same object to `lineOfSight` for the drop of #439 (a champion of the state is the other point
  and the bot's `SightScratch` holds the table), so a place seen empty costs no object.
- `hypot2` is V8's algorithm for `Math.hypot` of two numbers, which allocates
  32 B per call, so a bot that measures a dozen distances allocated 400 B for
  them. A test compares it, bit for bit, with `Math.hypot`. That test pins the
  `Math.hypot` of current V8 (Node 22). If it fails after a Node upgrade, V8
  changed `Math.hypot`: that is a decision to make (follow it or keep these
  bits), not a bug in the bots.
- `lineOfSight` is the sim's `hasLineOfSight` over a Float64Array of the
  obstacles, because the sim's allocates about 128 B per call (each sweep
  returns a double). A test compares the two on random segments. The table is
  rebuilt when the arena is another object.
- `segmentClear` reads the obstacles from `NavGrid.shapes` (a flat array of
  numbers, kept next to `obstacles` in the grid, which stays plain JSON) and
  has `hypot2` written out at its one site.
- The scratch of the shot test and the scan is per bot, so two bots never share it.
  A direct call of `clearShot` or `nearestSightCell` without a scratch allocates one.
- V8 gives every object literal with the same keys in the same order one shape, across
  all code in the process, and a field that any of them filled with a small integer or an
  object is no longer a double field. A store into such a field boxes the double (16 B).
  A scratch with a key as common as `value` was measured doing that under Vitest, so the
  distance box has the key `metres`. The heap check is what notices a scratch that
  loses its double fields.

Outside the steady state, by design: a plan, which allocates its path (the
waypoints of `findPath`, the points of `splitPath`, the follower's goal) and
nothing else, a fresh path follower after a goal or intent change, the grid
and the tables built for a new arena, the search scratch made for a larger
one, the kit cache built for a new kit, and `inspect()`. The aim error is a
field of a record (`aimError`), not a closure variable: V8's Maglev tier boxed
every number written to one, in the engines measured. The decision records are
what a think would have allocated once: one small object per think stays under
the bound of the test, so only review and the unit tests guard the returned
input (it is the bot's own record) and the decision record.

### In the browser

The steady state above is the one the Node check reaches, and a live match is
not in it. On bc1d6f1 the live probe read 25 to 132 KB of bots bytes in each
of its five 30-frame windows (ticks 3029 to 3179 of the default match, 90
thinks a window): a median window of 39 to 44 KB over 15 local attempts and 40
to 52 KB in two runner jobs, the same bytes in every attempt, against 0 B in
the Node check. Two causes, each named by the probe's split by function, and
neither is tier timing:

- The plans. A search allocated about 53 KB: a table per search, an object per
  open entry, an array of cells and two cell centres per edge test.
  `searchCells`, `canStep`, `lineOfWalk`, `octile`, `splitPath` and `OpenSet`
  were nine tenths of the bytes, in the same windows in every attempt, and a
  warm-up of 3400 ticks instead of 2100 read plans in the next round too. The
  search runs on scratch now (see Navigation).
- The Maglev tier. In a traced run `aim`, `updateRuns`, `computeCues`,
  `clearShotWith`, `steerTowardInto` and `hypot2` were in Maglev, V8's middle
  tier, at tick 3029 and none of them was deoptimized or compiled again inside
  the windows. In the engines measured (the Chromium of Playwright 1.63, and V8
  14.6 on Node 26) Maglev does not inline a call with a double argument or
  result, and calls `Number.isFinite` with its argument boxed: one 16 B box per
  call. Node 22's V8 12.4 does not reproduce it (`--maglev --no-turbofan` reads
  tens of KB a think before and after alike); Node 26's does, and the heap
  check runs it there since #108 (see Testing). That was `bot.ts:aim` at 1.2 KB
  a window (a `Number.isFinite` per think, and the `aimU` store), the distance
  of `steerTowardInto` with the finite test of `cellIndexAt` at about 5 KB
  together, and `clearShotWith` with `needsPlan` at about 1.5 KB. The finite
  tests are `x - x === 0` now, the distances go through `distanceInto`, and
  `segmentClear` has `hypot2` written out. The same scenes run Maglev-only
  (Node 26, `--no-turbofan`) read 18 B a think in `aim` and up to 54 KB in a
  scene that plans; after that change every scene that does not plan read 2 B
  there, the rng draw, which is written out inside `aim` now (below).

Not the cause: an unoptimized `aim` (Ignition, `--no-turbofan --no-maglev`)
boxes about 755 B a think in `aim` itself (the whole think reads 44 KB a think
there), 68 KB a window for `aim` alone, and the live one read 13 B; a deopt
loop on live feedback (none of those functions deoptimized in the windows, and
`--no-concurrent-recompilation`, which counts tier-up in ticks and not in
time, left `aim` at 1.0 to 1.3 KB while `steerTowardInto` read 6 to 16 KB and
`scoreIntentsInto` 7.5 KB a window and the counted client code 37 KB: counting
tier-up in ticks does not clean the figures, it moves which functions box).
The deopts the trace does show are three's `needsUpdate` and code a GC clears
(`embedded weak objects cleared`), which the plans' garbage fed.

After, 15 local attempts: a median window of 3.5 to 4.0 KB, the five windows
6.1, 10.8, 2.6, 3.7 and 1.6 KB, with `aim`, `updateRuns`, `computeCues`,
`sight.ts`, `steer.ts`, `hypot.ts` and `cellIndexAt` at 0 B. What is left is
the path of a plan (`splitPath`, `findPath`, `cellCenter`, `plan`: 0.9 to 6.9
KB a window), the rng draw (`rng.next` runs in the interpreter, one call in 15
thinks: 0.5 to 0.7 KB; written out inside `aim` since #108, below) and the kite
step in the first two windows (cold code, 2 to 3 KB).

On the runner (the live probe, three Playwright jobs on 04be0f9, run
37457728094) the median window read 3588, 3912 and 3756 B, against 52.2 and
39.9 KB at bc1d6f1; `aim`, `searchCells`, `canStep`, `hypot2`, `cellIndexAt`,
`steerTowardInto` and `updateRuns` were absent from every window. On the head
rebased over #97, 15 local attempts read a median window of 3.2 to 3.7 KB.

The dash hold of #98 shortens rounds 1 and 2, so round 3 begins by tick 2609
(2879 before) and the measured windows are windows 4 to 8 of it, ticks 2729 to
2879, earlier in the chase than windows 5 to 9 were. There the same bots read
more: 15 local attempts on the head of #98 read a median window of 6404 to 7996
B (the windows 4.0 to 10.5 KB, and 20 KB once), and the three runner jobs on
4ea802d 6952, 7348 and 7200 B; main's bots on the same windows read 5744 to 6416
B (3 attempts), and the tester's twelve attempts up to 7568 B. What is in them
is the plans (`splitPath`, `plan`), the cold kite step and the escape landing
code, no hot path: `aim`, `updateRuns` and `computeCues` read 0 B.

The dodge of #137 lengthens the rounds before round 3, which now begins by tick
4289, with the first projectile in window 2 and the first hits in window 4 of
it (three 17-window runs, identical; window 6 reads no hit, the other windows
after window 4 read 1 or 2). The lead is 2 windows, the window of the first
projectile, as #97 derived it (decision 9 of batch #134), so the measured
windows are windows 2 to 6, ticks 4349 to 4499. They hold the first plans of
the chase: 15 local attempts read the five windows at 17.5 to 20.6 KB, 8.9 to
11.9 KB, 1.0 to 1.4 KB, 12.6 to 13.3 KB and 3.7 to 4.0 KB, a median window of
8908 to 9484 B in 12 attempts and of 11 720, 11 844 and 11 980 B in 3 that have
one interpreted call of 2.5 to 2.9 KB (`distanceInto`, `segmentClear` or
`openPop`) in window 3. Read by function, windows 2 and 3 are the follower's
plans: `splitPath` 13.3 to 13.9 KB and 6.4 to 6.7 KB, then `plan`,
`findPath`, `needsPlan` and `cellCenter`, and nothing else counts. They are
mostly the cold plans of the chase: with the dodge off (chance 0, 3 attempts)
the same two windows read 14.5 and 14.6 KB, `splitPath` 10.4 to 10.9 KB and
10.4 to 10.7 KB, against 17.5 to 20.6 KB and 8.9 to 11.9 KB here. That control
is a different match, with round 3 begun by tick 2609, and a replan after a
sidestep lands in `follow.ts` too, so the dodge may add to them. The old lead
of 4 skipped them (at 4 the median read 3428 to 4068 B). `dodge.ts` is in no
window's list of functions.

The orb contest of #225: `orb.ts` and the orb branch of `think` are in no
window's list of functions either, since the windows fall 330 to 480 ticks into a
round and the orb is collectible from tick 1200. What the package moved is the
match itself: the bots contest the orb that the page's match has on since #224,
which shortens the match to tick 4619, so the live probe's warm-up (tick 2100, round
3 begun by tick 3149) and lead (11 windows) were re-measured, and read bots medians
of 6644, 6936 and 7196 B and counted-code medians of 396, 432 and 456 B, under the
unchanged limits (testing.md, the live scene on the bots of #225).

The live scene bounds the bots: the median of its five windows' own bots figures
must be at most 18 000 B (`LIVE_BOTS_LIMIT_BYTES` in `e2e/heap-probe.ts`). That
is 50 percent above the largest median of any clean attempt, 11 980 B (17 970,
rounded up to 100). The 15 local attempts on the head of #137 read 8908, 9012,
9056, 9056, 9200, 9296, 9296, 9368, 9388, 9416, 9480, 9484, 11 720, 11 844 and
11 980 B; the last three have one interpreted call in window 3, a first-time
deoptimisation that falls back to the interpreter, which decision 12 of #91
counts as clean, so they are in the set. At the merge the rule is applied again
over every source, the tester's attempts and the runner's three (the decision
18 addendum of #91, the lead's step), and a median over the limit reopens it.
It was 12 000 B on #98's windows (7996 B, the runner's 7348 B and the
tester's 7568 B; decision 12 of #91 set 9600 B on 6.4 KB, the one attempt where
a single interpreted call of `lineOfSight` read 2.7 KB in the median window),
and it moved with the windows: the lead of 2 puts the first plans of the chase
in them. The other clause, at most a quarter of the
smallest median with the plan search and the Maglev fixes reverted, is not the
lower one: the revert reads 208.2, 209.2 and 210.0 KB on these windows (a
quarter of 208.2 KB is 52 KB), and fails 3 of 3 local attempts (61.9, 65.8 and
66.7 KB on #98's windows, 38.9 to 43.4 KB on the old ones, 9 of 9). The -0 deopt
of `aim` above is the second positive control: 72.3 to 74.2 KB in 3 of 3
attempts. The bound does not catch one reverted Maglev fix: `aim`'s 1.2 KB, or
the distance of `steerTowardInto` with the finite test of `cellIndexAt` at up to
5 KB a window, can leave the median window under the bound.
The Maglev heap check guards each of them singly (see Testing): the Node check
in the default tiers runs Turbofan, which inlines them, and the bound sits
above their size. A runner median above 18 000 B reopens the limit.

The first windows of a round are not in that figure and are not bounded. With
the profiler on from tick 0 locally, the first window of round 1 read 2.5 MB
of bots bytes before and 0.72 MB after (cold code: the first plans and shot
tests run in the interpreter), of round 2 1.5 MB before and 40 KB after, of
round 3 1.1 MB before and 0.11 MB after, and the fifth window of a round 0.2
MB before and under 0.15 MB after (round 3: 8 KB). The probe prints no bytes
for the warm-up, so these windows are unmeasured on the runner, and these
local figures stand for them.

One kind of byte is probably not caused by the bots' code: an optimized
function that deoptimizes in a window runs its next call or calls in the
interpreter. `sight.ts:lineOfSight` read 2.7 KB in one window of one local
attempt (a median window of 6.4 KB, window 3) and 1.7 KB in one window of a
runner attempt (window 1), and 0 B in the other 100 or so attempts. The cause
is inferred, not traced: one interpreted call of it reads 1.1 to 3.1 KB in a
micro-run (Node 26), the size of both events, and the trace shows a first-time
deopt of it once per run (`Insufficient type feedback for binary operation`,
tick 299) and `clearShotWith` deoptimizing on `wrong map`; no late deopt of it
was caught in 25 traced and 72 live attempts. If it is a branch of the sweep
that no earlier shot took, first taken late, V8's feedback decides it, and
this document knows no change that removes it. Either way the live bound has
to tolerate one such event in the median window.

A second deopt, found by #98: `Math.round` of an aim point in [-0.5, 0) cm is
-0, and the `+ 0` after it that makes it 0 had int32 feedback (every earlier
value was a whole number in a Smi), so the first such point deoptimized `aim` in
Maglev (`not int32`, at the `+ 0` of x and of y) and it ran in the interpreter,
65 KB a window, until it was optimized again. The match is deterministic, so the
point comes at the same tick in every attempt: with the dash hold of #98 it fell
just before the measured windows of the live scene in all of them, and the bots
median read 73 KB. The rounding is `+ 0.5 - 0.5` in `aim` now: the same value as
`+ 0` while |Math.round(x)| is below 2^52 cm (a whole number that size survives
both additions, and -0 + 0.5 is 0.5; the aim of a champion in any arena is a few
thousand cm), and a double constant gives the sum number feedback from its first
run. The windows read 0 B in `aim` again. `escape.ts:landingInto` had the same
`Math.round(...) + 0` and the same hazard, with a landing point in [-0.5, 0)
cm: in Maglev alone the bot then ran about 1200 thinks at 288 B a think. Its
two rounding lines end in `+ 0.5 - 0.5` too since #108, the same values;
`teleportEndInto`'s `+ 0` copies the sim's operation and stays (its inputs are
heap numbers, so its feedback is number feedback and not int32). A value pin in
escapes.test.ts (a landing point in [-0.5, 0) cm, on x and on y, is +0 and
equals `roundAim`; red under a bare `Math.round`) and the -0 pins of the heap
check hold it.

The rng draw. `rng.ts:next` runs once in 15 thinks (the aim error is held for
15), so V8 never optimised it before a long run, and in the interpreter its
double result and every int32 above the Smi range boxed: about 30 B a draw in
the browser (the 0.5 to 0.7 KB a window above), 16 to 32 B in a block of 15
thinks in Maglev alone. The draw is written out inside `aim` now, over a
`Uint32Array(1)` state made in `createBot`, with the same operations in the
same order, so it runs in the compiled code of `aim`; `rng.ts` stays as the
reference with its own test. A seeded stream test in bot.test.ts compares the
aim of 12 seeds (-1, 2^32 - 1 and 2^32 among them) over 2400 thinks at a
stationary target, at each tier, with `createRng`, `rotateByHalfTangent` and
`roundAim`, and is red under a changed constant, shift or xor. The live scene
on the head of #108 (3 attempts): `rng.ts:next` absent from every window and
`aim` at 0 B.

`bot.ts:move` in the sandbox. The sandbox scene (`combat.spec.ts`, whose one
bot has thought 180 to 330 times by its windows) reads 588 to 912 B a window in
`bot.ts:move` and in no other bots function: 15 windows of 3 attempts, 7 to 10
B a think of the 90 in a window. The live scene reads 0 B there: round 3
(windows 4 to 8) and round 4 (4 lead windows and 5 measured ones after round 3
ends, begun by tick 3839: a median window of 4048, 4156 and 4344 B, `move` and
`aim` at 0 B in all 15 windows), 3 attempts each. A traced sandbox run
(`--js-flags=--trace-opt --trace-deopt`) marks `think`, `decide` and `aim` for
Maglev and compiles them, deoptimizes none of them, and never compiles `move`
on its own (it is inlined into a caller or stays in a lower tier; the trace
does not say which). The cause is not found: no scene of the heap check reads a
byte in `move` (as measured at #114, when the check had 16 scenes: 0 B in all
16, in Maglev alone as in the default tiers; the dodge scene of #142, the 17th,
read 0 B there too; 23 scenes after PR #302, 26 after #307),
so it is consistent with a state of the first few hundred thinks that a long
run does not have, and nothing in `move` or in follow.ts changed. The sandbox
figure stays unasserted.

The Chromium question: does the push-grown `splitPath` with the spread fallback
(`follow.ts` of 3333cb5^, the control) cost more in the browser than the array
made at its final length? The live scene, 3 attempts twice on each, read a mean
of 2734 and 2684 B a window in `follow.ts:splitPath` on main against 3099 and
3065 B on the control, 454 and 428 B in `follow.ts:plan` against 431 and 455 B,
and a bots median window of 6104 to 6616 B on main against 6464 to 7028 B on
the control. So the final-length array saves about 370 B a window in
`splitPath` (14 percent of it) and about 0.3 KB of a 6.5 KB median window (4
percent) in Chromium. No code follows.

What the Node check misses, by construction: it reaches Turbofan only (20000
warm-up thinks and the settle), it runs frozen states (one kit, one cast state,
so no polymorphic feedback), the median of single thinks hides the plans and
the aim draw, and Node 22's V8 is not the browser's. The Maglev-only run is in
the CI now (see Testing; it covers Wrenna's `spendBase` branch too), on Node 26.7 and not in the browser: Node builds have
no pointer compression, so a Smi is 32 bits there and 31 in Chromium, and an
int32 above 2^30 boxes only in the browser. The live probe stays the authority.

### What the rule guarantees in a match (#290)

The Node check cannot say whether a browser think is free of drops out of optimized code, so
#290 measured it in Chromium. Method: Chromium 153.0.8010.12 (Playwright's), headless, with
`--js-flags=--expose-gc --min-semi-space-size=64 --max-semi-space-size=64 --allow-natives-syntax`
and `--enable-precise-memory-info`, the match on the paused clock (the frames of the live
probe's driver), no sampling profiler. A scratch copy of `bot-driver.ts` read
`performance.memory.usedJSHeapSize` before and after every live `think`; a no-op think reads
16 B through that wrapper, a boxed double is 12 B in Chromium (pointer compression), the tier of
each function was read after every window of 30 ticks with `%GetOptimizationStatus` and decoded
with controls (25 Maglev, 41 TurboFan, 65 Ignition, 16385 Sparkplug), and `--trace-opt
--trace-deopt` gave the events. The scripts are scratch and not committed. The Node check
runs V8 14.6 (Node 26.7.0), which is not the V8 of Chromium 153.

What baseline code costs. In the interpreter or Sparkplug every double field load and every
double result is boxed: with `cues.dot` of `computeCues` replaced by 0 a call read 30 B instead
of 162 B, so that one statement is about 11 boxes. No source rewrite makes that 0 B; the target is
no time outside Maglev or TurboFan, not no boxes there.

The measured example, `computeCues` in the default match (hargrim 2v2 on arena01, normal
tier). On main (5a95dfa) a statement behind `cues.reserve && me.energy >= ULTIMATE_ENERGY_COST`
(the load of `cache.baseClearance[F_INDEX]` and the compare with the stand clearance) was
compiled without type feedback, and its first think, at about tick 3535, deoptimized the
function (offset 388, `Insufficient type feedback for generic named access`). It then ran in
Sparkplug for 17 steady windows, ticks 3509 to 4019, about 540 ticks: 960 of the 1080 thinks of
those windows in both runs (1015 and 1016 over all 30 steady windows) read 156 or 168 B, 13 or 14
boxes. After the hoist (the three reads on every call and one store, #302) `computeCues` was in Maglev in 30 of 30
steady windows in 3 runs, no think read 156 or 168 B, and the median of a window was 0 B in 29 of
30 windows; the 30th, at tick 3209, reads a median of 24 B on main too (a class of 24 to 48 B
thinks that is not attributed to a function and is tracked in #303). The hoist's else value is a
const of `casting.ts` and not the imported `SIGHT_CLEARANCE`. What was measured: with the import
in the select the Node pin (Maglev alone, under Vitest) read 16 B a think while a wide ultimate
stands in reach at full energy, and with a const of the module it reads 0 B. The mechanism is not
established, and the browser was not measured with the import. The const is a copy, pinned equal
to the import by `reserve.test.ts`. A Maglev pin in the heap check guards the
hoist (see Testing).

No drop begins after the warm-up of the default match: a traced run of the head
(`--trace-opt --trace-deopt`, Chromium 153.0.8010.12, no hook, no wrapper) shows no deopt of a
function of `packages/bots/src` from the first window after the warm-up (tick 3029, the round that
begins after tick 2100) to the end of the match at tick 4289. One that began in the warm-up lasts
240 to 270 ticks into the steady state (`needsPlan @94`, back in Maglev at tick 3269 to 3299, about
11.3 B a think), and `segmentHitsBox @228` may (a compile race: in 2 of 4 hook-free runs it has no
compile line after its drop, in the other 2 it is back in optimized code at once; #318 below, both approved).

The other shipped configurations have first-time deopts after their warm-up, and rounds 1 and 2 of the
default match have first-time deopts of their own. #318 measured all of them on 02dc630 and sorted each
by the rule decided on #318: "The drops of #303, measured (#318)" below holds a table of the rows by
configuration, a decision per class and the steps to reproduce. No drop begins after the warm-up of
the default match, but `needsPlan @94` began in it and lasts 240 to 270 ticks into the steady state
at about 11.3 B a think (approved with `segmentHitsBox @228`).

The profiler caveat, and how the probe handles it (#304). The CDP sampling profiler, started with
garbage included, forces a Mark-Compact whenever it stops (`--trace-gc`: 43 against 2 over a 3v3
match with a Wrenna champion, with a session per window). Each one clears the weak objects embedded
in optimized code (`embedded weak objects cleared`) and throws the code back to baseline, where it
allocates. The live probe used to stop the profiler after every window, so a per-function figure
of its windows could be inflated, and the first measurement's 250 B a think in `dodgeInto` was
this effect: without the profiler `dodgeInto` stayed in TurboFan (Maglev under `--no-turbofan`) in
all 32 windows and read 0 B. The probe now runs its five measured windows in one session and
stops it once, after the last window (testing.md, "The heap probe"), so no measured window runs on
code that the collection of an earlier window threw back. The control, the same Wrenna 3v3 match
and windows both ways, 3 runs of each: `dodgeInto` read 40 332 to 41 316, 46 428 to 48 384 and 67 584
to 69 600 B in three windows with a session per window and 0 B in all 32 windows with one
session. The CDP offers no way to include garbage without the collection, so one collection
per attempt remains, after the last window. A reading of the probe can still come from
baseline code for the ordinary reasons (a first-time deopt, as `computeCues` above): the
probe does not print the tier of a function. (Node's `HeapProfiler.startSampling` forced
one Mark-Compact at its stop in the heap test's lab runs.)

### The drops of #303, measured (#318)

#318 measured the first-time drops out of optimized code that #303 lists and sorted each one by
[the rule decided on #318](https://github.com/sv-tmueller/claudeline-champions/issues/318#issuecomment-6894158392),
as clarified in [a later decision](https://github.com/sv-tmueller/claudeline-champions/issues/318#issuecomment-6896146071)
and [a second one](https://github.com/sv-tmueller/claudeline-champions/issues/318#issuecomment-6896415726).
Every figure is a record of main 02dc630 (0eb9732 has the same `packages/`) in Chromium 153.0.8010.12
(Playwright's, headless, not the shipped Chrome), on the paused clock, with the normal tier and the
scripted human of the live probe, no sampling profiler. Nothing was fixed: the fix slices are on #303.
Two independent measurements were made; the figures are the first one's, and the second one's are
cited where they differ. The run-by-run record is in PR #324 and on #303.

Terms. A hook-free trace is a run of the unmodified client with only `--trace-opt --trace-deopt`,
which places each deopt and compile line of a bots function in the 30-tick window that printed it;
`npm run trace` runs one for a named configuration (`tools/trace`, #328).
An instrumented run is a run of a copy with a dev-only hook, which reads the heap around every
think and the tier of each exported bots function between windows (a tier read); run A and run B are
the first measurement's two of a configuration, with and without the trace flags. A stint is the
time a function spends out of Maglev and TurboFan after a drop, up to its next optimized compile or
the match end. The six configurations are C0 hargrim 2v2 arena01 (the default match), C1 hargrim 3v3
arena01, C2 hargrim 2v2 arena02, C3 hargrim 2v2 arena03, C4 quillon 3v3 arena02 and C5 lumeth 3v3
arena03. The warm-up of a configuration ends with the first round that begins after tick 2100 (the
warm-up end). The five classes are W (the first-time drops of rounds 1 and 2 of the default match),
P (the drops after the warm-up of a configuration, and the stints that stay out of optimized code
for thousands of ticks), G (`embedded weak objects cleared`), X (`dependent prototype chain
changed`, a wave of marks) and U (reads of 24 to 48 B a think that no function explains).

The rule, in order, for each row:

1. A drop that the hook-free trace does not show is an artifact of the instrument and gets no
   decision. A listed drop that does not appear on the commit is "not reproduced".
2. A stint that ends before the warm-up end of its configuration is accepted. Any part after it goes
   to 3.
3. Persistent (not back in Maglev or TurboFan within 1800 ticks, or open to the match end with more
   than 1800 ticks left): fix. Otherwise S = E x min(T, 600) / 600 for the worst bot, E the bytes a
   think and T the ticks in baseline code: S of 8 B or more is a fix, under 8 B is accepted. 8 B and
   600 are the limit and the window of the Node heap test (would its guard fail if the stint fell
   inside one of its rounds?). Calibration: main's `computeCues @388` before #302 (E about 139 B,
   T about 540) gives S about 125 B, a fix.
4. Overlapping stints that cannot be split are one joint row.
5. Node-only layout rows are accepted as test constraints, unless the drop is persistent in a shipped
   match.
6. A class is "fix" if any of its rows is.

E is the mean reading per think of the worst bot over the windows of the row's own stint (readings
of 0 to 300 B; plan thinks and collections left out, and where plans rise the row says so), less the
mean of the rule's reference: the 5 steady windows (a round, the bot alive at both ends) after the
function is optimized again, or else the 5 before the drop. A reference window needs the bot alive:
where the windows after do not exist because the bot is dead, the reference is the 5 before. Where a
round ends or the bot dies inside a stint, only the ticks in the round with the bot alive count in T
and E is the mean over those windows (the same S as a diluted E over the whole stint). Where the
reference holds class U, E is given against it and against zero; a clean valid reference decides.
Where no valid reference is clean, the row is undetermined, and goes to the class U investigation,
only if the two S values fall on either side of 8 B (as C1's do); otherwise the decision both values
agree on stands. Where two measurements of a row lie on either side of 8 B, the higher decides. S
takes E and T from the same stint, with the upper T; a stint that crosses the warm-up end uses the
part after it for T, and persistence is judged on the whole stint. T comes from the hook-free trace,
at best one window of 30 ticks, so it is a range where the tier reads give a shorter one (the
compile finishes in the background, so T grows with the load; the load average was 4.8 to 17.5,
above 6 in most runs). "x of n" counts hook-free runs.

The first column of the table is the configuration, with its warm-up end and match end in ticks.

| Cfg | Row | Drop tick | T | E (B) | S (B) | Decision |
|---|---|---|---|---|---|---|
| C0 (3029, 4289) | `dodgeInto @806`, `decide @51`, `chooseCast @236` (type feedback) | 2519 to 2759 | 330 to 540, back at 3059 to 3089 (`chooseCast @236` also reads back in TurboFan at its drop tick when a TurboFan compile in flight at the deopt finishes in the drop's window: #328's c0-run1) | 0 (per bot over the 35 windows from 3029: 0.7 to 2.4) | 0 | accept (3) |
| C0 | `orbUpInto @51` | 2759 to 2789 | open, 1500 to the end, Sparkplug | same | 0 | accept (3; 1530 ticks left) |
| C0 | `needsPlan @94` (out of bounds, private) | 1289 to 1319 | whole stint 1950 to 2010, back at 3269 (5 of 6 runs) or 3299 (1); 240 to 270 after the warm-up end | 11.4 (bot 2, 24 B on 103 of 216 thinks; 11.1 in run B) | 4.6 to 5.1 (T 240 to 270) | accepted default exception (persistent on the whole stint) |
| C0 | `segmentHitsBox @228` (wrong map, private) | 209 to 239 | no compile line after the drop in 2 of 4 hook-free runs (1 of 2 in each measurement) and in the traced instrumented run of each measurement (open, 4050); back in TurboFan at once in the other 2 (a compile queued before the drop completes in its window or the next, at 239) | not separable | - | accepted default exception (compile race) |
| C1 (3929, 5159) | `chooseEscape @176` (type feedback) | 4139 to 4169 | 450, 300 in a round with bot 2 alive (2 of 2) | bot 2 (36 B on 177 of 265 thinks): 10.4 against the 5 before, which hold class U (about 14.7 B); 25.1 against zero, as the 5 after have no bot 2: it is dead (second measurement 10.5 and 25.1) | 5.2 to 12.6 | undetermined: to the class U investigation |
| C1 | `kiteDirectionInto @176` | 2279 to 2309 | open, to the end; reads Sparkplug | at most 10.8 (class U inside) | - | the figures of 02dc630 (full vision): fix: persistent. Closed by #351 without a fix: not reproduced in the local match (fog on, 0 of 3), see "The persistent rows of C1, C2, C4 and C5 after fog (#351, slice 7 of #303)" below |
| C1 | `exFor @35` | 419 | open, to the end | at most 10.8 (class U inside) | - | the figures of 02dc630 (full vision): fix: persistent. Closed by #351 without a fix: in the local match (fog on) a stint of 30 to 480 ticks (389, back at 419 to 869, 3 of 3, warm-up end 3359), accepted by step 2, see the same paragraph below |
| C2 (5789, 7139) | `hasStatus @7` and `@27` | - | - | - | - | not reproduced (0 of 2); the instrumented run shows `@27` at 6029 (T 90, E 0): artifact |
| C2 | `hasStatus`, `chooseCast` (`embedded weak objects cleared`, 5579) | instrumented runs only | 270 to 450 | 8.6 to 11.4 over 5789 to 6029 | - | artifact (0 of 2 hook-free) |
| C2 | `finisher @108` (compare), `decide @287` (call) | 6839 | 60; open, 300 (90 in the round) | 35 (bot 3, 1 window); 25.4 over 3 windows in the round (7.6 over all 300 ticks, second measurement) | 3.5; 3.8 | accept (3): every consistent S is under 8 |
| C2 | `kiteDirectionInto @213`, `orbUpInto @51` | 1859, 2729 | 4170 (back at 5999); open, 4410 | -4.6 to 2.0 over 6089 to 6809 (8.1 for bot 2 in the second measurement, class U inside) | - | the figures of 02dc630 (full vision): fix: persistent. Closed by #351 without a fix: not reproduced in the local match (fog on, 0 of 3 each; warm-up end 2939), see the same paragraph below |
| C3 (2639, 12 539) | `move @678` (wrong call target, 3 of 3), `splitPath @34`, `decide @116` | 2609 to 2669 | 330 to 450 (420 after the warm-up end) | 23.3 (24 B on 87% of the thinks) | 16.3 | the figures of 02dc630 (full vision): fix. Closed by #347 without a fix: not reproduced in the local match (fog on, 0 of 3); with fog off it is there, 3 of 3; no source change, see "`move @678` in C3 after fog (#347)" below |
| C3 | `computeCues @267` (type feedback, 3 of 3) | 3119 to 3149 | 90 to 150 (tier reads 120) | 163.5 (168 or 204 B on 105 of 120 thinks) | 41 | fix: done, #345 ("`computeCues @267`, fixed" below) |
| C3 | `computeCues @0` (TurboFan code, `wrong map`; after the warm-up end; 1 of 7 full-vision runs of the head: 1 of 6 of the change's traces, not in the review's rerun; not reachable on fog-on matches, which end at 3599) | 8579 | 210 (back in Maglev at 8789) | not measured | - | undetermined (step 3, E not measured; no slice): not #349's wave (8579 is before the ring's first damage), which dropped the same TurboFan code with the same deopt at 9779 and no longer does |
| C3 | `dodgeInto @123` (keyed access, 3 of 3) | 3359 | 330 to 420 (tier reads 360) | 30.7 against the 5 after, which hold class U (24 B reads); 37.9 against zero | 21.5; 26.5 | fix either way; fixed by #346 (see below) |
| C3 | `dodgeInto @52` (wrong map, 3 of 3) | 3929 to 3959 | 300 to 330 | 33.6 (264 B) | 18.5 | fix: done, #429 (the sim's `endEntities`, "`dodgeInto @52` in C3 after #429" below); the drop at the first projectile (359) is not at a round start and stays |
| C3 | wave of `dependent prototype chain changed` (3 of 3; about 43 marks and wrong-map deopts in 25 functions) | 9749 | 30 to 630 for the hot functions | 126 over 9749 to 10349 (bot 3: 120 B on 76% of its thinks, plan thinks 32% against 1%; all thinks 704 B against 7 B) | 126 (T 630, over 600) | fix: done, #349 (the first fractional health, `recoverable` band or generator word `rng`, which `createMatch` now makes doubles; "The wave of class X in C3 (#349)" below): gone in 3 of 3 fog-off traces, and not in the local match (fog on), which ends at 3599 |
| C3 | the same wave, 10349 to 11069 | | 720 | 1.1 | 1.1 | accept (the functions still down are not called); gone with the wave (#349) |
| C3 | `dodgeInto @806` (compare, 3 of 3) | 11189 | 150 to 180 | 101 (bot 1: 168 or 264 B; second measurement 78.4 on a strict tier-read stint and 107.7 over 11129 to 11339) | 30 | fix; fixed by #346 (see below) |
| C3 | `chooseEscape` after the wave (marked at 9749, never recompiled in 3 of 3 hook-free traces; Sparkplug from 11099) | 9749 | open, 1440 (tier reads) | 11.4 (bots 1 and 3 read 168 and 192 B in 11099 to 11129); 8.8 without the windows of `dodgeInto @806`, 11159 to 11339 (joint row; second measurement 10.1 to 10.3 and 6.7 to 6.8) | 11.4; 8.8 (6.8) | fix (class X; whole-stint E is 8 B or more in both measurements): done, #349: the wave no longer marks it (0 of 3 fog-off traces, 3 of 3 before) |
| C3 | `enemyInReach` (private), `nearerThanEnemies` (exported, status 1 from 9749 to 12179): the wave leaves them without code | 9749 | over 1800 (compiled again at 12179 to 12239); not called | 0.4 over 28 windows | - | fix: persistent (class X): done, #349: a hook-free trace of C3 (fog off, 3 runs) has no line of either, the wave not marking them at 9749 (main marks both in 3 of 3, and #318's code in 4 of 4) |
| C3 | `think @691` (wrong call target, 3 of 3) | 12239 to 12269 | 90 to 180 | 0.0 | 0.0 | accept (3) |
| C3 | `hasStatus`, `chooseCast` (`embedded weak objects cleared`) | 5279 instrumented; hook-free 1469 (2 of 3, before the warm-up end, none after; 0 of 4 in the second measurement: 3 hook-free runs and 1 traced instrumented run) | 120 | 0.5 | 0.1 | accept (class G) |
| C3 | `hasStatus @7` and `@27` (at 11159 and 11249) | instrumented runs only | 60 to 90 | - | - | artifact (step 1, no decision, no slice): no `hasStatus` deopt after 9749 in any hook-free run (0 of 3 and 0 of 3); the tier reads disagree (Sparkplug at 11129 and 11219 in the first measurement's runs, Maglev throughout in the second's) |
| C4 (3809, 5849) | `computeCues @267` (hook-free 2 of 2; `@308` in the instrumented run) | 4859 to 4889 | 90 (tier reads) to 300 (trace; the second measurement read 300) | 204 (168 or 204 B on all thinks) | 31 (T 90) to 102 (T 300) | fix: done, #345 (below) |
| C4 | `orbUpInto @51`, `kiteDirectionInto @213` | 1379 to 3089 | 2310 to 3690 | at most 8.8 (class U inside) | - | the figures of 02dc630 (full vision): fix: persistent. Closed by #351 without a fix: in the local match (fog on) `orbUpInto` drops at 1229, back at 1469, and `kiteDirectionInto` at 1949, back at 2189 (240 ticks each, 3 of 3), both before the warm-up end 2429: accepted by step 2, see the same paragraph below |
| C4 | `ownSpawnInto @125`, `findPath @79` | 1799, 2789 | 2310 to 3690; `findPath` open | at most 8.8 (class U inside) | - | the figures of 02dc630 (full vision): fix: persistent. Closed by #351 without a fix: not reproduced in C4 in the local match (fog on, 0 of 3 each); `ownSpawnInto` drops in C1, C2 and C5 and `findPath` in C5; #351 fixed `findPath` in C5 and `ownSpawnInto` in C1 and C2, and C5's `ownSpawnInto` is accepted by step 2, before and after the change, see the same paragraph below |
| C5 (2789, 4199) | `followPathInto @101`, `aim @810` (`aim` in 3 of 3 hook-free runs of each measurement) | 1829 to 2429 | back at 2819 to 2939 (30 to 150 after the warm-up end) | 27 (bot 2, 17 thinks, 84% plans); second measurement 32 to 33 | 6.8 (E 27, T 150); 8.3 (E 33) | the figures of 02dc630 (full vision), where the measurements lie on either side of 8 B and the higher decides: fix. Closed by #348 without a fix: `@101` not reproduced; `aim @810` accepted by step 2 (back at 1649, warm-up end 2909), both in the local match (fog on), see "`followPathInto @101` and `aim @810` in C5 after fog (#348)" below |
| C5 | `decide @51`, `orbUpInto @51` (3 of 3) | 3959 to 4019 | open, 180 to 240 | 0.0 (29 thinks) | 0 | accept (3) |
| C5 | `dodgeInto @404`, `dodgeInto` (`embedded weak objects cleared`) | - | - | - | - | not reproduced (0 of 3) |
| C5 | `kiteDirectionInto @213` | 1829 | open | at most 4.0 | - | the figures of 02dc630 (full vision): fix: persistent. Closed by #351 without a fix: not reproduced in the local match (fog on, 0 of 3), see the same paragraph below |
| C5 | `findPath @79` | 2159 | open | at most 4.0 | - | the figures of 02dc630 (full vision): fix: persistent. Fix: done, #351. In the local match (fog on) it drops at 1619 for type feedback of an array literal and is open to the match end at 4289 (2670 ticks), 3 of 3; after the change 0 of 3 (warm-up end 3179), see the same paragraph below |
| C5 | `insideShrunkBoundary @0` | 0 | open | at most 4.0 | - | the figures of 02dc630 (full vision): fix: persistent. Closed by #351 without a fix, and not a stint: the first window's `wrong map`, open in 9 of 12 runs, but after the build every call runs inlined in `segmentClear`'s optimized (TurboFan) code, see the same paragraph below |

**`dodgeInto` in C3 after #346 (slice 2 of #303).** Two clients, because F9 (#423) put the local bots on
their team's sight record in the dev page: `npm run trace` runs the page as it is, with fog on, and a
scratch copy of `tools/trace/run.ts` that differs only in `&fog=off` on the URL (not committed; the
runner is unchanged) runs the client #318 measured. Both on a tree with 2c217d9, three hook-free runs
before (main 2c217d9) and three after, each run identical to the others; the load average was 2 to 23.
Since F5a the code of `dodgeInto` is 14 bytes longer before `@123` and `@806`: they are `@137` and
`@820` in a trace of this tree, and `@52` is unchanged.

- Fog off (the match of #318: warm-up end 2639, match end 12539). Before: `@52` at 359 and 3959,
  `@137` (keyed access, the `hitIds[k]` load) at 3329 and `@820` (compare, `best < 0`) at 11189, the
  figures of the table above. After: `@137` and `@820` are gone in 3 of 3 runs; `@52` at 3959 stays
  (3 of 3). Run 3 of 3 also showed `@68` (generic named access, `p.team`) at the wave of 9779 once,
  which belongs to the wave of slice 5.
- Fog on (the default match now: warm-up end 2489, match end 3599, so the three drops of the table do
  not happen in it). Before: `@52` at 359, `@820` at 959. After: `@52` at 359 and 1349. All before the
  warm-up end, back in Maglev within 300 ticks, accepted by step 2 of the rule; none after it.

What changed: the `hitIds` loop takes one turn when the list is empty (it loads `undefined`, which is
not `me.id`), so its keyed load has feedback for every projectile; and `best < 0` and `sweep <
bestSweep` are taken before the guards and read through two locals, for every projectile that gets that
far. The pick is the same: the per-step checksums over the seeded matches equal main's (PR #425). Two
pins, Maglev alone, in `packages/bots/test/dodge-feedback.test.ts` (a file of its own: V8 shares the
feedback of a function between all bots of a process, so a scene of allocation.test.ts that meets a
case warms it for every pin after): two yes coins (848 B a think before, 0 after) and a bolt that has
hit (416 B before, 0 after), each red on its own, 3 of 3 runs. A third pin is of #439, the first place
the search drops (`searchPointInto`): the store of the entry is made on every candidate, and a store
inside the branch of the drop deoptimized `searchPointInto` at the first drop ("Insufficient type
feedback for generic keyed access", 336 B a think on the window, 0 as built); the pin warms the bot on
fights from every side first, since a search warmed alone deoptimizes `think` once on its own. The first yes coin has no pin: with its
compare fixed, Node's Maglev deopts on the sidestep behind it (operations no think has run), so a pin
reads red with the fix too; its evidence is the Chromium trace. `@52` is not `dodgeInto`'s own
feedback, #346 does not fix it, and #429 (the sim follow-up) owns it: the loop condition
`projectiles.length` deopts for a wrong map at the start of a round that follows live projectiles (3959
in the fog-off match, 1349 in the fog-on one), together with `stepProjectiles @12`, `expireProjectiles
@12` and the client's `needsUpdate @33`. A probe of the maps of `state.projectiles`, `state` and the
bot's champion over the whole match saw two array maps, both before 359, and one of each other. The
likely cause is how the two arrays are made, not a map the function has not seen: `endEntities`
(`packages/sim/src/flow.ts:37`) assigns `state.projectiles` a fresh `[]` after a round that ended with
live projectiles, while `filter` (`projectile.ts:395`, `:400`) keeps PACKED_ELEMENTS; an inline cache
that saw PACKED_SMI and then PACKED, by a transition, holds only PACKED, and the fresh literal is a
wrong map. In a headless Node run (Node 26.7.0, `--trace-deopt`, a C3-like match) `dodgeInto @52`
deopts with wrong map at the round start after such a round end (tick 1007), and a scratch
`state.projectiles.length = 0` at `flow.ts:37` removes that deopt with the match ending on the same
ticks. Not tried in Chromium, and the sim is not changed here: the fix is #429's (done: see
"`dodgeInto @52` in C3 after #429").

**`dodgeInto @52` in C3 after #429 (the sim follow-up of #346).** The cause #346's review named is the
one: `endEntities` (`packages/sim/src/flow.ts`) gave `state.projectiles` and `state.areas` a fresh `[]` at
a round end, while `step` hands each one back as the result of a `filter` (`projectile.ts`, `area.ts`),
so every load site that had met the filtered array met another map at the next round start. It now sets
`length = 0` on the array it holds, so each list keeps its identity and its elements kind. Nothing holds
an entity array across a `step`: `redactFor` deep-copies by JSON, the client's views copy ids and
positions and read the lists afresh after each `step`, the bots' sight is by index into the list of the
state it was made from, and `step` replaces both lists with a `filter` result every tick already. A scene
test of `flow.test.ts` pins the identity.

Measured on the same clients as the table above, `npm run trace` for C3 (hargrim, 2v2, arena03), hook-free,
3 runs each, before (main ab1bae6) and after (the head of #429), every run identical to the others of its
set (the tick of a drop is that of the window after the line; the load average was 0.5 to 29 on 6 cores
and moves the timing, not which drops occur). The functions that name the drop are `dodgeInto @52`,
`stepProjectiles @12` and `expireProjectiles @12`; the trace lists drops of `packages/bots/src` only, so the
two of the sim come from the raw log (`wrong map` bailouts of that function, by the tick of the next window mark).

| Client | Before | After |
|---|---|---|
| fog on (as `npm run trace` runs; warm-up end 2489, match end 3599) | `@52` at 359 and 1349, `stepProjectiles @12` and `expireProjectiles @12` at 1349, 3 of 3 | `@52` at 359 only, 0 of 3 at 1349; no `stepProjectiles` or `expireProjectiles` drop; no drop after the warm-up end |
| fog off (scratch runner, only `&fog=off` added, not committed; the match of #318; warm-up end 2639, match end 12 539) | `@52` at 359 and 3959, `stepProjectiles @12` and `expireProjectiles @12` at 3959, 3 of 3 | `@52` at 359 only, 0 of 3 at 3959; no `stepProjectiles` or `expireProjectiles` drop |

What stays or appears. The `@52` at 359 is the first projectile of the match (the list goes from the empty
literal to elements), before the warm-up end and not at a round start. With fog off, `dodgeInto` no longer
drops at 3959, stays in Maglev, and gets a TurboFan compile; at the wave of 9779 (class X, slice 5, #349)
that TurboFan code drops with `wrong map` at `@52`, together with the TurboFan code of other
functions, 3 of 3 (before: a Maglev stint that the wave only marked, no `@52`). That drop is the wave's, not a round
start (round 3 is running at 9779) and not an `endEntities` one. The client's `needsUpdate @33` (three.js's
setters of that name) has some 850 `wrong map` drops a match in every window, before and after, and is no signal of this cause.
In Node 26.7.0 with `--trace-deopt`, a headless C3-like match (hargrim against each of the other eight kits,
arena03, seeds 1 to 3, 24 matches): 19 matches had a round-start `dodgeInto @52`, and the 24 had 20 drops of `stepProjectiles @12`
and 20 of `expireProjectiles @12`; after, none has any, and the ticks of the 24 match ends are identical.
The per-step checksums of 96 seeded matches (PR #417's digest) are the same on main and the head,
`40732f0ed9283b6b9d4c17ef43a06f7a8f3d91c5c4f71608edfefb1e71488b94`.

In Chromium's bytecode `computeCues @267` is `cache.hasBase[F_INDEX]`, the first load of the
`cues.reserve` chain, although the reason text says named access: a reported offset can be the start
of a block. `hasStatus` is also a function name in the sim; only the tier reads of the bots' exported
one tell the two apart, not a trace line.

**`computeCues @267`, fixed (#345).** Re-measured on 0340b75 (main after #409, which changed the
think path; Chromium 153.0.8010.12, hook-free `npm run trace`, 3 runs each, on a shared host at a
load average of 6.7 to 23.6 at the start of the runs, 7.2 to 12.0 in the runs after the change): the
drop is where #318 put it. C3 `@267` at tick 3119 in 3 of 3 runs (back in Maglev at 3239 to 3539, T 120 to 420), C4 at tick 4889 in 3 of 3,
`@267` in two runs and `@308` in the third (the same reason, no feedback for a named access; back at
4979 to 5159, T 90 to 270). Both are after the warm-up end (2639 and 3809).

The cause: `cues.reserve` was a chain of `&&` with a load behind each test (`hasBase`, the cooldown
of F, the energy, both ends of F's band, `cues.fOk`). A load that only the thinks past the tests before
it reach has no type feedback when Maglev compiles the function, and the first think that reaches it
deoptimizes `computeCues`, which then runs in baseline code and boxes 168 or 204 B a think. What
the pin below shows, in Node, is the flip that leaves the loads cold: F cooling down in the warm-up and
then ready, with the energy and the reach for the reserve. That the traced matches do the same at
3119 and 4889, the first think with F ready, is inferred from the tick and not checked against the
state. Which load of the chain is the first one to run cold depends on the match (`@267` and `@308`),
and the fix covers all of them. The fix is #302's: the five tests and the read of `cues.fOk` run on
every think, and `cues.reserve` is the conjunction of the results. The reads are pure and `F_INDEX` is in range, so the value is the same.

What a bot decides is unchanged, byte for byte: the per-step checksums of 96 seeded matches (both
modes, the 8 pairings of kit i against kit i+1 of the nine harness kits, seeds 1 and 2, the three
arenas, 514 488 steps, `think(state)` with no record) fold into the same SHA-256 on main and on the
head, `40732f0ed9283b6b9d4c17ef43a06f7a8f3d91c5c4f71608edfefb1e71488b94` (the digest of #409 and #397),
and the 96 per-match lines are identical; `packages/bots/test/determinism.test.ts` is green. After
the change, hook-free traces of the head (e4c389e, and 23bf10c with the same `packages/`): C3 in 6
runs and C4 in 3 have no `computeCues @267` or `@308`. C4 has no drop of `computeCues` after the
warm-up end in 3 of 3. C3 has two kinds of event left, neither of them the `@267`: the wave of
class X, `marked dependent prototype chain changed` at 9779, which marks `computeCues` in 6 of 6 runs
as it did in 3 of 3 before (slice 5 of #303), and, in 1 of 6 runs, a `wrong map @0` deopt of
`computeCues`'s TurboFan code at 8579 (back in Maglev at 8789, 210 ticks), in the run that also had a
collection that cleared weak objects at 8249 (`hasStatus`, `chooseCast`) and while the digest and the test
runs of this change shared the host; it did not repeat in the other 5 or in the review's rerun (1 of 7).
That one is not attributed; it has its own C3 row above and it points at #349: in the review's rerun the wave
dropped the same TurboFan code at 9779 with the same deopt (eager `wrong map` at bytecode offset 0), so
it may be the wave's mechanism arriving early. One thing changed that the rows do not show: `computeCues` is back in Maglev at
tick 809 (1139 in one run) and stays there, and gets a TurboFan compile at 8519 to 8909 in C3
(6 of 6 runs) and at 4799 to 5009 in C4 (3 of 3), where before the change it had been in baseline
code at 3119 and only 1 of 3 C4 runs had a TurboFan compile at all (the `@308` one, which dropped at
once). In C3 the wave of 9779 then drops that TurboFan code too (5 of 6 runs; the sixth dropped it at
8579). So the issue's "no drop of `computeCues` after the warm-up end" holds for C4 and, for C3, with
the wave and that one event excepted.

**Which client each trace ran.** Every trace above (the 6 before, 3 each of C3 and C4, and the 9 after, and the 2 of the review)
ran on the client from before F9 (#423), where the dev page's bots think with no sight record. Since F9 the
page gives each bot its team's sight record unless the URL has `fog=off`, and `npm run trace` does not set
it, so C3 and C4 on main are fog-on matches, other matches than the ones above. They were re-traced on the
merged head (ab5cbb1, main 8cce712 merged in) and, as the before, on origin/main (8cce712), on the same
client (hook-free `npm run trace`, Chromium 153.0.8010.12, 3 runs each, one after the other, load average 9
to 27 on 6 cores; the trace runner unchanged):

| Client | Config | `computeCues @267` or `@308` | Warm-up end, match end |
|---|---|---|---|
| main 8cce712, fog on | C3 | `@267` at 1859, back in Maglev at 2069 (210 ticks), 3 of 3 | 2489, 3599 |
| main 8cce712, fog on | C4 | `@267` at 629, back at 749 (120 ticks), 3 of 3 | 2219, 5819 |
| head ab5cbb1, fog on | C3 | none, 0 of 3 | 2489, 3599 |
| head ab5cbb1, fog on | C4 | none of `@267` or `@308`, 0 of 3 | 2219, 5819 |

On the fog-on matches the drop on main is at 1859 in C3 and at 629 in C4, both before the warm-up end
(2489 and 2219), so the issue's trace criterion, as worded, holds on main before the change (nothing after
the warm-up end: C3 has no drop of `computeCues` after 2489 in 6 of 6 runs of main and the head, and C4 none in 6 of 6).
The change removes the early `@267` drop in 6 of 6 runs (main has it in 6 of 6). In C4 the head has a
different drop in its place in 3 of 3 runs, `computeCues @131` (`generic named access`, at 659, back at 749, 90 ticks), also
before the warm-up end; it is not attributed here (the paragraph's cause was shown for `@267` and `@308` only).
Two facts point `@131` away from the change, as an inference and not a measurement: its offset, 131, is
before 267, the first load of the chain the change rewrote; and main's own `@267` stint covers 659, where
`think @1021` and `move @419` drop in 6 of 6 runs, so a drop at 659 is not the change's alone. The
conclusion, also an inference: on main `computeCues` has no optimized code at 659 to drop (its `@267` drop at
629 left it in baseline code), so the change most likely exposes `@131` rather than adds it: with `@267` gone
the function stays in Maglev, and the load at `@131` is then the first to drop. The `@109` drop (a compare, at 749 in C3
and 779 in C4, 150 and 240 ticks) is the same on main and the head. C3 on a fog-on match ends at 3599, not 12 539: it has no wave
at 9779 and no TurboFan compile of `computeCues`, so the `wrong map @0` row above cannot show in it. C4 compiles `computeCues`
in TurboFan in 3 of 3 runs of main and of the head, and none dropped it. The change is still valid on the full-vision
matches that the earlier traces and the pin show, where the drop is after the warm-up end (C3 at 3119, C4 at
4889); the pin of `allocation.test.ts` does not use the client.

**`move @678` in C3 after fog (#347, slice 3 of #303).** The row's figures are #318's, from main
02dc630: a full-vision match, with its warm-up end at 2639 and its match end at 12 539. Decision 2 on #453 has
the #303 slices measure the game as played, and the local match that `npm run trace` plays has been under fog
since F9 (#423), so the slice starts with a trace of it: `npm run trace -- --champion hargrim --teamsize 2
--arena arena03` on main b631c85 (after #437, #438 and the fog of war), hook-free, Chromium 153.0.8010.12, 3 runs
one after the other. The load average (`uptime`) was 1.41 at the start of run 1, 11.48 and 13.71 at the start of
runs 2 and 3 and 11.73 at the end of run 3; other packages' traces and test runs shared the host, and #348's three
base traces ran in the same minutes. The match is the fog-on one: warm-up end 2489, match end 3599. "Not
reproduced" below is for this local match only: the online room's bots still think with full vision, in Node
(`packages/server/src/room.ts:417`, `bot.think(state)` with no sight), until fog row F7 is built, and no trace
covers that path.

- `move`, `splitPath` and `decide` have no deopt and no mark after the warm-up end in 3 of 3 runs, and none with the
  reason `wrong call target`. The runs are identical for the three. The drops are in the warm-up, all for type
  feedback and none of them the row's: `decide @253` at 719 and `@304` at 1829, `move @487` at 989 and `splitPath
  @34` at 1019 (a binary operation), and all three are back in Maglev at 2009 (`decide`, `splitPath`) and 2069
  (`move`), 420 or more ticks before the warm-up end. The raw logs were searched for bailouts of the three names, not only
  the report: a stint's later deopt is absorbed into the open stint of the report, and would not show in it.
- The only `wrong call target` line of any run is the client's `getUniformList` (three.js) at offset 0, at the start.
- The report's "Drops after the warm-up end" is none in runs 1 and 2. In run 3 it lists `hasStatus @7` at 2639,
  `chooseTarget @49` at 2759 and `hasStatus @27` at 2759, back in Maglev within 0 to 60 ticks, and `hasStatus` was
  marked for cleared weak objects at 2429 (class G). They are other functions and no part of this row, and the
  `hasStatus` lines may be the sim's `hasStatus` (`packages/sim/src/status.ts`; the report marks the name as ambiguous
  because the sim has a function of that name). For a follow-up issue: across 5 fog-on runs (3 of this slice and
  2 of the review's), a `hasStatus` row after the warm-up end appears in 2 of 5 and `chooseTarget @49` in 1 of 5,
  each 0 to 60 ticks.
- Fog off, the secondary reference (a scratch copy of `tools/trace/run.ts` that differs only in `&fog=off` on the
  URL, not committed; warm-up end 2639, match end 12 419; 3 runs, the load average 11.19, 12.22 and 9.58 at the
  start of each and 12.10 at the end of run 3, with another package's trace and test runs on the host; runs 2 and 3
  print the SHA of the docs commit of this change as their commit, with the same `packages/`). The drop is there in
  3 of 3 runs, identical: `move @703`, `wrong call target`, in the window that reads 2639, the warm-up end itself
  (so "at the warm-up end"), back in Maglev at 3029 (390 ticks); `decide @130`, `out of bounds`, at 2459, back at
  2969; `splitPath @34`, a binary operation (type feedback), at 1079, back at 2699 (60 ticks after the warm-up end).
  The runner's "Drops after the warm-up end" line uses a strict `>` (`tools/trace/parse.ts:183`), so it does not
  list the `move @703` drop, and a rerun's summary reads "none" there while the drop is in the log. `@703` is
  presumably the table's `@678`, 25 bytes later
  for the code added in front of it since 02dc630 (a fog-off trace of 2c217d9 also reads `@703`); `@130` is presumably the table's `@116`, which is not
  checked. It is the configuration #318 measured (its match end was 12 539, 120 ticks later). The cause of the call target is not looked for: the
  slice has no source fix to make while the local match does not drop.

The slice closes here, as the issue says it does when the drop is not in the game as played (decision 2 on #453):
nothing under `packages/` changes, so what a bot decides is that of main byte for byte, and no Maglev pin is added, since
there is no fix for one to fail without.

**`followPathInto @101` and `aim @810` in C5 after fog (#348, slice 4 of #303).** The row above is a
record of 02dc630, before fog of war (F9, #423, gave the dev page's bots their team's sight) and before
#437 and #438 changed bot play. Re-traced on main b631c85 with `npm run trace --
--champion lumeth --teamsize 3 --arena arena03` (hook-free, Chromium 153.0.8010.12, the local match that
`npm run trace` plays, with fog on; 3 runs, each identical to the others; load average 1.3 to 12.5 at the start of the runs and 11.4 to
14.1 at their end on 6 cores), and with a scratch copy of `tools/trace/run.ts` that differs only in
`&fog=off` on the URL (not committed, the runner is unchanged; 3 runs, load average 10.7 to 17.1 at the start),
the client #318 measured (a different match since #437 and #438):

| Client | Warm-up end, match end | `followPathInto @101` | `aim @810` |
|---|---|---|---|
| fog on (the local match; `npm run trace`) | 2909, 4829 | none, 0 of 3 (its only drop is `@10`, wrong map, at 209, back at 779) | drop at 1229, back in Maglev at 1649 (420 ticks), 3 of 3; no drop after the warm-up end |
| fog off (#318's client, a different match since #437 and #438) | 2879, 4589 | `@101` (out of bounds) at 1859, back at 2669 (810 ticks, 3 of 3) | drop at 2429, back at 2939 (510 ticks; 60 after the warm-up end), 3 of 3 |

The fog-off match is not the row's match (warm-up end 2879 and match end 4589, not 2789 and 4199), so its ticks are
compared with the row's ranges, not to the tick. `@101` at 1859 falls in the row's "1829 to 2429" and `aim @810` at
2429 is at its upper end. `aim @810` back at 2939 falls in "back at 2819 to 2939" (at its upper end) and its 60 after
the warm-up end in "30 to 150". `@101` back at 2669 does not fall in "back at 2819 to 2939": it is 150 ticks earlier
than the range's start. With fog on the row does not exist. By the owner's decision on batch #453 (decision 2) the slices measure the
game as played, which for a trace is the local match, so `@101` is "not reproduced" and `aim @810` is a stint that ends before the warm-up end
(step 2 of the rule: accepted), and the slice closes with no change to `packages/`: no branch feedback was added, so there
is no pin and what a bot decides is what it was. The fog-on matches have only two drops that begin after the warm-up
end of C5: `think @724` (3959, back at 4319) and `sweep @895` (4139, back at 4169). Neither is this row's.
`think @724` (wrong call target) is most likely the bots' `think` (an inference: its function reaches offset 724 and the client's
`think` in `packages/client/src/bot-driver.ts` is a 6-line loop); it is at the tick of the row `decide @51`, `orbUpInto @51`
(3959), which the fog-on matches do not show. `sweep @895` is not a bots function: it is the sim's projectile `sweep`
(`packages/sim/src/projectile.ts:297`, 95 lines; the trace prints it as `sweep*`). The runner's name scan
(`tools/trace/parse.ts`) took `const sweep` in `packages/bots/src/dodge.ts:143` for a bots name, so it is not counted among the bots drops
and is not a follow-up for the bots. Both are noted here and not attributed or changed.
Four stints cross the warm-up end and begin before it, so "begin after" does not cover them: `think @708` (2609 to 2939),
`splitPath @154` (2579 to 2969), the open `findPath @79` (from 1559) and the open `seekShot @9` (from 2009, open for 2820
ticks to the end; no table row). Step 2 sends their after part to step 3. The two open ones are left to a follow-up issue.
The fog-off drops are the full-vision game's: the `fog=off` URL is not what the local match plays. The online room's bots still think with
full vision, in Node (`packages/server/src/room.ts:417`, no sight), until fog row F7 is built, and no trace covers that path.

**The persistent rows of C1, C2, C4 and C5 after fog (#351, slice 7 of #303).** The rows are #318's, from
main 02dc630: full-vision matches, with other warm-up ends (C1 3929, C2 5789, C4 3809, C5 2789) than the
local match has. Re-traced on main ab7bf2a (a153e35, the heal cap of #354, and #464 are in it) with `npm run
trace` for each configuration (hook-free, Chromium 153.0.8010.12, the local match with fog on, 3 runs each,
one after the other). A first set on e1e2443 was stopped when #354 merged and none of its figures is used. The 1-minute
load average at the start of the 12 runs (on 6 cores, other packages sharing the host) was 9.6, 17.3, 15.4 (C1),
16.5, 16.4, 15.3 (C2), 16.7, 16.2, 16.2 (C4) and 16.2, 16.9, 15.3 (C5). Every figure below is "3 of 3" unless it says
otherwise, and the runs of a configuration have the same stints at the same ticks; the warm-up end and the match end
are C1 3359 and 11 099, C2 2939 and 5219, C4 2429 and 6509, C5 3179 and 4289 (fog on). The names of this slice are
unstarred in the 24 reports, so they are bots functions and not the sim's or the client's; the starred names of the
"Drops after the warm-up end" lines (`sweep*`, `think*`, `plan* @79` at 9539 in C1, `hasStatus*`) are not this slice's
rows, and `plan* @79` is not `findPath @79`. None of the rows' drops falls on a warm-up end tick (the runner's line
compares with a strict `>`): the drops are at 29, 389, 659, 1229, 1349, 1619, 1949 and 2939.

| Row | Config | In the local match (fog on), on ab7bf2a | Rule of #318 |
|---|---|---|---|
| `kiteDirectionInto @176` | C1 | none, 0 of 3 | not reproduced |
| `kiteDirectionInto @213` | C2, C5 | none, 0 of 3 each | not reproduced |
| `kiteDirectionInto @213` | C4 | 1949, back in Maglev at 2189 (240 ticks) | step 2: accepted (warm-up end 2429) |
| `orbUpInto @51` | C2 | none, 0 of 3 | not reproduced |
| `orbUpInto @51` | C1, C4, C5 | 1229, back at 1529, 1469 and 1319 (300, 240 and 90 ticks) | step 2: accepted (3359, 2429, 3179) |
| `exFor @35` | C1, C2, C4, C5 | 389, back at 419 to 869 (C1: 419, 809 and 839 in the three runs, 869 in a fourth), 419 to 1319, 419, 899 (30 to 930 ticks) | step 2: accepted |
| `ownSpawnInto` | C4 | none, 0 of 3 | not reproduced |
| `ownSpawnInto @38` (binary operation) | C2 | 1349, back at 2609 (1260 ticks) | step 2: accepted (2939); fixed anyway, see below |
| `ownSpawnInto @104` (named access) | C5 | 659, back at 2279 (1620 ticks) | step 2: accepted before and after the change (3179); the head drops at @128 for a wrong map and recovers at the same tick |
| `ownSpawnInto @104` (named access) | C1 | 2939, back at 4109 (1170 ticks, 750 after the warm-up end 3359) | crosses the warm-up end, not persistent: step 3 accepts it at 0 B (arena01's spawns are whole numbers, so S = 0); fixed anyway, see below |
| `findPath @79` (array literal) | C4, C1, C2 | none, 0 of 3 each | not reproduced |
| `findPath @79` (array literal) | C5 | 1619, open to the match end at 4289 (2670 ticks) | persistent (step 3): fix |
| `insideShrunkBoundary @0` (wrong map) | C1, C2, C4, C5 | 29; open to the match end in 3 of 3 (C1, C4), 1 of 3 (C2) and 2 of 3 (C5), back at 209 in the others | not a stint, no source fix, see below |

The rows that match no earlier figure are the ones the fog and #437 and #438 moved: the match is another match, so its
ticks are compared with the ranges of the table above and not to them. `kiteDirectionInto` and `orbUpInto` are the
two whose rows were "persistent" in full vision and are not in the local match, or are over before its warm-up end.

**What changed.** Two functions had a branch that no think had run when V8 compiled them, and an operation that has not
run has no type feedback.

- `findPath` (`path.ts`): the path from a cell to itself was `return [cellCenter(grid, goal)]`, an array literal, and
  an array literal has no feedback until it has run twice. `plan` is a rare caller (the first plan to the bot's own cell in
  C5 is at 1619), so the function stayed in baseline code for the 2670 ticks to the match end. The answer
  that branch gave is now the one the scratch holds (the goal, one point) when the search is left out, and every call
  ends in the one loop that makes the waypoints. The result is the same array of the same points; the same-cell path
  allocates more (257 B a call against 145 B: the first `push` into `[]` makes room for 17 elements), on the
  think that plans only.
- `ownSpawnInto` (`bot.ts`): `slot++` behind an `if` never ran for a bot of slot 0, and the load of the other team's
  spawn list (`state.arena.spawns.teamB`) never ran for the first bot to call, so the first bot of the other kind
  deoptimized the function (the C2 drop at 1349 is the `slot++`, the C1 and C5 ones the load, by the reason texts, a binary
  operation and a generic named access; not checked against the state). Now the count is `slot += ... ? 1 : 0` on
  every turn and both lists are loaded before one is chosen. What a bot decides is unchanged.

**The pins.** `packages/bots/test/cold-branch-feedback.test.ts`, Maglev alone on Node 26.7.0 (the `bots-heap-maglev`
project, which gets `--allow-natives-syntax` for the one that reads a tier), a file of its own for the reason of
`dodge-feedback.test.ts`, and each pin in a `describe` block of its own. Each was run alone (`-t`), 3 of 3 runs against the code
of ab7bf2a and 3 of 3 against the change:

| Pin | ab7bf2a | the change |
|---|---|---|
| `ownSpawnInto`, the first bot above slot 0: a bot of slot 2 flees after 20 000 thinks as slot 0, when two dead teammates join its team | 32 B a think (median of 300) | 0 B |
| `ownSpawnInto`, the first bot of team B: the same bot after every champion changes team | 32 B | 0 B |
| `findPath`, the first path from a cell to itself, read as the tier of the function (`%GetOptimizationStatus`, bit 16) after 100 000 calls at most to warm it | not optimised after the call | optimised |

Each half of the `ownSpawnInto` change is red alone: with only the count changed the second pin reads 32 B and the first
0, and with only the loads changed the first reads 32 B and the second 0. The scene's spawns are doubles on purpose: baseline
code stores a whole number into the point without a box and a double with one, and the arenas' spawns are whole numbers
except slot 2 of arena02 and arena03, so a first draft of the pins on arena01 (whole numbers everywhere) read 0 B on
the code before the change. That is also the cost of the C1 row (arena01): none, so the C1 stint of 1170 ticks cost no bytes,
and the rows' cost is the 32 B of a slot 2 bot on arena02 or arena03 in 3v3. `findPath` has no byte to read (its baseline code
allocates what Maglev's does), hence the tier. A first design warmed one bot and measured another (slot 1 after slot 0, team B
after team A) and read 112 and 816 B a think with the change in place: the first thinks of a bot that has never thought are
cold in other functions too (a Node trace of it shows `think`, `chooseTarget`, `move`, `navGrid`, `followPathInto` and `aim`
deoptimizing), which is why the pins change the scene under one bot.

**After the change** (head f731e5f, the same 12 traces): `findPath` has no drop in C5, 0 of 3 (and none in the other
three). `ownSpawnInto` has none in C1 and C2, 0 of 3 each. In C5 it drops at 659 and is back at 2279, as before (before the
warm-up end 3179), but for `@128`, `wrong map`, and not `@104`: the first slot 2 bot's `spawn[0]` meets an array of
doubles after arrays of whole numbers, two elements kinds and two maps (what a Node run of the scene shows, `@132`; not checked in
Chromium). That is a stint that step 2 accepts and the change does not touch. The other rows are those of the table, with the
same ticks. The "Drops after the warm-up end" lines are those of ab7bf2a (C1 `seekShot @107`, `move @353`,
`nearerThanEnemies @165`, `think* @724`, `chooseEscape @176`, `plan* @79`; C2 `chooseCast`, `hasStatus*`; C4 `sweep*`, `chooseEscape @176`,
`splitPath @133`, `think* @724`; C5 `move @678`, `seekShot @9`), the rows of other slices, not this one's. The load average at the
start of the 12 runs was 10.8, 26.9, 14.1 (C1), 12.6, 11.7, 18.3 (C2), 28.2, 18.5, 15.6 (C4) and 12.1, 11.4, 11.6 (C5).

**`insideShrunkBoundary @0`: no source fix.** The deopt is `wrong map` at tick 29, the first window, in every run. The
likely cause (an inference, not isolated): the function is compiled while `buildNavGrid` fills its cells through
`pointBlocked` (`geometry.ts`) on the object it is building, and the first `segmentClear` of the match reads the grid
it returned (`{ ...grid, blocked, shapes }`), another map; a Node run of a match shows the same deopt before its first
window. It is "open" in 9 of the 12 runs of ab7bf2a (3 of 3 in C1 and C4, 1 of 3 in C2, 2 of 3 in C5) and 4 of 12 of the head (the others have a
compile at 209, a race), and that is not a stint with a cost: after the build its only caller is `segmentClear`, and every call runs
inlined in `segmentClear`'s optimized (TurboFan) code. The browser's own tiers show it (two further traces of ab7bf2a, C1 and C5): in C1 the
row is open from 29 to 11 099 while `segmentClear` is back at 29 and in TurboFan from 239 to the end, with no later event, and in C5
the row is back at 209, just after `segmentClear`'s marks at 209, as a function that is still called gets compiled again. The inlining
is TurboFan's and not Maglev's: a scratch copy of the runner with `--trace-maglev-inlining --trace-turbo-inlining` shows that in
Chromium `segmentClear`'s first Maglev compile skips the inline (call frequency 0.928571 under 0.95), and that TurboFan inlines
`insideShrunkBoundary` into `segmentClear` at 29, 59, 209 and 239. (A Node trace of a lumeth 3v3 match on arena03 with `--trace-opt --trace-maglev-inlining` shows a
Maglev inline there, but Node's Maglev and Chromium's TurboFan answer differently, and the browser's trace is the one that counts.)
#318's figure for it, at most 4.0 B with class U inside, stands, and the Maglev scenes of `allocation.test.ts`, which build their
grid the same way and run `segmentClear` several times a think, read 0 B in all 26. So the cost is not measured in Chromium and
there is nothing to pin. The decision is not an exit and not a stint: after the build, every call runs inlined in `segmentClear`'s
optimized (TurboFan) code, so no source fix applies. The same verdict applies to #352's `insideShrunkBoundary` rows (PR #468,
merged) wherever `segmentClear` is back in optimized code, and any other open row needs its own caller check.

**The fog-off reference (secondary).** A scratch copy of the tree of ab7bf2a, with `tools/trace/run.ts` differing only in
`&fog=off` on the URL (a scratch git repository, not committed, the runner of the repository unchanged), the client #318
measured, 3 runs each, hook-free. Two C1 runs ended with `page.evaluate: Execution context was destroyed` and were run again
(the load average at the start of the 12 runs: C1 13.2, 10.1, 8.5; C2 9.9, 10.4, 10.4; C4 7.8, 6.7, 9.4; C5 14.9, 25.0, 25.4).
The matches are other matches than the fog-on ones (warm-up end and match end: C1 3929 and 5159, the match of #318's rows, C2 5789 and
7109, C4 2279 and 9779, C5 2999 and 4619), and in them the full-vision rows are there:

| Row | C1 | C2 | C4 | C5 |
|---|---|---|---|---|
| `kiteDirectionInto` | `@176` at 2309, open to the match end (2850 ticks) | `@213` at 1889, back at 6029 (4140 ticks) | `@213` at 1949, back at 3869 (1920) | `@213` at 1859, open (2760) |
| `orbUpInto @51` | not in C1 | not in C2 | 1229, open to the match end (8550) | 1229, open (3390) |
| `exFor @35` | 449, open to the end in 2 of 3 (back at 479 in the third) | 449, back at 479 in 1 of 3, at 2039 in 2 | 419, back at 449 | 389, back at 509 to 539 |
| `findPath @79` and `ownSpawnInto` | none | none | `ownSpawnInto @128` (wrong map) at 5399, back at 5519; no `findPath` | none |
| `insideShrunkBoundary @0` | open in 1 of 3 | open in 3 of 3 | open in 3 of 3 | open in 3 of 3 |

All of it is 3 of 3 where it does not say otherwise. So the full-vision game has the persistent `kiteDirectionInto` and `orbUpInto`
rows of #318 (the table above), the fog-on local match does not, and by decision 2 on #453 this slice measures the local match: they
are closed here, and not fixed. `findPath @79` and the `ownSpawnInto` drops are not in these full-vision matches either (the matches are others
than 02dc630's, since #437 and #438), so the two fixes are of drops that the fog-on matches show. The online room's bots think with
full vision, in Node, so the full-vision rows may matter there until F7 is built; no trace of Node's tiers was made.

What a bot decides is unchanged, byte for byte: the per-step checksums of 96 seeded matches (both modes, the 8 pairings
of kit i against kit i+1 of the nine harness kits, seeds 1 and 2, the three arenas; the script of PR #417's digest, with
`think(state)` and no record for "full", and with each team's sight record for "sight") fold into the same SHA-256 on main ab7bf2a and on
the head f731e5f: full 517 723 steps, `50d2adb7f8f057cc325f43ac3326b293920ce1173ac21a43887c07d920e35713`, and sight 543 302
steps, `9098dc696249d7669d664aa2f81cae76ba83e853e3ec716028d87ab591aea10e`, and the 96 per-match lines of each are
identical. The digest is not that of #347 and #345 (`40732f0e...`): main moved on (the orb, #437, the heal cap of
#354). `packages/bots/test/determinism.test.ts` is green. The traces are of the local match: the online room's bots
still think with full vision, in Node (`packages/server/src/room.ts`, no sight record), until fog row F7 is built, and no
trace covers that path.

**Decisions per class.**

- **W, the warm-up of the default match.** Rounds 1 and 2 have 52 and 54 bots-named events in two
  hook-free runs (23 and 26 by type feedback, in 25 functions; #290's trace of an earlier head had
  56), the most in `chooseCast` and `hasStatus` (5 each). Accepted by step 2 when the stint ends
  before tick 3029 (most end 0 to 1500 ticks after the drop). The owner approved both exceptions under step 6:
  `needsPlan @94` and `segmentHitsBox @228` reach past 3029 and are persistent on the whole stint.
- **P, after the warm-up.** Fix: `computeCues @267` (C3, C4; done in #345), `dodgeInto @123` and `@806` (done in #346;
  its `@52` at a round start done in #429), `findPath @79` (C5) and `ownSpawnInto` (C1 and C2; done in #351; C5's is accepted by step 2, before and after the change).
  Historically undetermined in the class U investigation: C1 `chooseEscape @176`; #350 closes the shipped row as not reproduced (0/3), in “The four historical `chooseEscape @176` rows after #349” below. Undetermined, with no slice (E not
  measured): C3 `computeCues @0`, which pointed at #349 and is not that wave's (8579 is before the ring). Accepted with figures:
  `decide @287` with `finisher @108` (C2), `think @691` (C3), `decide @51` with `orbUpInto @51` (C5)
  and the crossing rows of C0. Artifact: C3 `hasStatus @7` and `@27`. Not reproduced: C2
  `hasStatus @7` and `@27`, and in the local match (fog on) C3 `move @678`, `splitPath` and `decide` (closed by
  trace, #347) and C5 `followPathInto @101` and `aim @810` (`@101` not reproduced; `aim @810` accepted by step 2, back at 1649,
  warm-up end 2909; closed by #348), and C1 `kiteDirectionInto @176`, C2 `kiteDirectionInto @213` and `orbUpInto @51`,
  C4 `ownSpawnInto @125` and `findPath @79`, C5 `kiteDirectionInto @213` (0 of 3 each, closed by #351). Accepted by step 2 in
  the local match (fog on): C1 `exFor @35`, C4 `orbUpInto @51` and `kiteDirectionInto @213`, and `insideShrunkBoundary @0` is closed
  by #351 without a fix, as not a stint (all in "The persistent rows of C1, C2, C4 and C5 after fog (#351, slice 7 of #303)").
- **G, `embedded weak objects cleared`.** Accept: E 0.5 B, S 0.1 (C3). Hook-free it happened only
  before the warm-up end (C3 2 of 3, C5 1 of 3; 0 of 4 and 0 of 4 in the second measurement); after
  it only in instrumented runs, which use `gc()` and heap flags. It depends on collection timing.
- **X, prototype chain.** Fix, one investigation (#303 slice 5, #349), done for the flip it found: the wave of C3
  at 9749 is the ring's first damage, the first health in a match that is not a whole number (a heal on a wounded target
  is the other first fraction, and flips `recoverable` with it), and `createMatch` now makes both fields doubles
  from the start, and the generator word `state.rng` too, the third field that a Smi cannot hold ("The wave of
  class X in C3 (#349)" above); `chooseEscape` and `enemyInReach`
  with `nearerThanEnemies` were the wave's and are no longer marked by it. The local C3 match (fog on, as
  `npm run trace` plays it) ends before a ring and never had the wave; online rooms still give their bots full
  vision until fog row F7, and a stalled round there would have had it. `move` is back in the same window
  after the wave, so the Node-only rows (Wrenna's scene as its own test, bots that think before the scene list) are
  accepted as test constraints (#302's figures stand). The default match's `think` drop at 3269 is
  not reproduced: its only `think` deopt is at tick 599 (2 hook-free runs and 1 traced instrumented
  run), so the 3269 one was the instrument. The local fog-on match of Durnhal 3v3 on arena03 had a second wave at 5489,
  the first draw of `state.rng` (round 3's orb contest: a word past 2^30), gone with the fix of that field ("The wave
  of class X in C3 (#349)", the paragraph "The wave at 5489"). The state scan of that section names the other fields
  that cross from Smi during a match and are not fixed here (class W's positions and velocities, and the records that
  a spawn builds): open, for a follow-up.
- **U, the unattributed 24 to 48 B.** After the warm-up of C0 it is 9.6% of the thinks (255 of
  2670), nearly all in the windows 3059 to 3239 (8 to 72% of a window) and 0 to 6% after 3269, where
  `needsPlan`'s Maglev code is back (a match in time only, not an attribution). Elsewhere it is 9.7%
  (C1), 17.5% (C2) and 21% (C4) of the thinks, depends on the game state, and stays in windows where
  `kiteDirectionInto` is in Maglev (C2, bot 2 reads 16 to 48 B in 6179 to 6329). Its best correlates
  are `nearerThanEnemies` in C2 (33% of the thinks in the windows where it is in baseline, 5.5%
  otherwise) and `kiteStepInto` and `chooseEscape` in C4 (41% against 10%), not separable from "the
  function is not called". Investigation complete (#350), with the live cost still unattributed and the C1 access drop absent in three shipped traces.

**Frozen calls in C0–C5 (#350).** On f952f35, a direct call to `kiteDirectionInto`
reproduced a 36 B reading in Sparkplug in each configuration. Class U remains unattributed
in the live think. In particular, C2 has live class U in windows where that helper is in Maglev.

The table gives the **start tick of the capture window · Sparkplug / Maglev B per call**.
Each row uses the first call of each function starting in or after the selected window
(C0 3059, C1 4139, C2 6179, C3 3359, C4 4859, C5 3029). Different ticks in a row
indicate the next window in which that function was actually called.

| Config | `nearerThanEnemies` | `kiteStepInto` | `chooseEscape` | `kiteDirectionInto` |
|---|---:|---:|---:|---:|
| C0 | 3059 · 216 / 0 | 3959 · 14412 / 624 | 3959 · 0 / 0 | 3959 · 36 / 0 |
| C1 | 4919 · 216 / 0 | 4139 · 14724 / 488 | 4139 · 0 / 0 | 4139 · 36 / 0 |
| C2 | 6779 · 216 / 0 | 6179 · 16308 / 432 | 6179 · 0 / 0 | 6179 · 36 / 0 |
| C3 | 3629 · 216 / 0 | 4049 · 13548 / 384 | 4049 · 0 / 0 | 4049 · 36 / 0 |
| C4 | 4949 · 216 / 0 | 4859 · 15852 / 288 | 4949 · 0 / 0 | 4859 · 36 / 0 |
| C5 | 4289 · 216 / 0 | 3029 · 14328 / 384 | 3029 · 0 / 0 | 3029 · 36 / 0 |

A disposable client used the 320 × 180 trace drive, normal difficulty, zoom 1 and
`fog=off` as in #318. It skipped the final GPU render. At function entry a hook saved a
`structuredClone` of the complete argument list so aliases within it survived. After capture
the driver stopped advancing frames and disabled the hook. Replay used another clone with
private writable scratch. The sampled branch, clone object layouts, callee tiers and a direct
call outside the live caller all affect these figures. In particular the step includes its
geometry callees. Adding its reading to the direction reading would count work twice.

Chromium 153.0.8010.12 used precise memory info and V8 flags `--allow-natives-syntax
--expose-gc --always-sparkplug --no-concurrent-recompilation --min-semi-space-size=64
--max-semi-space-size=64`. Each fresh process capped tiers at `--max-opt=1` or `2`.
After 256 warm calls the latter requested Maglev on the next call. Four 128-call batches
warmed the measurement loop. Seven further batches each began with GC outside the heap
reads. The table subtracts the median empty-function batch from the median candidate batch,
divides by 128 and rounds to whole bytes. The target and empty control retained status
16387 (Sparkplug with the tier cap) or 25 (Maglev) across the batches. Two fresh processes
per tier and configuration supplied the repeat measurements.

In C1 the five eligible pre-drop windows for bot 2 averaged about 14.7 B per think.
The recorded stint averaged 25.1 B against zero and 10.4–10.5 B after reference subtraction.
With 300 live ticks, that changes S from 12.6 to 5.2 B. The bot was dead in the five
post-recovery windows. The direct calls provide neither a frequency for the 36 B path in
that bot's reference nor a clean replacement reference. C3's historical `dodgeInto @123`
reference likewise accounts for 7.2 B per think (37.9 against zero, 30.7 after subtraction).
For Durnhal's `think* @724` in the later trace screen, the reference averaged about 19.8 B,
with 114 and 104 class U reads for bots 1 and 2. That leaves S at 2.5 or 13.4 B.
Across the other windows, the whole-think observations above remain the available bounds.
A frozen call cannot assign a fraction of those historical reference bytes to a particular
function, including when its isolated reading falls inside the class U band.

**The wave of class X in C3 (#349, slice 5 of #303).** The first step, by the owner's decision 2 on #453,
was to trace C3 in the local match (the page as `npm run trace` plays it, under fog since F9): main b631c85, hook-free `npm run trace -- --champion hargrim --teamsize 2
--arena arena03`, `CLAUDELINE_PORT=5454`, Chromium 153.0.8010.12, fog on (the runner's default), 3 runs,
one after the other, the 1-minute load average 22.6, 14.2 and 12.4 at the start (`uptime`; 6 cores).
Every run: rounds begin at 29, 209, 1349 and 2489, warm-up end 2489, match end 3599, "Drops after the
warm-up end: none", and no line of `chooseEscape`, `enemyInReach` or `nearerThanEnemies` at all. The
wave is not in that trace because the match ends before it can happen, not because the bots play it away:
it began at 9749 in the full-vision match of #318 (match end 12 539), and the local C3 match, with the
bots on their team's sight, is over at 3599. (Online rooms still give their bots full vision until fog row F7
(`room.ts:417`); the traces here measure the local match only.) Its cause is not a matter of sight (see below: it happens
on the team's sight too, in a match that reaches a ring), so the slice went on. #354 (the heal cap, a153e35)
merged while this was open and changes what a match plays; the trace was run again on it, as were the traces and
the checksums below, on the rebased head: fog on, main a153e35, 3 runs, load average 13.5, 20.0 and 15.6 at the
start, the same rounds, warm-up end 2489, match end 3599, no drop after the warm-up end and no line of
`chooseEscape`, `enemyInReach` or `nearerThanEnemies` in any. Every figure below is from a153e35 and the head on
it unless it names b631c85, the first set, which read the same, or the fix round of review round 1, which names its
base (ab7bf2a, whose `packages/` equal a153e35's) and its head, or fix round 2, whose base is e18d6c7 (docs only since ab7bf2a, so its `packages/`
are a153e35's as well).

*What the wave is.* The first health in a match that is not a whole number. A champion's `health` was
made by `createMatch` from the kit's whole `maxHealth`, so V8 gave the field the Smi representation;
the first value that is not a Smi, a fraction, generalizes it to double, and V8 then marks the
optimized code of every function that loads from a champion for deoptimization at once (the reason it
prints is `dependent prototype chain changed`; 58 marks in the headless run below, 47 to 85 lines in the raw
Chromium logs of the fog-off traces). Two things in the sim take a fraction of a point. One is the ring
(`damagePerSecond / TICK_RATE` a tick), so the wave of C3 is the ring's first damage in the match: a round that
reaches sudden death, and round 3 of C3 at 9749 was one. The other is a heal on a target that carries a wound:
`applyHeal` cuts the amount by `amount * (100 - 10 * stacks) / 100`, so the health it restores and the
`recoverable` band it drains are fractions in the same tick, and the first such heal is a wave of its own. Over the
1512 seeded 2v2 matches of the balance harness's configs (all 252, three arenas, seeds 1 and 2, the team's sight,
the orb on; a scratch scan of every numeric field of a champion that the bots read, not committed, which read
the same on 3494c9d and on the head of the fix round; fix round 2 scanned the whole state, "The state scan" below): 294 get a fractional health, 193 first by the ring and 101
first by a wound-cut heal, as early as tick 360 in round 1 (durnhal against lumeth, arena03, seeds 1 and 2). 103 get
a fractional `recoverable`: 101 in the same tick as that first fractional health (the heal on the wounded target),
one by a kill in the ring (ondrel against quillon with lumeth, arena03, seed 1, tick 14 016: the damage that kills a champion
whose health the ring has made fractional removes a fraction, and `applyDamage` adds what it removed to the band) and one by a later heal (durnhal against ysmeer with lumeth, arena01,
seed 2, tick 8272, after a first fractional health from the ring at 6343). Never fractional in any of the 1512: energy,
`maxHealth`, aim, cooldowns, the counter, the status durations, `absorb` and `perPulse`, the cast and dash timers (the kit
data and the constants are whole). `knockback` `distance` is fractional in 55 matches (Ysmeer's 2.5), and a pin scene that
makes it a fraction at a press reads 0 B (review round 1), so it is not covered here. The positions and velocities flip at the first
move (the marks at 209, class W) and `facing` inside the first `createMatch`. 12 headless matches of 6 kits (2v2 on arena03, seeds
1 and 2, `think(state, sight)`) that end before a ring have no fractional health at any step; none of them had a heal on a
wounded target. How it was shown, in Node 24.22.3 (V8 13.6, Maglev on) on the bots and the sim alone,
scratch scripts not committed: with every champion's input zeroed from tick 400 a round runs to the ring,
and the wave is 58 marks at 6510, the first ring damage (sudden death starts at 5581), with none at the rings of
rounds 2 and 3 and none elsewhere after tick 180 (the bots on `think(state, sight)`); a `console.log` between the statements of `applyDamage` puts the marks
between the `hasStatus` test and the store `champion.health = before - Math.min(before, rest)`; the same
run with `health -= 0.5` on one champion at tick 1200 has the marks (51) at 1200 and none at the ring; and a
`createMatch` that makes the field a double from the start has none at the ring (8 or 9 marks at tick 180, the
round start's, with and without). A third variant, the field made mutable and still a Smi, is as red as main in
the pin below (2432 B a think), so it is the representation and not the constness of a field that is
never written.

*The fix.* `createMatch` (`packages/sim/src/match.ts`) builds the champion with `health: 0.5` and
`recoverable: 0.5` and stores `maxHealth` and 0 right after, before the champion leaves the function: both fields are doubles from
the start, the values are the same, and no checksum, snapshot or state reads a representation. Fix round 2 does the same for the
state's `rng` (decision 15 on #462, "The wave at 5489" below): the literal holds `rng: 0.5` and `state.rng = seed >>> 0` is the
next statement, before anything else reads the state or the state leaves the function, so the 0.5 is not seen by a checksum, an
event, JSON or a clone; the seed is the same, so the sequence of words is the same. Nothing else writes the field: `nextRandom`
(`rng.ts:4`) is the only writer in `packages/*/src` (the two other mentions are copies: `redact.ts:314` and `online-start.ts:123`), and no round
reset or match reset reseeds it, so no later store of a Smi undoes the start. (The first version
of the fix, on `health` alone, left `recoverable` a Smi, and a match whose first fraction is a wound-cut heal flips both
in one tick, so it kept the wave: review round 1.) Pin, Maglev alone, Node 26.7.0, a describe of its own
in `packages/bots/test/allocation.test.ts` ("the first fractional health (#349)"): a bot stands in a frozen
scene, the first think of the window follows `health -= 0.5` and `recoverable += 0.5` on both champions and a generator word of
3 000 000 000 (past the Smi range of Chromium, 2^30, and of Node, 2^31; a word the sim can reach, since `rng` is a uint32), and the median think
of the two windows reads, Node 26.7.0, Maglev alone, on the head of fix round 2 (e18d6c7 merged in) with one of `createMatch`'s three starts undone at a time, 5 of 5 runs each (3 of the whole file, 2 alone):
2464 B in both windows with main's `createMatch`, 2432 B with `health` alone left a Smi and with `recoverable` alone left a Smi,
80 B with `rng` alone left a Smi (in the whole file, with main's `createMatch` and with `rng` alone left a Smi, the scene test after the pin fails as well, only press and engage stand read 32 B/think and the other 24 scenes read 0 B. The map flip carries into the next test, which passes alone), and 0 B with all three fixed, 5 of 5 (3 of the whole file, 2 alone). The first
versions of the pin read 2432 B in 8 of 8 runs without the fix on `health` alone (5 on b631c85, before the rebase, and 3 on a153e35) and 0 B in 7 of 7 with it, and
2432 B in 5 of 5 runs of each of the two single starts left undone on the head of fix round 1; those counts belong to pins that were replaced, and the counts above are
the only ones of the pin as it stands. It has to be the first test of the file that changes
a health, a band or the generator word beyond the small-integer range. An earlier flip would already have generalized that field. Each flip marks optimized code depending on its own map: either champion field costs 2432 B/think in isolation, the state word 80 B/think. What a bot decides is unchanged: the per-step checksums of
the 96 seeded matches of PR #417's digest (the 8 pairings of the nine kits, both modes, seeds 1 and 2,
the three arenas) are the same on a153e35 and on the head (and in the fix round on ab7bf2a and on 4ec8820, the same two digests, 96 lines equal on each sight), 96 per-match lines equal: on the team's sight 543 302 steps,
`9098dc696249d7669d664aa2f81cae76ba83e853e3ec716028d87ab591aea10e`, and on the whole state 517 723 steps,
`50d2adb7f8f057cc325f43ac3326b293920ce1173ac21a43887c07d920e35713` (before #354, on b631c85, the same comparison read 560 726 steps,
`1069ecc3f5e163661ed4b1f57a310c8119a596f0c6b64a7ced11a09711d37dff`, and 501 698 steps,
`6410a738f8d2f5058aecbcd6d36fd7f0366b6d2f68b689708565bc86e81d1a15`, equal on both). 14 of the 96 matches on the team's sight
reach a ring (22 976 ring steps) and 1 on the whole state (454), so the first fractional health is in the digest; six more
matches with every champion's input zeroed from tick 400 or 1500 (quillon against skerrow, the three arenas, 21 297 to
22 188 steps, 4783 to 5448 of them in a ring) have the same digest on both. `packages/bots/test/determinism.test.ts` is green.

*Fog off, as #318 played C3* (a scratch copy of `tools/trace/run.ts` that differs only in `&fog=off`
on the URL, not committed; secondary reference). Main a153e35, 3 runs, load average 15.0, 15.9 and 16.3 at
the start: warm-up end 2639, match end 12 419, round 4 at 11 009 (the same match as on b631c85, 3 runs there too), and the wave
at 9779 in 3 of 3 (28 or 29 lines of `drop 9779`). `chooseEscape` is marked at 9779 and has no compile line to the match end
(2640 ticks), 3 of 3; `enemyInReach` and `nearerThanEnemies` are marked at 9779 and back at 12 029 (2250
ticks), 3 of 3. In the raw log the line before the first mark of the wave is a deopt of `stepSuddenDeathAndDecision
@278` (the sim's ring step: the first ring damage, 3 of 3), and 41 to 54 of the 47 to 64 `dependent prototype chain changed`
lines of a run follow it (on b631c85: 53 to 73 of 62 to 85). With the fix, on the head of this branch (3 runs, load average 16.7, 15.9 and 16.3 at the start; the
same match, the same round starts and match end): the wave is gone in 3 of 3, no line of `drop 9779`, no line of `chooseEscape`,
`enemyInReach` or `nearerThanEnemies`, and 0 marks follow the ring step's deopt, which each run still has once (the first run
of that branch, a type-feedback miss with nothing after it); the same on b631c85 with the first version of the fix (3 of 3). On the head of the
fix round (4ec8820, the three runs of the starred names below, with `--print-bytecode` on; load average 10.9, 10.3 and 22.6 at the start; the same rounds and
match end): marks only at 29, 59 and 209, no drop of any function at 9779 or after, and no line of `chooseEscape`, `enemyInReach` or
`nearerThanEnemies` after their compiles at 1319, 3 of 3.
The other drops after the warm-up end are before the ring and alike in both sets: `sweep* @882` at 3179 and `think* @724` at 5129
in every run, and in some runs `chooseCast`, `hasStatus*` and `chooseTarget` at 2819 to 2909. The starred names, each
checked in the raw logs of the head (the fix round: three more fog-off runs with V8's `--print-bytecode` for one name each,
which prints the SFI of a function in the same log as its drop lines, so a drop is matched to a function by its SFI, its size and the
instruction at its offset): `sweep* @882` is the sim's projectile `sweep` (`packages/sim/src/projectile.ts:297`), SFI `0x2f6401388121` in that run,
1276 bytes of bytecode, with the compare `TestGreaterThan` at 882 (`k > 0` of the insertion loop, projectile.ts:356-357, `k` loaded from `contactCount`, context slot 13; `contactT`, slot 11, is read by the next statement, :358), at 3179; there is no
other function of that name (`dodge.ts:143`'s `sweep` is a local number), so it is not the bots'. `think* @724` is the bots' `think`
(`packages/bots/src/bot.ts:590`), SFI `0x14401b17ec1`, 1608 bytes, with the `CallUndefinedReceiver1` of `navGrid(state)` in the
orb branch (`bot.ts:669`) at 724 (`wrong call target`) at 5129; the client's `think` (`bot-driver.ts:59`) is another SFI of 96 bytes. `hasStatus* @7`
(2819) and `@27` (2909) are the bots' `hasStatus` (`packages/bots/src/casting.ts:500`), 52 bytes, whose loop has a named load of `length` at 7
and of `type` at 27 (and the same SFI in both lines, next to `chooseCast`'s in the same script); the sim's `hasStatus`
(`status.ts:105`, 30 bytes, `.some`) has no instruction at 27, and its `@14`, a `wrong map` at 419, is before the warm-up end. The
`hasStatus*` lines at 12 059 and 12 299 of the run with the bytecode printed are `embedded weak objects cleared`, a
collection (class G), not a drop: at 12 059 on both `hasStatus` functions at once (the bots', 52 bytes, and the sim's, 30 bytes), at 12 299 on the bots' alone. So of the starred names `sweep*` is the sim's and `think*` and the `hasStatus*` after the warm-up end are the bots'; none is a
flip of the first fraction, and none is this change's (the same lines, ticks and offsets are in the sets of a153e35 and of the head).

*Fog on after the fix* (the local match, the head on a153e35, 6 runs, load average 7.3 to 11.8 at the start; a seventh run was
cut short by a reload of the page when a file of the tree was edited during it, and is not counted): the same round starts, warm-up end
2489 and match end 3599 in 6 of 6, no drop after the warm-up end in 6 of 6, and no line of `chooseEscape`, `enemyInReach` or
`nearerThanEnemies` in any. (On b631c85 with the first version of the fix: 5 of 6 clean, the sixth with `hasStatus*` at
2699 to 2879, `embedded weak objects cleared`, class G, back at once: a collection.)

*What stays.* The table's rows of this wave are done; the 8579 `computeCues @0` drop is before the ring (the first
ring damage is at 9779) and so not this wave's; it was seen once in 7 and is not attributed. A match
that reaches a ring (a stalled round; 14 of the 96 matches of the digest do, on the team's sight) or a wound-cut heal has no wave from either
since the fix, and a fix of `health` alone would have kept the second: measured headless on the team's sight, where the first fractional
health and `recoverable` of three configs of the scan (durnhal against ondrel with lumeth on arena03 at 3224, durnhal against lumeth with hargrim
at 360, durnhal against hargrim with lumeth and quillon at 366; seed 1, Node 24, `--trace-deopt`) have no mark on the head (the round start's 8 or 9 at 209, and 1 at 329 in the first, nothing after), where the review's runs of 3494c9d had 51 marks at 3239 for the first and 27 at 389 for a
3v3 one; in the fog-off Chromium match; and in the fog-on Chromium match of Durnhal 3v3 below, where the wave at 6659 is gone. The round start at
209 has its own mark of `dependent prototype chain changed` in every trace (3 to 7 lines in the fog-on runs): the other
champion fields that start as whole numbers (the positions and velocities, which become fractions at the first step, and `facing`, which does in
the first `createMatch`) are the likely cause, by the same mechanism, and it is a warm-up row (class W, accepted by step 2), not measured here.
The online client draws the champions that `JSON.parse` builds from a snapshot (`packages/protocol/src/codec.ts:214`, drawn by `packages/client/src/online-start.ts`): a separate
map tree, whose `health` and `recoverable` stay Smis until the first fractional snapshot, so the online client's own code keeps one flip of
that class, but no bot reads those records. Only `createMatch` builds the champions that the bots read (`match.ts:67`; called by the client's `match-setup.ts:82` and `:96`, `fog-scene.ts:35` and
`online-start.ts:83`, and by the server's `room.ts:348`); the other builders are JSON copies: `redactedChampion` (`redact.ts:231`, a transient literal;
`redact.ts:328` the copy; no shipped caller before F7), `cloneState` (`state.ts:525`, tests only) and the snapshot decode above.

*The state scan (fix round 2).* Review round 2 asked for a scan of every numeric field of the whole state, not only the champion record, for fractions and for whole numbers past 2^30 (Chromium's Smi range; Node's goes to 2^31). A scratch scan, not committed, on the head of the fix round: the 1512 seeded 2v2 matches of the harness's configs (all 252, three arenas, seeds 1 and 2, normal bots on the team's sight, the orb on, as in the scan above) and 108 3v3 matches (the first fill of each of the 36 pairings, three arenas, seed 1). After every step it walks `tick`, `rng`, `nextEntityId`, `champions` (with their statuses, `dash`, `cast` and `counter`), `projectiles`, `areas`, `casts`, `events` and `match`; the arena and the kits are constant data and are not walked. Every number is filed under its path (array indexes as `[]`, a record with a string `type` adds it), and a path *crosses* when a value that a Smi cannot hold (a fraction, `-0`, NaN or a whole number outside -2^30 to 2^30 - 1) is seen at it after a Smi was seen at it in the same match.

Whole numbers: one path only. `rng` crosses in 88 of the 1512 matches and 21 of the 108, at the first draw of the match (1 831 565 814 for seed 1; tick 1381 to 14 931, median 2626). `tick`, `nextEntityId`, every id, count and timer stay under 2^30, and no `-0`, NaN or infinity appears anywhere. Fractions, in three groups (matches of 1512 | of 108 that cross; "first" is the earliest first-crossing tick in the 1512):

1. *The fields `createMatch` starts as Smis that the bots read, fixed by this change:* `champions[].health` (294 | 45; first 360), `champions[].recoverable` (103 | 33; first 360) and `rng` (88 | 21; first 1381). The same cause and the same idiom (a double in the literal, the value stored before the record leaves `createMatch`); each has a term in the pin.
2. *Champion fields that cross in the warm-up, in every match: not fixed, class W.* `facing` (tick 1, inside the first `createMatch` of a process: team A's 0, then team B's pi), and `x`, `y`, `vx` and `vy` (tick 181, the first step in which a champion moves by a fraction; `x` at tick 1 in a 3v3 match where a spawn is a fraction). They are the likely cause (not measured here) of the marks at 209 in every trace, before the warm-up end of every configuration (2219 to 2909), class W, a row the owner accepted at step 2; the idiom would apply, five more fields and a pin for them, and it is left to the lead, who may file them.
3. *Records that a spawn or a step builds in the middle of the match: not fixed, open.* Each is a record whose earlier instances held whole numbers (a kit's whole radius, a position on a whole place) and whose first fractional value (a kit's 1.5 or 2.75, a position, a damage) was stored later; a different cause from group 1 (the value is copied from kit data or computed at the creation site, so no start value in `createMatch` applies, and each site would need its own double start), and no trace of the head shows a wave from any of them. In the 1512 matches (| the 108): `areas[]` of kind circle: `radius` 871 | 45 (first 301), `x` 156 | 6 (358; 56 of them after tick 2500), `y` 101 | 5 (378); `champions[].statuses[]` of kind knockback: `distance` 54 | 1 (329; 20 after 2500, Ysmeer's 2.5, a pin scene of review round 1 read 0 B for it); `champions[].dash`: `dirX` and `dirY`, 1 | 0 (11 279); `match.ring`: `radius` 214 | 16 (5582, the first shrink after the ring starts at 5581); `projectiles[]`: `vx` and `vy` 2 | 1 (503), `y` 1 | 0 (1719); and the events of one tick, which are fresh records and mirror those and the health: `areaSpawned` (`radius` 1415 | 108, `x` 213 | 19, `y` 159 | 14), `dashStarted` (`distance` 388 | 24, `y` 2 | 0, `dirX` and `dirY` 1 | 0), `dashEnded` (`x` 20 | 1, `y` 15 | 0), `meleeArc` (`radius` 454 | 23, `cosHalfAngle` 52 | 0, `dirX` and `dirY` 11 | 0, `x` 12 | 2, `y` 8 | 2), `projectileSpawned` (`x` 39 | 2, `y` 35 | 4, `vx` and `vy` 2 | 1), `projectileExpired` (`x` 244 | 15, `y` 87 | 4), `projectileHit` (`x` and `y` 1 | 0), `teleport` (`toX` 20 | 4, `toY` 5 | 2, `fromX` 1 | 0), `damage` (`amount` 247 | 41, `health` 285 | 45; the first of them after 2500 in 210 and 201 of the 2v2 matches, from the ring and the wound-cut heals) and `heal` (`amount` and `health` 101 | 33). A flip of one of these happens once in a process, at the first fractional value stored at its site. Most come early: the median first-crossing tick of the 1512 is under 2500 for every field of the list except `damage` (`amount` 7630, `health` 6907: the first ring or wound-cut fraction), `match.ring.radius` (7114), `teleport.toY` (4811) and the single `dash` directions; and 210 of the 247 `damage.amount`, 101 of the 244 `projectileExpired.x`, 84 of the 213 `areaSpawned.x` and 56 of the 156 `areas[]` `x` first crossings fall after tick 2500. The open items are the lead's to file: their cause differs from group 1, and so does the fix.

*Fog on, Durnhal 3v3 on arena03* (`CLAUDELINE_PORT=5454 npm run trace -- --champion durnhal --teamsize 3 --arena arena03`; team A is Durnhal, driven by the trace's
walk with M1 held, with quillon and lumeth, team B hargrim, quillon and lumeth; rounds begin at 29, 209, 2219, 4289, 5819 and 9239, warm-up end 2219,
match end 11 819, no ring). Review round 1 found two waves after the warm-up end on 3494c9d: 65 marks at 5489 and 54 at 6659. On the head of the fix
round (4ec8820): the wave at 6659 is gone in 5 of 5 runs, the only line at 6659 being `sweep* @882` (the 5 runs are 2 hook-free, load average 7.0 and
10.2 at the start, and 3 of a scratch copy of the tree with a state hook, 28.1, 12.9 and 10.4, which differ only in the page
code that reads the state: once a window in two of them and once a tick in the third); the marks of the runs are at 29, 209 and 5489 and nowhere else (5489 is "The wave at 5489" below, found in review round 2). In the copy the first
fractional `health` and `recoverable` of the match are 66.2 and 20.8 at tick 6643, read at the window of 6659 (a heal of 11.2 on a wounded
target, a wound-cut heal), so the wave at 6659 was the flip of `recoverable`, which this fix round removes, as it removed the 51 marks of the headless copy.

*The wave at 5489 is `state.rng`'s* (review round 2, and decision 15 on #462). It stayed in 5 of 5 runs on 4ec8820 (65, 57, 65, 65 and 66 marks, the same tick and the same
functions as on 3494c9d), and the fix round 1 text called it open, "not a flip of a number or of a field's type in the state". That was wrong. `state.rng` starts as a Smi
(`seed >>> 0`, `LOCAL_SEED` 1 in the local match), and its first `nextRandom` (`orb.ts:111`, which runs only when two or more champions touch the orb together) stores 1 831 565 814,
which is past Chromium's Smi range (2^30 = 1 073 741 824): the same Smi-to-double flip as `health`'s, in a field of the state itself, whose map every function that takes
`(state, ...)` depends on. 5489 is 4289 + 1200 (`ORB_COLLECTIBLE_TICKS`), the tick at which round 3's orb becomes collectible and a contest draws (the first orb that two champions
touch at once; round 1's orb was taken at 2005 and the draw is not made for a single toucher); the deopts at `wrong map @0` in that window are in `stepCounters`, `teamSight` and `isReferenced`, which all take
`(state, ...)`. It marks the code of the bots (`target`, `delivered`, `think`, `move`, `enemyInReach`, `nearerThanEnemies`, `chooseEscape`, `computeCues @0` among them), the sim's (`step`, `stepLocked`,
`stepSuddenDeathAndDecision`, `sweep`, `findCast`, `startCast`, `spawnProjectile`) and the client's (`stepSim`, `routeEvents`, `readRingView`, `update`), which have the reason line of the wave of C3. The
fix round 1 walk of the state could not see it: its kind treated every whole number as an integer, and a whole number past 2^30 is not a Smi (the scan of this round flags both). Node's Smis go to 2^31 (no
pointer compression), so a headless Node run does not show the flip at the first draw (1 831 565 814 is under 2^31), only at a later word past 2^31; the pin stores one. A scratch copy of the head of the fix round 1 with
only this change, the review's (`rng` a double from the start): the same rounds, warm-up end 2219 and match end 11 819, marks only at 29, 59 and 209 and none at 5489, 2 of 2 runs. Fix round 2, the head
of this branch with the change (ae5d18c, and the one comment of the pin changed after it, which is the only uncommitted change under `packages/` of the runs; 3 hook-free runs, `CLAUDELINE_PORT=5454`, load average 1.3, 4.8 and 6.6 at the start; the digests of main and of the
head ran next to the second and the third, and the unit tests next to the third): the same rounds, warm-up end 2219 and match end 11 819 in 3 of 3, **no line of `drop 5489` in the summary of any run, where the two runs of 4ec8820 that I read back had 20 each**, and the `marked dependent`
lines of the runs are only at 209 (22 lines in each run: 15 of `field type constness changed` and 7 of `prototype chain changed`), none at 5489 or 6659. The drops after the warm-up end that remain are the same as on 4ec8820's runs without the 20 of 5489 (`seekShot @107` at 2729, `ownSpawnInto @78` at 4049, `sweep* @895` at 4829, `chooseEscape @176` at 6059 and 7529, `plan* @185` and `splitPath @133` at 6209, `findPath @79`, `finisher @116`, `decide`, `sweep* @882` at 6659, `kiteDirectionInto @213` at 6899; run 3 adds `enemyAlive @49` at 3539): other rows of #303, not waves. Fog-on C3 (`--champion hargrim --teamsize 2 --arena arena03`, one run, load average 6.5 at the start, the same head): rounds begin at 29, 209, 1349 and 2489, warm-up end 2489, match end 3599, "Drops after the warm-up end: none", no line of `chooseEscape`, `enemyInReach` or `nearerThanEnemies`, as before the change.

**Approved exceptions in the default match.** No drop of a bots function begins after tick 3029 in
the default match (2 of 2 hook-free runs; 2 hook-free runs and 1 traced instrumented run in the
second measurement), but two stints that began in the warm-up reach past it, and the rule gives such
a row to the owner. `needsPlan @94` is back in Maglev at tick 3269 to 3299: 1950 to 2010 ticks in
all, over the 1800 of the persistence clause, and 240 to 270 after the warm-up end, at about 11.3 B
a think for bot 2, so S is 4.6 to 5.1 B (T 240 to 270); the class U of C0 coincides with its end.
`segmentHitsBox @228` stays in baseline code or is inlined for 4050 ticks to the match end in 2 of 4
hook-free runs, and is back in optimized code at once in the other 2 (a compile race, no cost
separable). Both rows are accepted within the default post-warm-up rule.

**Not measured.** The other six picks (Ysmeer included) and the easy and hard tiers were not traced by #318
(#352 traced them: "The trace screen of the untraced picks and tiers" below); a forced-tier replay on a frozen state was cut, so joint rows stay joint and class U is
unattributed; class W has ticks and T and no bytes per window. The persistent rows are fix by the
letter of the rule, though most have a measured upper bound under 8 B; they are one slice on #303,
except the two of C0.

**Method and steps to reproduce** (steps 2 and 3 are `npm run trace`, `tools/trace`, #328; the
instrumented run's hooks and wrapper are scratch and not committed).

1. Two scratch copies of the commit from `git archive`, `node_modules` copied: plain (hook-free
   traces) and hooked (instrumented runs; `bot-driver.ts` calls `globalThis.__p290Measure(bot,
   state, id)` in place of `bot.think(state)`; a second hook, for replays, is not used). `diff -r`
   shows `packages/bots` and `packages/sim` identical to the commit. The dev server runs from the
   copy on its own port (`CLAUDELINE_PORT`), one server and one browser at a time; read
   `/proc/loadavg` at the start and end of every run.
2. Driver: Playwright's Chromium with `--js-flags=...`, a 320 x 180 page, `requestAnimationFrame` and
   `cancelAnimationFrame` replaced by no-ops (the paused clock), the URL of the configuration
   (`/?champion=<kit>&difficulty=normal&arena=<id>&teamsize=<n>`), `page.mouse.down()`, then windows
   of `window.__runProbeFrames(30)` to the `matchEnd` phase, with the keys, pointers and warm-up of
   `e2e/live-probe.spec.ts`. Between windows read the tick, phase and round from `canvas.dataset`.
3. Hook-free trace: the plain copy, `--trace-opt --trace-deopt` only, `DEBUG=pw:browser` for the
   browser's lines with timestamps, and a `WINDOW tick a-b` line after each window. Parse the
   `[bailout ... <JSFunction NAME ...> ... bytecode offset N` lines, the `[marking dependent code ...
   <SharedFunctionInfo NAME> ... reason: R]` lines (a lazy deopt) and the `[completed compiling ...
   (target MAGLEV|TURBOFAN_JS)` lines (not OSR). A line belongs to the first WINDOW line after it;
   match by function name within each resolved package. The runner scans TypeScript for implemented
   functions and methods in bots, sim and client. For names shared with bots, a script URL on the
   event or its SFI can identify the package, as can a bytecode size uniquely mapped in the same log.
   Unresolved drops carry a star and the legend lists their candidate packages. Against the tier reads the ticks have a median
   lag of 0 and extremes of 60 (20 to 27 matched deopts a run).
4. Instrumented run: the hooked copy, flags `--expose-gc --min-semi-space-size=64
   --max-semi-space-size=64 --allow-natives-syntax --enable-precise-memory-info`. A wrapper
   installed once before tick 0 records `usedJSHeapSize` after less before each `bot.think`, less 16
   B (readings over 300 B are plan thinks, over 5000 B or under 0 a collection; a row reports the
   dominant reading and its share, as 168 B on 105 of 120 thinks). Between windows only: `gc({ type:
   'minor' })`, then the records and `%GetOptimizationStatus` of every exported function of the bots
   modules (69 exports of 19 modules plus one `think` per driven bot: 72 or 74 reads), each module
   imported from the real path of the copy (through a symlink the page gets a second module
   instance). A stint read from the tiers is the run of windows in Sparkplug or Ignition after one
   in Maglev or TurboFan; otherwise it is the trace. Status 1 and 131073 (no code, not called) are
   not baseline. A second run per configuration adds the trace flags, for an own timeline and the
   artifact check.
5. Controls and runs. The wrapper reads 16 B for a no-op think in 3000 of 3000 calls; steady windows
   of C0 read a median of 0 B. Positive control, 5a95dfa (main before #302), C0: `computeCues` in
   Sparkplug for 17 steady windows from tick 3509, 962 of 1080 thinks (89%) at 156 or 168 B; on
   02dc630 there is none. Module identity: every function named in a row reads Maglev or TurboFan in
   at least one window; 38 to 39 of the 72 reads never do (constructors, helpers the think does not
   call). Hook-free: C0, C1, C2, C4 twice, C3 and C5 three times. Instrumented: two per
   configuration, with the same E to within 1 B and the same T from the tier reads, so no third run.
   A third run is due if E differs by more than 12 B or T by more than one window.

### The trace screen of the untraced picks and tiers (#352, slice 8 of #303)

#318 traced hargrim, quillon and lumeth. This screen traces the other six picks (brimwick, durnhal, ondrel, skerrow, wrenna and ysmeer, Ysmeer's fused areas and end-area projectiles included) and the easy and hard tiers of the default match, one configuration each, by the rule of #318 (the table above, "The rule, in order"), with no new threshold. Measurement only: nothing under `packages/` changes, so each fix row below is for a follow-up issue.

**What was run.** `CLAUDELINE_PORT=5457 npm run trace -- --champion <kit> --teamsize <n> --arena <id> [--difficulty easy|hard]`, hook-free, 3 runs of each configuration, one after the other, 24 runs. Commit 2a52e1e (`packages/`, `tools/` and `data/` are those of ab7bf2a, main after the heal cap of #354, a153e35); Chromium 153.0.8010.12 (Playwright's, headless); fog on, the runner's default. It is the local match only (the one the dev page plays): the online room's bots still think with full vision (`packages/server/src/room.ts:417`) until fog row F7, and no trace covers that path. The host was shared with other packages' runs: the load average (`uptime`) was 7.1 to 25.9 at the start of the traces and 7.1 to 27.7 in the runner's own readings, on 6 cores. The three runs of a configuration have the same rounds, warm-up end and match end, and the same rows except where a row says "1 of 3" or "2 of 3" (compile timing under load). The configurations (picked to cover the three arenas and both modes; the warm-up end is the first round that begins after tick 2100):

| Config | Warm-up end | Match end | Rounds begin at |
|---|---|---|---|
| brimwick 2v2 arena02, normal | 8429 | 9539 | 209, 1559, 8429 |
| durnhal 3v3 arena01, normal | 3359 | 11 099 | 209, 3359, 5519, 7439, 9029 |
| ondrel 2v2 arena03, normal | 3119 | 10 349 | 209, 1439, 3119 |
| skerrow 3v3 arena02, normal | 4289 | 8729 | 209, 1919, 4289, 6359 |
| wrenna 3v3 arena03, normal | 2969 | 4289 | 209, 1289, 2969 |
| ysmeer 2v2 arena01, normal | 6719 | 11 009 | 209, 6719, 8369, 9599 |
| hargrim 2v2 arena01, easy | 3419 | 6719 | 209, 1889, 3419, 4679 |
| hargrim 2v2 arena01, hard | 3389 | 9059 | 209, 1799, 3389, 5699, 7649 |

**How E was measured.** The hook-free trace has no bytes, so E comes from one instrumented run of each configuration (a scratch copy of the tree, not committed: `bot-driver.ts` calls a global hook in place of `bot.think`, the hook reads `performance.memory.usedJSHeapSize` before and after every think and keeps the tick, the bot and `alive`). Chromium 153.0.8010.12 with `--js-flags=--expose-gc --min-semi-space-size=64 --max-semi-space-size=64 --allow-natives-syntax` and `--enable-precise-memory-info`, the match on the paused clock, the drive of the runner, a minor `gc()` between windows, no CDP session. A no-op think through the wrapper reads 16 B (2992 to 2996 of 3000 calls), which is subtracted. The ticks of each instrumented run are those of the traced runs (the same window count: 143, 224, 291, 302, 318, 345, 367 and 370 windows of 30 ticks). The rule's definition then applies: E is the mean reading per think of the worst bot (alive, readings of 0 to 300 B; thinks that read more are plan thinks and are left out, and their count is in the row) over the windows of the row's part after the warm-up end, less the mean of the rule's reference (the 5 steady windows after the function is optimized again, or else the 5 before the drop). The worst bot is the one with the highest S over the ticks it is alive (its mean reading against zero, times the ticks it is alive in the row's windows, at most 600, over 600), and T in S is those ticks, by the dead-bot clause of the rule; a persistent row has no S, so its "at most" is the highest mean reading of a bot. Ranking by S against zero accounts for time alive and keeps class U in a reference from changing which bot is selected. For Ondrel at 9659, bot 1 ranks above bot 2 (S 12.4 versus 8.3) despite its lower mean. Where bots tie, the row names the one with the higher E. A reference "holds class U" where it has reads of 24 to 48 B; E is then given against it and against zero, written "E (E against zero)", and where the two S fall on either side of 8 B the row is undetermined, as the rule says. The instrumented runs ran at a load average of 8.5 to 14.3. Two limits. The instrumented run has its own JIT timeline and no trace flags (a third kind of run, as #318's run A), so E is what the bot read in the row's windows in that run: for a row that only some of the 3 traced runs show, E may be that of a run without the drop. It is also one run: #318 took two instrumented runs of a configuration, one with trace flags, whose E agreed to within 1 B, and the stint itself is shown in no instrumented run (its windows match the traced runs in all 8 configurations, which is the only check). The editorial warning “one-run E” applies to any reported S within 5 B of 8 B (3–13 B inclusive), and to readings for stints seen in only some traced runs. Persistence and joint decisions can stand independently of that warning. And E is the bot's whole reading in the window, so rows whose stints share windows share E (joint rows, rule 4), and for a persistent row E is an upper bound ("at most"), not the function's own.

| Cfg | Row | Drop tick | T | E (B) | S (B) | Decision |
|---|---|---|---|---|---|---|
| brimwick | `insideShrunkBoundary @0` (wrong map) | 29, 3 of 3 | open to the match end, 9510; 1110 after the warm-up end | at most 55.2 (bot 2, 531 thinks and 211 plans; no window before the drop, so against zero only) | - | fix: persistent |
| brimwick | `pointBlocked` (`geometry.ts:44`; `dependent field type constness changed` on its TurboFan code, run 3 only: runs 1 and 2 have no drop of it) | 209, 1 of 3 | open to the match end, 9330; 1110 after the warm-up end | at most 55.2 (bot 2, the windows and the reading of `insideShrunkBoundary @0` above; no window before the drop, so against zero only) | - | fix: persistent (1 of 3 runs, as `buildNavGrid @313` of ondrel); one-run E |
| brimwick | class X, the marks of 2759 still down at the warm-up end: `finisher`, `teamAhead` (back 8999), `ownSpawnInto` (9059), `dodgeInto` (8579), `enemyInReach` and `nearerThanEnemies` (open); the sim's `sweep` (8579) is not a bots row; `isRemembered @21` (type feedback, 1 of 3, open) is in the same window but has no wave mark | 2759, 3 of 3 | whole stint 5820 to 6780; after the warm-up end 150 to 1110 | at most 26.7 (66.5) joint; by stint 15.4 (55.2) for `enemyInReach` and `nearerThanEnemies`, 63.0 (75.0) for `finisher` and `teamAhead`, 96.8 (128.8, 5 thinks) for `dodgeInto`; the references hold class U for three | - | fix: persistent (class X; recheck on #349's head; `isRemembered @21` is a fix row of its own, persistent, and no wave mark); one-run E |
| brimwick | class X, the marks of 8009: `computeCues`, `nearestSightCellIn`, `aim` (back 8639), `scoreIntentsInto` (8609), `exFor` (8459), `segmentHitsBox`, `chooseCast`, `clearShotWith` (8489), `cellIndexAt` (8849), plus the deopts at the warm-up end: `distanceInto @14` at 8429 (the warm-up end itself) and `updateRuns @0` at 8459 and `segmentClear @0` at 8489 (2 of 3; the third run has marks of the three at 8009); run 3 only: `enemyAlive @1` at 8429, `move @6` at 8459 (open, 1080), `hasStatus* @7` at 8639 | 8009 and 8429 to 8639 | after the warm-up end 0 to 420 | the hot stints (to 8639, bot 3, 30 thinks and 179 plans) 46.0 (70.3), the joint window 8459 to 8849 -89.3 (40.4): its reference holds the persistent row above (129.7) | hot 16.1 (24.6); joint -62.5 (28.3) | fix (class X; recheck on #349's head): joint with the row above by rule 4; the hot stints alone are 16.1 and 24.6, both 8 or more; one-run E |
| durnhal | `insideShrunkBoundary @0` (wrong map) | 29 (run 1) and 209 (run 3), 2 of 3 | open to the end, 10 890 to 11 070 | at most 10.0 (bot 1, 5287 thinks and 184 plans) | - | fix: persistent; one-run E |
| durnhal | `segmentHitsBox @228` (wrong map, private; run 2 only, where it takes the place of `insideShrunkBoundary`: no compile line after the drop until 10 379, in the wave's windows) | 239, 1 of 3 | 10 140 (back 10 379); 7020 after the warm-up end | at most 10.0 (bot 1, the windows of the row above; no usable window before the drop, so against zero only) | - | fix: persistent (1 of 3 runs; it is the compile race of C0's `segmentHitsBox @228` row of #318); one-run E |
| durnhal | `seekShot @107` (type feedback for a call) | 1589 | 2250 (back 3839); 480 after the warm-up end | 15.4 (15.4; the reference is clean) | 12.4 | fix: persistent (S is 8 or more as well); one-run E |
| durnhal | `seekShot @107` (wrong call target) | 4139 | back at 8129: 3990 | 10.2 (12.3; clean reference) | - | fix: persistent |
| durnhal | `ownSpawnInto @104` (type feedback), `decide @130` (out of bounds) with `think* @753`, `splitPath @34`: the stints of the warm-up end that overlap `seekShot` | 2939, 3179, 2459 | back 4109, 3569, 3389; 750, 210 and 30 after the warm-up end | joint 3389 to 4109 -12.1 (10.2: the reference holds 115 reads of class U); `decide` with `think*` 37.2 (37.2, clean) | joint -12.1 and 10.2; `decide` 13.0 | fix: joint with the `seekShot` row (rule 4); `decide` and `think* @753` alone are S 13.0; one-run E |
| durnhal | `move @353` (wrong call target), `nearerThanEnemies @165` (wrong map), `think* @724` (wrong call target) | 6509, 6719, 6779 | 990, 30, 330 | `move` 22.7 (24.2; 5 reads of class U in the reference); `nearerThanEnemies` 56.8 (81.6); `think* @724` 4.5 (24.4; bots 1 and 2, tied, alive all 330 ticks, 4.6 for bot 2; the reference, 19.8, holds 114 and 104 reads of class U; bot 5, with the highest E, is alive for only 29 of the 330 ticks and so has S 0.5 and 1.7) | `move` 22.7 and 24.2; `nearerThanEnemies` 2.8 and 4.1; `think*` 2.5 and 13.4 | `move`: fix (both S above 8); `nearerThanEnemies`: accept (3); `think* @724`: undetermined, the two S on either side of 8 B, to the class U investigation (#350); one-run E |
| durnhal | `chooseEscape @176` (type feedback) | 7589 | 1860 (back 9449) | at most 1.6 (-5.0; the reference holds class U) | - | fix: persistent (1860 is over 1800) |
| durnhal | `plan @79` (type feedback for a call) | 9539 | open, 1560 | 1.9 (1.9; clean reference) | 1.9 | accept (3) |
| durnhal | class X, the marks of 10 319, the hot ones: `decide`, `aim`, `computeCues`, `scoreIntentsInto` (back 10 589), `dodgeInto` (10 499), `enemyInReach` (10 409), `steerTowardInto`, `segmentHitsBox`, `enemyAlive`, `nearAllyOf` and others of 30 to 270, and `standShot @0` (wrong map, 10 649); the sim's `sweep` is not a bots row; the members differ a little between the runs | 10 319, 3 of 3 | 30 to 330 | 31.4 (31.4; bot 3, 71 thinks and 258 plans, clean reference) | 17.3 | fix (class X; recheck on #349's head) |
| durnhal | the same wave: `chooseEscape` (back 10 919, 600) | 10 319 | 600 | 7.5 (7.6) over the whole stint, 0.5 over the windows after the hot ones (10 679 to 10 919) | 7.5; 0.2 | accept (3) for the part after the hot windows; one-run E |
| durnhal | the same wave: `ownSpawnInto`, `finisher`, `teamAhead` | 10 319 | open to the end, 780 | 4.8 (4.8; clean reference) | 4.8 | accept (3); one-run E |
| durnhal | the same wave: `insideShrunkBoundary` (run 2), `move`, `think*`, `nearerThanEnemies`, `exFor`, `allyForSlot`, `seesChampion`, `distanceInto`, `lineOfSight*`, `findKit*` | 10 319 | 0 (back in the window of the mark) | - | 0 | accept (3) |
| ondrel | `buildNavGrid @313` (type feedback) | 29, 1 of 3 | open to the end, 10 320 | at most 4.6 (bot 1, 6874 thinks and 117 plans) | - | fix: persistent (1 of 3 runs); one-run E |
| ondrel | `decide @304` (type feedback for a call) | 2819 | 330 (30 after the warm-up end) | 0.0 | 0.0 | accept (3) |
| ondrel | `think* @724` (type feedback for a call) | 4139 | 150 | -1.0 (6.0; the reference holds 2 reads of class U) | -0.2 and 1.5 | accept (3) |
| ondrel | class X: `decide`, `findKit*`, `move`, `think*` | 9659 | 0 (back in the window of the mark) | - | 0 | accept (3) |
| ondrel | class X, the marks of 9659 that are back: `searchPointInto`, `seesChampion` (9689), `observe`, `chooseTarget` (9719), `hasStatus*` (9749) | 9659 | 30 to 90 | 6.5 (30.5; the reference holds class U) | 1.0 and 4.6 | accept (3); one-run E |
| ondrel | the same wave, the ones with no compile after it (about 30: `finisher`, `ownSpawnInto`, `enemyInReach`, `nearerThanEnemies`, `dodgeInto`, `aim`, `computeCues`, `chooseCast`, `chooseEscape`, `kiteStepInto`, `scoreIntentsInto`, `cellIndexAt` and others; `sweep` is the sim's, and `lineOfSight*` is ambiguous) | 9659, 3 of 3 | open to the end, 690 | 15.0 (15.0; bot 1, alive 495 of the 690 ticks, 486 thinks and 5 plans, clean reference; bot 3 reads 10.8, bot 2 27.1 in the 183 ticks it is alive, S 8.3) | 12.4 | fix (class X; recheck on #349's head); one-run E: S 12.4 is 4.4 over the limit, and the stints are in 3 of 3 runs but E is from one |
| skerrow | `findPath @79` (type feedback for an array literal) | 1919 | 4470 (back 6389); 2100 after the warm-up end | at most 0.7 (bot 2; the reference before the drop reads 83.6, not usable) | - | fix: persistent |
| skerrow | `chooseEscape @176` (type feedback for a generic named access) | 2219 | 2640 (back 4859); 570 after the warm-up end | at most 0.1 (0.4) | - | fix: persistent |
| skerrow | `chooseEscape @176` (unexpected name in keyed access) | 7439, 3 of 3 | open, 1290 | 8.9 (8.9; bot 1, 1063 thinks, clean reference) | 8.9 | fix (S is 8 or more); one-run E: S 8.9 is 0.9 over the limit |
| wrenna | `insideShrunkBoundary @0` (wrong map) | 29, 3 of 3 | open to the end, 4260; 1320 after the warm-up end | at most 1.5 (bot 3) | - | fix: persistent |
| wrenna | `needsPlan @94`, `followPathInto @101` (out of bounds), `splitPath @34` (type feedback), the same window | 2729, 3 of 3 | 360, 660, 270 (back 3089, 3389, 2999); 120, 420, 30 after the warm-up end | joint 4.1 (4.1; bot 4, clean reference) | 2.9 | accept (3) |
| wrenna | `findPath @79` (type feedback for an array literal) | 2729, 3 of 3 | open, 1560 | 1.5 (1.5; clean reference) | 1.5 | accept (3) |
| ysmeer | stints of the warm-up that are down past it: `exFor @35` (back 6899), `splitPath @34` (7019), `needsPlan @94` (6809 in run 1; 8399 in runs 2 and 3), `abilityFor @15` (8039), `aim @329` (wrong map, 7079) | 389 to 1229, 3 of 3 | whole stint 5850 to 7470; 90 to 1680 after the warm-up end | at most 84.2 to 192.8 (E against zero; 14 to 240 non-plan thinks of bot 1 or bot 2 per row against 76 to 374 plans, so some samples are small) | - | fix: persistent |
| ysmeer | `hasStatus*` (`embedded weak objects cleared`, class G; run 2 only; the name is ambiguous, a bots and a sim function, so the row is for the one of them that holds) | 2399, 1 of 3 | whole stint 4350 (back 6749); 30 after the warm-up end | at most 144.0 (bot 3, one window, 7 thinks and 23 plans, the last window of the wave row below; no reference) | - | fix: persistent (1 of 3 runs; persistent on the whole stint, rule 3); one-run E |
| ysmeer | class X, the marks of 6479 (3 of 3; the members differ a little between runs): `computeCues`, `chooseEscape`, `scoreIntentsInto`, `clearShotWith`, `chooseCast`, `updateRuns` and others (back 6749 to 6899), `finisher`, `teamAhead` (7199), `nearerThanEnemies` (7799), `ownSpawnInto` (8789) | 6479 | 30 to 2310 (240 before the warm-up end); 30 to 2070 after it | hot 146.9 (21 thinks, 159 plans; no reference); `finisher` with `teamAhead` 92.2 (229.5); `nearerThanEnemies` 88.5 (90.4; bot 1, alive all 1080 ticks; bot 2, 93.8 with no reference, is alive for 577 of them); `ownSpawnInto` 42.7 (clean reference) | hot 44.1; `finisher` 73.8 and 183.6; `nearerThanEnemies` 88.5 and 90.4; `ownSpawnInto` - | fix: persistent (`ownSpawnInto`, whole stint 2310) and S 8 or more for the others (class X; recheck on #349's head) |
| ysmeer | run 2 only, at the warm-up end itself (6719): `distanceInto @0`, `chooseTarget @193`, `nearestSightCellIn @0`, `updateRuns @0`, `segmentClear @0` (back 6719 to 6839), and `lineOfSight* @42` at 6779 (back at once) | 6719 | 0 to 120 | joint with the wave row above (the same windows) | - | fix: joint with the wave row (rule 4); one-run E |
| ysmeer | `seekShot @107` (wrong call target) | 8369, 3 of 3 | open, 2640 | at most 5.3 (bot 1, 2147 thinks, clean reference) | - | fix: persistent |
| ysmeer | `chooseCast`, `hasStatus*` (`embedded weak objects cleared` at 9599, run 1), `chooseCast @123` (9659, run 1), `hasStatus* @7` (9809, run 1; 6899 in run 2), `chooseCast @250` (10 139, run 1) and `@260` (runs 2 and 3), `dodgeInto @68` (10 589, run 1) | 9599 to 10 589 | 60 to 180 | at most 12.0 (E 10.8; bot 1) | at most 1.4 | accept (3); the two marks at 9599 are class G; one-run E: the stints are in 1 of 3 runs each (S at most 1.4 against 8) |
| hargrim easy | `nearerThanEnemies @147` (type feedback, generic named access) | 5699, 3 of 3 | 30 | 194.4 (194.4; 30 thinks, no plans, clean reference) | 9.7 | fix (S is 8 or more, from one window); one-run E |
| hargrim easy | run 3 only: `hasStatus* @7` (wrong map, 2729 to 3719, 300 after the warm-up end), `chooseCast @2` (3689), `hasStatus* @27` (4859), `chooseCast @236` (4889) | 2729 to 4889 | 60 to 300 after the warm-up end | at most 1.6 | at most 0.3 | accept (3); one-run E: the stints are in 1 of 3 runs (S at most 0.3 against 8) |
| hargrim easy | run 2 only: `insideShrunkBoundary @0` (wrong map) | 59 | open to the end, 6660 | at most 4.0 | - | fix: persistent (1 of 3 runs); one-run E |
| hargrim hard | `insideShrunkBoundary @0` (wrong map) | 29, 3 of 3 | open to the end, 9030 | at most 7.8 (bot 1, 3541 thinks and 131 plans) | - | fix: persistent |
| hargrim hard | `kiteDirectionInto @213` (type feedback for a binary operation) with `move @324` (type feedback for a call) | 6149, 3 of 3 | `kiteDirectionInto` open, 2910; `move` back at 7469, 1320 | `kiteDirectionInto` at most 12.2 (12.8; bot 1, the reference has 2 reads of class U); `move` 24.2 (24.2; bot 3, clean reference) | `move` 24.2 | fix: persistent (`kiteDirectionInto`) and S 8 or more (`move`) |
| hargrim hard | run 3 only: `move @22` (2759, back 4139; 750 after the warm-up end), `hasStatus* @27` (3179, back 3509), `dodgeInto @28` (5819, back 5969) | 2759 to 5819 | 120 to 750 | `move` -28.0 (5.9; the reference holds 107 reads of class U); the others at most 1.3 | at most 5.8 (`move`: bot 2 is alive for 589 of the 750 ticks) | accept (3); one-run E: the stints are in 1 of 3 runs, and `move` is 2.2 under the limit |

**What the rows say.**

- No configuration is without a fix row: by the rule every one of the eight has one, most of them persistent. The default match's own tiers are not clean either, though the cause is small: the easy tier has one drop of 30 ticks that reads 194 B a think (S 9.7), and the hard tier has a persistent `kiteDirectionInto @213` and a `move @324` at S 24.2.
- Class X, the prototype-chain wave of #349, is in four of the eight: waves at 2759 and 8009 (brimwick), 6479 (ysmeer), 9659 (ondrel) and 10 319 (durnhal). The tick is not fixed: skerrow (to 8729) and hard (to 9059) run past 8009 and have no wave, and the other two configurations (wrenna and easy) end before 6479 or have none. The members are the hot functions of the think path, as C3's wave was. The screen does not attribute it: #349 does (the first non-whole `health` or `recoverable` turns the field from Smi to double and marks the optimized functions), and these waves were measured on ab7bf2a, before its fix, so each class X row is to be rechecked on #349's head before a fix issue is filed for it.
- Persistent stints outside the wave, several of them functions that #351 lists for C1 to C5: `insideShrunkBoundary @0` (wrong map at the first projectile, open to the end; brimwick, durnhal 2 of 3, wrenna, hard, and easy 1 of 3), `findPath @79` (skerrow), `kiteDirectionInto @213` (hard), `chooseEscape @176` (durnhal, skerrow), `seekShot @107` (durnhal, ysmeer), ysmeer's `exFor @35`, `splitPath @34`, `needsPlan @94`, `abilityFor @15` and `aim @329`, and three that only 1 of the 3 runs shows: brimwick's `pointBlocked` (run 3), durnhal's `segmentHitsBox @228` (run 2, in place of `insideShrunkBoundary`: the compile race of C0's row of #318) and ysmeer's `hasStatus*` (run 2, class G, the name ambiguous). "Open" is the runner's word: the function may be inlined into its caller, which the rule does not look at.
- The bounds on the persistent rows are mostly under 13 B. The exceptions are brimwick (55.2, over 1110 ticks that hold the wave) and ysmeer, where bots 1 and 2 (bot 3 for `hasStatus*`) read 144 B and more a think in the windows after the warm-up end, and plan 64 to 92 percent of their thinks, so those rows rest on 14 to 240 thinks.
- One undetermined row: durnhal `think* @724`. It is most likely the bots' `think` (see the starred names). Its reason differs from C5's `think @724` of #348 (type feedback for a call in ondrel at 4139, wrong call target in durnhal at 6779 and in C5 at 3959), which this screen did not measure.

**The starred names.** The runner's name scan takes `const` locals for functions, so each starred name was checked against `packages/bots/src` and the sim: `think*` is the bots' `think` (the method at bot.ts:590 of the bot that `createBot` returns) or the client's `BotDriver.think` (`bot-driver.ts`, a six-line loop): the offsets 724 and 753 are too large for the loop, so they are most likely the bots' one (an inference). `aim` is the bots' `function aim` (bot.ts:470, inside `createBot`); the client has only `const aim` locals, so the rows are bots rows. `plan` is the bots' `function plan` (follow.ts:115); the client's `plan`s are `const` locals. `sweep*` is the sim's `function sweep` (projectile.ts:297); the bots have only a `const sweep` in `dodge.ts:143`, so every `sweep*` stint is a sim stint and no bots row. `hasStatus*`, `lineOfSight*` and `findKit*` are functions in both: `hasStatus` (casting.ts:500 and the sim's status.ts:105), `lineOfSight` (sight.ts:106 and vision.ts:160) and `findKit` (casting.ts:41 and the sim's cast.ts:36), and a trace line cannot tell them apart, so those rows are named as ambiguous (only a tier read of the bots' exported function could). The rows that name them in the table are accepted (T 0 to 300, E at most 4.6) or, for the wave rows, decided by the bots functions beside them. The exception is ysmeer's `hasStatus*` of run 2 (`embedded weak objects cleared` at 2399, back at 6749): it is persistent on the whole stint, a persistent row needs no S, and the name stays ambiguous, so the fix row is for whichever of the two functions it is, to be told apart in the follow-up.

**The warm-up end itself.** The runner's line "Drops after the warm-up end" uses a strict `>` (`tools/trace/parse.ts:183`), so a drop in the window that reads the warm-up end is missing from it, and the rows above count it. Two configurations have such drops: brimwick `distanceInto @14` at 8429 (runs 1 and 3; the line reads "none" for run 2, which has the marks at 8009 instead, and does not list the `distanceInto` of runs 1 and 3 either) and `enemyAlive @1` at 8429 (run 3), and ysmeer run 2 with five drops at 6719 (`distanceInto`, `chooseTarget @193`, `nearestSightCellIn`, `updateRuns`, `segmentClear`). The six others have none at the warm-up end.

**The sweep.** A script went over the 24 reports and listed every stint that is open at the warm-up end, crosses it or begins at or after it (440 entries), and the table was diffed against that list, name by name and bytecode offset by offset. Every listed stint is in a row, the wave members that a row does not name being the "and others" of its window. Three persistent stints that only 1 of the 3 runs shows are rows of their own: brimwick's `pointBlocked`, durnhal's `segmentHitsBox @228` and ysmeer's `hasStatus*` (`embedded weak objects cleared`). 21 more entries end in the window that reads the warm-up end (the wave marks of brimwick and ysmeer, ondrel's `needsPlan @94` of 2100 ticks, hargrim easy's `think* @724` of 480 ticks): they end with the warm-up, so rule 2 accepts them.

**The four historical `chooseEscape @176` rows after #349 (#350).** On 7e9a75c,
Chromium 153.0.8010.12 played the shipped fog-on match three times per configuration,
3v3 at normal difficulty. Each cell below gives the result in all three runs. In every
raw log the only bailout of `chooseEscape` was an eager Maglev bailout at bytecode
offset 229 with reason `Insufficient type feedback for call`. The table gives the
tick windows from the runner (30 ticks each).

| Configuration | Warm-up / match end | @176 named / keyed access | @229 drop → recovery or end | Starting load, runs 1 / 2 / 3 |
| --- | --- | --- | --- | --- |
| C1 Hargrim, arena01 | 2519 / 8459 | 0/3 each | 7229 → end 8459, open for 1230 ticks | 8.27 / 16.37 / 16.27 |
| Durnhal, arena01 | 2519 / 9269 | 0/3 each | 7229 → Maglev at 8309, 1080 ticks | 8.27 / 15.85 / 15.65 |
| Skerrow, arena02 | 3449 / 9929 | 0/3 each | 1979 → Maglev at 2099, 120 ticks | 8.27 / 15.41 / 15.92 |

A separate Chromium bytecode dump maps the served module's @229 to the three-argument
`abilityFor(kit, slot, ex)` call in the root gate, introduced by #481. The same
dump maps @176 to the element read `SLOTS[i]`. Compiling the 02dc630 escape source
with the current transformer and Chromium also places that read at @176. The raw
reason matters across revisions: none of the nine runs shows a named- or keyed-access
bailout anywhere in `chooseEscape`. Skerrow's separate `abilityFor @15` named-access
bailout occurred at 719 and recovered at 1889 in each run, before warm-up ended.

Rule #318 step 1 closes the following four rows on 7e9a75c without a source fix.
The historical figures describe their original matches.

| Historical @176 row | Original evidence | Decision on the shipped match |
| --- | --- | --- |
| C1 type feedback | Drop at 4139–4169, 450 ticks, bot 2 alive for 300. Class U in the reference gives S of 5.2 B against that reference or 12.6 B against zero. | Not reproduced (0/3). The historical attribution remains undetermined. |
| Durnhal type feedback | Drop at 7589, back at 9449. The 1860-tick stint exceeded 1800. | Not reproduced (0/3). |
| Skerrow type feedback | Drop at 2219, back at 4859. The 2640-tick stint exceeded 1800, with 570 ticks after warm-up. | Not reproduced (0/3). |
| Skerrow unexpected name in keyed access | Drop at 7439, open for 1290 ticks. S was 8.9 B from one allocation measurement. | Not reproduced (0/3). |

The current traces measure time in ticks and provide no allocation reading. The old
E and S belong to the access stints. The cost of the separate @229 call remains
unmeasured in C1 and Durnhal. Skerrow's @229 stint ends before warm-up. This exit
requires no change to escape feedback or gameplay and provides no bound on bytes
allocated by the call.

**Not measured, not decided.** The tier of each function between windows was not read, and there is no forced-tier replay, so joint rows stay joint and class U stays unattributed. The default match with the normal tier is C0 of #318 and is not retraced here. The two open follow-ups of #348 (`think @724`, `seekShot @9`, `findPath @79` of C5) and of #347 (`hasStatus`, `chooseTarget @49` of C3) were not measured: they are not in these configurations. The runs are listed on PR #468 (`pkg352-*.log` for the raw logs, the `.out` files for the runner's reports, `pkg352-inst-*.json` for the readings).

### The ten configurations on main, traced again (#505)

The screen of #352 ran on ab7bf2a, before #349 (the class X waves), #460, #463, #475 and #476 changed the state and what a bot
decides. This section traces its eight configurations again on main, with C3 and C5 of #318, and settles each fix row of #472 and
each row and wave of #471. It uses the rule of #318 ("The rule, in order", above) with no new limit. Measurement only: nothing
under `packages/`, `tools/` or `data/` changes. The fix issues that follow use this section and not the matches of #352.

**What was run.** Commit 8be7b1f of main; `packages/`, `tools/` and `data/` of every run are those of that commit (the two scratch
copies below differ from it only as they say). Chromium 153.0.8010.12 (Playwright's, headless), fog on, the local match only. Three
kinds of run, one after the other and never two at a time, on 6 cores:

- 30 hook-free runs, `npm run trace -- --champion <kit> --teamsize <n> --arena <id> --difficulty <tier>`, 3 of each configuration.
  They decide which rows there are, their ticks and T.
- 10 instrumented runs, one of each configuration, measured as "How E was measured" of #352 tells (the same hook, flags, drive and
  definition of the worst bot). They give E and S. A no-op think reads 16 B (2990 to 2994 of 3000 calls), which is subtracted. The
  windows (tick, phase and round) of each are those of the hook-free runs.
- 9 inlining runs, one of each configuration with a row that is open to the match end (all but skerrow): a scratch copy of the
  runner that adds `--trace-maglev-inlining --trace-turbo-inlining`.

The three runs of a configuration have the same rounds, warm-up end and match end:

| Config | Warm-up end | Match end | Rounds begin at | Load average at the start, runs 1 / 2 / 3 | Instrumented run | Inlining run |
|---|---|---|---|---|---|---|
| brimwick 2v2 arena02, normal | 5429 | 8789 | 209, 1739, 5429, 7469 | 0.44 / 3.84 / 4.03 | 4.25 | 5.63 |
| durnhal 3v3 arena01, normal | 2699 | 10 109 | 209, 2699, 5069, 7439 | 4.09 / 4.40 / 4.13 | 5.16 | 4.90 |
| ondrel 2v2 arena03, normal | 2969 | 3989 | 209, 1619, 2969 | 4.28 / 4.02 / 3.96 | 6.05 | 4.29 |
| skerrow 3v3 arena02, normal | 4139 | 5789 | 209, 1859, 4139 | 3.98 / 3.44 / 3.61 | 6.36 | - |
| wrenna 3v3 arena03, normal | 5429 | 13 349 | 209, 1559, 5429, 6929 | 3.45 / 4.63 / 4.87 | 6.19 | 3.75 |
| ysmeer 2v2 arena01, normal | 2279 | 7619 | 209, 2279, 3839, 6209 | 4.25 / 3.75 / 3.73 | 6.40 | 4.80 |
| hargrim 2v2 arena01, easy | 3899 | 7619 | 209, 2069, 3899, 5849 | 3.67 / 4.05 / 4.24 | 6.07 | 4.25 |
| hargrim 2v2 arena01, hard | 3569 | 9569 | 209, 1979, 3569, 5069, 6959 | 4.82 / 4.68 / 3.79 | 6.13 | 4.21 |
| C3, hargrim 2v2 arena03, normal | 2939 | 4109 | 209, 1529, 2939 | 4.25 / 4.25 / 3.98 | 5.80 | 4.66 |
| C5, lumeth 3v3 arena03, normal | 3359 | 4919 | 209, 1859, 3359 | 3.94 / 3.98 / 4.17 | 5.98 | 4.13 |

**How to read the rows.** A row is a drop of a bots function that begins at or after the warm-up end, or that is open across it, in
one run or more. "Runs" is the number of hook-free runs with the drop. T is the whole stint and, for one that crosses the warm-up
end, the part after it. E is given against the reference and, in brackets, against zero; S the same way. E is the whole reading of
the bot in the windows and not the function's own, so for a row under 8 B it is an upper bound, and rows that overlap share it.
A persistent row has no S; its "at most" is the highest mean reading of a bot. "One-run E" marks a row with S from 3 to 13 B, or
with a drop in fewer than 3 runs. `hasStatus*` is ambiguous (the bots and the sim have one). `think*` and `aim*` are the bots'
functions: the client's of the same names are a six-line loop and a short arrow function, which do not reach these offsets.

| Cfg | Row | Drop tick | Runs | T | E (B) | S (B) | Decision |
|---|---|---|---|---|---|---|---|
| brimwick | `chooseCast @2` and `hasStatus* @27` (wrong map) | 5669 | 3 of 3 | 30 | 0.0 | 0.0 | accepted (3) |
| brimwick | `splitPath @133` (type feedback, binary operation) | 5759 | 3 of 3 | 120 | 0.0 (bot 1 plans 56 of its 120 thinks; it does so from 5669 to 6119, so not for the drop) | 0.0 | accepted (3) |
| brimwick | `chooseEscape @229` (type feedback, call) | 6149 | 3 of 3 | 270 | 2.9 (25.2; bot 1, the reference holds class U); 0.0 in 6179, the one window before `move` drops | 1.3 (11.3); with `move` 22.7 | joint with `move @419` (rule 4: 210 of the 270 ticks overlap); one-run E |
| brimwick | `chooseCast @237` (type feedback, call) | 6149 | 3 of 3 | 30 | 0.0 | 0.0 | accepted (3) |
| brimwick | `move @419` (wrong call target) | 6209 | 3 of 3 | 1230 | 23.6 (bot 1, clean reference; the reading starts in the window of the drop and ends in the window of the recompile) | 23.6 | fix |
| brimwick | `seekShot @35` (wrong call target) | 6209 | 3 of 3 | open to the match end, 2580 | at most 11.1, with `move` in it; 1.1 after `move` is back | - | fix: persistent |
| brimwick | `chooseCast @251` (type feedback, named access) | 6659 | 3 of 3 | 30 | 7.5 (42.7) | 0.4 (2.1) | accepted (3) |
| durnhal | `insideShrunkBoundary @0` (wrong map) | 29 | 2 of 3 | open, 10 080; 7410 after | at most 5.8 | - | accepted: inlined, not a stint (below); one-run E |
| durnhal | `decide @152` (out of bounds) | 2339 | 3 of 3 | 390; 30 after | 0.0 | 0.0 | accepted (3) |
| durnhal | `seekShot @107` (type feedback, call) | 2519 | 3 of 3 | 3000 (back 5519); 2820 after | at most 5.2 | - | fix: persistent |
| durnhal | `splitPath @34` (type feedback, binary operation) | 3389 | 3 of 3 | 690 | 7.9 (bot 3, clean reference; 7.85 before rounding) | 7.9 | accepted (3); one-run E |
| durnhal | `chooseEscape @229` (type feedback, call) | 5399 | 3 of 3 | 510 | 1.4 (1.7) | 1.2 (1.5) | accepted (3) |
| durnhal | `think* @795` (wrong call target) | 6599 | 3 of 3 | 270 | 1.7 | 0.7 | accepted (3) |
| durnhal | `plan @185` (type feedback, call) | 7619 | 3 of 3 | open, 2490 | at most 11.5, with `move` in it; 1.8 before `move` drops and 0.4 after 8669 | - | fix: persistent |
| durnhal | `splitPath @133` (type feedback, binary operation) | 7619 | 3 of 3 | 210 | -0.2 (0.4) | -0.1 (0.2) | accepted (3) |
| durnhal | `move @353` (wrong call target) | 8009 | 3 of 3 | 600 | 22.2 (24.2; bot 4) | 22.2 (24.2) | fix |
| durnhal | `nearerThanEnemies @165` (wrong map) | 8639 | 3 of 3 | 30 | 15.9 | 0.8 | accepted (3) |
| ondrel | `insideShrunkBoundary @0` (wrong map) | 29 | 2 of 3 | open, 3960; 1020 after | at most 12.8 | - | accepted: inlined, not a stint (below); one-run E |
| ondrel | `move @703` (wrong call target) | 2129 | 3 of 3 | 1080; 240 after | 24.7 (25.0; bot 3) | 9.9 (10.0); with `finisher` 19.1 | joint with `finisher @121` (rule 4: all 240 ticks overlap); one-run E |
| ondrel | `finisher @121` (type feedback, compare) | 2609 | 3 of 3 | 900; 540 after | 21.2 (bot 2, clean reference); 19.4 after `move` is back | 19.1; 9.7 for the 300 ticks after `move` is back | fix |
| ondrel | `hasStatus* @7` (wrong map); `hasStatus* @27` (wrong map) at 3239 | 3149 | 1 of 3 | 30; 0 | 19.4 (24.0) | 1.0 (1.2); 0 | accepted (3); one-run E |
| skerrow | `finisher @121` (type feedback, compare) | 4979 | 3 of 3 | 630 | 16.5 (bot 3, clean reference); 12.7 after `decide` is back | 16.5; 12.1 | fix |
| skerrow | `decide @326` (type feedback, call) | 4979 | 3 of 3 | 60 | 31.6 (55.4), with `finisher` in it | 3.2 (5.5) | accepted (3); one-run E |
| wrenna | `insideShrunkBoundary @0` (wrong map) | 29 | 3 of 3 | open, 13 320; 7920 after | at most 0.5 | - | accepted: inlined, not a stint (below) |
| wrenna | `kiteDirectionInto @213` (type feedback, binary operation) | 2039 | 3 of 3 | 3600 (back 5639); 210 after | at most 13.2 | - | fix: persistent |
| wrenna | `chooseEscape @229` (type feedback, call) | 5669 | 3 of 3 | 510 | -0.2 (0.4) | -0.2 (0.4) | accepted (3) |
| wrenna | `decide @396` (wrong map) | 6089 | 3 of 3 | 60 | 1.5 | 0.2 | accepted (3) |
| ysmeer | `exFor @35` (type feedback, named access) | 389 | 3 of 3 | 3060 (back 3449), 3600 in run 3 (back 3989); 1170 to 1710 after | at most 18.4 | - | fix: persistent |
| ysmeer | `splitPath @34` (type feedback, binary operation) | 689 | 3 of 3 | 1620; 30 after | 11.9 (24.0) | 0.6 (1.2) | accepted (3) |
| ysmeer | `move @754` (wrong call target) | 1199 | 3 of 3 | 1200; 120 after | 20.9 | 4.2 | accepted (3); one-run E |
| ysmeer | `abilityFor @15` (type feedback, named access) | 1229 | 3 of 3 | 2700 (back 3929); 1650 after | at most 9.2 | - | fix: persistent |
| ysmeer | `decide @152` (out of bounds) | 1589 | 3 of 3 | 690 (back 2279, the window of the warm-up end); 0 after | - | - | accepted (2) |
| ysmeer | `explorePointInto @451` (type feedback, unary operation; its TurboFan code) | 1769 | 3 of 3 | 3780 (back 5549) in runs 1 and 2, 3270 after; 0 in run 3, where a second TurboFan compile completes in the window of the drop | at most 8.1 | - | fix: persistent (2 of 3 runs); one-run E |
| ysmeer | `seekShot @107` (type feedback, call) | 2099 | 3 of 3 | open, 5520; 5340 after | at most 6.2 | - | fix: persistent |
| ysmeer | `aim* @429` (wrong map) | 2459 | 3 of 3 | 360 | 21.5 (24.0; bot 3, 1 think: the other 357 read more than 300 B, see below) | 12.9 (14.4) | fix; one-run E |
| ysmeer | `chooseCast @261` (type feedback, named access; its TurboFan code in the inlining run) | 2819 | 3 of 3 | 150 in runs 1 and 2, 60 in run 3 | 44.3 against zero (bot 2, alive 30 ticks, no reference) | 2.2 | accepted (3) |
| ysmeer | `explorePointInto @789` (prepare for on stack replacement) | 5549 | 2 of 3 | 0 in run 1, 90 in run 2 | 10.3 (11.6) | 1.5 (1.7) | accepted (3); one-run E |
| easy | `kiteDirectionInto @213` (type feedback, binary operation) | 4289 | 3 of 3 | open, 3330 | at most 8.7, with `move` in it; 4.0 after `move` is back | - | fix: persistent |
| easy | `move @324` (type feedback, call) | 4289 | 3 of 3 | 870 | 25.6 (26.5; bot 3) | 25.6 (26.5) | fix |
| hard | `insideShrunkBoundary @0` (wrong map) | 29 | 3 of 3 | 8520 (back 8549) in runs 1 and 2, open, 9540, in run 3; 4980 to 6000 after | at most 13.2 | - | accepted: inlined, not a stint (below) |
| hard | `kiteDirectionInto @213` (type feedback, binary operation) | 2339 | 3 of 3 | 5010 (back 7349); 3780 after | at most 18.9 | - | fix: persistent |
| hard | `splitPath @133` (type feedback, binary operation) | 2399 | 3 of 3 | 1200; 30 after | 0.0 | 0.0 | accepted (3) |
| hard | `think* @818` (type feedback, call) | 8549 | 3 of 3 | 600 | 21.3 (bot 1, clean reference) | 21.3 | fix |
| hard | `segmentClear @453` (type feedback, binary operation; its TurboFan code) | 8549 | 3 of 3 | 0 (back in Maglev in the window of the drop) | - | 0 | accepted (3) |
| C3 | `orbUpInto @51` (type feedback, named access) | 2549 | 3 of 3 | open, 1560; 1170 after | 5.8 (bot 2, clean reference) | 5.8 | accepted (3); one-run E |
| C3 | `chooseCast @261` (type feedback, named access) | 3629 | 3 of 3 | 150 | 7.5 | 1.9 | accepted (3) |
| C3 | `think* @1015` (type feedback, call) | 3749 | 3 of 3 | 240 | 19.4 (20.0; bot 1, alive 172 of the 240 ticks) | 5.6 (5.7) | accepted (3); one-run E |
| C5 | `plan @79` (type feedback, call) | 3659 | 3 of 3 | open, 1260 | 10.5 (bot 1, alive 214 of the 1260 ticks, clean reference) | 3.8 | accepted (3); one-run E |
| C5 | `think* @779` (type feedback, call) | 4409 | 3 of 3 | 270 | -0.1 (0.2) | 0.0 (0.1) | accepted (3) |
| C5 | `splitPath @34` (type feedback, binary operation) | 4739 | 3 of 3 | open, 180 | 0.0 | 0.0 | accepted (3) |

The table was checked against a script that lists each stint of the 30 reports that is open at the warm-up end, crosses it or begins
at or after it, and against the raw logs: no report has a line of a bots function after its last window. The windows between two
rounds count in E and T, as in #352; with only the windows of the round phase, no decision changes.

**`aim* @429` in ysmeer.** The rule leaves out readings over 300 B, because they are plan thinks. Here they are not: in 2489 to 2789
each think of all three bots reads more than 300 B, most often 900 B, from the window after the drop to the window of the recompile.
So the S of the row comes from one think, and the true cost is far higher. The decision is fix with both. No other row has a
stint like it: in the other rows with an S these readings are 47 percent of a bot's thinks at most (bot 1 of brimwick, which plans
often from 5669 to 6119), and 20 percent at most outside those windows.

**The rows open to the match end.** The inlining runs show if the function is inlined into the optimized code of its caller:

| Row | Caller | Inlined |
|---|---|---|
| `insideShrunkBoundary @0` (durnhal, ondrel, wrenna, hard) | `segmentClear` | yes, by TurboFan (Maglev skips it: call frequency 0.93 under 0.95). `segmentClear` is in TurboFan code from 239 to 359 to the match end in each hook-free run with the row open. The one exception is hard, where `segmentClear` drops at 8549 and is back in TurboFan at 8609: in run 3 the function runs in baseline code for those 60 ticks, joint with `think* @818` |
| `seekShot @35` (brimwick), `seekShot @107` (ysmeer) | `move` | no: skipped in each Maglev compile of `move`, the ones after the drop included (call frequency 0.05 to 0.12 under 0.95) |
| `plan @185` (durnhal), `plan @79` (C5) | `followPathInto` | no: skipped in the compile of `followPathInto` that is in force at the drop (0.08 and 0.11 under 0.95), and there is none after it |
| `kiteDirectionInto @213` (easy) | `kiteStepInto`, `chooseEscape` | no: skipped in `kiteStepInto` (too large: 221 bytes against 100), and no inline line in `chooseEscape` |
| `orbUpInto @51` (C3) | `decide`, `think` | no: no inline line in any compile |
| `splitPath @34` (C5) | `plan` | no: skipped (too large: 367 bytes against 100), and `plan` is itself in baseline code |

The persistent rows that come back were checked in the same runs: `seekShot @107` (durnhal), `kiteDirectionInto @213` (wrenna, hard)
and `abilityFor @15` (ysmeer) are not inlined. `exFor @35` (ysmeer) is inlined into the TurboFan code of `chooseCast` from 2399 to
2819 only; the other 2640 ticks of its stint are over 1800, so the row stays persistent. The inlining runs of hard and C3 also have a
drop of `explorePointInto @797` (8609 and 3749) that none of the hook-free runs has: no row, by step 1.

**The waves.** No configuration has a wave after the warm-up end, and none of the marks after it is of a bots function. The marks with a reason
`dependent ... changed` at or after the warm-up end, all functions of the page counted:

| Config | Tick and number of marks, runs 1 / 2 / 3 | Functions |
|---|---|---|
| brimwick | 5489: 2 / 5699: 2 / 6269: 2 (`allocation site tenuring`) | three.js (`Matrix3`, `Matrix4`) |
| durnhal | 4199: 3 / 3839: 5 / 4139: 3 (`allocation site tenuring`) | `update`, and three.js |
| wrenna | 5819: 4 in each run (`field type constness`) | the sim's `stepCounters`; the client's `update`, `updatePips`, `updateCounter` |
| ysmeer | 5339: 2 / 5759: 2 / 5339: 2 (`allocation site tenuring`) | three.js (`Matrix3`, `Matrix4`) |
| ondrel, skerrow, easy, hard, C3, C5 | none | - |

**The rows of #472.** Rows are matched by function and reason; the offsets move with the code. "Not reproduced (0 of 3)" means that
no hook-free run has the drop at or after the warm-up end or open across it.

| Row of #472 | Result |
|---|---|
| skerrow `findPath @79` (array literal) | not reproduced (0 of 3; no drop of `findPath` at all) |
| hard `kiteDirectionInto @213` (binary operation) | row hard `kiteDirectionInto @213`: fix |
| hard `move @324` (call), with it | not reproduced (0 of 3) in hard. The same pair is in easy, rows easy `kiteDirectionInto @213` and `move @324` |
| durnhal `move @353` (wrong call target) | row durnhal `move @353`: fix |
| durnhal `decide @130` (out of bounds) | row durnhal `decide @152` (the same reason): accepted |
| durnhal `think* @753` (named access), with it | not reproduced (0 of 3) |
| ysmeer `splitPath @34` (binary operation) | row ysmeer `splitPath @34`: accepted |
| ysmeer `needsPlan @94` (out of bounds) | not reproduced (0 of 3); the drop is in the warm-up, 929 to 1649 (runs 1 and 3) or 2249 (run 2), warm-up end 2279 |
| ondrel `needsPlan @94` (out of bounds) | not reproduced (0 of 3); the drop is in the warm-up, 1019 to 1979, warm-up end 2969 |
| brimwick `pointBlocked` (field type constness) | not reproduced (0 of 3) |
| durnhal `segmentHitsBox @228` (wrong map) | not reproduced (0 of 3) |
| ondrel `buildNavGrid @313` (type feedback) | not reproduced (0 of 3) |

**The rows and waves of #471.** The matches are not those of #352, and two of them end before the tick of the old wave.

| Row or wave of #471 | Result |
|---|---|
| brimwick, the waves of 2759 and 8009 | not reproduced (0 of 3; the match ends at 8789) |
| ysmeer, the wave of 6479 | not reproduced (0 of 3; the match ends at 7619) |
| ondrel, the wave of 9659 | not reproduced (0 of 3; the match ends at 3989) |
| durnhal, the wave of 10 319 | not reproduced (0 of 3; the match ends at 10 109) |
| the remnants of the waves (marks): `finisher`, `teamAhead`, `ownSpawnInto`, `dodgeInto`, `enemyInReach`, `nearerThanEnemies`, and `chooseEscape` in durnhal | not reproduced (0 of 3 in each of the four configurations). `finisher @121` in ondrel, `chooseEscape @229` in brimwick and durnhal, and `nearerThanEnemies @165` in durnhal are drops for another reason, rows of the table |
| brimwick `isRemembered @21` (type feedback) | not reproduced (0 of 3) |
| durnhal `seekShot @107` (call) | row durnhal `seekShot @107`: fix |
| durnhal `seekShot @107` (wrong call target) | not reproduced (0 of 3) |
| ysmeer `seekShot @107` (wrong call target) | not reproduced (0 of 3) for that reason; the same offset drops for type feedback of a call, row ysmeer `seekShot @107`: fix |
| easy `nearerThanEnemies @147` (named access) | not reproduced (0 of 3); the drop is in the warm-up, 3149 to 3209, warm-up end 3899 |
| ysmeer `exFor @35` (named access) | row ysmeer `exFor @35`: fix |
| ysmeer `abilityFor @15` (named access) | row ysmeer `abilityFor @15`: fix |
| ysmeer `aim* @329` (wrong map) | row ysmeer `aim* @429` (the same reason): fix. The drop at `@329` is in the warm-up, 1229 to 2159 |
| ysmeer `hasStatus*` (`embedded weak objects cleared`) | not reproduced (0 of 3) |
| C5 `think* @724` (wrong call target) | not reproduced (0 of 3) |
| C5 `seekShot @9` (named access), open | not reproduced (0 of 3) |
| C5 `think* @708` (call; crossing) | row C5 `think* @779` (the same reason; it begins after the warm-up end and does not cross it): accepted |
| C5 `splitPath @154` (object literal; crossing) | not reproduced (0 of 3) for that reason; `splitPath @34` drops for a binary operation, row C5 `splitPath @34`: accepted |
| C3 `hasStatus* @7` and `@27` (wrong map) | not reproduced (0 of 3); `@27` drops in the warm-up, 1769 to 1799, warm-up end 2939 |
| C3 `chooseTarget @49` | not reproduced (0 of 3) |

**Limits.** E is from one instrumented run of each configuration, with its own JIT timeline. Joint rows stay joint and class U stays
unattributed: no tier was read between windows. "Not reproduced" is for these matches; a match that plays out in another way can still
reach the same cold branch. The online room's bots and C0, C1, C2 and C4 were not traced.

**The rows with the decision fix or undetermined.** No row is undetermined. The fix rows, with the joint rows that belong to them:

- brimwick: `move @419` (S 23.6), joint with it `chooseEscape @229`; `seekShot @35` (persistent).
- durnhal: `seekShot @107` (persistent); `plan @185` (persistent); `move @353` (S 22.2).
- ondrel: `finisher @121` (S 19.1), joint with it `move @703`.
- skerrow: `finisher @121` (S 16.5).
- wrenna: `kiteDirectionInto @213` (persistent).
- ysmeer: `exFor @35` (persistent); `abilityFor @15` (persistent); `explorePointInto @451` (persistent, 2 of 3 runs, one-run E); `seekShot @107` (persistent); `aim* @429` (S 12.9, one-run E).
- hargrim easy: `kiteDirectionInto @213` (persistent); `move @324` (S 25.6).
- hargrim hard: `kiteDirectionInto @213` (persistent); `think* @818` (S 21.3).
- C3 and C5: none.

### The movement and path rows, fixed (#472)

#472 takes the movement and path rows with the decision fix of the section above. Each one is the first run of an operation
that V8 had compiled without type feedback, or the first call of a closure of another bot, and each is now warm before the
first compile, as in #346 and #351. What a bot decides is unchanged (below).

**The cause of each row.** The offsets are those of Chromium 153.0.8010.12, read from its bytecode (`--print-bytecode`):

| Row of #505 | The operation at the offset | Why it was cold |
|---|---|---|
| `kiteDirectionInto @213` | `-away.x`, the fifth direction (-90 degrees) | it runs only when the four directions before it fail |
| `explorePointInto @451` | `-Math.SQRT1_2`, the turn of team B | only a bot of team A had explored |
| `plan @185` | `nearestFreeCell(grid, position)` | no bot had planned from a blocked cell |
| `move @324` | `ownSpawnInto(...)` of the cornered kite | no bot had been cornered |
| `move @353` | `follow('spawn', ...)` of the cornered kite | one bot alone had been cornered |
| `move @419` | `seekShot(..., false)` of the kite | one bot alone had sought a shot while kiting |

`move @353` and `@419` are "wrong call target": `follow` and `seekShot` are closures that `createBot` makes for each bot, and V8
shares the feedback of `move` between all bots. A call that one bot alone has reached expects that bot's closure, and the second
bot drops the function. A second closure of the same function makes the call expect the function, whichever bot it belongs to;
two different functions make it expect none.

**What changed.**

- `kiteDirectionInto` (`kite.ts`): both negations run on every call, before the direction is picked.
- `explorePointInto` (`memory.ts`): the sine of team B is negated on every call, before the team picks one.
- `plan` (`follow.ts`): both ends go through `openCell`, which runs `nearestFreeCell` for a free cell too, with a radius of 0
  (one cell, one segment test) and the answer unused. A free start and a blocked one then run the same calls: the path starts at the
  centre of the start cell, which `findPath` reads as that cell only. A plan allocates as many points as before (the start's in place
  of the goal's).
- `move` (`bot.ts`): an engage and a kite pick their step (`stand`, `walkTowards` or `seekShot`), and one call at the end takes it.
  That call has seen two functions after the first engage. `ownSpawnInto` and the read of the move for `escaping` run on every think
  that gets there. The retreat keeps its own calls: `move @703`, its `seekShot`, is a row of #471.

Two drafts were traced and dropped. With only the start of `plan` warmed, brimwick dropped `plan` at `@79`, the same call for a
blocked goal, from 5729 to the match end, so both ends are warm. With the champion itself passed to the search, `pointBlocked` was
marked at 209 (`dependent field type constness changed`) in 9 of 9 runs against 0 of 9 on main: the search now runs in the first
plans, before a champion has moved, and the code of the grid build took the champion's position for a constant. So the search reads a
copy of the point, and the mark is in none of the 18 runs below.

**The pins.** They are in `packages/bots/test/cold-branch-feedback.test.ts`, each run alone (`-t`) on Node 26.7.0 with Maglev as the top
tier. On main's source each one is red, at the operation of its row (the offsets of Node 26.7.0 differ from Chromium's):

| Describe block | On main's source | With the change |
|---|---|---|
| `kiteDirectionInto, the fifth direction` | drops at `@217`, not optimized after the call | optimized |
| `explorePointInto, the first bot of team B` | drops at `@452`, not optimized after the call | optimized |
| `plan, the first end in a blocked cell` (2 tests) | drops at `@200` (blocked start) and `@89` (blocked goal), 64 B more a plan | under 8 B |
| `move, the first cornered kite` | drops at `@349`, 32 B a think | under 8 B |
| `move, the first cornered kite of a second bot` | drops at `@378`, 32 B a think | under 8 B |
| `move, the first shot a second bot seeks` | drops at `@446`, 32 B a think | under 8 B |

**What was run.** Commit 162d6e07ec10b686fbb7b419ba2278a6a28a86de, Chromium 153.0.8010.12 (Playwright's, headless), fog on, in an
arm64 Linux container on a Mac with 18 cores. One run at a time, 3 hook-free runs of each configuration:
`npm run trace -- --champion <kit> --teamsize <n> --arena <id> --difficulty <tier>`. The rounds, the warm-up ends and the match ends are
those of #505. Each load cell gives the 1-minute load average at the start of the run, of the Mac and of the container's machine; other
work ran on the Mac during the hook-free runs.

| Config | Warm-up end | Match end | Run 1 | Run 2 | Run 3 | Instrumented run |
|---|---|---|---|---|---|---|
| brimwick 2v2 arena02, normal | 5429 | 8789 | 73.25 / 4.70 | 94.82 / 9.62 | 60.68 / 9.79 | 18.13 / 8.73 |
| durnhal 3v3 arena01, normal | 2699 | 10 109 | 55.64 / 7.33 | 78.52 / 8.29 | 87.10 / 10.44 | 11.27 / 8.59 |
| wrenna 3v3 arena03, normal | 5429 | 13 349 | 47.73 / 8.80 | 60.70 / 10.28 | 81.17 / 9.80 | 7.02 / 10.12 |
| ysmeer 2v2 arena01, normal | 2279 | 7619 | 23.19 / 10.12 | 41.17 / 11.44 | 48.50 / 11.21 | 6.44 / 10.31 |
| hargrim 2v2 arena01, easy | 3899 | 7619 | 44.51 / 10.21 | 27.18 / 10.25 | 35.81 / 10.38 | 6.37 / 10.20 |
| hargrim 2v2 arena01, hard | 3569 | 9569 | 84.11 / 9.77 | 17.67 / 8.66 | 31.77 / 9.08 | 6.51 / 8.30 |

The instrumented runs (one of each configuration, more where the text says so) give E and S as in #505. 13 inlining runs, with the
flags of #505, also read V8's `%GetOptimizationStatus` of `explorePointInto` and `segmentClear` at the end of each window.

**The rows of #472.**

| Row of #472 | Result |
|---|---|
| brimwick `move @419` | fixed: no run has the drop at or after the warm-up end, or open across it |
| brimwick `chooseEscape @229` (was joint with `move @419`) | no source fix: `move` no longer drops there, so the row stands alone, and it is accepted (3). 6149, 270 ticks, 3 of 3 runs, E 1.3 (1.5), S 0.6 (0.7). Nothing was tried in `chooseEscape` |
| durnhal `move @353` | fixed: no run has it |
| easy `move @324` | fixed: no run has it |
| wrenna, easy and hard `kiteDirectionInto @213` | fixed: no run has it, and `kiteDirectionInto` has no drop at all in the 18 runs |
| durnhal `plan @185` | fixed: no run has it, and `plan` has no drop at all in the 18 runs |
| ysmeer `explorePointInto @451` | fixed: no run has it. The drop at `@801` below is another operation |

`move` and `walkTowards` still drop in the warm-up, as `move` did on main; each of these stints ends before the warm-up end (2).

**The rows that are left.** Each stint of a bots function that is open at the warm-up end, crosses it or begins at or after it. E and S
are against the reference and, in brackets, against zero. Easy has none.

| Cfg | Row | Drop tick | Runs | T | S (B) | Decision |
|---|---|---|---|---|---|---|
| brimwick | `chooseCast @2` and `hasStatus* @27` | 5669 | 3 of 3 | 30 | 0.1 | accepted (3) |
| brimwick | `splitPath @133` | 5759 | 3 of 3 | 120 | 0.0 | accepted (3) |
| brimwick | `chooseCast @237` | 6149 | 3 of 3 | 30 | 0.0 (0.1) | accepted (3) |
| brimwick | `chooseEscape @229` | 6149 | 3 of 3 | 270 | 0.6 (0.7) | accepted (3) |
| brimwick | `seekShot @35` | 6209 | 3 of 3 | open, 2580 | - | fix: persistent (#471) |
| brimwick | `chooseCast @251` | 6659 | 3 of 3 | 30 | 0.1 (1.2) | accepted (3) |
| durnhal | `decide @152` | 2339 | 3 of 3 | 390; 30 after | 0.1 | accepted (3) |
| durnhal | `seekShot @107` | 2519 | 3 of 3 | 3000; 2820 after | - | fix: persistent (#471) |
| durnhal | `splitPath @34` | 3389 | 3 of 3 | 690 | 10.1 | **fix, new** (below) |
| durnhal | `chooseEscape @229` | 5399 | 3 of 3 | 510 | 1.5 | accepted (3) |
| durnhal | `think* @795` | 6599 | 3 of 3 | 270 | 0.7 | accepted (3) |
| durnhal | `splitPath @133` | 7619 | 3 of 3 | 210 | -0.1 (0.2) | accepted (3) |
| durnhal | `nearerThanEnemies @165` | 8639 | 3 of 3 | 30 | 6.7 | accepted (3); one-run E |
| wrenna | `chooseEscape @229` | 5669 | 3 of 3 | 510 | 0.3 (0.5) | accepted (3) |
| wrenna | `decide @396` | 6089 | 3 of 3 | 60 | 0.1 | accepted (3) |
| ysmeer | `exFor @35` | 389 | 2 of 3 | 3030 and 3510; 1140 and 1620 after | - | fix: persistent (#471) |
| ysmeer | `splitPath @34` | 689 | 3 of 3 | 1620; 30 after | 0.0 | accepted (3) |
| ysmeer | `abilityFor @15` | 1229 | 3 of 3 | 2700; 1650 after | - | fix: persistent (#471) |
| ysmeer | `decide @152` | 1589 | 3 of 3 | 690; 0 after | - | accepted (2) |
| ysmeer | `seekShot @107` | 2099 | 3 of 3 | open, 5520; 5340 after | - | fix: persistent (#471) |
| ysmeer | `aim* @429` | 2459 | 3 of 3 | 360 | 27.9 (28.8) | fix (#471) |
| ysmeer | `chooseCast @261` | 2819 | 3 of 3 | 60 | 4.3 | accepted (3); one-run E |
| hard | `splitPath @133` | 2399 | 1 of 3 | 1200; 30 after | 0.0 | accepted (3); one-run E |
| hard | `think* @818` | 8549 | 3 of 3 | 600 | 21.6 | fix (#471) |
| brimwick, ysmeer | `explorePointInto @801` | 2219, 1649 | 1 of 3 each | reported open | - | accepted: not a stint (below) |
| all but easy | `insideShrunkBoundary @0` | 29 | 2, 2, 3, 3 and 3 of 3 | reported open | - | accepted: inlined, not a stint (below) |

**`explorePointInto @801` is not a stint.** The offset is the test after the scan loop. The drop is of Maglev's on-stack-replacement
code, which was compiled inside the loop and ends there; the function's own TurboFan compile had completed just before. The trace runner
does not count an on-stack-replacement compile as a recompile and a drop always starts a stint, so it reports the function as open. In
the two inlining runs with the same report (brimwick and ysmeer, 1 of 5 each) the status is "optimized, TurboFan" in every window from
the drop to the match end (220 and 200 windows). Main has the same drop, at `@797` (#505).

**`insideShrunkBoundary @0`** is accepted for the reason of #505. It is new in brimwick and ysmeer; there too, as in durnhal, wrenna and
hard, TurboFan inlines it into `segmentClear`, which is in TurboFan code from 749 or earlier to the match end.

**New rows with the decision fix.** One, and it is not of this change:

- durnhal `splitPath @34` (type feedback, binary operation; 3389, 690 ticks, 3 of 3 runs): S 10.1, 10.0 and 10.1 in three instrumented
  runs of the head and 10.1 in each of three of main (52dcffe), for bot 3. #505 read 7.9 for the same stint and accepted it. The higher
  measurement decides (the rule of E), so the row is a fix. The reading is 24 or 48 B on thinks that plan no path, so a fix of
  `splitPath` alone may not remove it.

**A bot decides the same.** The per-step checksums of PR #417's script are equal on main and on the head, with the full state and with the
team's sight: 96 matches and 548 750 steps, digest `61d964bc...a052f5`; 96 matches and 615 328 steps, digest `7acc2b1f...d35b63`. The
heap tests pass with their limits unchanged, on Node 26.7.0 and on Node 24.

**Limits.** E is from one instrumented run where no other number is given. The matches are those of #505; another match can reach another
cold branch, and `splitPath` and the retreat of `move` still have theirs. The online room's bots were not traced.

### The targeting and casting rows, fixed (#471)

#471 takes the targeting and casting rows with the decision fix of the section of #505. As in the section above, each one is the
first run of an operation that V8 had compiled without type feedback, or the first call of a closure of another bot, and each is now
warm before the first compile. What a bot decides is unchanged (below).

**The cause of each row.** The offsets are those of Chromium 153.0.8010.12 on main (dbdcc73). A probe of the branches found the first
run of each operation inside the tick window of its drop:

| Row of #505 | The operation | Why it was cold |
|---|---|---|
| brimwick `seekShot @35` | the call of `standShot` | a closure of each bot, and one bot alone had tested a shot there |
| durnhal, ysmeer `seekShot @107` | `follow('target', ...)` | every search had found a sight cell |
| ondrel, skerrow `finisher @121` | `d >= bestDistance`, then the shot test | no enemy as weak as the bot had been within `rangeMax` |
| ondrel `move @703` (`@606` since #472) | `seekShot(..., true)` of the retreat | a closure of each bot, and one bot alone had advanced |
| hard `think* @818` | the retreat hold; the search and the exploration in the ticks after it | no bot had lost sight of every enemy |
| ysmeer `aim* @429` | `effect.type` of the ability in the windup | the first cast that starts with a dash: an effect of another shape |
| ysmeer `exFor @35` | the read of `cache.spendBase` | it was behind the energy test, and a match starts with no energy |
| ysmeer `abilityFor @15` | the read of `base.ex` | it was behind `ex`, and no EX variant had been cast |

**What changed.**

- `exFor` (`casting.ts`): every test runs on every call, and the results are combined after them.
- `abilityFor` (`casting.ts`): the variant is read on every call.
- `aim` (`bot.ts`): the speed and the cap of the lead are numbers per slot in the kit cache, for the base ability and its EX variant,
  worked out when the cache is built (`leadOf` in `aim.ts`). `aim` reads them on every think and no longer walks the effects of the cast.
- `finisher` (`bot.ts`): every living enemy the bot may read is measured and tested for a shot, and the results are combined after it.
- `standShot` and `follow` (`bot.ts`) are functions of the module and not closures of a bot, so a call of one expects the same function
  for every bot.
- `move` (`bot.ts`): the shot of a stand is tested on every think that gets there, and the retreat picks its step like the engage and the
  kite, for the one call at the end.
- `seekShot` (`bot.ts`) only walks: to the sight cell, or to the target when there is none, with one call of `follow`.
- `think` (`bot.ts`): one call takes the mover of the think: `move`, or `contest` (the orb), `hold`, `search`, `explore` or `rest`. It has
  seen `rest` and `move` after the first thinks of a match, so it expects no function. What picks the mover is worked out on every think.

**The pins.** They are in `packages/bots/test/cold-branch-feedback.test.ts`, each run alone (`-t`) on Node 26.7.0 with Maglev as the top
tier. On main's source each one is red, at the operation of its row (the offsets of Node 26.7.0 differ from Chromium's):

| Describe block | On main's source | With the change |
|---|---|---|
| `seekShot, the first shot a second bot tests` | drops at `@36`, 32 B a think | under 8 B |
| `seekShot, the first search with no sight cell` | drops at `@118`, 32 B a think | under 8 B |
| `move, the first advance of a second bot` | drops at `@663`, 16 B a think | under 8 B |
| `finisher, the first weak enemy in reach` | drops at `@132`, 128 B a think | under 8 B |
| `think, the first think without an enemy in sight` (3 tests) | drops at `@973` (hold) and `@1086` (search, exploration), not optimized after it | optimized |
| `aim, the first cast that starts with a dash` | drops at `@451`, 1056 B a think | under 8 B |
| `exFor, the first EX variant a champion can pay for` | drops at `@41`, not optimized after the call | optimized |
| `abilityFor, the first EX variant` | drops at `@15`, not optimized after the call | optimized |

**What was run.** Commit 4a5864b05d1c074eea9ee6416c8794c00eec89a7, Chromium 153.0.8010.12 (Playwright's, headless), fog on, in an
arm64 Linux container on a Mac with 18 cores. 3 hook-free runs of each configuration, all 18 one after the other:
`npm run trace -- --champion <kit> --teamsize <n> --arena <id> --difficulty <tier>`. The rounds, the warm-up ends and the match ends are
those of #505. Each load cell gives the 1-minute load average at the start of the run, of the Mac and of the container's machine.

| Config | Warm-up end | Match end | Run 1 | Run 2 | Run 3 | Instrumented run |
|---|---|---|---|---|---|---|
| brimwick 2v2 arena02, normal | 5429 | 8789 | 19.97 / 0.08 | 6.37 / 7.78 | 6.87 / 9.00 | 7.08 |
| durnhal 3v3 arena01, normal | 2699 | 10 109 | 12.82 / 4.78 | 6.64 / 8.01 | 6.94 / 9.40 | 7.08 |
| ondrel 2v2 arena03, normal | 2969 | 3989 | 9.20 / 7.08 | 6.56 / 9.42 | 7.45 / 9.45 | 7.08 |
| skerrow 3v3 arena02, normal | 4139 | 5789 | 7.38 / 6.97 | 6.05 / 8.72 | 6.19 / 8.14 | 13.88 |
| ysmeer 2v2 arena01, normal | 2279 | 7619 | 6.85 / 8.14 | 6.39 / 8.21 | 5.69 / 7.88 | 13.88 |
| hargrim 2v2 arena01, hard | 3569 | 9569 | 6.25 / 8.06 | 6.76 / 7.93 | 5.58 / 8.12 | 13.88 |

The instrumented runs (one of each configuration, three of durnhal) give E and S as in #505. They ran up to three at a time, and their
load is that of the container's machine. The runs before the change are those of the section above (brimwick, durnhal, ysmeer and hard,
on 162d6e0) and three of ondrel and three of skerrow on main (dbdcc73, the same bots).

**The rows of #471.** "No run" is no hook-free run of the 3 of its configuration, at or after the warm-up end or open across it.

| Row of #471 | On main | Result |
|---|---|---|
| brimwick `seekShot @35` | 6209, open, 3 of 3 | fixed: no run has it |
| durnhal `seekShot @107` | 2519, 3000 ticks, 3 of 3 | fixed: no run has it |
| ysmeer `seekShot @107` | 2099, open, 3 of 3 | fixed: no run has it |
| ondrel `finisher @121` | 2609, 900 ticks, 3 of 3 | fixed: no run has it. Its joint row `move @703` is gone too: since #472 it was `@606`, from 2129 to 2819 and so before the warm-up end, and with the change `move` has no drop after 1169 in any run |
| skerrow `finisher @121` | 4979, 630 ticks, 3 of 3 | fixed: no run has it |
| hard `think* @818` | 8549, 600 ticks, 3 of 3 | fixed: no run has it |
| ysmeer `aim* @429` | 2459, 360 ticks, 3 of 3 | fixed: no run has it, and the pin is red on main's source. E and S are not used as proof |
| ysmeer `exFor @35` | 389, 3030 and 3510 ticks, 2 of 3 | fixed: no run has it |
| ysmeer `abilityFor @15` | 1229, 2700 ticks, 3 of 3 | fixed: no run has it |

`seekShot`, `finisher` and `abilityFor` have no drop at all in the 18 runs. `move`, `think*`, `aim*` and `exFor` still drop in the warm-up,
as they did on main; the last of these stints ends at 3089, before the warm-up end of its configuration (2).

**The rows that are left.** Each stint of a bots function that is open at the warm-up end, crosses it or begins at or after it. S is the
higher of the values against the reference and against zero.

| Cfg | Row | Drop tick | Runs | T | S (B) | Decision |
|---|---|---|---|---|---|---|
| brimwick | `chooseCast @2` and `hasStatus* @27` | 5669 | 3 of 3 | 30 | 0.1 | accepted (3) |
| brimwick | `splitPath @133` | 5759 | 3 of 3 | 120 | 0.5 | accepted (3) |
| brimwick | `chooseCast @237` | 6149 | 3 of 3 | 30 | 0.6 | accepted (3) |
| brimwick | `chooseEscape @229` | 6149 | 3 of 3 | 270 | 0.7 | accepted (3) |
| brimwick | `chooseCast @251` | 6659 | 3 of 3 | 30 | 0.1 | accepted (3) |
| brimwick | `buildNavGrid @294` | 29 | 1 of 3 | open, 8760 | - | **fix, new**: persistent (below) |
| durnhal | `decide @152` | 2339 | 3 of 3 | 390; 30 after | 0.1 | accepted (3) |
| durnhal | `splitPath @34` | 3389 | 3 of 3 | 690 | 0.5 | accepted (3), was a fix (below) |
| durnhal | `chooseEscape @229` | 5399 | 3 of 3 | 510 | 0.3 | accepted (3) |
| durnhal | `splitPath @133` | 7619 | 3 of 3 | 210 | 0.2 | accepted (3) |
| durnhal | `nearerThanEnemies @165` | 8639 | 3 of 3 | 30 | 6.7 | accepted (3) |
| skerrow | `decide @326` | 4979 | 3 of 3 | 60 | 0.1 | accepted (3) |
| ysmeer | `splitPath @34` | 689 | 3 of 3 | 1620; 30 after | 0.0 | accepted (3) |
| ysmeer | `decide @152` | 1589 | 3 of 3 | 690; 0 after | - | accepted (2) |
| ysmeer | `chooseCast @261` | 2819 | 3 of 3 | 60; 150 in run 1 | 1.4 | accepted (3) |
| hard | `splitPath @133` | 2399 | 1 of 3 | 1200; 30 after | 0.0 | accepted (3) |
| hard | `explorePointInto @801` | 8609 | 1 of 3 | reported open | - | accepted: not a stint, as in the section of #472 |
| all | `insideShrunkBoundary @0` | 29 | 2, 3, 1, 3, 2 and 3 of 3 | reported open | - | accepted: inlined, not a stint, as in #505 |

durnhal `splitPath @34` was the new fix row of the section of #472, with S 10.1. In three instrumented runs with this change it is 0.5. Its
690 ticks were inside the stint of `seekShot @107` (2519 to 5519), so the bytes read there were those of `seekShot`. durnhal
`think* @795`, a wrong call target that #472 accepted, is gone in the three runs as well.

**New rows with the decision fix.** One:

- brimwick `buildNavGrid @294` (type feedback, named access; 29, 1 of 3 runs): open to the match end, so step 3 of the rule makes it a
  fix. It costs nothing after the first ticks: a bot builds the grid once for its arena, on its first think, and nothing else calls the
  function. The drop itself is not new: it is at 59 in one run of #472 (easy) and, at `@313`, at 29 in one of the
  runs of skerrow on main, both back in the same window, and #352 had `@313` open in one run of ondrel. Whether a compile in flight ends after the drop decides if it is open.

**A bot decides the same.** The per-step checksums of PR #417's script are equal on main (0b2dd1d) and on the head, with the full state
and with the team's sight: 96 matches and 548 750 steps, digest `61d964bc...a052f5`; 96 matches and 615 328 steps, digest
`7acc2b1f...d35b63`. The heap tests pass with their limits unchanged, on Node 26.7.0 and on Node 24.

**Limits.** E is from one instrumented run where no other number is given. The matches are those of #505; another match can reach another
cold branch. The pins and the runs are of the local match: the online room's bots were not traced.

### The default tiers on the runner

On the first attempt of PR #132 (run 39014736086, job 117344361894: the checks
job, Node 22.23.3 on ubuntu-latest, the merge of 20d003c into 5820f16) the
scene check read the kite, no clear shot scene at 5440, 5440 and 5440 B a
think, the retreat scene at 96, 96 and 96 B, the press scene at 0, 256 and 0 B
and every other scene at 0 B. The rerun (job 117344842670) read 0 B everywhere
but the press scene's 256 B in round 2, which both attempts share. The failing
attempt was the faster one: the scene check took 3688 ms against 4896 ms, the
tools harness beside it 33.7 s against 63.0 s. Node 22's V8 12.4 runs without
Maglev unless asked, so its default tiers are Ignition, Sparkplug and Turbofan,
and 5440 B is 340 heap numbers of 16 B, about one per cell of the sight scan's
17 by 17 window.

Nothing reproduced that state locally (Apple silicon, Node 22.23.2, the scene
check on the unchanged test, 1 to 20 runs in each configuration below). V8
flags reach the workers only through `execArgv` in a project of the config
(Vitest 5.0.3 ignores `--execArgv` on the command line when the config has
projects), so each run used a scratch config of one forks project whose
`execArgv` is the flags, started from the repo root as `REPO=$PWD
G133_FLAGS='<flags>' npx vitest run --config <scratch config> --project bots
<test file> -t 'every scene'`, the test file being this one or, for the
unchanged test, a copy of the file before #133 beside it; PR #184 has the
config, which reads the repo root from `REPO`. Whole-worker tiers read what the
header says: with `--no-turbofan` (and the same with `--no-sparkplug` added, or
`--maglev --no-turbofan`) every scene reads 23 to 323 KB a think in all three
rounds, the kite scene 322544 B. A delay of the background compile,
`--concurrent-recompilation-delay=<ms>` (a job is installed no sooner than that
after it was queued), shows the mechanism but not the runner's figures. On the
unchanged test:

- 0 ms: every scene 0 B in 3 of 3 runs; 5 ms: the same but the press scene at
  32 to 48 B (under the bound) in 3 of 3.
- 10 ms: red in 20 of 20 runs (load average 25 to 35 on a shared machine): the
  press scene at 1040 to 1696 B, the engage stand scene at 368 to 2576 B, the
  kite step and deadlock stand scenes at 32 to 128 B. An earlier set of ten
  runs at lower load read red in 8.
- 15 ms: the press scene at 912 to 1696 B, the engage stand scene at 368 to
  1360 B, the kite step, deadlock stand and skerrow wait scenes at 32 B, a
  dozen scenes clean; 25 ms: the press scene at 1696 to 3424 B, the engage
  stand scene at 368 to 1360 B, the lumeth windup scene at 864 B, the kite step
  scene at 128 to 464 B, the path follow, escape press and lumeth escape scenes
  at 16 to 96 B, ten scenes clean; red in 3 of 3 runs each.
- 50 to 200 ms: most scenes at 16 B to 4 KB; 400 and 800 ms: the press and
  engage stand scenes at 44 and 36 KB, the kite scene at 64 and 127 KB.
- Controls at 25 ms: `--no-concurrent-recompilation` read 0 B in every scene in
  3 of 3 runs, `--no-use-osr` stayed red in 3 of 3, `--v8-pool-size=1` alone
  read 0 B in 3 of 3.

`--trace-opt --trace-deopt` at 25 ms shows why a delay hurts a whole scene:
each scene's frozen state deoptimises functions that an earlier scene's
feedback had optimised ("Insufficient type feedback", `updateRuns`, `move`,
`think`, `kiteStepInto`, `kiteDirectionInto`, `waitsFor`), 37 deopts in the
run, and every reoptimisation waits the delay again. The code a window measures
is then still a lower tier's until the job lands.

Pinning one function out of Turbofan (`--turbo-filter=-<fn>`, one run each; a
record of #184, when the check had 17 scenes, 23 after #302) gives no kite-only
state. `nearestSightCellIn`: the kite scene at 62224 B, the
retreat at 29232, the deadlock advance at 35616; `lineOfSight`: 6 to 175 KB in
15 scenes; `distanceInto`: 48 to 272 B in all 17; `steerTowardInto`: 176 B in
the path follow, kite and deadlock flee scenes; `seekShot`: 32 to 64 B in four
scenes; `clearShotWith`: 672 B in the two Lumeth ally scenes; `cellIndexAt`:
224 B in the two escape scenes; `move`: 16 to 32 B in all 17; `hypot2`,
`cellCenterInto` and `followPathInto`: 0 B (not on these paths, or inlined into
a caller that is still optimised). `--max-lazy` is no tier flag (it ignores
eager compilation hints at parse time) and was not run; `--no-opt` is
`--no-turbofan`.

The reading, likely and not proven: one function on the kite scene's scan path
(the 5440 B is one boxed double per cell, which `nearestSightCellIn` in a lower
tier, or one of its callees not inlined, would give) ran in Ignition or
Sparkplug through all three rounds because its Turbofan job, compiled on a
background thread, landed after them. The warm-up counts thinks; the job takes
wall time; the runner had three Vitest workers on four vCPUs, a fast main
thread next to a starved compile thread, and the lowest-round rule cannot
absorb a state that lasts all three rounds. No delay reproduced the runner's
figures (the delay stretches every job alike; the runner's state was one
scene), and no survey of other attempts was run.

Since #133 the check settles in the default tiers: after the warm-up it reads
windows of 600 thinks, measured as a round is, until one reads under the bound,
at most 20, then the three rounds. The settle decides nothing: the verdict is
still the lowest of the three rounds, and Maglev alone does not settle, since
its flags pin the compile timing. What the settle absorbs is a series that
falls, a tier-up that came late. It does not cure a series that stays flat
through the cap, which is a function that stays in a lower tier (or deoptimises
and waits its reoptimisation again and again); the check is then red, as
before, and the log line says which it was. The measure, at a 10 ms delay with
the settle (20 runs, load average 36 to 51 on a shared machine, the command
above with `--concurrent-recompilation-delay=10`): the press scene's series
fell to under the bound in 8 to 18 windows in 6 runs, all green, and stayed
flat through the 20 windows at 320 to 1312 B in 14 runs: in 2 of those the
series fell in the rounds just after the cap (rounds 32, 0, 0 B and 48, 48, 48
B, green), in 1 only the last round read low (1040, 1040, 48 B, green on the
lowest-round rule), and 11 were red. So the check was green in 9 of 20 against
0 of 20 on the unchanged test, not in all of them. At 15 ms (4 runs) 3 were
green, the red one flat through 20 windows, and at 25 ms (3 runs) the press
scene stayed flat through 20 windows in 3 of 3. For the record, at 10 ms with
the settle: `--no-concurrent-recompilation` was green in 10 of 10 runs (every
scene one window at 0 B, since nothing is delayed), `--no-use-osr` green in 3
of 10 (7 flat through the cap at 864 to 1248 B). A flag-pinned project was not
taken: the delay is a stress the runner does not show, and a pin would hide the
tier the users run.

A mutation that allocates on every think settles to the cap and stays red, in 3
of 3 runs each, on Node 22 in the default tiers: a six-double object kept in
`waitsFor` (168 B in the skerrow engage and wait scenes), a `{ slot, ex }`
object per slot in `updateRuns`, and a two-double cell centre object in the
sight scan (14328 to 17784 B in the kite, retreat and deadlock advance
scenes). The `{ slot, ex }` figures of #184, a record from when the check had
17 scenes (23 after #302): all 17 scenes red, 280 B in twelve and 200 B in
five, the whole red run 2.2 to 3.9 s locally against the 15 s timeout of the
file then. On the file after #302 (23 scenes, timeout 20 s) the same mutation
is red in 3 of 3 runs on Node 22, 200 to 360 B in every scene (PR #302), and
the whole red run takes 14.2 to 14.7 s on a Linux host with Node 22.23.3,
inside the timeout (the times are in the comment above the scene test; the file
before #302 read 14.3 to 14.6 s there). The clean tree read 0 B in all 17 scenes of #184 with
one settle window each, in every run without a delay, and on Node 26.7 the
Maglev project read 0 B in all 17 and its kite scene 16 B against 8 B with
`bestDistance` of the sight scan made a local; after #302 the clean tree reads
0 B in all 23 scenes, after #307 in all 26, after #475 in all 28 and after #476 in all 29 (Node 26.7.0, Maglev alone). The measured
loop is written out twice, word for word (the settle's and the rounds'),
because one copy in a loop over both read 80 B a think in 3 to 12 of the 17
scenes of #184 on the clean tree (a record, like the figures above): the loop
sat in another tier, as in the 144 B case of Testing.

On the runner (the three attempts of run 40339535608 of PR #184, the checks job
and both heap jobs, nine jobs) every scene settled in one window of 10 to 58 ms
and read 0 B, and the scene check took 4.8 to 6.9 s in the checks job.

Each scene's log line prints the settle windows and their wall time, then the
rounds: `kite, no clear shot: settle 5440, 5440, 0 (3 windows, 41 ms); 0, 0, 0
B per think`. That line is how a future failure says which state it was. A
series that falls but is still at or over the bound at the cap came late; the
cap is already the largest the rule allows (the smallest of 10 and 20 that is
at least twice the largest series seen), so such a failure is reported with its
series and not absorbed by a larger cap; a clean tree that needs more than 10
windows passes, and its log line is reported when seen. A series flat through
the cap did not tier up (a deopt loop, or a function V8 did not optimise), and
its bytes name the function by the pin figures above. The test cannot name a
tier itself: `%GetOptimizationStatus` needs `--allow-natives-syntax`, and V8's
code statistics are in `node:v8`, which the bots tests do not import.

## Aim

Lead moving targets using their current velocity; add a tier-dependent angular
error.

- Lead: with `D` the vector from shooter to target, `V` the target velocity and
  `s` the projectile speed, solve `a t^2 + b t + c = 0` with
  `a = V.V - s^2`, `b = 2 D.V`, `c = D.D`. The time is the positive root,
  `(b + sqrt(b^2 - 4ac)) / (-2a)` for `b >= 0` and `2c / (sqrt(b^2 - 4ac) - b)`
  otherwise, which avoids a cancelling subtraction. The aim point is the target
  position plus `V t`.
- Subject: the point the lead aims at is the acted target, except for a bolt
  pressed at an ally (kind 1 of the ally slots, never herself): that is aimed
  at the ally, led with the bolt's own speed, and the error is the same single
  draw, so the cadence is unchanged. R and F keep the acted enemy as the aim
  point, since an aim at her own centre is a zero-length vector.
- Held ally: the sim fires at the aim of the firing tick and Soothing Surge
  winds up for 18, so the bot holds the ally for every think of the windup in
  one integer field, `allyAim` (the ally's id, -1 for none; an integer in a
  field, never a double in a closure variable). The press sets it, a press on
  the tick that fires another cast (`windupLeft` 1) aims for that cast and then
  holds its own ally, the aim falls back to the acted target when the held ally
  dies, and the hold is cleared on a think with no cast in progress.
- Speed: the first top-level projectile of the ability winding up, or else of the
  ability pressed on this think, or else the nominal 20 m/s (no kit, or no
  projectile in it).
- Areas lead at the nominal speed, except a one-hit aim-placed area, whose lead
  offset is capped at half the area's radius (#187). An ability with no
  projectile (the Mire and Drowned Ground of Ondrel, Firecracker of Brimwick,
  Binding Sigil of Lumeth) is placed at the aim point, so the lead moves the
  point to where a target walking at 5.5 m/s would be after the flight of a
  20 m/s projectile. The question was whether a lead bounded by the area does
  better than the nominal one. A scratch copy of the head with the lead of an
  area ability changed (#165, and re-measured for #187) played seeded 2v2
  matches (normal tier, seeds 1 to 10, both arenas, not committed: it patches
  `aim`) and counted the pulses of the areas the casting bots placed that had an
  enemy inside. The #185 design has Ondrel and Brimwick as the casting bots
  against the four v1 kits, so Firecracker, its EX, the Mire and Drowned Ground
  are seen and Lumeth never casts:

  | Lead of an area ability        | Mire (r 2)         | Drowned Ground (r 4) | Firecracker (r 1.5) | Firecracker EX (r 2) |
  | ------------------------------ | ------------------ | -------------------- | ------------------- | -------------------- |
  | nominal 20 m/s (was built)     | 967 of 1246 (77.6) | 69 of 84 (82.1)      | 381 of 408 (93.4)   | 490 of 517 (94.8)    |
  | offset at most the radius      | 961 of 1241 (77.4) | 72 of 86 (83.7)      | 410 of 417 (98.3)   | 495 of 511 (96.9)    |
  | offset at most half the radius | 961 of 1241 (77.4) | 72 of 86 (83.7)      | 419 of 423 (99.1)   | 491 of 504 (97.4)    |
  | none (the target's own point)  | 961 of 1241 (77.4) | 72 of 86 (83.7)      | 416 of 421 (98.8)   | 491 of 504 (97.4)    |
  | doubled                        | 967 of 1246 (77.6) | 69 of 84 (82.1)      | 383 of 408 (93.9)   | 490 of 517 (94.8)    |

  Binding Sigil needs a set of its own, since Lumeth never casts in the #185
  one, so a second set "clean" leaves out every opponent with a one-hit aimed
  area and adds Lumeth as a casting bot (same seeds, tier and arenas):

  | Lead of an area ability        | Mire (r 2)       | Drowned Ground (r 4) | Firecracker (r 1.5) | Firecracker EX (r 2) | Binding Sigil (r 2) |
  | ------------------------------ | ---------------- | -------------------- | ------------------- | -------------------- | ------------------- |
  | nominal 20 m/s (was built)     | 567 of 804 (70.5) | 9 of 13 (69.2)      | 399 of 422 (94.5)   | 420 of 441 (95.2)    | 323 of 338 (95.6)   |
  | offset at most the radius      | 567 of 804 (70.5) | 9 of 13 (69.2)      | 411 of 418 (98.3)   | 419 of 430 (97.4)    | 325 of 337 (96.4)   |
  | offset at most half the radius | 567 of 804 (70.5) | 9 of 13 (69.2)      | 423 of 426 (99.3)   | 420 of 428 (98.1)    | 327 of 336 (97.3)   |
  | none (the target's own point)  | 567 of 804 (70.5) | 9 of 13 (69.2)      | 423 of 427 (99.1)   | 421 of 429 (98.1)    | 327 of 336 (97.3)   |
  | doubled                        | 567 of 804 (70.5) | 9 of 13 (69.2)      | 401 of 422 (95.0)   | 420 of 441 (95.2)    | 323 of 338 (95.6)   |

  The nominal lead is within a point of the best for the lingering areas (the
  Mire and Drowned Ground, which pulse three and five times): on the #185 set a
  cap at the radius reads 0.2 below it on the Mire and 1.6 above on Drowned
  Ground (77.6 against 77.4; 82.1 against 83.7), a cap at half the radius the
  same pair, and no lead identical, so a kit-derived lead would add arithmetic
  on doubles to `aim` (the boxing hazard of the Allocation section) for nothing,
  and the lingering areas stay nominal. The one-hit areas read the
  other way, and a cap gains on every one of the three: Firecracker 94.5 to 99.3
  on the clean set (93.4 to 99.1 on the #185 one), Firecracker EX 95.2 to 98.1
  and Binding Sigil 95.6 to 97.3. Half the radius is at least as good as the
  full radius on every one of the three (99.3 against 98.3, 98.1 against 97.4,
  97.3 against 96.4), so `AREA_LEAD_CAP_FRACTION` is 0.5. The cap applies only
  to an area with `placement.type === 'aim'` and `durationTicks <=
  intervalTicks` (the one-hit test of rules.md 2.7): a `self` or `ahead` area
  does not follow the aim point, so capping it would move the recorded aim, and
  the checksum, for no gain (see the identity harness of Testing). The cap is
  measured from the target's position, plain radius and not radius plus
  `CHAMPION_RADIUS`; the lead offset is `min(nominal offset, cap)`, applied
  after the lead and before the error turn. The shares are over different
  matches, the bots' own lead changing what they face, and the first figure of
  each cell moves by a few pulses with the seeds (an earlier scratch on the same
  design read 938 of 1189 for the nominal Mire, and 932 of 1185 in the #185
  table). The measurement passed the #187 abort gate: all three one-hit areas
  gained on the re-measure, so the cap was built.
  `packages/bots/test/area-lead.test.ts` pins the built behaviour with the sim
  as the oracle: the bot and an enemy strafing at full speed, five of five
  pulses of Drowned Ground at 6 m and two of three of the Mire at 7 m on the
  first area (the lingering areas unchanged), one of one Firecracker pulse at
  9 m and one of one Binding Sigil pulse at 10 m (the capped areas); the lead
  dropped reads 0 of 1 on both capped pins and 2 of 5 and 1 of 3 on the
  lingering ones, doubled 0 of 3 on the Mire. The six-kit set of the
  reference-chain test of `bot.test.ts` adds the 16 and 24 m/s of Undertow and
  Flash Powder to the speeds the aim is compared at, and the areas of the six
  kits to the casts the cap is resolved from.
- Fused areas (#307): `fuseTicks` is not read. Ysmeer's Falling Star and Supernova are one-hit
  aim-placed areas (duration 1, interval 1), so the cap of #187 applies to them as to Firecracker: the
  aim is the target's position plus an offset of at most half the radius, 1 m for the star and
  1.75 m for Supernova, and the lead stays the nominal 20 m/s. During the fuse (45 and 90 ticks) a
  target walking at 5.5 m/s covers 4.1 and 8.25 m, so a target that stands is hit (the scene of
  `ysmeer.test.ts`: 20 damage exactly 45 ticks after the cast fires) and a target that walks leaves
  the area. A bot that leads for the fuse is not built, and the gap is accepted: how her stars land on
  a moving target is measured in "Fused areas on moving targets" below (#335).
- Fallback: aim at the target when `c = 0`, `a >= 0` (the target is at least as
  fast as the projectile) or `t` is not finite.
- Error: the vector to the aim point turns by `2 atan(u)` with the rational
  form `cos = (1 - u^2) / (1 + u^2)`, `sin = 2u / (1 + u^2)`, so no
  trigonometry runs. `u` is drawn uniformly from `[-T, T]` and redrawn every 15
  ticks while the bot has a target.
- Rounding: `Math.round(v * 100) + 0` gives whole centimetres and never `-0`.
- Order of draws: within a think the aim draw comes first, then the dodge coins
  in projectile index order (see Dodge); the aim draw is the one made when the
  held error is redrawn, so a coin shifts the next redraw to the next value.
- Override: an escape press with a teleport or dash landing replaces the aim
  with the landing's (see Openers and escapes), after the draw, the lead and the
  subject have run, so the cadence of `u` is the one of a think that does not
  escape, and a Glide pressed on the tick an ally-aimed Soothing Surge fires
  still aims at its landing.

### Fused areas on moving targets (#335)

Nothing here changes a bot: no file under `packages/bots/src` or `packages/sim/src` changed for it.
The question was how Ysmeer's fused areas land on a target that moves, and whether the aim needs a lead
over the fuse (see Fused areas above).

Reproduce it with the tool as it is, which plays with full vision: `playFuseMatch` runs its own match loop and
calls `bot.think(state)` with no sight, so every bot sees the whole arena, whatever the harness does. When the
harness gives the bots the sight of F6 (#454, in `playSpec`), this command still plays with full vision.
Re-measuring under sight needs the tool to pass each team's `teamSight` to `think` (or to be built on
`playSpec`); the table below is a full-vision one, and so is the output of the command until the tool changes:

```
node --experimental-strip-types --import ./tools/balance/register.ts tools/balance/fuse-run.ts --mode 2v2
node --experimental-strip-types --import ./tools/balance/register.ts tools/balance/fuse-run.ts --mode 3v3
```

`--seeds N`, `--arena <id>` and `--vs <kit>` narrow it, and `--casts <file>` writes every cast as JSON.
The tool is `tools/balance/fuse.ts` (a watch of the events of a match, pure) and `fuse-run.ts` (the CLI);
`fuse.test.ts` and `fuse-run.test.ts` test them. The two runs above took 1119 s and 1396 s on the shared
6-core host with a load average of 4 to 35 (`uptime`), which is why a quick look wants `--seeds`.

Sample. The bots and sim sources of `7171030` (main when the work began; the tool is the only change on
top of it, at `740eaa9`), the nine kits, the energy orb on, every bot at the normal tier. The matches are
the ones of the committed balance block with Ysmeer as X or Y, the schedule's own seeds: 4704 matches in
2v2 (56 configs, seeds 1 to 28, three arenas) and 4032 in 3v3 (336 configs, seeds 1 to 4, three arenas),
8736 in all. The matches where she is only a fill are not played. 112 699 fused areas pulsed (56 202 in
2v2, 56 497 in 3v3); 3271 of them were aimed at a target that had died in the fuse, before the pulse, and
are left out of the rates (a pulse that kills its target is a hit and stays in), and 3198 never pulsed
because the round ended in the fuse. The 109 428 left are 54 346 Falling Stars, 54 288 EX Falling Stars
and 794 Supernovas.

The target of a cast is the enemy nearest to the centre of the area when it spawns (the tick the cast
fires). Its speed is the distance it covered over the 10 ticks before that tick, per second: moving
is 2.75 m/s or more (half the walking speed of 5.5 m/s; dashes and knockbacks count), stationary is
under 0.5 m/s, and the 0.5 to 2.75 band in between is slow. A hit is the target inside the area when
it pulses. The thresholds were fixed before the full runs.

| Ability | Target | Casts | Hits | Hit % | Lead hits | Lead hit % | Lost damage | Mean distance m |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Falling Star | moving | 18196 | 13183 | 72.4 | 8515 | 46.8 | 100260 | 2.0 |
| Falling Star | slow | 10299 | 8857 | 86.0 | 9001 | 87.4 | 28840 | 1.5 |
| Falling Star | stationary | 25851 | 24092 | 93.2 | 24461 | 94.6 | 35180 | 1.0 |
| Falling Star EX | moving | 14648 | 10630 | 72.6 | 10277 | 70.2 | 80360 | 2.4 |
| Falling Star EX | slow | 10251 | 8892 | 86.7 | 9312 | 90.8 | 27180 | 1.7 |
| Falling Star EX | stationary | 29389 | 27910 | 95.0 | 28461 | 96.8 | 29580 | 1.0 |
| Supernova | moving | 198 | 111 | 56.1 | 90 | 45.5 | 4785 | 3.8 |
| Supernova | slow | 139 | 114 | 82.0 | 112 | 80.6 | 1375 | 2.3 |
| Supernova | stationary | 457 | 432 | 94.5 | 436 | 95.4 | 1375 | 1.4 |

Both modes together (the table adds the rows of the two runs). By mode the moving Falling Star hits 73.0%
in 2v2 and 71.8% in 3v3, the EX 71.3% and 73.8%, Supernova 45.8% (72 casts) and 61.9% (126); the
stationary ones 93.0% and 93.4%, 95.7% and 94.3%, 94.3% and 94.6%. By arena the moving rate of all three
abilities is 73.1% on arena01, 68.9% on arena02 and 75.8% on arena03 against 92.9%, 94.4% and 95.2%
stationary. "Lost damage" is the nominal
damage (20 or 55) of the casts that missed their target. "Lead hits" is a model, not a bot: the same
cast with its centre placed where the target would stand at the pulse if it kept the velocity of the 10
ticks before the cast (inside the aim range of the slot, with no aim error); the casts it would have hit.

Reading.

- The fuse costs a moving target's hits: all three abilities together hit 72.4% of the moving targets
  (23 924 of 33 042) against 94.1% of the standing ones (52 434 of 55 697) and 86.3% of the slow ones.
  Moving targets are 30% of the casts counted. Supernova, with 198 moving casts, is the worst at 56.1%, and is
  also the rarest: its 794 casts are 0.7% of the ones counted.
- The damage lost is small. The misses on moving targets would have done 185 405 damage against the
  5 696 606 she dealt in the sample: 3.2% of her damage plus the misses (3.4% in 2v2, 2.9% in 3v3), and
  5.1% for the misses on every target. If every moving cast hit as often as a standing one, which no
  lead could reach (a target changes course inside 45 to 90 ticks), she would deal 145 304 more, 2.6% of what she
  dealt. The stun of Supernova and of the EX star, which would have followed a hit, is not in the number.
- A straight lead is not the answer. It would have hit 46.8% of the moving Falling Stars where the
  present aim hits 72.4%: the 10 ticks of velocity say little about where a target is 45 ticks later
  (a bot turns and stops). In damage it would win 98 060 on the misses it covers and lose 199 635
  on the hits it would turn into misses, a net loss of 101 575, 1.8% of her damage. Only the EX star comes
  near it (the lead hits 70.2% of the moving ones, the present aim 72.6%). A lead that pays needs a better predictor than the velocity (the
  path of the target's own bot, its intent), and that is a design of its own, not a line in `aim`.

Decision: the gap is accepted, and no fuse-aware lead is built. It was checked again on the figures
above, after the count of a pulse that kills its target was corrected (the first count left those casts
out as dead and read every hit rate low, by 1 to 18 points): the damage lost to the misses does not change,
since a killing pulse is a hit and loses nothing, and a lead loses more than before. The reasons, in order:
the damage it could recover is at most 2.6% of hers, and a straight lead loses more than it wins; the predictor it needs is,
by this estimate, larger than size M (a model of the other bot's movement or a probe of it, a new aim path with its own
allocation and determinism tests, and a nine-kit block of 39 312 matches that took 7511.9 s to play on
a loaded host with full vision for #327, and 11789.5 s with the sight for the committed block of #454);
and Ysmeer already wins 72.9% of her matches in the committed block, played with the sight (70.5% in the
full-vision block of #327; the third kit, above the band of 40 to 60), so a stronger Falling Star moves her the wrong way. What would reopen it: Ysmeer
falling below the band after a kit change (a balance batch would then tune the kit first), or a
measurement with the sight of F6, which changes whom a bot aims at and how often it sees the target it
casts at, and may show a different moving-target rate: make the tool pass each team's `teamSight` to
`think`, run the command above and read the table against this one.

## Difficulty tiers

Easy, normal, hard. They differ in reaction delay (ticks between a change in
the world and a change in intent), cast delay, aim error, and dodge probability.
The cast delay is read as a reaction delay: the ticks between a change in the
world (the target enters an ability's reach with a clear shot) and the press. It
is half the reaction delay, rounded up.

| Tier   | Reaction delay | Cast delay | Aim error (largest) | T (`tan` of half the error) | Dodge probability |
| ------ | -------------- | ---------- | ------------------- | --------------------------- | ----------------- |
| easy | 30 ticks | 15 thinks | 12 degrees | 0.10510423526567646 | 0.25 |
| normal | 15 ticks | 8 thinks | 6 degrees | 0.0524077792830412 | 0.5 |
| hard | 6 ticks | 3 thinks | 2 degrees | 0.017455064928217585 | 0.75 |

The dodge probability is the chance of the coin drawn once for a projectile (see
Dodge), and the reaction of a dodge is the cast delay; profiles and scores are
the same for
every tier. The delay is a ring of `delay` records: the bot decides on the
current state every tick, stores the decision, and acts on the one it stored
`delay` ticks earlier. Movement and aim use the current positions.

## Determinism

Bots need to repeat only within one process. The bot owns its PRNG (mulberry32,
seeded from `seed`), and `think` is a pure function of the state plus the bot's
private state. A bot keeps no module-level state, iterates arrays in index
order, never reads the wall clock or `Math.random`, never reads or writes
`state.rng`, never mutates the state, adds no random draw for casting (the bot's
rng has two uses, the aim
draw and the dodge's coin), and stores copies of numbers and ids
rather than references into the state. The sight record that `think(state, sight)` takes
(see API) is an argument of one think: it is read there, never written and never kept, so
the bot's output is a pure function of the state, the record and the bot's private state. The
memory of a bot under fog (see Fog of war: the memory and the search) is private state; `think`
stays a pure function of the state and that state: the memory is written from the state and the
record of the think and the arena's spawn points, ages by `state.tick`, and is never read from the
clock, a counter of calls or an unmarked enemy. What drops a place from it (#439) is the position
and life of the bot's own side and the arena's obstacles.
The exceptions are three references the
bot
keeps for identity checks, each rebuilt when the object it was built from is
another
one: `state.arena` (the navigation grid and the path follower stay while it is
the
same object; a new arena object, for example from `cloneState` each tick,
rebuilds
the grid and resets the follower, so such a caller pays a rebuild every tick),
the
same arena for the obstacle table of the shot test (see Allocation), and the kit
object found in `state.kits` together with the champion id (the kit cache). The
caches are per bot and a kit or an arena mutated in place is not supported.
The tier table and each tier are frozen and readonly. Decisions use only
`+ - * /`, comparisons, `sqrt`, `abs`, `min`, `max`, `floor`, `ceil`, `round`,
`imul`,
the sim's public exports, the arithmetic of the landing below and `hypot2` of
`packages/bots/src/hypot.ts`, which gives the
bits `Math.hypot` gives (see Allocation). Bots do not use the sim's `dmath`.
Lint
bans `Date`, `performance`, `Math.random`, `Date.now` and `performance.now` in
bots source (the sim's transcendental-math ban is not copied: bots output is not
promised bit-identical across platforms); review enforces the rest.

The landing of an escape teleport copies the sim's arithmetic operation for operation: `fireFrom`
and the teleport case of cast.ts and `direction` of geometry.ts (a divide by the larger axis, one
`sqrt`, `+ 0`). It uses only `+ - * /`, `sqrt`, `abs`, `max` and `min`, so it is allowed here, and a
differential test compares it with the sim's teleport end bit for bit. Normalising with `hypot2`
instead gives other bits for some aims, which that test catches.

Bot output is not promised to be bit-identical across platforms, so no checksum
fixture of a bot-driven match is committed (batch #32 decision 1). A recorded
match replays exactly from its input stream.

## Not built yet

- A full match to matchEnd in the headless runs of the first three kits: they run
  a fixed 3600 ticks of free play, and only Lumeth's four seeded runs, the 18
  cells of Ondrel and Brimwick and the 12 of Durnhal and the one each of Wrenna and Ysmeer play to the end (see Testing). A 3v3 with the six
  kits is not played in a bots test either; the balance report plays 3v3s over
  the six (`balance.md` section 5.9, #189).
- A fuse-aware lead (#307, decided in #335): the aim ignores `fuseTicks`, so the Falling Star and
  Supernova land where the target is (plus the capped offset) and not where it will be 0.75 or 1.5 s
  later. It is measured and the gap is accepted, not built: over 8736 harness matches (full vision, the
  orb on) the Falling Star hits 72.4% of moving targets and 93.2% of standing ones, the EX star 72.6% and
  95.0%, Supernova 56.1% (198 casts) and 94.5%; the misses on moving targets are 3.2% of her damage, a
  lead that hit as often as on a standing target would add at most 2.6%, and a straight lead on the
  velocity of the last 10 ticks loses more than it wins (see Fused areas on moving targets, under Aim).
  A better predictor of the target's path would be a later package, larger than size M, with a bot
  behaviour change and so a new nine-kit balance block, and it is not planned: she already wins 72.9% in
  the committed block (played with the sight, #454; 70.5% in the full-vision block of #327). Run the measurement again under the sight of F6 (#454), since it changes
  whom a bot aims at; the tool plays full vision whatever the harness does, so it needs to pass each team's
  `teamSight` to `think` first. The bigger gap #307 found, that in every match with flow it measured her
  bot never reached 100 energy (the most was 80), was measured again with the energy orb on for #317,
  and it is corrected there: her ultimate fires in 1.6% of her 2v2 matches and 13.9% of her 3v3
  ones (see Testing, the rules of #307, and
  [balance.md](../design/balance.md#3-the-method), "Ultimates").
- A kit-derived speed for the areas: the lead uses the nominal 20 m/s for every
  area (the one-hit aimed ones cap the offset, #187; see Aim). The lingering
  areas stay nominal because their pulses walk the circle over the whole
  duration, so the nominal lead measured within a point of the best (see Aim).
  Beyond the cap, no per-area speed is derived from the kit.
- Local steering around champions (the dodge ignores them), and ally logic
  beyond Lumeth's ally slots (peeling for an ally).
  Dodging an area is not built either; the dodge is built for projectiles (see
  Dodge).
- The rest of Lumeth's ally play: staying within 8 m of an ally (the roster's
  leash), her M1 finisher on an enemy at 10 health or less, and the EX variants
  of M2 and R. Abilities that land on allies or on the caster that no rule
  presses (Hargrim Q), and the rest of the roster's bot sketches: a target
  choice by lowest health (the target is the nearest enemy), and per-slot
  finishers (the one finisher is the rule above).
- More of the search than #409 and #439 (see Fog of war: the memory and the search): the search goes
  to one remembered place, the nearest one not seen empty, and does not sweep several; a place is
  dropped on a think that searches (not on one that walks to the orb or fights); a bot that searches
  dodges but does not press or aim; the spawn points are the only guess about an enemy that was never
  seen; and the 300 ticks and the 30-tick projection are starting values, not measured.
- More of the exploration than #460 (see Fog of war: the exploration): a bot with nothing to search
  walks round the arena's centre, one way for each team, and does not look for the places its team does
  not see (the first build did, and stepped back and forth); it has no memory of where it has been, so
  a pair of equal speed on a layout with two obstacles in the circle is not proved to meet, only
  replayed on the three arenas' end circles; the retreat hold is a flat 60 thinks, inside a range
  measured on the 254 replays (0, 20, 60 and 120 thinks: 1 budget hit at 0, none at the others; see Fog of
  war: the exploration), not tuned within it; and the balance block of docs/design/balance.md is not regenerated for it (the behaviour
  batch's regeneration does that), so it still lists the 253 matches the exploration ends.
- A dash away from the target for Hargrim (Rush away): the dash hold leaves Rush unpressed on an
  escape think. Glide, Reed Step, Bulwark Charge and Skerrow's Lunge away, base and EX (#475), are
  built, see Openers and escapes.
- More of the orb than the contest of #225 and its walk from the warning (#437; see The energy
  orb): no per-champion or per-profile orb rule (the rule is generic), no
  hysteresis on the threat test (a ranged bot that kites across its reach flips the
  contest on and off, measured there), no path length for "closer" (the centre
  distance to the orb point decides, not the distance a bot would walk around a pillar), and no
  handover of the orb (the nearest ally is the only one that walks, #476; when it is stopped
  by an enemy in its reach the others do not take over).

## Testing

Bot-versus-bot headless matches are integration tests: invariants must hold, and
no `NaN` may appear. The headless test runs a 2v2 match of four bots on arena 1
for 3600 ticks with a mix of tiers, checks the sim invariants and the input
rules every tick, and checks that `think` leaves the state's checksum unchanged.
A second headless run puts a mirror 2v2 (Hargrim and Quillon on both teams)
through the same checks, once on the bots-local test kits in
`packages/bots/test/kits.ts` and once on the shipped kits
`data/kits/hargrim.json` and `quillon.json`, with a press oracle: every press is
checked on the state the bot thought on against a literal band and clearance
table of the kit set (written from the kit files, not from src, and worked out
again from the files by a test, since the run presses only some slots), the
acted target, line of sight and a clear shot of the ability's width (none for a
melee arc), the cooldown, the energy, stun, silence, root with a dash and the
windup, and afterwards the sim must have started that cast, or a death, a stun,
a silence or a root explains why not. The opener rows are the literal band with
no margin (Rush [4, 5], Chain Hook [4, 7], Lunge [5, 6]) and the motion of the
target by the oracle's own sign. An escape row has no band and no shot: the
oracle checks the trigger (a retreat within 6 m, or a kite inside the literal
rangeMin of the champion; for Lumeth the literal 3 m of any intent but idle, a
table of its own), and for a teleport its own first-of-five landing, found by
casting the slot on a clone of the state, checked with `hasLineOfSight` and the
clearance of the cell centre: the aim of the press must be that landing's and
the sim must put the champion on it, unless a champion ahead of it in the step's
turn order (a lower id) walked in that step, or a champion died before the
caster's cast (a melee arc of a champion ahead kills one with a higher id
without moving): the teleport pushes its end out of every other champion where
that champion stands at the caster's turn, and the oracle's clone, which gives
no other champion an input, sees them standing. Then the end must equal, bit for
bit, the teleport end of a clone of the state the bot thought on stepped with
the inputs of the champions ahead and the caster's press, and a champion ahead
must have moved or some champion died: the oracle models the walks and the
deaths that land before the cast and nothing else (#146; the deaths of a higher
id were added in #165 after the review of #182 found that the first form looked
only at the champions with a lower id, so an arc of a champion ahead that killed
a champion behind the caster, whose body the landing depended on, failed it;
`escape-oracle.test.ts` pins it on a hand-built state, with a fixture champion
whose M1 is an arc with no windup). The bot models neither the walks nor the
deaths ahead of it; its landing search ignores champions. Hush Ward is pressed
only when Skip is not ready or has no landing. A direction whose raw point, the
one the teleport aims at before the sim's collision pushes a champion off a
wall, is not a free cell is skipped too, as the bot does: a match played to its
end has a Skip that ends 2 cm inside the south wall, which the sim pushes clear
and the bot passes over. Lumeth's rows are Lantern Burst (an escape row), Glide
(a dash row: the oracle's own first-of-five 4 m dash landing, a free cell and a
path `oracleSegmentViolates` finds clean, the aim equal to it, a `dashStarted`
in that direction after the step, and E not ready), Binding Sigil (the kit band
less the margin, a clear shot of 0.5, and the oracle's own check that the target
is within 6 m of an alive ally of hers), Mend Bolt (its enemy band, or an ally
row when an ally qualifies) and the ally rows of Soothing Surge, Aegis Veil and
Dawnbloom, which have no enemy band: a press of them needs an ally. An ally row
is written from the kit (a reach of the bolt's speed times its lifetime, or an
area's radius plus 0.5, less the margin of 1 m; a need of 10, 14, 30 and 30; a
shot width of 0.35 and 0.5), and a table test works every literal out from
`lumeth.json` again, so a change to the kit fails it. The oracle's own scan
(alive, on her team, not herself for a bolt, missing at least the need and, for
a heal row, at least the need in its `recoverable` band (a shield reads the
health missing alone), in reach, a clear shot for a bolt) picks the ally with
the lowest health fraction, the lower id on a tie. A press with no ally that
qualifies fails the run, and a bolt press must be aimed within 12.1 degrees (the
widest tier error, 12, and the whole centimetres) of the lead point at that
ally, unless a cast in progress fires on that tick. The EX variants of M2 and R
have no row and fail the run. The ultimates of Skerrow and Brimwick pass only
for a target at 40 or 55 health or less (the damage F does, written from each
kit file), or one the oracle finds cornered by its own walk of the five points.
The dash rows (Rush, EX Rush, Hargrim's ultimate) fail a press on an
escape think (the dash escapes, Lunge and, since #475, the EX Lunge among them, have a row
with a landing instead), and Quiet Dart's row fails a press at a target the oracle finds with
no escape ready (its own table of escape slots, a cooldown of at most 1, no stun
or silence). A tally (`tallyTeleports` in the test helpers) counts the escape
teleports of the runs (a press with a landing) apart from every other teleport
(Reaper's Dance), each with its blocked count: every escape teleport must be
reported unblocked, and Reaper's Dance may be blocked legitimately. The run must
end with a death from a cast, every champion must start a cast, and one cast
must be an EX. The seeds are 101 to 104, the match seed 7 and the tiers easy,
normal, hard, normal; they are pinned, and a miss after a change to the bots,
the sim or the Node version is governed by batch #53 decision 8.3. The ultimate
has its own pinned run: the 2v2 ends its fights by tick 700 with the energy bar
at 75 at most, and 9000 matches of it on the shipped kits gave no F cast, so a
3v3 of Hargrim and two Quillons a side, seeds 101 to 106 at the hard tier, runs
through the same checks and must start an F (decision 8 of #63 allows a separate
set for this alone; it needed another size of match). Since the bots dodge
(#137) the run is a declared start edit (decision 4 of batch #134): every
champion starts at 75 energy, because no seed set reached an F by landing hits
alone. Four (test kits) and five (shipped kits) of the six press F, and with the
reserve dropped none does, so the energy reserve is still what lets it fire. A
free-play run of the same 3v3 on the shipped kits, seeds 738 to 743 with no
start edit (648 to 653 until #213), pins the turn-order model above: on tick 541
champion 2's Skip ends 0.08 m from the standing landing because a champion ahead
of it in the turn order walked first.
A Skerrow 2v2 pins the Skerrow profile: Skerrow and Quillon against Hargrim and
Quillon on the shipped kits in free play, seeds 101 to 104, every bot on normal,
match seed 7; a team is eliminated by tick 3600 (a round is 5400 ticks in match
flow, which would decide the same way), Skerrow starts a Lunge, every press
passes the oracle and no bot stalls for more than 120 ticks. Hargrim and Lumeth
against Hargrim and Quillon on the four shipped kits (seeds 101 to 104, normal,
match seed 7, 3600 ticks) run the same checks, with two runs that declare a
start edit because her escape never fires in free play: the enemy Hargrim 2 m
east of her on tick 0, once with Lantern Burst ready (it is pressed) and once
with it on cooldown (Glide is pressed, and the oracle checks its landing and the
dash the sim starts). The same match with a start edit declared in the test,
Skerrow at 100 energy and both enemies at 40 health, runs the oracle's F row on
a real press: Skerrow starts Reaper's Dance, the tally counts a teleport of it
apart, the escape teleports are exactly 2 and none is blocked. One run only,
with the seeds above (a miss is governed by decision 8.3 of batch #53; the
declared fallback is Skerrow against a Quillon at 40 health, the other two dead,
9 m apart). `reaper.test.ts` also blocks it: a target at 40 health steps behind
the pillar of arena 1 during F's 18 tick windup, the sim fires toward the
current aim, reports the teleport blocked, Skerrow stays where the cast began,
and the tally counts it apart with no blocked escape. A shadow-edge test on
arena 1 pins that a position where the centre line is clear and a shifted line
hits the pillar gets no press and is not chosen as a sight cell. The determinism
test runs the same match twice, and two matches stepped in turn, on the test
kits and on the shipped kits (the second one interleaved with a match on the
test kits), and compares input streams and final checksums in memory; a Skerrow
2v2 block does the same on the shipped kits, interleaved with a match on the
test kits and against another match seed, each with the guard of one distinct
record per bot per tick. See [testing](testing.md).

The rules have their own pins on frozen states of the shipped kits
(`openers.test.ts`, `escapes.test.ts`, `reserve.test.ts`, `reaper.test.ts`, with
the scenes of `scenes.ts`), each tied to a mutation that turns it red: the bands
of Rush and Lunge (and the derived dash band), the motion tests of Chain Hook
and Snare Orb, the trigger of an escape (6 m inclusive, the kite clause), the
order of an escape against F, the landing order and its line of sight (a pillar
skips a direction, a low wall does not), the boxed-in Hush Ward, the draw
cadence across an escape press, the reach and condition clauses of the reserve,
the wide-ultimate stand and the hold of Reaper's Dance. A differential test
compares the landing with the sim's teleport end bit for bit over 2000 seeded
aims. The rules of #98 have theirs: `escapes.test.ts` pins the dash hold (Rush at
4.5 m and Hargrim's ultimate on a retreat are not pressed, and Lunge at 5.5 m is
pressed away from the target, not toward it; they are pressed on a think that is no
escape think; two edited kits of Hargrim tell the base flag from the EX flag), `openers.test.ts`
Quiet Dart (Q at a Quillon with Skip or Hush Ward ready, M2 with both cooling
down, at a cooldown of 1 and of 2, at a silenced and at a stunned Quillon, Q at
a Hargrim with Iron Hide ready, M2 at a champion with no rule) and
`wait.test.ts` the wait (a stand at 6, 7 and 8 m and not at 5.95 or 8.05, at a
cooldown of 2 and 90 and not at 0, 1 or 91, no stand behind the pillar, none for
a Hargrim, none on a retreat). Mutations that turn each red: the dash hold
dropped, read from the base flag only or the EX flag only; the Quiet Dart
condition dropped, inverted, ignoring silence, ignoring stun, with a cooldown
test of below 1 or at most 2, and never worked out; each edge of the wait moved
past the pin (the band at 5.9, 6.05, 7.95 and 8.1, the cooldown bounds at 1, 3,
89 and 91, each comparison made strict) and the clear shot dropped; the tally
counting every teleport and every block.

The rules of #438 (Lunge away): `escapes.test.ts` pins it with Vanish Step cooling
down (aimed 6 m straight away with no aim error on the easy tier; with 50 energy it
was the base Lunge with no SHIFT until #475, below), after Vanish Step (R when both are ready), not with its own
cooldown running, on the trigger (6 m inclusive, not 6.05 m, not at a healthy
Skerrow), the first free direction (+45 before -45 behind a wall, a low wall that
only a teleport crosses, along the wall when cornered at the west edge), not boxed in
at the corner nor rooted, and the sim's dash
(it starts away from the target and ends 6 m off, 10 m from it); `profile.test.ts`
pins the escape order. The press oracle has the row (`skerrow:SPACE`, a dash of 6
with Vanish Step before it). The cells with Skerrow in `ondrel.test.ts` and
`durnhal.test.ts` leave the dash-escape count (6 cells where there were 8), and the
Durnhal against Skerrow cell on arena02 is measured again (2674 ticks, a longest
round of 857; the cell figures of the Skerrow cells are records and stand unless a cell fails
its term, see #475 below). Mutations that turn each red: Lunge before Vanish Step, the path of a
dash read as a line of sight, the landing not required, Lunge no escape, and the root ignored
(a mutation of #438, "the escape press an EX variant with the energy for it", is the behaviour
since #475 and is no mutation any more).

The rules of #475 (EX Lunge away): `escapes.test.ts` pins the EX Lunge with 50 energy and at
exactly 25 (aimed 8 m straight away, with SHIFT) and the base Lunge at 24 and at 0 energy (6 m,
no SHIFT); the base Lunge while Reaper's Dance holds the energy back (100 energy, F ready, the
target low and in reach: the reserve of `exFor`) and the EX Lunge with the same energy and F
cooling down; the landing search with the EX range (at (-7, 0) with the target 3 m east the base
Lunge ends at (-13, 0), the EX one 8 m straight away would end outside the arena, so the +45
degree direction is taken: aim (-1266, -566)); the fall back to the base Lunge, with its own 6 m landing
check, when the five EX ends are blocked by pillars and the base ends are free (at 50 energy the press
is the base one, aimed 6 m west; red on 0272ee7, which skipped the slot), and no press when the
five 6 m ends are blocked as well. Three fail on main (`chooseEscape` wrote `choice.ex = false`: the EX
press, the free half of the reserve test and the 8 m landing search, run against main's
`packages/bots/src`); the 24 and 0 energy test, the fall back and the no press pass there (main presses
the base Lunge and checks its landing) and pin the gate and the fall back. The
press oracle has the EX row (`skerrow:SPACE:ex`, a dash of 8 with Vanish Step before it, found by the
same first-of-five search), and fails a base press on an escape think with 25 to 74 energy for a row
with an EX twin (the variant was due), unless the oracle's own search finds no 8 m landing: then
the base press, with its own landing, is the valid one. Mutations, each applied alone to `escape.ts` or `casting.ts`
and run against `escapes.test.ts`: `choice.ex = false` (3 red: the EX press, the held-energy test and the
landing test), `exFor` not read (3), the reserve left out of `exFor` (1, the held-energy test), the EX
choice searched with the base range (4), the fall back dropped, the slot skipped when the EX landing fails (1, the fall back test),
the fall back pressed without the base landing check (3, the no press test among them), the fall
back kept as the EX press (1), and the energy test dropped from `exFor` (10, the 24 and 0
energy test among them). The EX path is new on a think, so the heap check has a scene for it
(`skerrow ex lunge away`, 0 B a think on Node 24 and Node 26.7.0, both projects; a 26-element
array built in the EX branch of `chooseEscape` reads 256 B in that scene and 0 B in the 26 others
that were there then), and the fall back, a second landing search in the same think, has one of its
own (`skerrow ex lunge away, no 8 m landing`: a pillar on each of the five 8 m ends, 0 B on both
tiers; with the slot skipped instead of the fall back it reads no press and the scene is red).
What moved: of the full-vision digests of `tools/balance/harness.test.ts` the one with a Skerrow (the 3v3 on
arena02, seed 4) goes from 973b51cd7f85087f to cfce4144fa7d8160 (full vision, so #478 leaves it as it
is: the merged head plays cfce4144fa7d8160), and the two 2v2 digests without one stand. The nearer ally rule
of #476 does not move it again on top of that: the head with both plays cfce4144fa7d8160 (it had moved it alone, from
973b51cd7f85087f to 31b30dd852a22a64, on the head of #476 before #475).
Over 96 seeded matches (both modes, the 8 pairings of kit i against kit i+1 of the nine harness
kits, the three arenas, seeds 1 and 2; the digest script of #417), the 72 without a Skerrow have the
same per-step checksums on main and on this change (426 462 steps, digest fd5373903fd2...f0e8d40)
and 5 of the 24 with one move; the first diff is the 3v3 Quillon against Skerrow on arena03, seed 1, at
tick 433, where champion 3 (Skerrow, 22 health, 45 energy, retreating) presses SPACE with SHIFT aimed
8 m off, (2.18, -6.54), and main presses the base Lunge aimed 6 m off, (8.71, 4.65).
Played again on the merged head (main 8ac846d with #478 in): the script plays no sight record, and the
exploration of #460 is a fog branch, so nothing of it is read there; the 72 without a Skerrow are the
same on main (8ac846d) and on the merged head (the same digest, fd5373903fd2...f0e8d40, and the same line
for each match), and the digest of all 96 is b0262d38c7cd...aa5db on the merged head, the value it had
before the merge, against ab67ac5acc11...7132e on main (510 313 steps against 510 338). The decision 9
case under sight (3v3 Skerrow v Wrenna, arena01, seed 2) with #478 in still presses the base Lunge at
tick 501.
Brimwick against Skerrow on arena02 (`brimwick.test.ts`) is re-recorded from the code on the merged head
(#478 in), 2907 and 760 (the end tick and the longest ordinary round; 3056 and 836 before). That is #475 refreshing a
stale record on main, not a move of #475: main before it (8ac846d) already plays 2907 and 760, so the
record of 3056 and 836 had gone stale before, and the term follows the code, 800 where it was 900. The nearer
ally rule of #476 leaves the cell as it is (the head with #476 merged in plays 2907 and 760 as well, in rounds of
727, 703 and 760). Round 0 of this change had recorded 4282 and 1265 for it (a longest round of 1265 ticks against 900), a figure the code of the
head before the merge (14daaeb) no longer plays (when it was written the code was round 0's, before the
fall back of decision 9): the cell plays 2907 and 760 on that head, on the merged head and on main (8ac846d)
alike, and its neighbour, Brimwick against Skerrow on arena01, plays 3415 and 1271 on all three (inside its
term of 1300, so it stands as a record). The press of the EX Lunge away never changes either cell: switching
the EX choice off in `chooseEscape` plays the same 2907 and 760 and 3415 and 1271. The
four other Skerrow cells of `ondrel.test.ts` and `durnhal.test.ts` stand within their terms.

The rules of #106 (the trigger field, Binding Sigil and Glide):
`escapes.test.ts` pins Lumeth's trigger (E at 3 m and not at 3.05 m on a kite
and on a retreat, a retreat at 4 m and a kite at 5 m are no escape think, E
pressed beyond its band behind a wall; a direct `computeCues` test for each
intent, the idle intent and the common trigger of the other three kits) and
Glide (pressed with E cooling down and aimed 4 m straight away with no aim
error, after E when both are ready, the landing order behind a wall, a low wall
that skips a direction, the boxed-in corner where nothing is pressed and the
walk goes on, a root, and the sim starting the dash away from the target and
ending it 4 m off); `openers.test.ts` Binding Sigil (Q at 5.95, 6 and not at
6.05 m of an ally, in any direction, no ally, herself not counted, a dead ally,
a champion of the other team) and Quiet Dart at a kitted Lumeth (Q while Lantern
Burst or Glide is ready, M2 with both cooling down; a Lumeth with no kit still
gets M2); `profile.test.ts` her profile (6 and 11 with her kit, 6 and 10
without) and her row; `reach.test.ts` the bolt with no `effects`. Mutations that
turn each red (each applied alone to the head): the comparison of the trigger
made strict, the intent clause dropped, the literal moved to 4, to 3.1 and to
2.99, a kite at 5 m made an escape think by the literal 6, the common kite
clause added to her trigger; the near-ally literal moved to 5 and to 7, its
comparison made strict, the condition dropped, herself counted or a dead ally
counted; the path test of Glide made the line of sight, the landing order
reversed, `findLanding` true when none passes, the aim override dropped, the
dash hold applied to Glide, the escape order `['SPACE', 'E']`, and the
empty-effects line of `reach.ts` dropped.

The rules of #112 (the ally slots and the aim at an ally): `ally.test.ts` pins
them on frozen states of the shipped kits, with `scenes.ts` giving a scene an
ally, its missing health and its recoverable band (by default the health missing
up to the band's cap, as damage leaves it; `allyRecoverable` and `recoverable`
set it). Soothing Surge (M2) is pressed at an ally 9 m off
that is missing 14 and not at 13, within 9.133 m and not at 9.2, not behind the
pillar and pressed where nothing is in the way, never at an enemy or at herself,
not at a dead ally or one of the other team, and never on an idle think. Of two
allies the one with the lowest health fraction is the one, a tie going to the
lower id, and only among those that qualify. Mend Bolt (M1) goes at an ally that
is missing 10 and at the enemy when it is missing 9, at an ally within 11 m and
at the enemy past 11.05, at an ally with the enemy out of its band, and at the
enemy when the ally is behind the pillar. Aegis Veil (R) and Dawnbloom (F) are
pressed for an ally or for herself within 4.5 m that is missing 30, not at 4.55
m or 29, F only at 100 energy, and never for an enemy 3 m away with nobody hurt;
both aim at the enemy. The aim equals the reference chain of aim.ts at the ally,
led with the bolt's own speed (16 and 20 m/s); a stepped scene shows the heal
landing on the ally after the 18 tick windup; the aim falls back to the enemy
when the ally dies during it and is the enemy's again once no cast is in
progress; a Mend Bolt pressed on the tick Soothing Surge fires aims for the
Surge and then holds its own ally; and a Glide pressed on that tick still aims
at its landing. The run of an ally slot goes on when another ally takes over,
and the cache holds the kind, the reach, the need and the shot width of the four
slots, no enemy band for F, and no ally slot for the other three kits. Since
#463 the heals read the band (`ally.test.ts`, "heals read the recoverable band,
not the health missing"): M2 is not pressed at an ally missing 60 with an empty
band and is with a full one of 48, and is with 14 in the band and not with 13;
M1 falls through to the enemy when the ally's band is empty; F is not pressed
for an ally or for herself with an empty band, nor with 29 in an ally's, and is
with 30; R, a shield, is pressed whatever the band holds; and of two allies the
one its band covers is healed, not the hurtest one with an empty band.
`profile.test.ts` pins her `allies` list. Mutations that turn each red (each
applied alone to the head): the need compared strictly, the margin dropped, the
clear shot dropped, the highest health fraction chosen, the tie order flipped,
herself allowed for a bolt, a dead ally counted or one of the other team; Mend
Bolt aimed at the enemy first or its run ignoring allies; the windup hold
dropped, never cleared or kept for a dead ally; a press on the firing tick
re-aiming it, the areas aimed at the ally, the landing override dropped;
the reach of R and F made 4.6 m, the need of R and F made 29, of M2 13, the
reach of M2 made 10 m, the width of the bolts made 0.5; F's enemy band kept; an
ally switch restarting the run; the ally arrays taken from the kit alone,
whatever the rule lists; and the allies list emptied.

The rules of #137 (the dodge): `dodge.test.ts` pins them on frozen states of a
champion with no kit that stands 6 m from its enemy, so every move is a dodge,
with the sim as the oracle of every reach, hit sweep and miss (`sweepOfHit` of
`scenes.ts` steps a clone with the bot standing). Per tier: a dodge from the
think `delay + castDelay` on (45, 23, 9) and none before it, by a seed whose
coin falls within 0.02 under the chance, a non-dodge by one within 0.02 over it
(with the values next to the coin on the other side by 0.05, so a coin one place
early or late flips), the aim stream replayed with `createRng` (the coin after
the aim draw, once, and the next aim block on the next value), and a stepped
scene where the bolt misses a yes bot and hits a no bot. Edges: the reach at
0.79 and 0.81 m and with a 0.6 m bolt (1.09 and 1.11 m), the hit sweep as
lifetime (15 dodges, 14 does not), a bolt already overlapping or touching, one
moving away or across, a diagonal bolt, the own team's bolt (a heal included),
an ally bolt with empty or with non-empty `effects`, a piercing bolt that has
hit the bot, a wall before the contact point (no dodge) and behind the bot or a
low wall (dodge), both sides and the tie, the diagonal sectors, the first side
in a wall, in a blocked cell that holds a legal point, grazed by a post along
the segment, and both sides blocked; two threats (the earlier hit, the lower
index on a tie, one coin per projectile in index order, a no coin skipped); a
bolt that appears later (the reaction counts from its first sight); the memo
cleared on a kit-cache rebuild; no move on an idle or a dead think; and the move
rewritten alone (intent, aim and buttons equal a bolt-free run). Mutations that
turn each red (44 run, alone, on the head): the radius or the champion radius
dropped, the reach moved by 0.02, `c > 0` made `>=` or dropped, the closing test
dropped, the lifetime compared strictly, with a sweep more or not at all, `ceil`
as `floor` or `round`, the line of sight dropped or taken to a point 3 s on, the
own team, the ally rule (either form) or `hitIds` dropped, the reaction moved by
one think, made `>` or dropped, each chance moved by 0.05, the coin drawn on
every think, at first sight or before the aim draw, the side inverted, the tie
flipped, the perpendicular flipped, either clearance test dropped or both, the
second side never tried, a later hit or a tie for the later index winning, the
first yes winning, the memo not cleared, and the dodge also run on an idle
think. One survives: `u <= chance` (a coin exactly on the chance cannot be set
up). `touching.test.ts` pins the tolerance of `geometry.ts` on the state of the
stall it fixed (a Hargrim at 1.4999999999999998 m from the pillar of arena02 at
(9, -6), against 1.5): not blocked, a clear segment leaves it, a point 1e-6 m
inside is still blocked, and a bot there walks to its enemy behind the pillar;
red without the tolerance. The same file pins the four states of the stalls of
#129 (the Hargrim and Quillon tuning candidates of #124, which turned the
no-stall clause of `lumeth.test.ts` red for 123 to 6003 ticks, section 6.2 of
balance.md): a champion at rest one ulp inside an inflated obstacle, at the
corner of a rectangle in three of them and on the circle (0, -7.5), radius
0.75, in the fourth, at a gap of 5.6e-17 to 2.2e-16. Each state has both
sides: the goal side, a bot chasing an enemy that stands there (its cell is
blocked, so the follower needs `nearestFreeCell` from the goal point, which
needs a clear segment from it), and the start side, a bot standing there that
must plan out of its cell. A row asserts that the oracle clearance is a hair
below 0, that `pointBlocked` is false there and that a hard bot walks on each
side, in a test of its own (69 thinks, seed 1, the shipped kits). Without the
tolerance every row is red, both sides included; with the rect limit of
`obstacleShapes` without it the three rect rows are red on both sides (the
walk) and the circle row is green; with the rect branch of `overlapsObstacle`
without it only the `pointBlocked` asserts of the three rect rows are red and
the walks stay green. The architect of #129 replayed 600 ticks from a snapshot
of each, in scratch scripts that are not in the repository (the figures that
follow are that architect's scratch evidence, in
[the #129 comment](https://github.com/sv-tmueller/claudeline-champions/issues/129#issuecomment-6273751736)):
the bots before the dodge and the tolerance stalled for the 600 ticks
(142 on the circle), those with the tolerance and no dodge and those of today
for 15, which is a fresh bot's delay ring starting on idle and no stall, and
those with the dodge and no tolerance for 600 (300 on the circle). So the
tolerance of #137 resolved the four and the dodge did not; no rule was missing
in the bots.

The same file pins the stand of #123, the match of seed 6 (Quillon against
Skerrow, 3v3, arena 1, Lumeth and Hargrim as fill) that ran to the tick budget
and the eight H3 seeds of section 5.8 of balance.md that did the same. On the
bots of 9a9c653 all nine are one state, not the end ring's: a Hargrim rests one
ulp inside the inflated circle of the centre pillar, (0, 0) with radius 1.5 and
the champion radius 0.5 (|p| = 1.9999999999999998 in seed 6, 1.9999999999999996
in seed 98), so `nearestFreeCell` reached no cell from it, the follower of the
Hargrim at the pillar and that of the enemy Hargrim both got no points, and the
two stood. In seed 6 the pair stood from tick 480, before the ring of the round
clock closed around it; the ring was incidental. Nothing was wrong with any
press: at 2.139 m an M1 is out of reach (the band top of 3 m less the margin of
1 leaves `rangeMax` 2), so the engage case walks in, and that walk is what
failed. Two rows of `RECORDED` hold the states at tick 20000 (seed 6: A at
(0.0855, -1.9982), B at (2.0015, -1.0464); seed 98: A at (0.2539, -1.9838), B at
(1.2433, -1.8387), 1.0 m apart, touching) and take the same four asserts as the
rows of #129. A stepped scene, "the end-ring stand of #123, stepped", puts the
two Hargrims of each row on free play with a normal, hard or easy bot each (bot
seeds 601 and 603) and steps the sim: the first move comes within the reaction
delay plus one think, a Hargrim presses, a damage event between the two
follows, and one of them dies within 1400 ticks (twice the slowest death
measured, 697 ticks on easy in seed 6 with the bot seeds 602 and 605, rounded
up to 100; the seeds of the test give 447 on normal since #213, 587 after #186, 618 before).
Without the tolerance (`TOUCH = 0`) every new assert that reads the bots'
geometry is red: `pointBlocked`, the walks on both sides, the stepped scene and
the stall tracker's row below (the clearance asserts read only the test's own
oracle and stay green); with the circle limit of `obstacleShapes` without it the
walks, the stepped scene and the tracker row are red and `pointBlocked` is
green; with the circle branch of `overlapsObstacle` without it only the
`pointBlocked` asserts of the two rows are red (as in #129 with the rect branch,
the segment test decides the walks). The figures that follow are the scratch
evidence of the architect of #123, in scripts that are not in the repository (in
[the #123
sub-plan](https://github.com/sv-tmueller/claudeline-champions/issues/123#issuecomment-6417700905)):
main's bots (normal tier) taken over each of the nine frozen states move on the
first acting think (+15 ticks), press within +24 to +27 and end round 1 within
+321 to +843 ticks; a copy of main's bots with `TOUCH = 0` (the dodge still on)
stands for 6000 ticks in all nine, so, as in #129, the tolerance resolves the
stand and the dodge does not; and the whole H3 cell on main, seeds 1 to 100 in
both fills (200 matches), has no budget hit.
No rule was missing in the stand; one press was refused: the bots tested a
Hargrim M1 for a clear shot of 0.5 m, while the sim's melee arc ignores
obstacles (`melee.ts`), so the touching pair of seed 98 (1.0 m, the pillar
clips a shifted line) pressed no M1 and walked on, which was no stall on main
(the scene ended in 446 ticks). #186 settled it: a melee arc gets no clear-shot
test (see Clear shot), the pair presses M1 on the first think after the cast
delay and the scene ends in 451 ticks (the rule of #186, below). The harness row
of `tools/balance/harness.test.ts` plays the match of seed 6 through `playMatch`
and asserts that it ends in a decision (no end tick is pinned). It is green on
main and red on the bots of 9a9c653 (budget hit, 60000 ticks), which a scratch
copy of that commit shows, but not under a mutation of the tolerance: without it
the full match takes another course (it ends at tick 5769, not 5096) and never
reaches the stand, so the frozen, stepped and tracker rows carry the mutation
reading.

The rule of #186 (`melee.test.ts`, the `MELEE` keys of `press-oracle.ts`): a
press whose ability's first top-level effect is a melee arc gets no clear-shot
test (see Clear shot). Two outcomes were open, the exception and a rule that
stays with a note on why a bot refuses a hit the sim grants; the exception is
chosen (decision 3 on #203) because the sim's arc is the truth: a bot makes the
input a human makes, and a human Hargrim lands that M1. The frozen scene is the
seed 98 state of #123, copied literally from `touching.test.ts`: two Hargrims
1.0 m apart on arena01 with the centre pillar on the line, a line of sight, no
clear shot of 0.5 m from either side and a clear shot of 0.25 m. On main
(8ce78fd) a Hargrim with only M1 ready presses nothing there, on any tier and
from either side, and with every slot ready at 40 energy it presses nothing at
all. With the rule M1 is pressed on the think after the reaction and cast delays
(think 45, 23 and 9, counted from 0, on easy, normal and hard), and stepped from
that press the sim's arc names the other Hargrim and deals 12. In the same state
Skerrow M1, Rend and Rend's EX variant (at 25 energy) are pressed. The rows that
keep the 0.5 m test, in the same state: Hargrim M2 (an area) at 0 and at 40
energy, the EX Lunge (an arc after a dash) at 25, Reaper's Dance (an arc after a
teleport) at 100 energy against a target at 40 health, and Hargrim F. Two edited
Skerrow kits read the base and the EX flag apart, as the dash hold of #98 does:
an arc base with a 0.6 m bolt EX presses the arc at 24 energy and refuses the EX
bolt at 25, and a 0.6 m bolt base with an arc EX refuses the base at 24 and
presses the EX arc at 25. The oracle of the headless runs skips the line of
sight and the clear shot for the four `MELEE` keys (Hargrim M1, Skerrow M1, Rend
and its EX variant, which a table test of `headless-kits.test.ts` works out
again from the kit files), and two direct rows call `pressProblems` on the same
state: the M1 press has no problem, and a Hargrim M2 press still reports "no
clear shot of width 0.5". No seeded run presses a melee ability with no clear
shot (the Lumeth runs, the 18 six-kit cells and the shipped headless mirror:
none), so the exception needs these rows. `melee.test.ts` is red against main's
`casting.ts` (12 of its 20 rows; the counter rows, the oracle rows and the facts
row pass there). Six mutations, each applied alone and then restored: the flag
never set (12 red, the pressing rows, the landing and the two edited kits); the
EX press reading the base flag (the two edited kits); the flag set for an arc
anywhere in the ability (the EX Lunge row and the Reaper's Dance row, each red
alone with the flag set for its own half); the flag set for areas (the M2 row,
the every-slot row and the Lumeth headless run's oracle); the oracle's exception
dropped (the direct M1 row) and applied to every key (the direct M2 row). The
heap check reads 0 B per think in every scene (Node 22 `--project bots-heap`;
Node 26.7.0 both projects), and a six-double object kept at the melee branch of
`updateRuns` reads 168 B in the engage stand scene on both (also in skerrow
engage, and 336 in skerrow wait), so an existing scene reaches the branch.

What moved. The identity harness (the 16 rows of PR #142's harness, run on
main's `packages/bots/src` and on the branch) moves none: headless fb22c35a5f68,
stall 023b25dc3b04, kits 803c0466d16b, kits301 7caa05ab704f, kitsHard
21dc77500889, kitsEasy 49a4540e98b4, kitsSwapped be866c24b934, kitsSeed99
42d095f016c6, plain1200 3ad008d826fb, plainOther fc396896b5ae, kitsLowEarly
c9914a11d463, kitsLow2 f68ca6808815, plainLow 8f9a01c750c4, skerrow
d55b53efc5e5, lumeth2v2 06749c0ade0a and lumeth3v3 071221f5026e, the same old
and new (the first diff tick is none). The seeded runs that move: the Lumeth 2v2
on arena01 ends at tick 5081, not 6623 (its budget 16000 and the harness row of
`tools/balance/harness.test.ts` are re-recorded, as PR #142 re-recorded its
pins), the other three Lumeth ticks (7521, 6773 and 10934) stand, Brimwick v
Skerrow on arena02 ends at 2351, not 2323, and Ondrel v Quillon on arena02 and
Brimwick v Skerrow on arena01 change their streams but not their end ticks (5533
and 4057); the literals of the six-cell rows are records of when each budget was
set and stand. In the stepped scene of #123 the normal tier ends seed 6 at 587
ticks, not 618, and seed 98 at 451, not 446.

The rider: are the low standings of Hargrim (11.4) and Skerrow (13.7) in the
six-kit block explained by refused presses? No. The measurement plays the 36
cells of the block where Hargrim or Skerrow is X or Y on the block's own
schedule (seeds 1 to 50 for each 2v2 config, 1 to 16 for each 3v3 config, normal
tier, bot seed `seed * 100 + id`: 7 056 matches a side), with main's
`packages/bots/src` before and the branch after, in scratch scripts that are not
in the repository (their text is in the body of PR #208). The before side
reproduces the committed rates of all 36 cells. A press is counted on the think
whose input carries the slot's bit; a refused think is one on which every gate
of the press held (a round phase, an acting intent, an alive enemy target
within the band top less 1 m, a cooldown of at most 1, no stun or silence, no
windup or `windupLeft` 1) and the 0.5 m clear shot failed, and an episode is a
run of consecutive refused thinks of one champion and slot.

| Slot | Presses before | Refused before | Presses after | Pressed after with no clear shot |
| --- | --- | --- | --- | --- |
| Hargrim M1 | 104 284 | 928 episodes (0.9% of presses), 5 281 thinks (1.2% of the ready thinks) | 104 482 | 236 |
| Skerrow M1 | 82 758 | 728 episodes (0.9%), 2 031 thinks (0.5%) | 82 867 | 64 |
| Rend (Skerrow E, EX pooled) | 25 457 | 933 episodes (3.7%), 4 853 thinks (2.6%) | 25 530 | 86 |

Lifting the refusal adds 198, 109 and 73 presses over about 105 000, 83 000 and
25 000, and the mean rate over each kit's 20 cells goes from 11.5 to 11.8
(Hargrim) and from 13.7 to 13.9 (Skerrow); 18 of the 36 cells move, the largest
by 5.7 points (3v3 on arena02, Brimwick v Skerrow, 88.5 to 82.8; Quillon v
Skerrow 95.3 to 90.6), none across the band and none to a budget hit. The
regenerated block (balance.md, 5.10) puts Hargrim at 11.7 and Skerrow at 13.9
over all their cells. So refused presses are about 1 percent of the melee
presses (3.7 for Rend) and do not explain the standing: it moves by tenths of a
point.

The diagnostic that names the next step: over the 60 cells of the block on a
seed subset (seeds 1 to 8 in 2v2 and 1 to 2 in 3v3, after the change), per kit,
over its alive round thinks.

| Kit | Acted target within rangeMax | Damage dealt per alive second | Damage taken per alive second | Thinks retreating |
| --- | --- | --- | --- | --- |
| Hargrim | 33.5% | 8.56 | 16.06 | 34.0% |
| Skerrow | 21.9% | 10.25 | 15.29 | 31.1% |
| Quillon, Ondrel, Brimwick | 90.3%, 80.1%, 81.5% | 10.54, 10.54, 9.46 | 6.29, 8.55, 6.65 | 10.9%, 13.1%, 10.8% |
| Lumeth | 87.6% | 4.63 (and heals) | 5.34 | 10.2% |

The melee kits deal about as much damage per alive second as the ranged ones
(8.6 and 10.3 against 9.5 to 10.5 for the three ranged damage kits; Lumeth's is
mostly heals), take two to three times the damage (16.1 and 15.3 against 5.3 to
8.6 for the four), have the target within their reach on a third and a fifth of
their thinks (against 80 to 90 percent) and spend three times as long retreating
(31 to 34 percent of their alive thinks against 10 to 13). The reading: the
melee kits are exposed while they close and while they retreat, and not blind at
the point of the press. The next bots step moves the approach and the retreat of
the two rangeMin-0 profiles (the walk-in of the engage case and the spawn
retreat of the 0.3 and 0.36 health thresholds, see Decisions) before any kit
change or roster-v2 rewrite. This is a reading of one scratch diagnostic: no
share of any cell is stated as the cause, and the decision stays with the lead.

The approach and retreat of #213: the measurement before any rule (main at
1a2dc35, no bots or sim source touched). The same 36 cells and schedule as the
rider of #186 (seeds 1 to 50 per 2v2 config and 1 to 16 per 3v3 config, normal
tier, 7 056 matches), played by a scratch script that is not in the repository
(its text is in the body of the PR of #213). The before side reproduces the
committed rates of all 36 cells (the gate). Each alive round think of a champion
gets one phase from what `think` returned, `inspect()` and the state: inReach (the
acted target within the profile's rangeMax, the base M1 band top less 1 m, with a
0.5 m clear shot), closing (engage, not in reach), wait (Skerrow engaging, still,
6 to 8 m), retreatSpawn (retreat, not in reach, not moving toward the target),
retreatAdvance (retreat, moving toward it: the latch of the deadlock rule, read
from the sign of the move) and kite or other (no acted target). An enemy
`damage` event of a step goes to the victim's phase on that tick, a death too;
the ring dealt 0.00 to the melee kits (the Lumeth row reads 0.01), so the ring
column is empty. A closing run is a maximal run of closing thinks and it is a
re-close when it begins within 60 ticks after an inReach run ended.

| Kit | Phase | Time share % | Taken per alive s | Share of damage taken % | Taken per second in the phase | Dealt per alive s (dealer's phase) | Deaths |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Hargrim | inReach | 29.2 | 8.44 | 50.9 | 28.9 | 6.39 | 6 324 |
| Hargrim | closing | 42.7 | 6.07 | 36.6 | 14.2 | 0.84 | 87 |
| Hargrim | retreatSpawn | 11.4 | 0.55 | 3.3 | 4.8 | 0.14 | 2 936 |
| Hargrim | retreatAdvance | 15.5 | 1.45 | 8.7 | 9.3 | 0.49 | 8 997 |
| Hargrim | other | 1.1 | 0.09 | 0.5 | 7.7 | 0.00 | 249 |
| Hargrim | all | 100 | 16.59 | 100 | 16.6 | 7.87 | 18 593 |
| Skerrow | inReach | 20.8 | 6.49 | 41.0 | 31.2 | 6.19 | 4 598 |
| Skerrow | closing | 50.7 | 7.00 | 44.2 | 13.8 | 3.15 | 266 |
| Skerrow | wait | 0.5 | 0.04 | 0.3 | 8.8 | 0.02 | 1 |
| Skerrow | retreatSpawn | 9.9 | 0.69 | 4.3 | 6.9 | 0.31 | 3 898 |
| Skerrow | retreatAdvance | 16.9 | 1.52 | 9.6 | 9.0 | 0.57 | 10 417 |
| Skerrow | other | 1.1 | 0.10 | 0.6 | 8.5 | 0.01 | 225 |
| Skerrow | all | 100 | 15.83 | 100 | 15.8 | 10.38 | 19 405 |

Both melee kits pooled: inReach 25.3% of the time, 46.4% of the damage taken and
28.7% of the deaths; closing 46.4%, 40.0% and 0.9%; retreatSpawn 10.7%, 3.8% and
18.0%; retreatAdvance 16.2%, 9.1% and 51.1%. The ranged kits (alive round
thinks, the same cells) spend 65 to 75 percent of their time inReach and take
84 to 88 percent of their damage there, 5.2 to 7.9 per alive second in all
against 15.8 and 16.6 for the melee kits; the closing phase of the four takes 0.3
to 0.7 per alive second against 6.1 and 7.0. Retreat is 33.4 and 29.1 percent of
the alive thinks of Hargrim and Skerrow against 8.9 to 10.4. Closing runs: Hargrim
has 126 216, of which 80.9 percent are re-closes (they last 25 ticks on average,
against 153 for a first approach, and carry 855 077 of the 1 471 449 damage
taken while closing); Skerrow 136 187 and 79.9 percent (805 224 of 1 445 878).
The ranged kits' re-close shares are 83 to 89 percent, so the share is no mark of
the melee kits. The target is within rangeMax on 29.6 and 21.1 percent of the
melee acting thinks.

The choice. The sub-plan reads the phase that carries the most damage taken over
both melee kits among the phases the three rules named in the issue reach
(decision 2 on #213): the approach line and the stand distance act on closing,
the retreat threshold on retreating away, and the latch of the deadlock rule is
none of the three. Over all phases inReach carries the most damage taken (46.4% of
the pooled damage, 7.54 per alive second against 6.50 in closing, and the most per
second spent in the phase, 28.9 and 31.2 against 14.2 and 13.8), but the melee
kits trade about even there (Hargrim takes 8.44 and deals 6.39 per alive second,
Skerrow 6.49 and 6.19), so it is no fault of the approach or the retreat. The
latch, retreatAdvance, carries the most deaths (51.1%, against 18.0% in
retreatSpawn): it is outside the three rules, it is not changed here and it is
left to #222. Among the three, closing carries the most damage (40.0%, against
3.8% in retreatSpawn), 80.9 and 79.9 percent of its runs are re-closes and they
carry 58 and 56 percent of its damage, so the second branch of the sub-plan
applies: the stand distance. What the table adds: outside reach the melee kits
take 8.2 and 9.3 per alive second and deal 1.5 and 4.2, and the part they do not
return sits in closing first (5.2 and 3.9 per alive second net of what they deal
while closing, against 1.4 and 1.3 in the two retreat phases).

The rule of #213 (`stand.test.ts`, `standReach` in `profile.ts`, see Profiles): a
profile gets a field `standReach`, and the engage stand of `move` reads it where
it read `rangeMax`. It is `rangeMax` for a champion that keeps its range and
0.8 of it (`STAND_FRACTION`) for the two profiles with rangeMin 0, Hargrim and
Skerrow, with a kit and without. The rule covers both profiles of each, so the
kitless Hargrim (table, rangeMax 3, stands within 2.4 m) and the kitless Skerrow
(2.5, within 2.0 m) move too: the identity rows below that play kitless champions
move with it. The finisher and `seekShot` keep rangeMax; the deadlock check reads
`latchReach` since #222 (see Deadlock). The value was screened on three values on
seeds 1 to 8 (2v2) and 1 to 2 (3v3) of the 36 cells (1 008
matches a side, the same phase script; the first row is main):

| standReach / rangeMax | Hargrim mean rate, 20 cells | Skerrow mean rate, 20 cells | Hargrim closing damage taken per alive s | Skerrow closing damage taken per alive s | Closing runs, Hargrim | Closing runs, Skerrow |
| --- | --- | --- | --- | --- | --- | --- |
| 1.0 (main) | 13.18 | 13.07 | 6.00 | 6.88 | 17 418 | 19 928 |
| 0.9 | 13.23 | 14.84 | 5.79 | 6.45 | 8 414 | 8 751 |
| 0.8 | 13.28 | 18.07 | 5.59 | 6.23 | 8 133 | 8 301 |
| 0.7 | 10.31 | 18.85 | 5.64 | 6.06 | 7 993 | 8 288 |

0.8 is chosen: it lowers the closing damage of both kits by more than 0.9, and
0.7 lowers Hargrim's mean by 2.9 points for a closing damage that falls no
further for him (5.64 against 5.59). The walk ends above 1.1 m for both kits (1.6
m and 1.2 m), so it stops before the bodies touch at 1 m (the profile test pins
it). The screen is a screen: seeds 1 to 8 are noise of several points a cell, and
the decision was fixed on the closing damage and on no kit's mean falling.

The frozen scenes (`stand.test.ts`, arena01, the shipped kits, a hard bot, a
dummy enemy east of the bot on the lane between the pillar and the low wall,
built like `deadlock.test.ts`): Hargrim (rangeMax 2, stands within 1.6 m) walks at
1.65 and 1.9 m and stands at 1.55 and 1.2 m; Skerrow (rangeMax 1.5, within 1.2 m)
walks at 1.25 and 1.45 m and stands at 1.15 and 1.1 m; a kitless Hargrim (within
2.4 m) walks at 2.5 m and stands at 2.3 m; a Quillon (control) stands at 12.5 m,
between 10.4 (0.8 of her 13) and 13; and the stand has no memory (the exit edge): a
Hargrim standing at 1.55 m follows a target that steps to 1.65 m at once and
stands again when it steps back. The two rows that keep rangeMax: the finisher
(a Hargrim at 20 percent health engages a weaker enemy 1.8 m away, past its stand
reach) and the sight logic (an advancing Hargrim stands 1.8 m from its target
inside rangeMax); the deadlock check reads `latchReach` since #222 (a retreating
Hargrim with a healthier enemy 1.8 m away is in reach and walks to its spawn,
west, where an advance would walk east). `profile.test.ts` pins the literal stand
reaches with the fraction `MELEE_STAND_FRACTION = 0.8` of `helpers.ts` as a
separate literal (which the other
`profileFor` rows use through `profileOf`), the equality with rangeMax for the
four ranged champions with a kit and without, and the bounds. Against main's
`packages/bots/src` the new rows are red: 5 of the 17 rows of `stand.test.ts`
(the walking rows of Hargrim, Skerrow and the kitless Hargrim, the exit-edge row
and the finisher row, which stands at 1.8 m on main instead of walking in), 17 of
`profile.test.ts` (the 3 stand reach rows and the 14 `profileFor` rows that now
expect the field), 2 of `intent.test.ts` and the 2 stand rows of `bot.test.ts`, which
read `standReach`; the stand-inside rows, the control and the deadlock and sight
rows pass there, as they are the rows that must not move. Eight mutations, each applied alone and then restored:
(1) the field ignored at the engage stand (5 red, the rows above); (2) the field
applied to every profile (14 red: 13 of `profile.test.ts` and the Quillon
control); (3) the edge moved, a fraction of 0.9 (13 red) and of 0.7 (13 red, with
the stand-inside rows of both kits); (4) the finisher reading `standReach` (the
finisher row); (5) the deadlock check reading it (the deadlock row); (6)
`seekShot` reading it (the sight row); (7) the table profile of the kitless
champions left unchanged (8 red); (8) the copy into the kit cache dropped (5 red,
every stand row, since the cache field stays 0.5). The threshold mutation of the
sub-plan, the edge moved by the hysteresis, does not apply: the stand has no
hysteresis, which the exit-edge row pins. The heap check reads 0 B per think in
every scene (Node 22.23.2 `--project bots-heap`; Node 26.7.0 both projects), and a
six-double object kept at the stand branch reads 168 B per think in the engage
stand scene (also in press, path follow, opener press, skerrow engage and wait,
lumeth heal and windup, and dodge) on Node 22 and on Node 26 in both tiers, so an
existing scene reaches the branch and no scene was added.

What moved. The identity harness (the 16 rows of PR #142's harness, run on
main's `packages/bots/src` and on the branch; the old hashes are those of #208):
two rows are unchanged, headless fb22c35a5f68 and plain1200 3ad008d826fb (both
play kitless champions, for 3600 and 1200 ticks; no think differs, so in neither
run does a bot with rangeMin 0 engage a target within (0.8 rangeMax, rangeMax] with
a clear shot), and fourteen move, the first diff being the first think on which
that happens and the bot walks on where main stood:

| Row | Old | New | First diff tick |
| --- | --- | --- | --- |
| stall | 023b25dc3b04 | 418e9d6417a9 | 58 |
| kits | 803c0466d16b | 4bb47dbeb659 | 133 |
| kits301 | 7caa05ab704f | 3e8f97a889c6 | 133 |
| kitsHard | 21dc77500889 | f8f77e6ad9ce | 118 |
| kitsEasy | 49a4540e98b4 | 8dde421a539f | 152 |
| kitsSwapped | be866c24b934 | 11cdfcf07e77 | 132 |
| kitsSeed99 | 42d095f016c6 | d132e4b317b5 | 133 |
| plainOther | fc396896b5ae | c0a93f85762f | 153 |
| kitsLowEarly | c9914a11d463 | 2d49cd14d4d3 | 144 |
| kitsLow2 | f68ca6808815 | ec66cc43b4b9 | 148 |
| plainLow | 8f9a01c750c4 | 9c75e0b4cb08 | 320 |
| skerrow | d55b53efc5e5 | 2a564f23901b | 138 |
| lumeth2v2 | 06749c0ade0a | 8ce972930111 | 139 |
| lumeth3v3 | 071221f5026e | bf55f9fe4df6 | 139 |

The three kitless rows that move are stall, plainOther and plainLow (kitless
Hargrim and Skerrow of the table).

The seeded runs that move (re-recorded each by its own formula, the cascade the
sub-plan lists): the four Lumeth runs end at ticks 8254 (2v2 arena01, was 5081;
round term 2300, the longest 2v2 round being 2265 (2229 on arena01, 2265 on arena02),
budget 20 000), 5698 (2v2 arena02, was 7521; 2300, 18 000), 9357
(3v3 arena01, was 6773; 2900, 23 000) and 6295 (3v3 arena02, was 10934 then
6442 after #213; 2900, 20 000, moved by #187), in `lumeth.test.ts` and the
harness rows of `tools/balance/harness.test.ts`;
the cells of `brimwick.test.ts` and `ondrel.test.ts` that passed their term (6 of
the 18; the others pass and stand as records of when each budget was set) are
re-recorded (Brimwick against Quillon on arena01 6303 and 1266, on arena02 4499 and
999, against Skerrow on arena02 3056 and 836 (a stale record: the code played 2907 and 760 before #475 as well, and
#475 refreshes it); Ondrel against Hargrim on arena01
3403 and 1305, against Skerrow on arena02 5468 and 1204, against Brimwick on arena02
4124 and 1329); Ondrel against Quillon on arena02 has no dash escape any more
(`glides` 0) and leaves the pin of the glides of the other seven cells; the
displaced-teleport run of `headless-kits.test.ts` has no displaced teleport on its
seeds 648 to 653 any more, no window of six seeds from 640 to 699 has one, and the
first from 700 up is 738 to 743 (tick 541, champion 2, 0.08 m from the standing
landing); the stepped scene of #123 ends seed 6 at 418 ticks and seed 98 at 447 on
the normal tier (587 and 451, 618 and 446 before); `match-setup.test.ts` ends the
2v2 at 5476 (arena01) and 5381 (arena02) and the 3v3 at 10 470 and 11 903, so the
budgets of `match-end.spec.ts` are 15 000 and 182 frames, 15 000 and 182, 24 000
and 275, and 25 000 and 286; and the live probe moved to round 4 (testing.md,
the live scene on the bots of #213: the old constants read 3252 to 3456 B of counted
code, over the limit of 780 B, which is a stop condition of the sub-plan; the warm-up, the
lead and the timeout were re-measured instead of stopping, and the lead is told).

The result, with the same phase script on the branch (7 056 matches a side; the
before side reproduces the 36 committed rows):

| Kit | Closing damage taken per alive s, before | after | Closing time share % | Closing runs | Re-close share of runs % | Mean rate over 20 cells |
| --- | --- | --- | --- | --- | --- | --- |
| Hargrim | 6.07 | 5.71 | 42.7 to 41.8 | 126 216 to 58 357 | 80.9 to 57.7 | 11.77 to 12.64 |
| Skerrow | 7.00 | 6.32 | 50.7 to 48.3 | 136 187 to 59 394 | 79.9 to 53.2 | 13.89 to 16.55 |

The closing damage per alive second falls for both kits and the means rise, so
none of the stop conditions fires. Pooled over both melee kits: inReach 25.3 to
27.2 percent of the time and 46.4 to 49.8 of the damage taken (8.07 per alive
second, more time spent trading the even exchange), closing 46.4 to 44.8 percent
of the time and 40.0 to 37.0 of the damage, retreatSpawn 3.8 to 3.6 and
retreatAdvance 9.1 to 8.9 of the damage; the deaths 30.5 percent in reach (was
28.7), 0.8 closing, 17.5 retreatSpawn and 50.0 retreatAdvance (the latch, left to
#222). Damage taken per alive second in all: Hargrim 16.59 to 16.68, Skerrow 15.83
to 15.67; dealt 7.87 to 8.09 and 10.38 to 10.77. 33 of the 36 cells move, the
largest by 12.0 points (2v2 arena01 Brimwick v Hargrim, 90.0 to 78.0, a fill that
fights a Hargrim that is now closer), none across the band and none to a budget
hit. The regenerated block is the one balance.md section 5.11 reads. The six-kit
block at 094b42e is read in section 5.13 (against 5.11's block), and so is the
seven-kit block of section 4 at 0246028.

The rule of #222 (`deadlock.test.ts`, `latchReach` in `profile.ts`, see Deadlock
and Profiles): the deadlock rule's entry test and the latched stand of
`seekShot` read `latchReach` where they read `rangeMax`. It is `rangeMax` for a
champion that keeps its range and `LATCH_FRACTION` (1.25) of it for the three
rangeMin-0 profiles, Hargrim, Skerrow and Durnhal, with a kit and without
(2.5 m, 1.875 m and 3.75 m with the shipped kits, 3.75 m, 3.125 m and 4.375 m
from the table). `enemyInReach` is untouched: the finisher, the orb contest and
the sight cell search keep `rangeMax`. The field is one more double of the
profile record of the kit cache, copied in `refreshKitCache` like `standReach`,
and costs no allocation.

The measurement before the rule (main at 388d36c, no bots or sim source
touched): a scratch script, `latch.ts`, not in the repository (its text is in the
body of the PR of #222), the #213 rider's 36 cells and schedule (seeds 1 to 50 per
2v2 config and 1 to 16 per 3v3, normal tier, 7 056 matches). The before side
reproduces the committed rates of all 36 cells (the gate). Each alive round think
gets the #213 phase and, while latched, the sub-phase stand (in reach, still),
reach (in reach, moving), walk (moving toward the target), other. The latch is a
closure variable, so the script mirrors it from the state (the acted intent and
target of `inspect()`, `teamAhead`, the reach test, the orb delay ring and the
dead-think gate). Entries, the distance and the health gap at entry, the exits by
reason, and the deaths and damage taken while latched are read from the same
state, `think`'s return and `state.events`.

| Kit | Latch thinks | Share of alive thinks % | Entries | Matches | Entries per match | Mean entry dist m | Mean entry gap | Deaths while latched | Share of the kit's deaths % | Latch damage taken | Share of its damage taken % |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Hargrim | 2 730 287 | 18.8 | 37 805 | 6 256 | 6.043 | 11.37 | -0.257 | 13 135 | 69.8 | 482 532 | 11.9 |
| Skerrow | 2 154 641 | 17.2 | 41 494 | 6 256 | 6.633 | 11.46 | -0.237 | 13 647 | 70.3 | 387 015 | 11.8 |

Deaths while latched by hold time (ticks from the entry) and by the distance to
the acted target at the death:

| Kit | Hold <=15 | <=30 | <=60 | <=120 | <=240 | <=480 | >480 | Mean hold | Mean dist at death | Deaths within 8 m % |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Hargrim | 679 | 850 | 1 340 | 3 080 | 4 920 | 2 217 | 49 | 144.7 | 3.56 | 98.7 |
| Skerrow | 870 | 1 213 | 2 635 | 4 757 | 3 426 | 717 | 29 | 99.9 | 3.69 | 97.8 |

The exits by reason (the total is the entry count):

| Kit | Intent leaves retreat | Target changes | Team gets ahead | Bot dies |
| --- | --- | --- | --- | --- |
| Hargrim | 17 137 | 2 515 | 5 018 | 13 135 |
| Skerrow | 16 567 | 6 560 | 4 720 | 13 647 |

The entries by the distance to the acted target and by the team health gap at
entry (own minus enemy, share of the entries %):

| Kit | <=1 m | <=2 | <=3 | <=5 | <=8 | <=12 | <=20 | >20 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Hargrim | 0.0 | 0.2 | 24.8 | 14.0 | 18.0 | 4.5 | 2.9 | 35.6 |
| Skerrow | 0.0 | 9.8 | 6.2 | 13.4 | 28.4 | 5.6 | 2.5 | 34.0 |

| Kit | Gap 0 | -0.1 | -0.25 | -0.5 | -1 | -2 | <-2 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Hargrim | 35.3 | 15.2 | 9.2 | 16.9 | 21.5 | 1.9 | 0.0 |
| Skerrow | 33.8 | 16.6 | 11.5 | 18.2 | 18.7 | 1.3 | 0.0 |

The choice (rule (a), the lead's decision on #222, the decision-2 precedent of
#213). Of the three rules the issue names, the reach moves the one thing the
reading says matters: where the latched bot stations itself. The deaths sit at
the station (98.7 and 97.8 percent within 8 m, mean 3.56 and 3.69 m) and 78.4 and
87.8 percent of the latch thinks are the walk that carries most of them, while a
distance bound on the entry would remove only the 35 percent of entries past 20 m
that carry 0.2 percent of the deaths (the transport that breaks the #58 freeze),
and an exit reason only truncates the walk. The `>20 m` entries (35.6 and 34.0
percent of entries) are the transport, not the cost.

The value was screened on seeds 1 to 8 (2v2) and 1 to 2 (3v3) of the 36 cells
(1 008 matches a side, the same phase script; the first row is main):

| latchReach / rangeMax | Hargrim mean rate | Skerrow mean rate | Hargrim latch deaths | Skerrow latch deaths | Hargrim RA damage | Skerrow RA damage |
| --- | --- | --- | --- | --- | --- | --- |
| 1.00 (main) | 13.28 | 18.07 | 1 877 | 1 898 | 48 659 | 42 718 |
| 0.75 | 12.45 | 17.24 | 2 010 | 1 937 | 47 419 | 41 546 |
| 0.90 | 12.55 | 15.99 | 1 907 | 1 926 | 47 463 | 41 695 |
| 1.10 | 10.52 | 16.25 | 1 883 | 1 947 | 48 188 | 42 448 |
| 1.25 | 11.30 | 16.51 | 1 854 | 1 926 | 48 286 | 41 663 |
| 1.50 | 13.23 | 14.84 | 1 806 | 1 868 | 44 781 | 40 267 |
| 2.00 | 11.09 | 17.24 | 1 730 | 1 882 | 40 539 | 38 016 |

The full-cap confirmation (7 056 matches a side), deltas against main (Hargrim
mean 12.64, Skerrow 16.55), with `retreatAdvance` damage dealt:

| latchReach / rangeMax | dHmean | dSmean | H latch deaths | S latch deaths | H RA damage | S RA damage | H RA dealt | S RA dealt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0.60 | -1.76 | +1.58 | 14 860 | 14 163 | 326 796 | 299 929 | 108 497 | 111 269 |
| 0.80 | -0.87 | +0.25 | 13 942 | 13 926 | 332 671 | 301 523 | 110 534 | 111 217 |
| 0.90 | +0.03 | -0.34 | 13 420 | 13 774 | 334 207 | 303 538 | 115 342 | 113 257 |
| 1.00 (main) | 0.00 | 0.00 | 13 135 | 13 647 | 344 994 | 307 441 | 121 485 | 116 302 |
| 1.10 | -0.48 | -1.10 | 13 033 | 13 681 | 335 844 | 302 861 | 110 456 | 109 438 |
| 1.25 | -0.82 | -1.08 | 12 931 | 13 590 | 336 466 | 299 443 | 104 470 | 109 372 |
| 1.35 | -0.83 | -1.10 | 12 927 | 13 396 | 326 241 | 293 137 | 98 198 | 98 588 |
| 1.50 | -1.08 | -0.73 | 12 839 | 13 401 | 318 563 | 290 174 | 95 346 | 94 283 |
| 2.00 | -1.09 | -0.28 | 12 379 | 13 265 | 292 220 | 276 268 | 73 786 | 83 803 |

1.25 is chosen: it is the smallest reach above 1.0 that lowers both kits' latch
deaths and `retreatAdvance` damage taken, and its stand reach (2.5 m and 1.875 m)
is inside the raw M1 arc (band top 3 m and 2.5 m; `latchReach` below `rangeMax +
RANGE_MARGIN`, which `profile.test.ts` pins), so the latched bot keeps casting
there — the probe shows a latched Hargrim at 2.4 m presses M2 and R and a latched
Skerrow presses Q, E and M2, past `rangeMax` but inside the band. Above it the
`retreatAdvance` damage dealt falls (121 485 and 116 302 on main, 104 470 and
109 372 at 1.25, 95 346 and 94 283 at 1.5, 73 786 and 83 803 at 2.0), the M1
in-band top being exactly `rangeMax` (`band.max - RANGE_MARGIN`), so 1.5 and up
trade fewer latch deaths for a melee kit that deals less in the advance. 0.6 to
0.9 (inside `rangeMax`) do not lower both metrics together (Skerrow's mean rises
at 0.6 and 0.8, and 0.9 raises Hargrim's). The six-kit means at 1.25 (full-cap)
confirm no kit other than the two the rule targets falls: brimwick 89.06 to
91.03, lumeth 98.55 to 99.10, ondrel 95.16 to 95.95, quillon 94.24 to 95.68; the
two melee kits fall (hargrim 12.64 to 11.82, skerrow 16.55 to 15.47). The screen
is a screen: seeds 1 to 8 are noise of several points a cell (the #213 note).

The frozen scenes (`deadlock.test.ts`, a `the deadlock reach (#222)` describe,
arena01 open, the shipped kits, a hard bot on a `meleeLone` scene at 20 percent
health with its team behind): the entry bound (Hargrim flees at 2.4 and 2.5 m,
where main's `rangeMax` 2 would advance, and advances at 2.6; Skerrow flees at
1.87 and advances at 1.88); the latched stand (a Hargrim latched with the enemy
far stands at 2.4 m, past `rangeMax`, where a bot that begins there flees); the
stand's edge (the latched bot stands at 2.4 m and walks in again at 2.6, where
main walked at both); and the kitless table reach (a kitless Hargrim, table
`rangeMax` 3, flees at 3.7 and advances at 3.8; the kit's 2.5 m reach would
advance at both). `profile.test.ts` gains a `the deadlock reach (#222)` describe:
1.25 of `rangeMax` for the two melee champions with a kit and without, `rangeMax`
for the four ranged ones (and 8 for the dummy), the table reach for a kit of
another id or with no M1 band, and the bounds (`rangeMax` to `rangeMax + 1`).
Against main's `packages/bots/src` 24 tests of the two files are red: the four
new deadlock rows, and the `profile.test.ts` rows that compare the whole profile
object, which on the branch carries `latchReach` (the `standReach` rows of #213
among them). Six mutations, each applied alone and then restored, every one red:
(1) the reach dropped (`latchReach` = `rangeMax`, main's behaviour) reddens 16,
the four deadlock rows and the rows of `profile.test.ts` that read a hard-coded
`rangeMax`; (2) the entry reading `latchReach` but the stand reading `rangeMax`
reddens the latched-stand row and its edge (2); (3) the stand reading `latchReach`
but the entry reading `rangeMax` reddens the entry row and the kitless one (2);
(4) the fraction 1.5 reddens 15, the four deadlock rows and the `profile.test.ts`
rows, since a ranged profile's reach then leaves `rangeMax`; (5) the reach applied
to every profile reddens 14, the ranged rows of `profile.test.ts` (the field is no
longer `rangeMax`) and two latch rows of the old describe; (6) the field dropped
at the kit cache (`refreshKitCache`) reddens 6, every reach row and two latch rows
of `the latch of the advance`, the cache field staying 0.5.

What moved. The identity harness (the 16 rows of PR #142's harness, orb off, run
on main's `packages/bots/src` and the branch): five rows are unchanged — headless
fb22c35a5f68, stall 418e9d6417a9, plain1200 3ad008d826fb, plainOther
c0a93f85762f and skerrow 2a564f23901b — and eleven move, the first diff being the
first think on which the latched stand's reach differs (the row's own scene sets
it off before then):

| Row | Old | New | First diff tick |
| --- | --- | --- | --- |
| kits | 4bb47dbeb659 | 48db068c2462 | 392 |
| kits301 | 3e8f97a889c6 | cb7e2492b6d0 | 356 |
| kitsHard | f8f77e6ad9ce | 6e89a9db9c12 | 410 |
| kitsEasy | 8dde421a539f | d848b3ce269d | 435 |
| kitsSwapped | 11cdfcf07e77 | 457f06d8de6f | 318 |
| kitsSeed99 | d132e4b317b5 | ac865639c5bf | 392 |
| kitsLowEarly | 2d49cd14d4d3 | 59820658043a | 140 |
| kitsLow2 | ec66cc43b4b9 | d9b956b9db03 | 408 |
| plainLow | 9c75e0b4cb08 | 1afc8766d005 | 1 965 |
| lumeth2v2 | 8ce972930111 | 7828eeb0464c | 465 |
| lumeth3v3 | bf55f9fe4df6 | ad40b347de60 | 456 |

The rows that move are the ones whose scenes put a melee bot into a latched
advance (the kits rows, the two low-health kit rows, plainLow and the two Lumeth
rows); the five that stand (headless, stall, plain1200, plainOther, skerrow)
never do within their length. The seeded runs that move, re-recorded each by its
own formula: the four Lumeth runs end at ticks 8 438 (2v2 arena01, was 8 254;
round term 2500, budget 21 000), 5 271 (2v2 arena02, was 5 698; 1700, 16 000),
9 504 (3v3 arena01, was 9 357; 2 300, 22 000) and 4 809 (3v3 arena02, was 6 295
since #187; 2 900, 18 000), on the tree merged with #187 and #160, in
`lumeth.test.ts` and the harness rows of `tools/balance/harness.test.ts`; the
cells of `brimwick.test.ts`, `ondrel.test.ts` and `durnhal.test.ts` that passed
their term (Brimwick against Quillon on arena02 4499 and 1200; Ondrel against
Quillon on arena02 4610 and 1103 and against Lumeth on arena02 5757 and 1645;
Durnhal against Hargrim on arena01 5235 and 1199, against Quillon on arena01
2843 and 758 and against Ondrel on arena01 5226 and 1530; on the merged tree
also Ondrel against Brimwick on arena01 3944 and 1379, whose longest round
passed its term of 1100, and the two orb cells of `orb-match.test.ts`, Lumeth
against Lumeth on arena01 11085 and 3658 and on arena02 9611 and 2609, which
read 3 and 4 of 4 orb rounds taken); Ondrel against Quillon on arena02 keeps its
no-dash record and the byte `glides` 0 exception moves with it to Ondrel against
Brimwick on arena02 (now glides 1, brimwick glides 0); the displaced-teleport
run of `headless-kits.test.ts` moves from seeds 738 to 743 to 768 to 773 (tick
366, champion 2's Skip, 0.12 m; no window of six seeds from 600 to 767 displaced
it); and the stepped scene of #123 has a slower death (1 533 on easy in seed 6),
so its budget is 3 100 (was 1 400; the #213 stand gave 447 on normal).
`git diff` over the cascade touches
`packages/bots/test/{lumeth,brimwick,ondrel,durnhal,headless-kits,touching,orb-match}.test.ts`
and `tools/balance/harness.test.ts` only.

The result, with the same phase script on the branch: the latch shrinks a little
in time and price (Hargrim 15.5 to 14.9 percent of alive thinks and 1.42 to 1.37
damage taken per alive second in the advance, Skerrow 16.8 to 16.3 and 1.48 to
1.42) and the two kits' latch deaths fall (13 135 to 12 931 and 13 647 to 13 590,
still about 70 percent of each kit's deaths, so the latch is not the whole of what
holds the melee kits down). The block was regenerated on the committed head
(`npm run balance` on Node 22.23.2: 17 640 matches, 1264.4 s, the six-kit block
at 094b42e): 12 of 90 cells in band (was 11), the summed distance 2205.9 to
2228.5 points, no budget hit; and again on the merge with main (0246028, the
seven-kit block with the orb on and #187's cap: 25 200 matches, 15 of 126 in
band as before, the summed distance 3204.5 to 3227.5). Both are read in
balance.md, section 5.13.

The seeded matches of #112 (`lumeth.test.ts`) play Hargrim and Lumeth against
Hargrim and Quillon, and the client's 3v3 (Hargrim, Quillon and Lumeth a side,
`configLumeth3v3`), to matchEnd with 3 rounds to win on arena01 and arena02:
seeds 101 to 104 (101 to 106), every bot on normal, match seed 7. They run
through `play` of `press-oracle.ts` (the press oracle above, moved out of
headless-kits.test.ts so that both files use it): every press passes the oracle
(a press in the warmup or the pause between rounds is explained, because `step`
ignores buttons there), the invariants hold, `think` leaves the checksum alone,
no bot stalls for more than 120 ticks and no escape teleport is blocked. Each
match ends within a tick budget by the formula of the client's rows: the end
tick when the budget was set (8438, 5271, 9504 and 4809, since #222 on the tree
merged with #187; 8254, 5698, 9357 and 6295 before, the last since #187;
6442 since #213; 5081, 7521,
6773 and 10934 before, the first moved from 6623 with #186), plus two rounds of the
longest round that did not go to sudden death, rounded up to 100 (2500, 1700,
2300 and 2900 since #222: the longest 2v2 round is 2494, on arena01, and was
2265 since #213 and 1619 before; 2900 in the 3v3 on arena02 is the client's
longest for the same roster, 2801), and one of 7000, rounded up to 1000 (21000,
16000, 22000 and 18000; 20000, 18000, 23000 and 20000 before #222; 16000, 18000,
20000 and 24000 before #213, the first 18000 before #186); a run whose longest
round passes its term fails. Since the recoverable band (#354) and the heals
that the bots press on the band and not on the health missing (#463) the four
runs end at ticks 6390, 5271, 10115 and 4864, with longest rounds of 1810, 1685,
2138 and 1465: terms 1900, 1700, 2200 and 1500 and budgets 18000, 16000, 22000
and 15000. On the band alone, with the bots healing into an empty one, they
ended at 5818, 5271, 6700 and 10375, with 1494, 1685, 2348 and 2078 (budgets
16000, 16000, 19000 and 22000). The cell of Ondrel against Lumeth on arena02 is
4123 and 1220 (term 1300, budget 14000; 7051 and 1860 on the band alone). Every
harness match ends, and the stall itself is fixed by the exploration of #460: the 2v2
of Lumeth and Quillon with Skerrow as the fill on arena01 at seed 2, which the band
alone left idle to the budget, is no longer reached by the heals on the band, and
the idle bots no longer stall (Fog of war: the exploration). With only the nearer ally
walking to the orb (#476) and no exploration, the stall was reached by another match, the 3v3 of
Lumeth and Quillon with Skerrow and Hargrim as the fills on arena01 at seed 1 (the 36-cell run of
`harness.test.ts` on the four v1 kits, with the sight): Lumeth and Quillon, alone alive in its third
round, idled either side of the centre pillar to the budget. With the exploration merged that match
ends: at tick 5361, in three rounds of 2381, 1229 and 1034 ticks (team A wins), and
`tools/balance/harness.test.ts` expects no budget hit. Every
run has a Lumeth heal an ally; across the four, Soothing Surge heals an ally,
Aegis Veil is cast, Mend Bolt hits an enemy, and Lantern Burst and Glide are
pressed (both in the 3v3 on arena02). The two start-edit runs of
headless-kits.test.ts stay as their declared fallback (a miss is governed by
decision 8.3 of batch #53). The seeds, tiers and budgets are pinned. The sim's
ability watcher has the matching rows: a projectile hit on the owner's team
needs `allyEffects` and a target that is not the owner, a hit on an enemy a
non-empty `effects`, and energy for an ally other than the caster a support kit
and a heal that restored health in the same step.

The rules of #165 (the Ondrel and Brimwick profiles), pinned on frozen states of
the six shipped kits (`sixKits()` of the helpers; `rosterKits()` keeps its four,
so a champion with no kit still reads none). `profile.test.ts` reads their rows
(5 and 9, 7 and 10 with a kit, derived: an M1 of 21 m/s for 30 ticks gives 9.5;
the table with no kit, no band or another id; the fallback when the derived
maximum is at most `rangeMin`) and freezes them; `openers.test.ts` Undertow (E
at 4, 5 and 7 m at a target walking away, not at 7.05, at a target that stands
or closes in, and the EX variant with 25 energy) and Flash Powder (Q at 8 and 9
m at a target closing in, M2 at 9.05 m and at one that walks away or stands) and
Quiet Dart at a kitted Ondrel or Brimwick; `escapes.test.ts` Reed Step (SPACE
aimed 4.5 m straight away at 4.9 m, not at 5 or 5.5 m, on a retreat at 6 m and
not at 6.05 m, ahead of Reed Screen, R alone when boxed in at the north-east
corner or rooted, a low wall that skips a direction, and the sim starting the
dash, dropping the area where she stood and ending 4.5 m off) and Flare Step (6
m, not at 7 or 7.5 m, ahead of Smoke Pot, R alone when boxed in, a low wall that
does not skip, the teleport the sim reports, and the haste on her and the slow
on a target inside 3.5 m); the kite goes on at exactly `rangeMin` and 0.5 m past
it; the streak is one run for the whole order (see Openers and escapes), pinned
for both kits by a target that jumps to 2 m while R's band run builds with R and
SPACE on cooldown, and the two come off cooldown on the think after the first
kite think: SPACE is pressed, not R, red when the gate reads the slot's run
again; and the streak starts again after a break in the kite, after a change of
the acted target and after a dead think with a hand-built revive (the press is
`castDelay` thinks after the first think of the new streak; the revive pins the
zeroing in `bot.ts`, as `casting.test.ts` pins `runs.fill(0)`).
`grand-finale.test.ts` holds Grand Finale (pressed at 55 health, not at 56 or at
a healthy target at 8 m, pressed at a healthy target in the north-east corner,
not against a wall with a way along it; Ondrel presses Drowned Ground at a
healthy target; the reserve spends `M2+SHIFT` at 80 energy at 10.2 m against a
healthy target and holds it against 55 health). `area-lead.test.ts` pins the
lead of the areas on the sim (see Aim): the two lingering pins unchanged, plus
one of one Firecracker pulse at 9 m and one of one Binding Sigil pulse at 10 m
with an ally inside the `nearAlly` gate. `bot.test.ts`'s `aim lead` adds a
to-the-centimetre pin of the capped lead on a frozen Brimwick Firecracker windup
(aim 499, 90 capped against the nominal 495, 301; cap 0.75). Mutations that turn
each red (each alone, restored after): the `PROFILES` row, the `KIT_RULES` row or
the `RULES` row dropped, `rangeMin` moved to 4 or 6 (Ondrel) and 6 or 8
(Brimwick), either
`holdF` flipped; the motion of Undertow or Flash Powder dropped or inverted,
either band moved to a literal one metre off, either opener dropped; `<=` for
`<` in the held test, the damage read as 54 or 56, the cornered test dropped;
the kite trigger made inclusive, either escape order reversed, the path test of
Reed Step made the line of sight, that of Flare Step made `segmentClear`, the
aim override dropped, `findLanding` true when none passes, the streak gate
returned to `runs[i]`, the streak not zeroed on a change of target, the streak
not zeroed on a dead think, the streak never reset; the lead dropped, doubled or
taken from 10 m/s; the cap dropped (the capped Firecracker and Binding Sigil pins
of `area-lead.test.ts` read 0 of 1, and the `aim lead` pin reads the nominal
pair), `AREA_LEAD_CAP_FRACTION` changed (the `leadCapOf` and `clampLead` unit
rows and, through `aim`, the `aim lead` pin), the placement and duration tests of
`leadCapOf` dropped (its lingering and `self`/`ahead` rows); an object per escape gate
(168 B in the two escape scenes of the heap check).

The seeded matches of #165 (`ondrel.test.ts` and `brimwick.test.ts`, over
`six-cells.ts`, so Vitest runs the two in parallel) play each new kit, with a
filler of Hargrim (Quillon when Hargrim is one of the two), against each of the
four shipped kits with the same filler, on arena01 and arena02: 8 cells each,
and Ondrel against Brimwick on both arenas as two more in the Ondrel file. Team
A is the new kit and the filler; seeds 101 to 104, match seed 7, every bot on
normal, `roundsToWin` the default (3), played to matchEnd on the six kits. Every
press of every tick passes the oracle (`SIX_SET` of `press-oracle.ts`,
`LUMETH_SET`'s pattern), the invariants hold, `think` leaves the checksum alone,
no escape teleport is blocked, no bot stalls for more than 120 ticks (the worst
is 28), each match ends on 3 rounds before its budget, and no round that did not
go to sudden death runs past its term (the formula of `lumeth.test.ts`, per
cell). The end ticks and the longest ordinary round of each cell, which set the
budgets: Ondrel against Hargrim 4292 and 1009 (arena01), 5573 and 1444, Quillon
5126 and 1470, 5533 and 1023, Lumeth 5273 and 2086, 4123 and 1220, Skerrow 3281
and 1105, 2510 and 621, Brimwick 3703 and 1027, 6098 and 1152; Brimwick against
Hargrim 4046 and 1412, 4347 and 1039, Quillon 4802 and 1028, 3787 and 800,
Lumeth 6719 and 2100, 6568 and 1628, Skerrow 4057 and 1226, 2323 and 552 (the figures #165 set the budgets with; the later re-records,
2907 and 760 from the refresh of a stale record that #475 made, are in the re-record paragraphs of #213 and #475). Across
a kit's cells every slot but F is started (M1, M2, SPACE, Q, E, R). Ondrel
dashes away in each of the 6 cells without another dash escaper (8 until Lunge away,
#438; her own `glides`, since Lumeth's Glide and Skerrow's Lunge away count in the others),
and Brimwick casts Flare Step in all 8, each cast an escape because it has no band, no ally row and no EX
(`slots['brimwick:SPACE']`, not `tally.escapes`, which counts Quillon's Skip and
Skerrow's Vanish Step too). Each alone, these turn the rows red: champion 0's
dash escapes left out of `glides` (the earlier summed row stayed green on
Lumeth's three Glides), champion 0's SPACE casts left out of `slots`, and a band
added for `brimwick:SPACE`. F never fires in them, as the 2v2 of the first kits
never did, so two declared start edits (the precedent of Reaper's Dance) run the
whole play loop with the oracle's F row: Brimwick at 100 energy with both
enemies at 55 health starts Grand Finale, at 56 it does not in 3600 ticks, and
Ondrel at 100 energy starts Drowned Ground. A miss after a change to the bots,
the sim or the Node version is governed by decision 8.3 of batch #53, with the
declared fallback of a duel at 9 m. Two more start edits give the oracle's
escape rows their cases: a rooted Ondrel with an enemy 2 m off, or boxed in at
the north-east corner, with Reed Step ready, presses Reed Screen.

The oracle got three extensions (test code only; the first red of the seeded
runs found the reason for each). A slot that is both an escape and a slot with a
band of its own (Ondrel's SPACE and R, Brimwick's R) passes as an escape when
the trigger holds and otherwise as an ordinary press on its band; before, the
escape branch alone ran and a press on the band at 0.9 m was a red. The `after`
check of an escape row accepts a dash (`after: { slot: 'SPACE', teleport: null,
dash: 4.5 }`): Reed Screen fails the run when Reed Step is ready and
`oracleDashLanding` finds a landing, and a rooted champion counts Reed Step as
not ready. And the widened turn-order condition above. The escape rows: Reed
Step is `{ teleport: null, dash: 4.5 }` with no `after`, Reed Screen follows it,
Flare Step is `{ teleport: 6 }`, Smoke Pot follows it; the held table has
`'brimwick:F': 55`, the dash set has `'ondrel:SPACE'`, and the literal
`RANGE_MIN` has 5 and 7. A table test in `headless-kits.test.ts` works every
literal of the two kits out again from `ondrel.json` and `brimwick.json` (the
reach of each bolt and area, the shot width, the opener motions, the escape
rows, the held damage, no hold for Drowned Ground), so a change to a kit or a
row fails it. Mutations of the oracle that turn something red: the either-or
dropped (Ondrel against Skerrow, 2 cells), the `after` check as it was (the two
start edits), without the root clause or without the dash landing (one each),
the Ondrel dash row without its `dash` and ten rows or literals of the tables
(each one test of the table test), the held literal at 54 (the Grand Finale
run), and the old turn-order condition (the hand-built state).

The win rates are re-measured for the six-kit balance report (the harness
roster is six since #189, and `balance.md` section 5.9 reads the same pairings
on 200 matches a cell). A scratch test, not committed (it is the design of
#155's check), plays 9 pairings with every other kit as the
filler of both teams, on both arenas, seeds 1 to 10 (the match seed, the bots'
seeds 100 times it plus the id), normal tier, the teams alternating by parity:
720 matches. The first kit's wins out of 80, and the longest match, before the
profiles (`main`, the rules of #148 only) and after (the profiles and the
streak):

| Pairing (X first) | X wins before | X wins after | Longest match before to after |
| ----------------- | ------------- | ------------ | ----------------------------- |
| hargrim v ondrel  | 0 of 80       | 0 of 80      | 6085 to 6447                  |
| lumeth v ondrel   | 60 of 80      | 69 of 80     | 12872 to 7874                 |
| quillon v ondrel  | 45 of 80      | 61 of 80     | 8725 to 11960                 |
| skerrow v ondrel  | 1 of 80       | 1 of 80      | 6466 to 7880                  |
| hargrim v brimwick | 0 of 80      | 5 of 80      | 5169 to 10217                 |
| lumeth v brimwick | 61 of 80      | 71 of 80     | 7220 to 11540                 |
| quillon v brimwick | 49 of 80     | 61 of 80     | 10191 to 9696                 |
| skerrow v brimwick | 0 of 80      | 2 of 80      | 6108 to 12324                 |
| ondrel v brimwick | 45 of 80      | 38 of 80     | 9188 to 9350                  |

No budget hit before or after, and the worst stall is 37 ticks before and 33
after. Against roster-v2's counter web the profiled Ondrel matches it against
Hargrim and Skerrow (she wins 80 of 80 and 79 of 80) and Quillon and Lumeth (she
loses 61 and 69 of 80), and wins 38 of 80 against Brimwick where the roster has
her win; the profiled Brimwick comes out the opposite of the roster on four of
four (she wins 75 of 80 against Hargrim and 78 against Skerrow, and loses 61 to
Quillon and 71 to Lumeth): a matter of the kits and of the six-kit balance
report, not of the bots; the report (`balance.md` section 5.9) measures the same
inversion in all 16 cells of those four pairings.

The identity harness (the "harness text" of the body of PR #142, 16 rows) is
unchanged by the profiles and the streak: none of its 16 rows has an Ondrel or a
Brimwick, and for the four kits the streak reads the same as the slot's run.
Hashes before and after are the same for every row, and so are the input streams
(`cmp` on `hashes-*.txt` and `streams-*.json`).

The rules of #211 (Durnhal's profile, roadmap #176 step 1.3), pinned on frozen states
of arena01 with the seven shipped kits and a hard bot, each red under its mutation
(`profile.test.ts`, `openers.test.ts`, `escapes.test.ts`, `grand-finale.test.ts`,
`stand.test.ts`). The profile: `PROFILES` has `profileOf(0, 3.5)` (stand reach 2.8 m,
the roster's intended 0 to 3.5 m), `KIT_RULES` has rangeMin 0, so with his kit
rangeMax is 3 (the M1 arc of 3.5 m plus 0.5, less the margin) and the stand reach
2.4 m; the 9 m of Breaker Throw is the band of his E opener, not his rangeMax. The
rules row: E (Breaker Throw) on its kit band less the margin (0 to 8 m: a bolt of 18 m/s
for 30 ticks reaches 9 m, the "thrown hammer that reaches 9 m" of roster-v3, section 1)
at a target walking away, like Undertow and Chain Hook, since the throw slows the target
and puts a wound on it as it leaves; at a target that stands or closes in he walks on to
melee, and the EX press has no condition; SPACE (Bulwark Charge), then R (Aegis Line) as
escapes on the common trigger (with rangeMin 0 he never kites, so it is a retreat with
the target within 6 m); `holdF` false, the call of the #211 sub-plan: Last Bastion is
pressed on its band of 5 m (radius 4.5 plus 0.5), 4 m less the margin, with 100 energy,
and the reserve holds the EX variants at 75 energy or more with the target within 4 m;
the damage read from the kit is the 30 of its one area, so the hold would wait for a
target at 30 health or in a corner; no wait, no `escapeWithin`, no allies, no Q opener.

Bulwark Charge is an escape only (decision 8 of batch #223). A new field of the
row, `escapeOnly: ['SPACE']`, a subset of `escapes` (pinned in
`profile.test.ts`), makes `refreshKitCache` zero `hasBase` for the slot, as it
already does for an area on allies (`allyKind` 2); Aegis Line is an area on
allies and has no band. The dash has a band of its own, the knock-away area at
its end (1.5 m plus 0.5 m, so 7 m less the margin), and with rangeMin 0 that
band would cover every engage: the walk would press it at 1 to 6 m, and the
knock-away of 2 m would push the target out of the 2.4 m stand reach and start
the re-close that #213 reduced. The field is read on the kit-cache rebuild only,
so no think path changed (the heap check reads 0 B and `bot.ts` is untouched).
The other champions have an empty list. Q (Grounding Slam) has an in-reach of
2.0 m (2.5 m plus 0.5, less the margin) while he stands at 2.4 m, so a target
that stays at the stand reach is outside Q's reach and Q starts only when it is
closer (it starts in all 12 cells below); that is recorded and not changed.

Pins, each alone (restored after): the `PROFILES` row, the `KIT_RULES` row or the `RULES`
row dropped, rangeMin moved to 1 in either table; the motion of Breaker Throw dropped or
inverted, its band set to a literal 0 to 7, the opener dropped; the escape order reversed,
SPACE or R dropped from `escapes`, the `escapeOnly` loop ignored (the engage at 5 m
with only SPACE ready presses it), the flag applied to Ondrel (a kit-cache pin: her
`hasBase` for SPACE stays 1; a scene with Reed Step pressed on its band at 0.9 m was not
found, since a kite inside rangeMin 5 is an escape think); `holdF` flipped. The scenes: E
from 4 to 8 m at a target walking away and not at 8.05 m, not at a target that stands or
closes in, the EX press at 25 energy at a standing target and the base E at 24 only
with the motion; SPACE aimed 5 m straight away (-1100 from -6 m, on easy with no aim
error either) on a retreat with the target at 6 m and not at 6.05 m, ahead of R, R
alone while rooted or boxed in at the north-east corner (where the walk goes on), the
sim starting the dash away and ending it 5 m off; F at 4.0 m and not at 4.05 m, at a
target with 56 health too, and the reserve withholding the EX Breaker Throw at 80 energy at
3 m and letting it through at 4.5 m; the stand: he walks at 2.45 and 2.9 m and stands at
2.35 m, and kitless walks at 2.9 m and stands at 2.7 m.

The seeded matches (`durnhal.test.ts`, over `six-cells.ts`, played on `SEVEN_SET`): Durnhal
and a filler of Hargrim (Quillon against Hargrim) against each of the six other kits with the
same filler, on both arenas, 12 cells, seeds 101 to 104, match seed 7, normal tier, to matchEnd.
Each passes the oracle, no escape is blocked, no bot stalls for more than 120 ticks (the worst
is 27 in the 12 cells), each match ends before its budget and no ordinary round passes its
term. The end ticks and the longest ordinary round, which set the budgets: Hargrim 3291 and
1069 (arena01), 4764 and 1193; Quillon 2732 and 696, 3301 and 899; Lumeth 3937 and 1140, 4647
and 1217; Skerrow 2390 and 558, 2674 and 857 (2523 and 706 until Lunge away, #438); Ondrel 5132 and 1493, 3971 and 1706; Brimwick
5103 and 1674, 3889 and 1202. Across the cells every slot but F is started, and Bulwark
Charge, which only an escape presses, dashes away in each of the 6 cells without another
dash escaper (8 until Lunge away, #438; his own `glides`; Lumeth's Glide, Ondrel's Reed Step
and Skerrow's Lunge away count in the others, and
every `durnhal:SPACE` press passes the escape row of the oracle, which fails a press off the
trigger). Three declared start edits (the precedent of Drowned Ground) run the whole play
loop: Durnhal at 100 energy starts Last Bastion; at 20 percent health, rooted with an enemy
2 m off, or boxed in at the north-east corner, with Bulwark Charge ready, he presses Aegis
Line (and in the rooted run no SPACE). The oracle got `SEVEN_SET` (the bands of the seven
kits: M1 4, M2 and its EX 4.5, Q 3, E and its EX 9 with E `motion: 'away'`, F 5; the
clearances 0.4 for E and 0.5 for the rest), the two escape rows (`durnhal:SPACE` is
`{ teleport: null, dash: 5, after: null }`, `durnhal:R` follows it), `durnhal:SPACE` in the
dash set and `durnhal:M1` in the melee set, a literal rangeMin 0, and a table test that works
every literal out again from `durnhal.json`; `playCellOn` takes the kit set (`playCell`
keeps the six for the Ondrel and Brimwick cells, since `CELLS.map(playCell)` would pass the
index as the set).

What moved. Nothing outside Durnhal. The identity harness (the 16 rows of PR #142's harness,
main 88b5603 against the branch, `cmp` on the hash and the stream files): all 16 hashes and
streams are the same, the rows of #213's table (none has a Durnhal). Every Ondrel, Brimwick,
Lumeth, headless and tools run is unchanged. The heap check reads 0 B per think in every scene
(Node 22.23.4 `--project bots-heap`, 3 tests and 6 skipped; Node 26.7.0 both projects, 12 and
6 skipped, Maglev included); no scene was added, as the rows add no think-path code.

The win rates, from a scratch test that is not committed (the design of #155's check, with a
stall tracker): Durnhal as the first kit against each of the six others, every other kit as the
filler of both teams (5), both arenas, seeds 1 to 10 (the match seed, the bots' seeds 100 times it
plus the id), normal tier, the teams alternating by parity: 600 matches a column. Durnhal's wins
out of 100 on main (the default profile, no rules), on the branch (the profile, Bulwark Charge an
escape only: B) and on the branch with `escapeOnly` dropped (the comparison row of decision 8:
A), and the longest match:

| Pairing (Durnhal first) | main | B (branch) | A (flag dropped) | Longest match, main, B, A |
| ----------------------- | ---- | ---------- | ---------------- | ------------------------- |
| durnhal v hargrim       | 78   | 56         | 55               | 24116, 16267, 15329       |
| durnhal v quillon       | 0    | 0          | 0                | 17352, 6252, 11282        |
| durnhal v lumeth        | 0    | 0          | 2                | 7316, 11016, 6686         |
| durnhal v skerrow       | 81   | 37         | 36               | 30688, 14683, 10457       |
| durnhal v ondrel        | 1    | 1          | 0                | 11955, 6998, 11658        |
| durnhal v brimwick      | 0    | 6          | 9                | 21587, 10397, 9552        |
| all 600                 | 160  | 100        | 102              | 30688, 16267, 15329       |

No budget hit in any column, and the worst stall is 34 ticks on main, 34 on B and 38 on A, far
under the bound of 120. Against roster-v3's counter web (beats
Lumeth, Skerrow and Hargrim; loses to Quillon and Brimwick) the profiled Durnhal matches it
against Hargrim (56), Quillon (0) and Brimwick (6), and inverts it against Lumeth (0 of 100,
and 0 on main too) and Skerrow (37, 81 on main): a matter of the kits and of the seven-kit
balance block that follows this package, not of the profile (the 0 of 100 against Lumeth is the
same on main). The profile costs him a net 60 wins of the 600 against the default one: 66
lost to Hargrim and Skerrow (22 and 44, 78 to 56 and 81 to 37) and 6 gained against Brimwick
(0 to 6). It shortens his longest match from 30 688 to 16 267 ticks. Dropping the flag changes
nothing that the sample can see: 102 against 100 wins, no
pairing apart by more than 3 (the binomial spread of a 50 percent cell of 100 matches is 5).

The rules of #281 (Wrenna's profile, roadmap #176 step 3.4), pinned in `profile.test.ts`, the new
`wrenna.test.ts`, `headless-kits.test.ts` and `allocation.test.ts`. The profile: `PROFILES` has
`profileOf(10, 13)` and `KIT_RULES` rangeMin 10, so with her kit rangeMax is 13 (Longbow's 14 m
less the margin), the stand reach and the deadlock reach 13 as for every champion that keeps
her range, and a latched Wrenna stands inside her M1 band and keeps building. The rules row:
Q (Pinning Shot) on its kit band at a target walking toward her; escapes SPACE (Tumble) then R
(Fade Step) on the common trigger, the kite inside 10 m; no hold of F, no wait, no ally slot,
`spendBase: ['E']`. Longbow needs no rule: M1 is pressed on its band and builds the counter.
The frozen scenes (a hard bot, the eight shipped kits, each red under its mutation): Longbow
at 12 m is pressed and its hit sets the count to 1 (and at 13.05 m it is not); with 3 stacks,
50 energy and the target at 14 m E is pressed without SHIFT, and the hit deals 16 + 3 x 4 = 28
and leaves the count at 0 (with E dropped from `spendBase` SHIFT is pressed and the stacks are
left); with no stacks and 25 energy it is the EX, with 24 the base shot; a kite think at 8 m
with Tumble ready presses SPACE (with the order `['R', 'SPACE']` it presses R), and with Tumble
on cooldown and 3 stacks it presses R, the count goes to 0 and Tumble's cooldown is 360 lower
than the tick's own countdown leaves it; Q is pressed at a target walking toward her at 11 m and
not at one that stands or walks away. The seeded cell (`wrenna.test.ts`, played on `EIGHT_SET`):
Wrenna and Hargrim against Ondrel and Hargrim on arena02, seeds 101 to 104, match seed 7, normal
tier, to matchEnd: it passes the oracle, no escape is blocked, no bot stalls for more than 120
ticks (the worst is 15), it ends at tick 4206 with 913 as the longest ordinary round, and her
tallies show 28 builds, 4 Heartseekers and 3 Fade Steps fired on stacks (counted when the
cast fires, with the stacks read before that tick's step, since the counter is spent then and a
Heartseeker winds up for 30 ticks) and no EX Heartseeker started on stacks (the oracle fails
one, `SPEND_BASE` in press-oracle.ts, which also fails the press at any other time). The cell the sub-plan named, Wrenna and Quillon against
Hargrim and Quillon on arena01, ends too (at tick 4457, the longest ordinary round 1200, no stall) but
its four Fade Steps all come at 0 stacks (they come early in a round, before a Longbow hit lands),
so it shows no spend; it was chosen among the cells of Wrenna against each of the other
seven kits, on arenas 01 and 02, by its spends. No pinned hash and no end tick of another kit
moved: the whole bots project is green with the new kit set, and `spendBase` is an integer read
that is 0 for every other kit. The oracle got `EIGHT_SET` (the bands of the eight kits: the
bolts M1 14, M2 and its EX 12.83, Q 12 with `motion: 'closing'`, E and its EX 15.83, F 16.5;
the clearances the bolt radii, 0.5 for F), the two escape rows (`wrenna:SPACE` is
`{ teleport: null, dash: 5, after: null }`, `wrenna:R` follows it), `wrenna:SPACE` in the dash
set, a literal rangeMin 10, `play`'s optional `before` and `after` hooks (the tallies read the
counter on the state the bot thought on) and a table test that works every literal out again
from `wrenna.json`.

The heap check got one Wrenna scene (Heartseeker with 3 stacks and 60 energy at 12 m, E pressed on
every think, so the `spendBase` test of `exFor` runs), a twenty-third scene of the scene test,
under the same 128 B as every other scene in the default tiers (0 B in 3 of 3 runs) and the 8 B
limit in Maglev alone, where it reads 0 B and the `spendBase` branch is covered by a mutation row
(#290 put it back in that run, after #286 had left it out). Her scene is a list entry of the scene
test and has to stay one. Known limit: as a test of its own after the two -0 pins it reads 32 B a
think in every Maglev run (and the press pin after it, when it runs before the pins, reads 32 B
too). V8 marks all the bots' Maglev code for deoptimization once at that point (`dependent
prototype chain changed`), and the new bot's `move` then stays in Sparkplug (status 16385) for
21 800 thinks while `think`, `aim` and `computeCues` tier up again; the profiler puts the bytes in
`move`, 33 B a think. `gc()` before her warm-up and keeping every bot alive did not change it,
Quillon in her place reads 32 B in 1 of 4 runs, and a fresh process reads 0 B. Why V8 does not tier
`move` up there is not understood; tracked in #303.

The rules of #307 (Ysmeer's profile, roadmap #176 step 4.3), pinned in `profile.test.ts`, the new
`ysmeer.test.ts`, `headless-kits.test.ts` and `allocation.test.ts`. The profile: `PROFILES` has
`profileOf(8, 10)` and `KIT_RULES` rangeMin 8, so with her kit rangeMax is 10 (Starbolt's 11 m less
the margin), the stand reach and the deadlock reach 10. The rules row is `rule([], ['SPACE', 'R'],
false)`: no opener (her stuns are fused and her pushes land at any motion, so no slot has a motion
condition), escapes SPACE (Drift) then R (Eclipse) on the common trigger, the kite inside 8 m, no hold
of F (a fused area of 1.5 s is no answer to low health), no wait, no ally slot, no `escapeOnly`, no
`spendBase`. No field, no change to `casting.ts` or `bot.ts`: the architect's call, which the lead
confirmed on #307. The bands, worked out again from `ysmeer.json` in `headless-kits.test.ts` (the kit
band, then less the 1 m margin): M1 11 (10), M2 13.5 (12.5), M2 EX 14 (13), Q 10 (9), E and E EX 12
(11), R 3.5 (2.5), F 16 (15); SPACE has none (a dash with no effect after it). The oracle got `NINE_SET`,
the two escape rows (`ysmeer:SPACE` is `{ teleport: null, dash: 4, after: null }`, `ysmeer:R` follows
it), `ysmeer:SPACE` in the dash set and a literal rangeMin 8. The frozen scenes (a hard bot, the nine
shipped kits, each red under its mutation): a kite think at 6 m with Drift and Eclipse ready presses
SPACE, with Drift on cooldown it presses R, and at 9 m with both ready it presses nothing (the
mutations, run alone: with SPACE dropped from the row, 4 tests are red: the row test of
`profile.test.ts`, the Drift scene, the cell and the free-play run; with the whole row removed, 4
are red: the row test, the Drift scene, the Eclipse scene and the cell, and the free-play run stays
green, since Supernova is pressed on its band with no rule); the Falling Star
pressed at a standing target at 9 m fires after its 24-tick windup and deals 20 exactly 45 ticks
later, the fuse. The seeded cell (`ysmeer.test.ts`, played on `NINE_SET`): Ysmeer and Quillon against
Hargrim and Quillon on arena01, seeds 101 to 104, match seed 7, normal tier, to matchEnd: it passes
the oracle, no escape is blocked, no bot stalls for more than 120 ticks, it ends at tick 3629 with 1072
as the longest ordinary round, and her casts fired (counted on `castFired`, not `castStarted`) are
M1 47, M2 5, M2 EX 4, SPACE 4, Q 5, E 5, E EX 2 and R 4. It is the first of 16 candidates (the eight
other kits on arenas 01 and 02, in roster order): all 16 end with a winner and block no escape, and 15
fire the eight (against Hargrim on arena02 she fires no Comet EX). Her ultimate did not fire in any
match with flow that was measured, and her energy never reached 100 in one: the 16 candidate cells
(no energy orb) and the tester's 44 matches of #307 (normal and hard tiers, 2v2 and 3v3, three arenas,
several seeds; energy topped out at 80) read the same. Energy resets to 0 at each round start and her EX
casts spend the bar, so in those matches Supernova is not played. Corrected by #317: the harness's
matches have the energy orb, and with it her bot reaches 100 energy and fires Supernova in some
(1.6% of her 2v2 matches and 13.9% of her 3v3 ones, on three arenas, 11 of 672 and 281 of 2016
matches; balance.md section 3, "Ultimates", has every kit). When an EX is worth more than the road to
F is a question of bot tuning, not a property of the kit, and the owner decided on #317 (2026-11-16)
to leave the ultimates as they are: the nine-kit balance report (#327) changed no bot. The cell cannot carry a start edit (the round start resets it), so a second
run does, as Durnhal's Last Bastion does: free play with no round start, Ysmeer at 100 energy, and
Supernova fires once, at tick 99. No pinned hash and no end tick of another kit moved.

The heap check got three Ysmeer scenes as list entries after Wrenna's (the 24th to 26th of 26 after #307,
the 26th to 28th since #475, with 29 scenes in total after #476), each made through `scene()` with `configYsmeer()` and no think in its arrange: a star windup
(a Falling Star frozen 12 ticks into its windup, the target strafing at 9 m: `aim` takes the capped
branch over a fused area spec), a well press (Gravity Well pressed on every think at 8.5 m: `aim` reads
the speed of a projectile spec that has an `endArea` key) and a dodge over an end-area bolt (the dodge
scene with the roles turned: the bot is the Quillon of team B and the second of two bolts carries an
`endArea`, so the threat scan reads two shapes of projectile entity; `spawnBolt` has an `endArea`
option). They read 0 B a think in the default tiers on Node 24 in 3 of 3 local runs and on Node 26.7.0 in both
tiers in 3 of 3, and in CI (run 43691427587: the unit job on Node 22, the heap jobs on Node 24 and on
Node 26.7.0 in both tiers) in each of the three rounds, under the unchanged 128 B and 8 B. A six-double object kept in a module variable in
the capped branch of `aim`'s area loop reads 88 B in the star windup scene (and in Brimwick's windup
scene, which takes the same branch): red in Maglev alone, under the 128 B of the default tiers.

A heap check, `packages/bots/test/allocation.test.ts`, pins the Allocation
section. It builds twenty-nine frozen scenes (after #475 and #476 together; 28 after #475 alone, decision 9 on #474, and 27 when it first built the list; 27 after #476 alone; 26 after #307; 23 after #302) on arena 1 with the nine shipped kits (a
press, an engage stand, a path follow past the age of the segment test, a kite
with no clear shot, a kite step, a retreat, the deadlock rule's advance, flee
and latched stand, an opener press, an escape press with its landing search, a
Skerrow engage with F held, a Skerrow wait, the stand with its clear shot and
the Quiet Dart cue on every think, and a Lumeth escape: the 3 m trigger, the
near-ally scan, the dash landing and the aim override on every think, a Lumeth
heal: the ally scan of her four ally slots and the aim at the ally on every
think with Soothing Surge pressed on each, and a Lumeth windup: the same with
its cast in progress, so the ally is held through the windup on every think,
an Ondrel escape: a kite inside 5 m with Reed Step ready, the dash landing
search and the aim override on every think, a Brimwick escape: a kite inside 7
m with Flare Step ready, the landing search for a teleport that is not fixed
and the aim override on every think, a Brimwick windup: Firecracker's 24-tick cast frozen part-way, so `aim`
takes its capped branch over the winding-up area on every think (#187), a Skerrow escape with the EX Lunge away (#475): a retreat at
20 percent health with the target at 2 m, Lunge ready and 50 energy, so the EX rule of `exFor`
read per escape slot and the landing search with the 8 m of the EX variant run on every think
and the EX press (SHIFT, aimed 8 m off) is made on each, the same with a pillar on each of the five 8 m ends
(#475, decision 9 on #474), so the EX landing search fails on every think and the fall back
presses the base Lunge after a second search, a dodge: a Quillon standing with two
bolts at her, one along an axis and one on a diagonal, so the threat scan of
both and the sidestep run on every think, an orb contest: a Hargrim 7 m from the
orb with the orb up and the enemy far out of reach, so the nearer scan, the reach
scan and the path to the orb run on every think, an orb ignored: a Quillon
nearer the orb than an enemy in her reach, so the nearer scan passes and the reach
test stops the contest on every think, a Wrenna spend, the three Ysmeer scenes above, and an orb left to
an ally (#476): the orb contest scene with the bot's ally alive and nearer the orb, so that the ally
comparison of `nearestOfAllies` and its early return run on every think and the bot engages instead; no
other scene has a living ally in a match with the orb on, and it is the pin of that path: with an
object allocated after the dead-ally `continue` of `nearestOfAllies` it is the only scene red, 72 B a
think on Node 26.7.0 in Maglev alone (limit 8) and 288 B in the default tiers on Node 24 with three
objects (limit 128)), warms each bot up with 20000 thinks,
settles it in the default tiers (windows read like a round until one is under
the bound, at most 20, which decide nothing: a series that falls is a late
tier-up the settle absorbs, a series flat through the cap is a state it does not
cure and the log line names; see The default tiers on the runner) and reads
`process.memoryUsage().heapUsed` around one `think`, 600 samples per round. The
figure of a round is the median delta minus the median delta of an empty pair of
reads taken in the same loop, just before each think (a call of
`process.memoryUsage()` allocates its result object, 144 B in a tier that does
not optimise it away, and a pair read in another function sat in another tier
and moved a scene by 144 B on Node 24), and the lowest of three rounds of every
scene must be under a literal bound, 128 B per think. The think before the
rewrite (b09b437) read 4 to 56 KB per think; the current think reads 0 B, and
the bound sits between the two. The test also reads the sim's baseline step
against the floor of the sim's own check, which proves the counter moves, and it
checks that `think` leaves the checksum alone and that every scene stayed in its
intent. It gates on the native runner and not on the Linux container (batch #53
decision 12). Differential tests keep the allocation-free forms honest: `hypot2`
and `distanceInto` against `Math.hypot`, `lineOfSight` against the sim's
`hasLineOfSight`, and `segmentClear` against a copy of the implementation
before the rewrite and against the sampled clearance oracle. The test helpers
copy every input a bot returns, and a guard counts one distinct record per bot
per tick, since a stream of aliases would compare a few objects with
themselves.

A plan check in the same file reads the median `heapUsed` delta around one plan
step of the path follower, `followPathInto` on a fresh follower (the search, the
string pull, `splitPath`, the goal copy and, at an end in a blocked cell,
`nearestFreeCell`), over 600 start and goal pairs spread across arena 1, minus
the empty pair, on two spreads: clear (both ends in free cells) and fallback
(both ends at legal points inside blocked cells); all 600 pairs of each plan.
The lowest of three rounds must be under 2950 B (clear) and 2300 B (fallback).
Before the scratch the search read 55980 to 56436 B (clear) and 39288 to 39796 B
(fallback) per plan on Node 22. It now reads, as the rounds read: clear 2784 to
2800 B on Node 22 and 2784 B on Node 26, fallback 2072 to 2132 B on Node 22 and
1920 to 2064 B on Node 26. That is the output, about 46 objects of 56 B for a
path across the arena, in an array made at its final length: while `splitPath`
grew its array by push and the fallback copied it with a spread, Node 26 (V8
14.6) read 2904 to 3176 B on the fallback spread against 2280 B on Node 22, and
no one limit held on both. A fresh six-double object kept in a module variable
goes over the limit on both Node majors (lowest round, clear and fallback,
within 100 B between them) per edge test (44260 and 22792 B), per open push
(25716 and 14224 B), per point of `splitPath` (7320 and 4920 B) and per segment
of `splitPath` (3200 and 2400 B), and per cell of `nearestFreeCell` (19636 B,
fallback). Two mutations are at the edge and not guarded: per call of `plan`,
`findPath` or `pullString` reads 2952 B on clear, 2 B over the limit on both
majors (clean 2800 B on Node 22, 2784 B on Node 26), and per call of
`nearestFreeCell` is red on Node 22 (2400 to 2408 B on the fallback spread,
clean 2072 to 2132 B) but at the limit on Node 26 (2400 B in one run, 2256 B in
another, against 2300 B; clean 1920 to 2064 B), and invisible on clear. The
fallback limit stays 2300 B: 2200 B would leave Node 22's clean figure a margin
of 3 percent. A smaller object per plan or a typed array per search is not
measured and is the limit of this check, as a two-double point is for the think
bound. The steady-state scenes cannot see what only Maglev boxes (see
Allocation, In the browser). A fresh six-double object kept in a module variable
at each rewritten site of the think (`steerTowardInto`, `cellIndexAt`,
`clearShotWith`, `needsPlan`, `aim`, `segmentClear`) reads 168 B or more in the
scenes that reach it, and the same object in each new path of #98 (`waitsFor`,
the target's escape test, the Quiet Dart condition) reads 168 B in the skerrow
wait scene, and in each new path of #106 (the dash landing search, the near-ally
scan) 168 B in the lumeth escape scene on Node 22 and Node 26, and in each new
path of #112 (the ally scan, the aim at an ally that is pressed, the ally held
through a windup) 672 B (four slots of 168), 168 B and 168 B in the lumeth
scenes that run it, on both majors. A double argument to `waitsFor` read 16 B a
think on Node 26, so it takes the distance as a measure. The two scenes of #165
(Ondrel's Reed Step and Brimwick's Flare Step escapes) read 0 B in every round in
the default tiers on Node 22, 24 and 26 and in Maglev alone on Node 26.7, so the
non-fixed teleport of Flare Step (`Math.min` in `teleportEndInto`) does not box
there; the same object kept per escape gate (the line of the streak test in
`chooseEscape`) reads 168 B in each of them, and 336 B in the kite step scene and
Lumeth's escape scene, 168 B in the escape press scene, on Node 22.

The same file runs in a second project, `bots-heap-maglev` of
`vitest.heap.config.ts`, on Node 26.7 (V8 14.6) with `--maglev --no-turbofan
--no-concurrent-recompilation --no-use-osr`: Maglev alone, the tier a browser
match runs the bots in. The last two flags switch off background compilation
and on-stack replacement (OSR), which the browser keeps on, so the check
measures what Maglev's code boxes and not how the browser tiers the bots up:
that is the live probe's job (the Allocation section has
`--no-concurrent-recompilation` moving which functions box in the browser).
They are there because the figures otherwise depended on when V8 compiles a
function and when it replaces a loop of the test on the stack: on a loaded host
the draw block below read 480 B and a -0 pin 32 B in some runs of a clean tree
(4 of 18 and 15 of 36 tests, six copies in parallel), and once in about twenty
runs on the runner with the first flag alone. With both flags none of 27 copies
read it locally, and the final head's job was green in 5 of 5 runs on the
runner. That timing is the likely cause and not a proven one: Rosetta and
Docker did not reproduce the runner, and a hardware difference is not excluded.
The two flags do not pin everything. A major GC that falls inside a measured window clears the
weak objects that the shared Maglev code of `move` and `seekShot` embeds from bots that have
died (the scenes of an earlier test), marks the code for deoptimization (`embedded weak objects
cleared`) and the window reads 32 B a think, two boxes, from baseline code (480 B in a block of
15 thinks). That is why one more scene moved the two -0 pins to 32 B in about half the runs
(#290): the scene shifted where the GC fell. Traced runs on Node 26.7.0 with a copy of the orb
ignored scene: in every red run an incremental Mark-Compact fell inside window 0 of the first pin,
and `%GetOptimizationStatus` read `move` 16385 (Sparkplug) and `seekShot` 131073 after both
windows; in green runs the GC fell after the pins and every status read 25 (Maglev). The test
keeps every bot of the file reachable (`madeScenes`), so no bot the scene list made ever dies. That
stops the collection of dead bots and nothing more: bots that think in the same test before the
scene list was built still leave the first two scenes (press, engage stand) at 32 B (the tester's
variant, 40 bots of 1500 thinks each: 32 B in 16 of 16 runs on the head of #302, 10 of 10 with the
bots dropped, and on main in 4 of 4, where the press pin reads 32 B too; both -0 pins read 0 B on
the head in all 26 runs), so bots made through `scene()` are not safe from it either; tracked in #303. Main plus the copy read
6 of 16 runs red before and 0 of 48 after (the copy first, in the middle
and last); with Wrenna's scene as a list entry 10 of 12 runs were red before and 0 of 36 after.
The final head read 0 of 108 runs red over the file, copies of `orb ignored` and of `wrenna
spend` first, in the middle and last, and copies of the landing pin and of the computeCues pin,
and 0 of 18 in three batches of six copies in parallel.
The limits are literals of their own: 8 B a think for the scenes (they read 0
B; the smallest mutation is one 16 B box a think), and 2900 B clear and 2500 B
fallback for the plan step (clean 2784 B and 2400 to 2416 B: Maglev allocates a
little more for a fallback plan than the default tiers do). A guard fails with
the flags a worker lacks, or a V8 below 14, and a control, a loop of `hypot2`
calls whose result goes into a Float64Array, must read at least 16 B a call (it
reads 40 B), so a run that reads 0 B has not lost its tier. The project needs
Node 26: on Node 22 the whole config is red by design (the guard and the Maglev
checks fail on V8 12.4), and the Node 22 command is `--project bots-heap`.

The draw block reads the press scene in blocks of 15 thinks, one aim draw each,
the median of 600 blocks, since the per-think median hides the draw: 16 to 32 B
with `rng.next`, 0 B with the draw written out in `aim`, limit 8 B. The two -0
pins warm the press scene and the escape press scene up on whole-centimetre
aims, move the bots 1 to 3 m so that the aim and the landing fall in [-0.5, 0)
cm, count the aims of +0 that result (440 and 1200 of 1200 thinks) and read the
lower of the two windows after the move against 8 B: 944 B (aim) and 288 B
(landing) under `+ 0`, 0 B clean. A third pin of the same shape guards `computeCues`: Quillon
stands 8 m from Hargrim on an open lane with F ready, everything else on cooldown and herself
silenced, is warmed up at 99 energy and set to 100, so the wide-ultimate branch that no scene
reaches runs for the first time in the first window. It reads 0 B with the hoist, 224 B with
main's `computeCues` and 16 B with the import in the select, in 3 of 3 runs each, and a read
back of `computeCues`' clearance on fresh scratch objects (0.6 at 100, 0.5 at 99) shows that the
scene reaches the branch. A scene added to the list that reaches the branch first would warm it and
make the pin unable to fail. A fourth pin guards the loads of the reserve chain (#345): the same
Quillon, silenced, at 99 energy and in F's reach, is warmed up with F cooling down and has F taken
off its cooldown, so every load behind the cooldown test runs for the first time in the first
window; a read back of `cues.reserve` on fresh scratch objects (true with F ready, false with F cooling
down) shows that the scene reaches it. It reads 0 B with the fix and 96 B in both windows with main's
`computeCues`, in 3 of 3 runs each (and 80 B, with the wide-ultimate pin at 224 B, with the fix and
the #302 hoist reverted, 3 of 3). It is the first test of the file that thinks: every scene of the scene
test reaches the chain, `computeCues` is shared by every bot of the process, and a pin that runs
after them cannot fail (a scene of this shape run after the scene test read 0 B in both windows
with main's code). The mutation table in the header of the test
reverts each fix of a Maglev boxing site alone, on Node 26.7 in Maglev alone,
red in 3 of 3 runs, with the clean figures beside it (all 26 scenes at 0 B, the
plan step 2784 B and 2400 to 2416 B, the blocks and the four pins 0 B). The rows added by
#290 are `spendBase` (a double stored in a module variable: 32 B in Wrenna's scene) and
`computeCues` (above). Re-run on the final head: the `+ 0` pins (944 and 288 B), the bare
`Math.round` in `landingInto` (the landing pin's check that a +0 aim occurs fails), both
`Number.isFinite` rows (all 23 scenes 16 B, the draw block 240 B and the dodge block 144 B; five
scenes 16 to 96 B with the plan at 2912 B), `rng.ts:next` for the draw (32, 32, 24 B) and for the
coin (32 B), `waitsFor`, `bestDistance` and the orb row (64 and 80 B), each 3 of 3, and the
`{ slot, ex }` row in the default tiers on Node 22.23.3 (200 to 360 B in every scene, a red run of
14.2 to 14.7 s, the same as main's file). Two
mutations stay at 0 B and are listed there as unguarded: `Number.isFinite` for
the final aim test, and `needsPlan`'s distance through `hypot2`.

The dodge block reads the dodge scene in blocks of `castDelay + 1` = 9 thinks
with the two bolts renumbered at the start of each, so each block holds one coin
for each bolt (the scene itself draws a coin once and then never, and reads none
in a measured think); the median of 600 blocks, limit 8 B, 0 B clean. The four
rows of #137 in the header's mutation table, on Node 26.7 in Maglev alone, red
in 3 of 3 runs: a six-double object kept per projectile scanned (the dodge scene
304 B, the block 2736 B) and per sidestep (120 B and 120 B), the coin through
`rng.ts:next` (the block, 32 B: the scene reads 0) and a double argument to
`dodgeInto` (the scene 16 B, the dodge block 144 B and the draw block 240 B). In
the default tiers on Node 22 only the scan row (304 B) is over the bound of 128
B; the other three are Maglev's.

The CI runs the file in its own job: Node 26.7.0 (pinned: a bump means
measuring again) with both projects, and Node 24 with the default tier; Node 22
keeps the check in the unit job. On the runner (an AMD EPYC 7763), in the runs
of #114 (16 scenes; the dodge scene of #142, the 17th, read 0 B there too; 23
scenes after PR #302), Node 26.7.0 reads 0 B in every scene in both projects,
the plan step 2784 B clear and 2064 to 2068 B fallback in the default tier and 2784 B and 2400 to 2416 B
in Maglev alone, the control 40 B a call and the block and both pins 0 B; Node
24 reads 0 B in every scene and 2832 B clear and 2080 to 2084 B fallback for
the plan step, which are 2688 and 1936 B on its earlier runs, a spread of 144 B:
the limits are 2950 and 2300 B.

A stall tracker in the test helpers counts, per bot, consecutive ticks whose
input has `moveX` and `moveY` both 0, while some alive enemy is reachable on the
grid (a path exists between the free cells nearest the two champions) and the
bot is not in a stand this document describes: engage in range with line of
sight, kite in `[rangeMin, rangeMax]` with line of sight, retreat within 0.5 m
of its own spawn while the team of the bot is ahead or an enemy is in its reach (with
no enemy in reach and the team not ahead the deadlock rule says advance, so that stand
is a stall), or retreat standing in reach of its target with a clear shot (the latched
stand, which casts), or Skerrow's wait (an engage stand from 6 to 8 m with a
clear shot while her SPACE has 2 to 90 ticks left, the oracle's own literals).
The tracker works the team sums and the reach out with its own oracle
(`clearShotOracle`), not with the code of the bot. Idle counts as standing, and
a cornered kiter closer than `rangeMin` counts. Any other tick resets the run.
The tracker also counts the ticks of its worst run by intent, and the no-stall
messages print the counts ("in idle (engage 691, idle 15)"): the intent that
names a run is that of its last tick, so the stall of #129 filed as 706 ticks
in idle was 691 ticks of engage and 15 of idle once the target died.
No bot may stall for more than 120 ticks, in the headless run and in a
corner-start run: the same match with one bot in the north-east corner of arena
1 and a melee champion 2.83 m away on the diagonal, which the old stand rule
left frozen for the whole 3600 ticks. A bot pushed by another champion keeps a
non-zero input and is not counted: local avoidance is not built. A unit test of
the tracker drives it with stub bots and zero inputs over 10 observes: engaging
far from the enemy gives 10, retreating at the spawn while the team is ahead 0,
retreating at the spawn while the team is not ahead and nothing is in reach 10,
retreating at the spawn with an enemy in reach (the target or another one) 0,
with the enemy in range behind an obstacle 10, retreating 1 m off the spawn 10,
retreating in reach of the target with a clear shot away from the spawn 0,
kiting closer than `rangeMin` in sight 10, engaging in range 0, no alive enemy
0, and a non-zero input resets the run. A run of engage and then idle reports
both counts, and a run that ended leaves none in the next. The wait of
Skerrow reads 0 from 6 to 8 m at a SPACE cooldown of 2 to 90, and 10 at 5.95
and 8.05 m, at a cooldown of 0, 1 and 91, with no clear shot, for a Skerrow
with no kit and for a Hargrim. A row on the recorded stand of #123 (seed 6: two
Hargrims 2.139 m apart on arena 1, one ulp inside the inflated centre pillar,
kitted, so `rangeMax` is 2 and neither holds) reads 10 of 10 with the stubs
`engage` at both champions and zero inputs. Its reachability test goes through
the bots' own `nearestFreeCell`, so without the tolerance of `geometry.ts` it
reads 0: the search finds no free cell, the enemy reads unreachable and the
tracker counts nothing. That is why the tracker could not see the stand on the
bots of 9a9c653, where the stall ran to the tick budget, and why the row is red
without the tolerance.

`packages/bots/test/deadlock.test.ts` pins the rule. Unit scenes on frozen states cover
the advance, the stay of a team that is ahead, the tie (a mirror where all four advance),
the sum over the alive champions of the team, the flight when an enemy is in reach, the
walk around a pillar to a sight cell, and the latch with each of its four ends. A match
test replays the final state of the #58 run (health 3, 27, 26 and 13 of 160, 120, 160 and
120, everyone at its spawn, seeds 101 to 104) on both kit sets: the two bots of the team
that is behind are 1 m from their spawns within their reaction delay and a second, and a
death follows within 3600 ticks.

The rules of #225 (the energy orb) and their walk from the warning (#437), pinned on frozen scenes
with the orb on (`orb.test.ts`, `sceneOf` with its `orb` option: the match flow, `energyOrb`,
the round phase at `phaseTicks` 1200 unless given) and in one seeded match
(`orb-match.test.ts`). A contest is observed against a twin: the same state but
for `orb.taken = true`, thought on by a bot of the same seed; it is the first
think on which the two streams differ. The scenes: the contest comes exactly
`delay` thinks (30, 15 and 6 by tier) after the warning (settled at 1019, then 1020),
differs in `moveX` and `moveY` alone, and from the warning on the moves are those of
tick 1200 (the same rows at 1100 and at 1200, east along y 2.5 from 3 m west of the orb); a
stepped clone with the enemy idle emits `orbTaken` for the bot, on the first step that can
(phase tick 1201) when it starts at tick 1020 3 m away, and later when it starts at 1200; up (0, 500 and 1019
none; 1020, 1021, 1100, 1199, 1200, 1201 and 4000 contest; taken, the warmup, the round end and
the match end with `phaseTicks` 5000 none; free play and a match with no orb as with the orb off);
the threat at exactly `rangeMax` (no contest) and 0.05 m beyond it (contest), and an enemy within
`rangeMax` behind arena 1's rect that has no clear shot (contest, and in the open none); closer
(an enemy 0.05 m nearer and a mirror tie: no contest; 0.05 m farther: contest; a second enemy that
is not the target and is nearer: none; a dead enemy nearer: contest); the ally rule of #476 (an ally nearer:
the bot does not contest and the nearer ally does; the ally the farther one: the other way round; a mirror
tie: champion 0 contests and champion 1 does not; a dead ally nearer: contest; at tick 1100; and with the
fog on); the same threat,
nearer, second-enemy, phase, taken, free-play and no-orb scenes again at tick 1100; a remembered
enemy under fog at tick 1100 (one it remembers nearer the orb: the bot searches for its place instead of walking to
the orb; one it remembers far from it: it walks to the orb); the act-time check (the
orb taken inside the delay is never walked to); only the move (a retreating
Hargrim nearer the orb walks to it and still presses Iron Hide on the same thinks
as its twin); and a bot with no kit and no profile entry contests. The scenes of #437 were
committed red first and are each red under their mutation, applied alone to a copy of the branch
(8): the threshold back to 1200 (11 tests), one tick late at 1021 (4), the threat test dropped
from the contest (3), the nearer test dropped (6), no memory handed to `nearerThanEnemies` (1),
the act-time `orbUpInto` check dropped (1), the phase test dropped (2) and the taken test dropped
(20). The mutations of #225 that the old scenes covered still hold as listed there: the contest
never set; the flag decided at act time; an extra generator draw on a contest; the reach comparison
made strict; the clear shot dropped; `<=` for `<`; only the target compared; the dead counted;
allies counted; the intent replaced on a contest; a kit required for the contest.

The heap check has the scenes `orb contest` and `orb ignored` (see Allocation),
0 B per think on Node 22 and under Maglev on Node 26.7.0. A six-double object kept
in a module variable on the contest path of `decide` reads 152 B in the contest
scene, and in `nearerThanEnemies` 152 B in both, red on Node 22 in every round
(3 of 3 runs); a double argument to a call Maglev does not inline reads 64 and 80
B, red on Node 26.7.0 in Maglev alone (3 of 3 runs).

`orb-match.test.ts` plays a Lumeth and a Hargrim against a Lumeth and a Hargrim on
both arenas with the orb on (seeds 101 to 104, match seed 7, normal, 3 rounds to
win, to matchEnd, `SIX_SET`): the press oracle on every press, `think` leaves the
checksum alone, no blocked escape, no stall over 120 ticks (41 and 16), inside the
budget, and the bots take the orb in more than half of the rounds in which it is
collectible (the tally is `Played.orb` of `press-oracle.ts`: 2 of 3 on arena01 and 4 of 4 on
arena02 since only the nearer ally walks to the orb (#476; 3 of 4 and 3 of 3 since the walk from the warning of #437), 3 of 4 and 4 of 4 since #222, 5 of 5 and 3 of 4 before). With the contest switched off the two
cells are red. The pair was the Quillon v Lumeth mirror of #225 until #187
capped the one-hit area lead (see "The energy orb").

The identity harness (the 16 rows of PR #142's harness, orb off: free play has no
match flow, so `orbUpInto` is false on every think) is unchanged: all 16 hashes
and input streams are the same on main's `packages/bots/src` (b3a0134, with Durnhal's profile) and
on the branch (`cmp` on `hashes-*.txt` and `streams-*.json`), with the hashes of #213's
table: headless fb22c35a5f68, stall 418e9d6417a9, kits 4bb47dbeb659, kits301
3e8f97a889c6, kitsHard f8f77e6ad9ce, kitsEasy 8dde421a539f, kitsSwapped
11cdfcf07e77, kitsSeed99 d132e4b317b5, plain1200 3ad008d826fb, plainOther
c0a93f85762f, kitsLowEarly 2d49cd14d4d3, kitsLow2 ec66cc43b4b9, plainLow
9c75e0b4cb08, skerrow 2a564f23901b, lumeth2v2 8ce972930111 and lumeth3v3
bf55f9fe4df6.
