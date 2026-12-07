# Claudeline Champions: aim and range preview, and ability icons

Date: 2026-12-07
Status: proposed design, for the owner's approval (merging the pull request is the approval)
Owner: Thomas Mueller (sv-tmueller)

The owner asked on 2026-12-03 for an aim and range preview and for ability
icons. This is the design for both, issue
[#341](https://github.com/sv-tmueller/claudeline-champions/issues/341) of batch
[#359](https://github.com/sv-tmueller/claudeline-champions/issues/359), the
second slice of the presentation pass (the first slice is the camera,
[#336](https://github.com/sv-tmueller/claudeline-champions/issues/336)). It
contains no code and no art, and changes no other file. It drafts an amendment
of section 5 of the [design spec](2026-10-01-claudeline-champions-design.md) in
section 13, to be written by the build packages once the owner has approved.

How to read it. The document has two parts, and each can be approved without
the other: Part 1 (sections 4 to 8) is the preview, Part 2 (sections 9 to 12) is
the icons. Neither part refers to a decision of the other. Each decision has its
options, one recommendation and the consequences of each option, and each part
ends with a package map with sizes and blockers. Every claim about the code
names the file it comes from. Counts of kit data were made by reading
`data/kits/*.json` at commit `ae72bb9` (the head of `main` when this was
written) with a throwaway script that is not committed. A figure that is an
estimate says so; none was measured on a browser, because nothing is built.
Numbers that are starting values (opacities, heights, box sizes) are for the
owner to tune by eye, as the camera package does, and become named constants
when built.

The decisions that change the cast rules are marked **Change to
`docs/design/rules.md`**, with the sections and what they do to the bindings.
Only one option does, and it is not recommended (decision 2, option 4).

## 1. Intent and non-goals

Intent:

- Preview: before and while she casts, the player sees where the cast will land
  and how far it reaches, drawn from the same kit data the sim runs, so the
  picture cannot drift from the rules.
- Icons: each of the seven ability boxes of the HUD shows a picture, the key
  and the name of the ability, for all nine champions, and a champion added
  later costs as little as the options below allow.

Non-goals:

- Code, icons, models. This pull request is one new Markdown file.
- The rest of the presentation pass: lighting and ability effects, champion
  silhouettes, the redesign of the menu and the select. The kit panel of the
  select (#337, pull request 362) is open in a fix round and is not on `main`;
  the text of its names is named as a blocker where it is one.
- Fog of war, which has its own design (#340).
- Balance. No option changes a cooldown, a windup, a range or a number of any
  kit.

## 2. The decisions at a glance

| # | Part | Decision | Recommendation | Main cost of it |
|---|------|----------|----------------|-----------------|
| 1 | 1 | What is drawn for each effect | The footprint the sim will make, from kit data: a lane, a circle, a wedge, a landing ring; nothing for the four effects that land on the caster only | A lane does not stop at a pillar (the sim's bolt does); a teleport marker does turn red when the sim would block it |
| 2 | 1 | When it shows | During the windup of a cast in progress (no rule change), and while a new preview key is held | A new rebindable key: saved key settings must migrate, and a ready slot cannot be cast while the key is held |
| 3 | 1 | How it is drawn | Pooled flat meshes made at startup, in the style of `entity-views.ts` | 16 meshes and 6 materials; a new module for the heap probe to count |
| 4 | 2 | How the icons are made | Glyphs generated at startup from the effect types of each ability, in the HUD text colour | Abilities of one shape look alike: Quillon's seven slots show 3 different glyphs |
| 5 | 2 | The HUD box | Six units wide: the glyph, the key label (following the bindings) and the name | The row grows from 32 to 46 HUD units wide and 2 units taller |

The package map of Part 1 is section 8 (five packages, each M) and of Part 2
section 12 (four packages, S to M). Sizes are estimates, defined there.

# Part 1: the aim and range preview

## 4. What the code does today

These are the facts the options of Part 1 rest on.

- A held button casts at once. On every tick where a slot's button is held and
  the slot is ready, the cast starts, in the order F, R, E, Q, SPACE, M2, M1
  (`docs/design/rules.md` section 2.3; `startCast` in
  `packages/sim/src/cast.ts`). A ready slot's key therefore cannot be held to
  look at something: holding it fires it.
- The effects fire when the windup ends, and use the aim of that tick
  (`rules.md` 2.3; `fire` and `fireFrom` in `cast.ts`, which read
  `champion.aimX / 100` when the effects run). Of the 81 abilities of the nine
  kits (63 slots and 18 EX variants), 21 have a windup of 0 and fire in the
  tick the cast starts; 60 have a windup of 6 to 60 ticks (0.1 to 1 s), during
  which the champion still steers the aim.
- Where an effect fires from depends on the effects before it. Each top-level
  effect builds its context from where the caster stands when it runs
  (`runEffects` in `cast.ts`): a `teleport` moves her at once, so a later effect
  of the same list fires from the landing point (Skerrow's ultimate is a
  teleport then a melee arc); a top-level `dash` only starts the dash, which
  moves her in step 3f, so effects listed after it fire from the start point
  (Ondrel's SPACE); a dash's `then` effects fire where it ends, in the dash
  direction and not the aim direction (`fireDashThen` in `cast.ts`).
- The direction is the unit vector from the caster to the aim; when the aim is on
  the caster it is the team's forward direction, +x for team A and -x for B
  (`fireFrom`, `direction` in `packages/sim/src/geometry.ts`).
- What is drawn today is drawn after the cast: a sphere for each projectile and
  a translucent disc for each area (`createProjectileViews` and
  `createAreaViews` in `packages/client/src/entity-views.ts`). A melee arc and
  a teleport have no view: `routeEvents` in `packages/client/src/feedback.ts`
  has no case for either event, and `packages/client/src/audio.ts` only plays
  the hit sound for a melee arc with a target. An area is drawn at its
  `radius`; the sim hits a champion whose centre is within
  `radius + CHAMPION_RADIUS` (0.5 m) of it (`packages/sim/src/area.ts`), so a
  body that touches the disc is hit.
- The frame order is `frame` in `packages/client/src/main.ts`: `stepSim` first
  (`sampleAim`, which moves the camera and then reads the pointer into
  `aimX` and `aimY` in whole centimetres; then the steps), then `draw`
  (`interpolatePoses`, `followCamera`, the views, `render`). The camera follows
  the local champion since #336 (`packages/client/src/camera.ts`,
  `docs/architecture/client.md` Camera), so a resting pointer aims at new ground
  as she walks, and the preview, drawn from the same aim, follows it. While the
  self-cast key is held `toPlayerInput` replaces the aim by her own position
  (`packages/client/src/input.ts`).
- The same arithmetic already exists three times: in the sim (`cast.ts`), in the
  stat rows of the HUD text (`packages/client/src/ability-stats.ts`, #338: the
  Range of a projectile is `speed * lifetimeTicks / TICK_RATE`), and in the
  bots' reach bands (`packages/bots/src/reach.ts`, `effectReach`). Each walks the
  union of effects with a `switch` that covers every member and no default
  (`ability-stats.ts` ends its switches in an `unreachable` that fails to compile
  for a new member, and `effectReach` in `reach.ts` has a return type without
  `undefined`, so it fails the same way; `cast.ts` says in a comment that its
  switch is meant to stay exhaustive, and no lint rule enforces it). A new effect
  type therefore already fails two builds until each says what it does.
- `InputCore` does not say which slots are held. The held keys sit in a private
  set and `toPlayerInput` returns the button mask only
  (`packages/client/src/input.ts`).
- The frame path allocates nothing in steady state
  (`docs/architecture/client.md`, the paragraph "The frame path allocates
  nothing"): views are pooled, positions are written field by field (a
  `position.set(x, y, z)` boxes three doubles where V8 does not inline it), and
  a yaw goes through `rotation.fromArray` over a preallocated tuple
  (`placeChampion` in `packages/client/src/interpolate.ts`). The heap probe
  counts the modules that match `COMBAT_CODE` in `e2e/heap-probe.ts`; a new
  module is not counted until it is added there.
- Both probe specs hold the left mouse button, which is M1, to the end of their
  measured windows (`e2e/combat.spec.ts`, `e2e/live-probe.spec.ts`:
  `page.mouse.down()`), so the windup of an M1 is drawn in counted frames.
- Saved key settings are read whole: `parseBindings` in
  `packages/client/src/bindings.ts` refuses a set that lacks any action, and
  `readSettings` in `packages/client/src/platform.ts` then returns the defaults,
  so a new action in `ACTIONS` would reset every saved rebinding unless the read
  fills it in.

## 5. Decision 1: what is drawn for each effect

The shapes are the footprints of what the sim will make, centred as the sim
places them. They are the same sizes the HUD stat rows state and the discs of
`entity-views.ts` draw, so a number the player reads in a panel is a length on
the floor. The lengths and radii come from the kit data through the same fields
as `ability-stats.ts`; a unit test compares each shape's number with the stat
row of the same ability (decision 3, tests).

Direction `d` is the sim's: from the caster to the aim, or the team's forward
direction when the aim is on her. The aim distance `a` is the length of that
vector.

`AbilityEffect` (`packages/sim/src/kit.ts`) has ten members and nine `type`
strings, because `consumeCounter` has two variants. All ten are in the table.

| Member | What is drawn | Numbers (all from kit data) |
|--------|---------------|-----------------------------|
| `projectile` | A lane from the caster along `d`: a rectangle as long as the flight and as wide as the projectile | Length `speed * lifetimeTicks / TICK_RATE` (the Range row of `ability-stats.ts`), width `2 * radius`. With an `endArea`, also a circle of `endArea.radius` at the lane's end, where the sim spawns it on a lifetime end (`projectile.ts`, `spawnEndArea`). `pierce` changes nothing drawn. A projectile with `allyEffects` whose aim lies within 0.5 m of the caster spawns nothing (rules 2.5, `aimsAtSelf` in `cast.ts`): the preview then draws a ring on her own circle and no lane |
| `area` | A circle of `radius`. The centre is the caster for `self`; `d * distance` ahead for `ahead`; `d * min(range, a)` for `aim`, which is the clamp `placeArea` applies (so the circle slides to the cursor and stops at the range) | `radius`, `placement.distance` or `placement.range`. The fuse, the duration and the pulses are times and not places: nothing is drawn for them (the real disc shows the armed look of rules 2.7 once cast) |
| `meleeArc` | A wedge from the caster along `d` | Radius `radius`, half-angle `acos(cosHalfAngle)`; `-1` is a full circle. The sim hits bodies within `radius + 0.5` m whose centre is inside the arc (`packages/sim/src/melee.ts`), so the wedge is drawn at `radius` like an area |
| `dash` | A lane of 1 m (two champion radii) from the caster along `d`, `distance` long, with a ring of 0.5 m at the landing point. The `then` effects are drawn as if she stood at the landing point, in the direction `d` (a dash's `then` takes the dash direction) | `distance`, plus the `then` list drawn by this table. The dash does not clamp to the aim: it goes its full `distance` |
| `teleport` | A ring of 0.5 m at the landing point and a thin line from her to it; red when the sim would block it | Landing at `range` along `d` if `fixed`, else at `min(range, a)` (`cast.ts`). The block test is `hasLineOfSight` (`packages/sim/src/sight.ts`, exported from `packages/sim/src/index.ts`), the check `teleport` in `motion.ts` makes. Effects later in the same list are drawn from the landing point, with their direction taken again from there to the aim |
| `applyStatus` | Nothing | It lands on the caster; it has no place or reach |
| `shield` | Nothing | As `applyStatus` |
| `heal` | Nothing | As `applyStatus`. No shipped kit has a top-level `heal`; the heals of the kits ride a projectile or an area |
| `consumeCounter`, both variants (`bonusDamagePerStack`, and `cooldownTicksPerStack` with a `slot`) | Nothing | A marker the sim spends before the other effects (`fire` in `cast.ts`); the damage it adds rides a projectile, area or arc that is drawn |

Counted over the nine kits: of the 81 abilities, 3 have no drawn shape at all
(Hargrim R, Quillon R and Wrenna R, whose effects are only shields, statuses and
a counter spend), 68 have one shape and 10 have two (a dash with an area or an
arc at its end, a dash with an area at its start, a projectile with an end area,
an arc after a teleport, two areas of one slot). None has more. For an ability with no shape the preview
draws a ring on the caster's own circle, so that the preview key visibly
answers. This ring is the one thing drawn that is not an effect.

Two smaller choices sit inside this decision.

| Choice | Option | Consequences |
|--------|--------|--------------|
| Footprint or hit zone | Footprint (recommended): the sizes of the stat rows and of the discs | The preview is what appears after the cast, so no number disagrees with a panel. A champion whose body touches the edge is hit (0.5 m past the edge), which the player sees because the body is drawn with its own size |
| | Hit zone: every size grown by 0.5 m | Answers "will a champion standing here be hit", but the lane of Rod Bolt (radius 0.25 m) would be drawn 1.5 m wide where the bolt is drawn 0.5 m wide, and a Radius of 2 m in a panel would be a 2.5 m circle on the floor |
| Nominal or clipped | Nominal (recommended for the first package): a lane and a dash are drawn at full length | A lane through a pillar is wrong: the sim stops a bolt at the first obstacle that blocks projectiles or at the arena edge (`sweep` in `projectile.ts`) and a dash at the first push (`stepForcedMotion` in `motion.ts`). The player sees that the lane ends in the pillar and learns it. Cheap and allocation free |
| | Clipped: the lane stops where the sim's bolt would | Right for a straight bolt, and needs the sweep tests of `packages/sim/src/geometry.ts`, which the sim does not export, so the sim would export one function and the client would call it per frame with at most eight obstacles. It cannot predict a champion hit (that depends on where the other bodies are next tick). A later package (V5 of section 8) |

The teleport marker is the exception to "nominal": a blocked teleport costs the
slot's cooldown, 9 to 16 s for the four teleports of the nine kits, and does
nothing (the event carries `blocked`), so the red marker
is worth the one `hasLineOfSight` call. It may allocate a loop iterator in the
lower tiers (`for...of` over the obstacle list), so the heap probe decides it:
if the probe reads any bytes there, the client keeps its own copy of the test,
as the bots do (`packages/bots/src/sight.ts`).

The preview also has a state, the same one the cast has. It is ready when
`startCast` would start the slot now: cooldown 0, energy at least the cost (25
for an EX variant, 100 for F), not stunned or silenced, no windup in progress,
not rooted for an ability that holds a dash, the match in its `round` phase (or
free play), and she is alive. A preview that is not ready is drawn dimmed, still
an aiming aid. This is a fourth reader of the rule, after `startCast`,
`readSlotViews` in `packages/client/src/hud-views.ts` (cooldown, windup, the
ultimate's energy and silence) and the bots; a test plays the real sim and
checks that the preview is ready exactly when a held button starts a cast in the
next step (decision 3, tests).

## 6. Decision 2: when it shows

The sim's rule that a held ready button casts at once decides this. A preview
that needs a key held cannot use the slot's own key.

| # | Option | Changes the rules? | Consequences |
|---|--------|--------------------|--------------|
| 1 | **Windup:** while a cast is in its windup (`champion.cast` is not null), draw the preview of that ability, with the live aim | No | Shows the effects' place during the 60 of 81 abilities that wind up (0.1 to 1 s), when the aim still counts, and is the preview closest to the truth about the next tick. Nothing for the 21 instant abilities, and nothing before the player commits. No key, no setting. The probe's two scenes hold M1, so it is drawn in counted frames |
| 2 | **A preview key:** a new rebindable action `preview` (default `V`, free in `rules.md` section 6; the owner may choose another). While it is held, the slot keys and the two mouse buttons do not cast: the slot the sim would try first among those held (the order of 2.3) is previewed, and Shift selects its EX variant | **Change to `docs/design/rules.md` section 6, not to when a cast starts.** The keys table gains a row; "ten keys can be rebound" becomes eleven; one sentence in 2.3 says that a held preview key stops the client sending slot buttons. The sim, the protocol, the server and the bots are unchanged: the input mapper only drops the slot bits (`packages/client/src/input.ts`) | Previews any slot before committing, ready or on cooldown. Costs a key. Adding the action to `ACTIONS` (`packages/client/src/bindings.ts`) makes every saved settings text fail `parseBindings` and reset to the defaults, so the read must default the missing action (and keep the ten saved ones); `menu.ts` (its `shown` record), `menu-dom.ts` (a row), and the tests that pin the ten (`bindings.test.ts`, `menu.test.ts`, `menu-dom.test.ts`, `platform.test.ts`, `e2e/menu.spec.ts`) change. A ready slot cannot be cast while the key is held, which is the point and the risk (a player who forgets it holds `V` and nothing fires) |
| 3 | **Always, for one slot:** M1's preview is drawn whenever she is alive in a round | No | Nothing to learn and nothing to hold: a laser sight. It is on all the time, also while the M1 is on cooldown, so the floor carries one more shape in every frame of a fight, and nothing shows for the other six slots. The probe's scenes would draw it in every counted frame |
| 4 | **Cast on release:** hold the slot's key to preview, release to cast | **Change to `docs/design/rules.md` sections 2.3 and 6, and it changes when a cast starts.** See below | The only option where the preview is also the aiming step. The strongest change of feel |

What option 4 does to the cast rules and the bindings, in full, because it is the
one the issue asks to mark:

- Section 2.3 says "Buttons are held, not pressed once. On every tick where a
  button is held and its slot is ready, the cast starts. Holding M1 repeats the
  basic attack." Under option 4 a slot key's cast starts on the tick after it is
  released, not on the tick it is pressed, by the length of the hold. The sim is
  unchanged (it still reads a `buttons` mask each tick, `packages/sim/src/input.ts`
  and `cast.ts`), so the bots, the replays and the checksums do not move; the
  change is entirely in the input mapper (`packages/client/src/input.ts`) and in
  the two rules.md sentences.
- Bindings: SPACE, Q, E, R and F become press, hold, release. M1 and M2 cannot
  take it without ending "Holding M1 repeats the basic attack", so either they
  keep hold-to-fire (a split rule: five slots fire on release, two on hold) or
  all seven fire on release (the basic attack becomes one click per swing). Shift
  and C are read at the release tick. There is no cancel: Escape opens the menu
  (`rules.md` section 6), so a cancel needs a new binding, with the saved-settings
  consequence of option 2.
- `input.ts` says "There is no press latch, so a tap shorter than one frame can be
  missed". A release must be latched: the mapper keeps the slot's bit set until the
  sim starts the cast or the slot is found not ready, else a quick tap is lost.
  Online, the bit rides inputs the server takes one per tick and repeats with
  `buttons` cleared when its queue is empty (`docs/superpowers/specs/2026-10-17-online-design.md`
  section 7), so the latch has to span more than one input.
- A cast then cannot start in the tick the key goes down, so every reaction cast
  (a stun to interrupt, a dash to dodge) is slower by the length of a hold. A
  window of 1 tick to 1 s is the player's, but a fast player taps.

Recommendation: options 1 and 2, as two packages (V3 and V4 of section 8). Option
1 is free of rules and is the truthful part. Option 2 gives the cue before the
commitment without touching the start of any cast. Not options 3 and 4: option 3
puts one permanent shape on every frame of a fight for one slot, and option 4
changes the feel of all seven slots, the basic attack and the online input in
one step. If the owner finds a key too much, approving option 1 alone leaves V3
and drops V4.

## 7. Decision 3: how it is drawn

| Option | How | Consequences |
|--------|-----|--------------|
| A (recommended) | Pooled flat meshes made at startup, as `entity-views.ts` does: fills and outlines with `MeshBasicMaterial`, laid flat on the ground | Steady state allocates nothing. Fill, outline and lane width are drawn. 16 meshes, 6 materials, 4 geometries and a wedge geometry per distinct arc angle of the kit |
| B | Line loops only, as `debug-overlay.ts` does (`LineLoop`, 1 px lines) | Cheapest. A WebGL line is one pixel wide at every zoom: no lane width, no fill, and a faint shape on a bright floor at the far zoom. The debug overlay is switched off by default and styled as a debugging aid |
| C | An HTML or canvas layer over the scene, projecting the points through the camera | Crisp lines, but a projection per point each frame (`Vector3.project` writes into a vector, so it can be made allocation free, with effort), the pixel ratio and resize to keep in step with `main.ts`, and a second drawing system next to the three scene. The HUD takes no pointer events (`hud.css`), so a canvas would have to as well |

Option A in detail, so that the package is bounded.

- **Pools.** A pool per shape kind (disc, ring, lane, wedge), four slots each,
  made at startup; a plan with more than four of one kind draws the first four.
  The nine kits need at most two shapes in an ability (section 5), and a roster
  test pins "no ability has more than four of a kind" so that a kit that does is
  caught when it is added. Two shapes of the same kind, centre and size (Ondrel's
  Reed Fence is two equal circles) are drawn once.
- **Geometry.** A unit disc `CircleGeometry(1, 48)` and a unit ring
  `RingGeometry(0.92, 1, 48)` as the armed look of `entity-views.ts`; a unit
  lane, a plane one unit long that starts at its origin; a wedge per distinct
  `cosHalfAngle` in the local champion's kit, built at match start from
  `CircleGeometry(1, 24, -h, 2h)` for half-angle `h`. The nine kits use three
  distinct angles (100 degrees, 90 degrees and the full circle). A mesh is laid
  flat by `rotation.x = -PI / 2` (as `grow` in `entity-views.ts` does) under a
  `Group` whose yaw is the direction, set through `rotation.fromArray` over a
  preallocated tuple like `placeChampion`.
- **Plans.** At match start the client builds, for the local champion's kit only,
  a plan for each slot and each EX variant (7 + 2 = 9 plans, each at most two
  shape records of integers and doubles), by one walk over the effects with an
  `unreachable` default. A frame picks one plan (by option 1's `champion.cast`, or
  option 2's held slot), reads the drawn pose and the aim in centimetres from
  `main.ts`, and writes each shape's position, yaw, scale and `visible` by field.
  It reads no kit and builds no object.
- **Materials.** Ready (the ally projectile colour `PROJECTILE_ALLY_COLOUR`, with a
  fill of the faint opacity the armed look uses and an outline of 0.9), not ready
  (a grey), blocked (the enemy bar colour `ENEMY_BAR_COLOUR` in
  `packages/client/src/health-bars.ts`); a mesh takes a material by assignment, only
  when its state changes. The colours must stay outside the pixel boxes the e2e
  specs count (white, the yellow ring `#ffd23f`, the magenta overlay), as
  `hud-palette.test.ts` does for the HUD; the ally colour already does, since
  projectiles use it.
- **Height.** Above the overlay lines at 0.02 (`debug-overlay.ts`), the area discs
  at 0.03 (`entity-views.ts`) and the impact rings at 0.04
  (`packages/client/src/impact-rings.ts`), so that it reads over the disc it
  announces: a starting value of 0.05.
- **Where it runs.** In `draw` of `main.ts`, after `followCamera` and with the
  other views, from `humanPose` (the drawn, interpolated pose) and the current
  `aimX` and `aimY`. The sim steps with the champion's position of its own tick,
  so the preview and the cast can differ by the walk of one tick, about 0.09 m at
  the base speed of 5.5 m/s (`packages/sim/src/constants.ts`). While the
  self-cast key is held the aim is her own position and the preview shows what the
  sim then does: the team's forward lane for a non-ally projectile, the self ring
  for an ally projectile, a circle at her feet for an `aim` area.
- **Hook.** A `data-preview` attribute with the number of drawn shapes, written
  from a table only on a change (the rule of `main.ts` for hooks), for the e2e
  spec.
- **Online.** The local champion is `HUMAN_ID` in `main.ts`, as for the HUD; the
  online client takes its local champion index wherever the HUD does
  (`docs/superpowers/specs/2026-10-17-online-design.md` section 9). Nothing is
  sent: the preview is local.

Tests (the first, red, in each package): one case per member of the union, ten, in
the style of `ability-stats.test.ts`, each reading a real kit; the preview's
numbers against the stat rows for every slot of the nine kits; and two oracles on
the real sim (the pattern of `entity-views-sim.test.ts`): that the preview's
circle, lane end and landing point equal where `step` puts the area, the
projectile after `lifetimeTicks` and the champion after a teleport, and that
"ready" equals "a held button starts a cast in the next step".

What a kit added later costs in Part 1: no code. The plans are built from kit data
at match start, so a new kit's shapes appear with the kit; the roster test of four
shapes of a kind is the only guard. What a new effect type costs: one `case` in
the walk and a row of the table of section 5, which the compiler demands, and the
design doc first, as section 4.6 of the design spec says for any new primitive.

## 8. Package map, part 1

Sizes are estimates on a planning scale and were not measured: S is one module and
its test, M is two to four modules with tests and a document, L is more than that
or needs an owner decision on the way. Each package is one pull request. The rows
are for the recommended options: the footprint, nominal lanes, options 1 and 2
of decision 2, and pooled meshes.

| # | Package | Size | Blocked by |
|---|---------|------|------------|
| V1 | `client`: `preview-plan.ts`, the walk of an ability to shape records for the local champion's kit (all ten members, the dash and teleport origins, the aim clamp, the self ring), the ready test, unit tests including the stat-row comparison, the sim oracles and the roster test | M | this spec |
| V2 | `client`: `preview-views.ts`, the pools, geometries and materials, the per-frame placement by field, tests in the style of `entity-views.test.ts` (counts, no new object after startup) | M | V1 (the shape record) |
| V3 | `client`: the wiring of option 1: `main.ts` (`scene.add`, the call in `draw` after `followCamera`, the `data-preview` hook), `COMBAT_CODE` in `e2e/heap-probe.ts` gains `preview-plan` and `preview-views` (pinned by `tests/heap-probe.test.ts`), `e2e/preview.spec.ts` with a screenshot `preview.png` (added to the list in `CLAUDE.md`), `client.md`, spec section 5 amendment (section 13), `rules.md` is unchanged | M | V1, V2. #336 is merged (`ae72bb9`), so the camera is not a blocker |
| V4 | `client`: option 2: the `preview` action in `bindings.ts` and its default, the defaulting read of saved bindings in `platform.ts`, the `Menu` and menu DOM rows, `toPlayerInput` dropping the slot bits while the key is held and `InputCore` exposing the previewed slot (callers: `main.ts`, `self-cast-scene.test.ts`, `input.test.ts`; `menu.test.ts` and `menu-dom.test.ts` create the core), the tests that pin the ten actions, `e2e/menu.spec.ts`, a probe window that holds the key, `rules.md` section 6 and one sentence of 2.3 | M | V3, and the owner's choice of the default key |
| V5 | `sim` and `client`: the clipped lane (decision 1): one exported sweep function and its per-frame use, with a probe window | M | V3. Optional: only if the owner wants it after seeing V3 |

Order: V1, V2, V3, then V4 and V5 in either order. Without option 2, V4 is dropped
and the preview is the windup preview alone.
