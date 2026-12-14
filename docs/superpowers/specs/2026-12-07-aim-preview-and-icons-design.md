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
`data/kits/*.json` at commit `fa84931` (the head of `main` when this was last
revised) with the script printed in section 15, which reproduces every one of them.
A figure that is an estimate says so; none was measured on a browser, because
nothing is built.
Numbers that are starting values (opacities, heights, box sizes) are for the
owner to tune by eye, as the camera package does, and become named constants
when built.

The options that change `docs/design/rules.md` are marked **Change to
`docs/design/rules.md`**, with the sections and what they do to the bindings. Two
do (decision 2, options 2 and 4). Option 2 adds a binding and does not change when
any cast starts; only option 4 does, and it is not recommended.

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
  select (#337, pull request 362) is merged (`fa84931`): the table of ability
  names and the panel are on `main`, and Part 2 reads them there.
- Fog of war, which has its own design (#340, in pull request 363, open and not
  merged when this was revised).
- Balance. No option changes a cooldown, a windup, a range or a number of any
  kit.

## 2. The decisions at a glance

| # | Part | Decision | Recommendation | Main cost of it |
|---|------|----------|----------------|-----------------|
| 1 | 1 | What is drawn for each effect | The footprint the sim will make, from kit data: a lane, a circle, a wedge, a landing ring; nothing for the four effect types that have no place (status, shield, heal, counter spend) | A lane does not stop at a pillar (the sim's bolt does); a teleport marker does turn red when the sim would block it |
| 2 | 1 | When it shows | During the windup of a cast in progress (no rule change), and while a new preview key is held | A new rebindable key: saved key settings need a rule for it (fill, with a collision on `KeyV`, or reset), and a ready slot cannot be cast while the key is held |
| 3 | 1 | How it is drawn | Pooled flat meshes made at startup, in the style of `entity-views.ts` | 16 meshes and 6 materials; two new modules for the heap probe to count |
| 4 | 2 | How the icons are made | Glyphs generated at startup from the effect types of each ability, in the HUD text colour | Abilities of one shape look alike: Quillon's seven slots show 3 different glyphs |
| 5 | 2 | The HUD box | 6.5 units wide: the glyph, the key label (following the bindings) and the name | The row grows from 32 to 49.5 HUD units wide and 2 units taller |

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
  union of effects with a `switch` over its members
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
| `teleport` | A ring of 0.5 m at the landing point and a thin line from her to it; red when the sim would block it | Landing at `range` along `d` if `fixed`, else at `min(range, a)` (`cast.ts`). The rule is `hasLineOfSight` (`packages/sim/src/sight.ts`, exported from `packages/sim/src/index.ts`), the check `teleport` in `motion.ts` makes; the preview gets its answer from a function its caller passes in, which is the sim's allocation-free port of that rule (below). Effects later in the same list are drawn from the landing point, with their direction taken again from there to the aim; when the marker is red they are drawn from where she stands, because a refused teleport leaves her there (#427) |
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
| | Clipped: the lane stops where the sim's bolt would | Right for a straight bolt, and needs the sweep tests of `packages/sim/src/geometry.ts`, which the sim does not export, so the sim would export one function and the client would call it per frame with at most eight obstacles that block projectiles (7 on arena01 and arena03, 8 on arena02, `data/arenas/`). It cannot predict a champion hit (that depends on where the other bodies are next tick). A later package (V5 of section 8) |

The teleport marker is the exception to "nominal": a blocked teleport costs the
slot's cooldown, 9 to 16 s for the four teleports of the nine kits (Brimwick's and
Quillon's SPACE, Skerrow's R and F), and does nothing (the event carries
`blocked`), so the red marker is worth one block test per frame. The sim's
test, `hasLineOfSight`, is a poor fit for a frame that allocates nothing: the
comment of the bots' copy of it says it allocates about 128 B a call on arena01,
because each sweep it calls returns a double that V8 boxes
(`packages/bots/src/sight.ts`).

The preview has no line-of-sight code of its own, and no copy of the rule. The
block test comes from the sim, in two steps that the package map follows. V1's
plan takes the test as a function the caller passes in (the two ends of the
segment in, whether the sim would block it out), so `preview-plan.ts` imports
none and is tested with a function the test supplies. V3 binds the function that
F1 of the fog-of-war design exports from the sim (`vision.ts`; issue #382, row F1
and section 6.1 of `2026-12-07-fog-of-war-design.md`): the allocation-free port of
`hasLineOfSight` that F1 writes for its `teamSight`, bound to the arena in play.
The export and its name are F1's to make, so V3 is blocked by F1. That is one
statement of the rule for both specs, kept equal to `hasLineOfSight` by F1's own
unit test (random segments and the grid of every arena), and its allocation is
measured by F1's own allocation test in Node, the one the bots' `sight.ts` has,
and not by the heap probe. The probe could not measure it in any case:
`summarise` in `e2e/heap-probe.ts` counts only the client modules of
`COMBAT_CODE` and files the sim's bytes under `sim/` (`tests/heap-probe.test.ts`,
"nothing from the sim or the bots"). So V3's probe window needs only a drawn
preview, and no scene has to make a teleport: both scenes hold M1
(`e2e/combat.spec.ts`, `e2e/live-probe.spec.ts`), whose windup draws the preview
under option 1 of decision 2. Of the four teleports only Skerrow's F has a
windup (18 ticks), so under option 1 the marker shows for that one, and for the
other three only under option 2.

The preview also has a state, the same one the cast has, and "ready" is defined
against the order of `step` (`packages/sim/src/step.ts`): in a champion's turn,
`tickCooldowns` runs first, then `advanceWindup` (which fires a windup that ends
this step), then `startCast`, which reads the buttons of that step. A frame
reads the state after a step, so the preview of a slot is ready when a held
button for that slot would start a cast in the next step: the match is in its
`round` phase (or free play) and she is alive; the slot's cooldown is at most 1,
since `tickCooldowns` takes 1 off first; no windup is in progress, or its
`windupLeft` is at most 1, since `advanceWindup` ends it before `startCast` looks;
energy is at least the cost (25 for an EX variant, 100 for F); she is not stunned
or silenced; and she is not rooted when the ability holds a dash. A windup that
ends in that step fires first and can change two of those reads before
`startCast` sees them: a counter spend can cut a cooldown, and a hit its arc lands
can add energy (`fire` in `cast.ts`, `landHit` in `energy.ts`). A stun that another
champion lands earlier in the same step is not known either. The preview does not
model them, and the oracle below excludes them (a lone champion, no counter spend),
so the preview can be wrong for one step in those cases. A preview that is
not ready is drawn dimmed, still an aiming aid. The preview of a windup in progress
(option 1) is of a cast that has started and will fire, so it is drawn in the ready
look and is not subject to this test. "Ready" is a fourth reader of the rule, after `startCast`,
`readSlotViews` in `packages/client/src/hud-views.ts` (cooldown, windup, the
ultimate's energy and silence) and the bots; a test plays the real sim and
checks that the preview is ready exactly when a held button starts a cast in the
next step, on every tick of a cooldown and of a windup, including the ticks where
the cooldown or `windupLeft` is 1 (decision 3, tests).

## 6. Decision 2: when it shows

The sim's rule that a held ready button casts at once decides this. A preview
that needs a key held cannot use the slot's own key.

| # | Option | Changes the rules? | Consequences |
|---|--------|--------------------|--------------|
| 1 | **Windup:** while a cast is in its windup (`champion.cast` is not null), draw the preview of that ability, with the live aim | No | Shows the effects' place during the 60 of 81 abilities that wind up (0.1 to 1 s), when the aim still counts, and is the preview closest to the truth about the next tick. Nothing for the 21 instant abilities, and nothing before the player commits. No key, no setting. The probe's two scenes hold M1, so it is drawn in counted frames |
| 2 | **A preview key:** a new rebindable action `preview` (default `V`, free in `rules.md` section 6; the owner may choose another). While it is held, the slot keys and the two mouse buttons do not cast: the slot the sim would try first among those held (the order of 2.3) is previewed, and Shift selects its EX variant | **Change to `docs/design/rules.md` section 6, not to when a cast starts.** The keys table gains a row; "ten keys can be rebound" becomes eleven; one sentence in 2.3 says that a held preview key stops the client sending slot buttons. The sim, the protocol, the server and the bots are unchanged: the input mapper only drops the slot bits (`packages/client/src/input.ts`) | Previews any slot before committing, ready or on cooldown. Costs a key. Adding the action to `ACTIONS` (`packages/client/src/bindings.ts`) makes every saved settings text fail `parseBindings` (it refuses a set that lacks any action) and reset to the defaults, and the choice of what the read does about it is a consequence of this option (below). `menu.ts` (its `shown` record) and `menu-dom.ts` (a row) change, and so do the tests that pin the ten or build them from the defaults: `bindings.test.ts` (the list of ten and the ten distinct codes), the ten key texts of `menu.test.ts`, and `platform.test.ts` (its `CUSTOM` set and the nine-key case); `menu-dom.test.ts` and `e2e/menu.spec.ts` pin no count and change only to add a row case. A ready slot cannot be cast while the key is held, which is the point and the risk (a player who forgets it holds `V` and nothing fires) |
| 3 | **Always, for one slot:** M1's preview is drawn whenever she is alive in a round | No | Nothing to learn and nothing to hold: a laser sight. It is on all the time, also while the M1 is on cooldown, so the floor carries one more shape in every frame of a fight, and nothing shows for the other six slots. The probe's scenes would draw it in every counted frame |
| 4 | **Cast on release:** hold the slot's key to preview, release to cast | **Change to `docs/design/rules.md` sections 2.3 and 6, and it changes when a cast starts.** See below | The only option where the preview is also the aiming step. The strongest change of feel |

What option 2 does to saved key settings, as consequences of its choice. A set
saved today holds the ten actions and no `preview`; `V` is not reserved, so a player
may have bound it to another action (`input.test.ts` binds the self-cast to `KeyV`,
and `rebind` accepts it). Filling the missing action with the default would then put
`KeyV` on two actions, which is exactly the duplicate `parseBindings` refuses and the
reason its comment gives for reading the defaults whole ("a per-field merge could
create a duplicate"; `platform.test.ts` pins both a missing action and a shared code).
The two ways to read such a set:

| Rule | What it does | Consequences |
|------|--------------|--------------|
| Fill, with a collision rule (recommended for V4) | The read keeps the ten saved actions and sets `preview` to `KeyV` when no saved action holds `KeyV`; when one does, the set reads as the defaults whole, as any other duplicate does | Only a player who moved a key onto `V` loses their bindings, and the mute and the volume are kept for everyone else. It needs new read code and a case for each branch in `platform.test.ts`, and the case that now reads "a missing action reads the defaults" changes for `preview` |
| Reset, as #162 chose for the self-cast key | No fill: a set without `preview` reads as the defaults whole and the mute and the volume reset (to false and to 1), with no version bump (`docs/architecture/client.md`, Platform; `platform.test.ts`, "a set saved before the self-cast key existed") | No new read code, and no collision to decide. Every player who rebound any key loses all of them once, and loses the mute and the volume |

Pull request 364 (#339) is merged (`cc7dd11`) and changed the same read: `Settings`
version 3 carries a volume, and a version 1 or 2 text migrates. The default zoom of
#344 (`722f6e4`) has since made it version 4, so V4 is written against that read, with
the same two rules.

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
  (a stun to interrupt, a dash to dodge) comes later by however long the key was
  held; a quick tap keeps it short, and the latch above is what makes a tap work.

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
| A (recommended) | Pooled flat meshes made at startup, as `entity-views.ts` does: fills and outlines with `MeshBasicMaterial`, laid flat on the ground | Steady state allocates nothing. Fill, outline and lane width are drawn. 16 meshes, 6 materials, 3 geometries (disc, ring, lane) and a wedge geometry per distinct arc angle of the kit |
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
  self-cast key is held the aim is her own position rounded to the centimetre
  (`toPlayerInput` in `packages/client/src/input.ts`), so the sim's direction is
  the rounding residue: an arbitrary direction under a centimetre, and the team's
  forward direction only when the residue is exactly 0 (`fireFrom` in `cast.ts`;
  `docs/architecture/client.md`, "Known effects of holding C"). The client cannot
  know which, so the preview draws what does not depend on the direction as the sim
  does it: the self ring for an ally projectile (nothing spawns), a circle at her
  feet for an `aim` area, and a ring at her feet for a teleport that is not `fixed`
  (the aim distance is under a centimetre). For every shape whose place depends on
  the direction (a lane, a wedge, a dash, an `ahead` area, a `fixed` teleport) it
  draws no shape but the self ring.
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
| V1 | `client`: `preview-plan.ts`, the walk of an ability to shape records for the local champion's kit (all ten members, the dash and teleport origins, the aim clamp, the self ring), the ready test (against the order of `step`, section 5), the block test of the teleport marker as a function its caller passes in (section 5: no line-of-sight code of its own), unit tests including the stat-row comparison, the sim oracles, the red and the clear marker under a passed function, and the roster test | M | this spec |
| V2 | `client`: `preview-views.ts`, the pools, geometries and materials, the per-frame placement by field, tests in the style of `entity-views.test.ts` (counts, no new object after startup) | M | V1 (the shape record) |
| V3 | `client`: the wiring of option 1: `main.ts` (`scene.add`, the call in `draw` after `followCamera`, the `data-preview` hook), the call that binds the export of F1 of the fog-of-war design (the allocation-free port of `hasLineOfSight`, section 5) to the arena and passes it to the plan, `COMBAT_CODE` in `e2e/heap-probe.ts` gains `preview-plan` and `preview-views` (its user `summarise` is covered by `tests/heap-probe.test.ts`), a probe window in which a preview is drawn, which both scenes' held M1 gives under option 1, so no teleport and no Skerrow window (the block test is measured by F1's allocation test in Node, section 5), `e2e/preview.spec.ts` with a screenshot `preview.png` (added to the list in `CLAUDE.md`), `client.md`, spec section 5 amendment (section 13), `rules.md` is unchanged | M | V1, V2 and F1 of the fog-of-war design (#382), which exports the block test. #336 is merged (`ae72bb9`), so the camera is not a blocker |
| V4 | `client`: option 2: the `preview` action in `bindings.ts` and its default, the read of saved bindings in `platform.ts` by the rule the owner picks in section 6 (fill with the `KeyV` collision rule, or reset as #162 did) with a case for each branch (the case of `platform.test.ts` that a missing action reads the defaults whole changes for the new action under the fill rule), the `Menu` and menu DOM rows, `toPlayerInput` dropping the slot bits while the key is held and `InputCore` exposing the previewed slot (callers: `main.ts`, `self-cast-scene.test.ts`, `input.test.ts`; `menu.test.ts` and `menu-dom.test.ts` create the core), the tests that pin the ten actions (`bindings.test.ts`, `menu.test.ts`, `platform.test.ts`), an e2e row case in `e2e/menu.spec.ts`, a probe window that holds the key on a teleport slot, `rules.md` section 6 and one sentence of 2.3 | M | V3, and the owner's choice of the default key and of the settings rule. Pull request 364 (#339) is merged (`cc7dd11`): V4 starts from `Settings` with a volume and a `Menu` that takes one |
| V5 | `sim` and `client`: the clipped lane (decision 1): one exported sweep function and its per-frame use, with a probe window | M | V3. Optional: only if the owner wants it after seeing V3 |

Order: V1, V2, V3 (which also waits for F1 of the fog-of-war design), then V4 and V5 in either order. Without option 2, V4 is dropped
and the preview is the windup preview alone.

# Part 2: the ability icons

## 9. What the code does today

These are the facts the options of Part 2 rest on.

- The HUD has seven ability boxes, one per slot, built once by `buildHud` in
  `packages/client/src/hud-dom.ts`: a `data-slot` box with a key span and a
  seconds span, and no picture. The key span shows the slot's own name (`M1`,
  `M2`, `SPACE`, `Q`, `E`, `R`, `F`), not the key bound to it, and nothing
  rewrites it when a key is rebound (`Menu.capture` in `menu.ts` calls
  `input.setBindings` and has no link to the HUD).
- A box is 4 HUD units square, the row of seven is 32 units wide (`hud.css`: seven
  boxes of 4, six gaps of 0.5, a padding of 0.5 on each side), centred, 6.8 units
  above the bottom, over the health bar, which is 36 units wide. One unit is
  `min(1vw, 1.78vh)`: 12.8 px at 1280 by 720, 19.2 px at 1920 by 1080 and 38.4 px
  at 3840 by 2160.
- A box carries four states as attributes, written by `Hud` in
  `packages/client/src/hud.ts` from `readSlotViews` in `hud-views.ts`:
  `data-ready`, `data-windup`, `data-blocked` and `data-silenced`, styled by
  opacity and border colour in `hud.css`. The e2e specs read them
  (`e2e/scene.spec.ts`, `e2e/combat.spec.ts`, `e2e/hud.spec.ts`,
  `e2e/self-cast.spec.ts`, `e2e/live-probe.spec.ts`).
- The HUD style is checked by `packages/client/src/hud-palette.test.ts`: colours
  are hex literals only in the custom properties of `#hud`, the text colour stays
  under 250 in every channel, every colour stays at least 80 (RGB distance) from
  every champion body colour, sizes derive from `--hud-u` and never use pixels,
  the silenced rule is the last slot rule, and nothing takes pointer events
  (`e2e/scene.spec.ts` checks that a right click on a box reaches the canvas). So
  the HUD can show no hover tooltip, and a picture must be painted in a colour of
  the palette.
- The names exist, in the roster documents: 63 ability names in
  `docs/design/roster-v1.md`, `roster-v2.md` and `roster-v3.md` (counted by the second
  script of section 15 over their ability tables). The longest are 14 characters
  (Soothing Surge, Throwing Knife, Reaper's Dance, Drowned Ground); 24 are longer
  than 10 characters and 10 longer than 12. The table of names in code is on `main`
  (pull request 362, #337, merged as `fa84931`): `abilityText(id)` in
  `packages/client/src/ability-text.ts` returns a name and a sentence for each
  slot of the nine champions, and `ability-text.test.ts` pins the 63 names against
  the roster documents. `packages/client/src/roster.ts` names the champions only.
- `ability-stats.ts` on `main` (#338) turns a slot into stat rows and has no
  reader yet; its own comment says the kit panel and a tooltip are later packages.
  The kit panel of the select is on `main` (`packages/client/src/kit-panel.ts`,
  #337): `kitPanelLines(id)` gives one line per slot with the slot name as its key
  and the name and sentence from `abilityText`, and `buildKitPanel(root, id)` builds
  the DOM once per pick. It carries no number but the EX cost and does not read the
  stat rows.
- The art of the repo is script-generated and is all models: 13 `.glb` files
  under `assets/models`, no picture or SVG anywhere under `assets/` or
  `packages/`. The generators are Blender scripts in `tools/blender`, run locally
  through `tools/blender/run.sh`, which looks for Blender at
  `/Applications/Blender.app` (`docs/architecture/assets.md`); `which blender`
  finds nothing on the host this was written on. The validators are Python
  standard library and run in CI. `preview.py`, the only script that renders, is for
  local eyeballing, and "its renders are not deterministic and not in CI"
  (`tools/blender/README.md`).
  The client serves `assets/` as its public folder
  (`packages/client/vite.config.ts`, `publicDir`) and loads by relative URL
  (`packages/client/src/models.ts`), so an `assets/icons/` folder would be served
  at `icons/` as `models/` is.
- A champion's colour exists in three places and not in the client: `BODY_COLOURS`
  in `tools/blender/gen_champion.py`, the table of `tools/blender/README.md`, and
  a copy in `hud-palette.test.ts`. The kit files in `data/kits/` have no colour.

## 10. Decision 4: how the icons are made

How many. The nine kits have 9 times 7 = 63 slots, so 63 icons. The 18 EX
variants would make 81 if each had its own. They need none: an EX variant is the
same kind of ability as its slot (it changes numbers; of the 18, 9 change a
radius, a range, a distance or a landing, and 17 have exactly the effect types of
their slot; Wrenna's E EX only leaves out the counter spend), so it takes the slot's
icon and a mark (a static EX pip on the two boxes of a kit that have one). Every
count below is 63, and a kit added later is 7.

| # | Option | How the 63 are made | Consequences |
|---|--------|---------------------|--------------|
| 0 | No picture | Names and keys in the boxes, nothing drawn | Nothing to make or keep. The HUD stays what it is with a name; the owner asked for icons |
| A | **Glyphs generated at startup** (recommended) | One function reads an ability's effects with a walk of its own over the ten members of `AbilityEffect` (`packages/sim/src/kit.ts`; package I1: an `unreachable` default, like `abilityStats` in `ability-stats.ts`) and returns a few pieces: a primary glyph for the first drawable effect (a bolt for a projectile; a ring for an area around her, a circle ahead of her or a circle with a cross at the aim; a wedge; a dash arrow; a teleport pair; a shield; a status mark; a counter spend) and up to two badges (pierces, heals allies, leaves an area where it ends, the status family). The pieces become inline SVG elements, built once for the local kit in `buildHud` | 0 files. A kit added later costs 0 pictures. No Blender, so it is built and checked on any host and in CI. It scales with `--hud-u` at any window size. The weakness is sameness: the glyph is the effect type, and a kit repeats types. Counted over `data/kits/*.json`: with the type and the placement alone, a kit's seven slots show 3 (Quillon) to 7 (Hargrim) different glyphs, 44 of 63 in total; with the marks of pierce, ally effects, end area and area targets added, 48. Five of Quillon's seven slots (M1, M2, Q, E and F) are a bolt. The key and the name are in the box, so a box is never ambiguous, only plain. About ten primary glyphs and a few badges, an estimate |
| B | A scripted SVG set, one drawing per ability | 63 files `assets/icons/<kit>/<slot>.svg`, each a drawing of its ability, painted with `currentColor`; a test checks the viewBox, that nothing but `currentColor` and no script or link is in a file, and a size cap. The drawings are code or hand-written paths, so a person or an agent can write them on any host; a contact sheet (all 63 rendered by the Chromium that e2e already needs, `CLAUDE.md`) is what the owner looks at | 63 drawings now and 7 for every kit added later (9 if the EX variants got their own). Each can say what its ability is, so two bolts differ. Nobody sees a drawing until it is rendered, so the quality is only known at the contact sheet and is the owner's call on 63 pictures. Estimated at 0.4 to 1.5 KB a file, 25 to 95 KB in all (not measured, none exists). Scales with the window |
| C | Blender renders | A Blender script renders each ability from a small scene to a PNG, committed like the models | Needs the owner's Mac for every render: this host has no Blender, so an agent run cannot make or refresh one, and each kit added later leaves a follow-up for the owner with the commands. Renders are not deterministic (`preview.py`'s own note), so a committed PNG cannot be rebuilt bit for bit and CI can check only its size and format (the validators are Python standard library). A PNG must be about 160 px to stay sharp where the HUD is largest (a 4 unit glyph is 154 px at 3840 by 2160), and a raster does not scale with the window. Estimated at 4 to 14 KB a file at that size, 0.25 to 0.9 MB for 63, against 424 KB for all the champion models (`du -sh assets/models/champions` on this host, disk use). 63 renders now, 7 for each later kit |

What a kit added later costs, in one place:

| Option | Pictures | Anything else |
|--------|----------|---------------|
| 0 | 0 | 0 |
| A | 0 | 0 code unless the kit uses a new effect type, which fails the compile of the walk until a glyph piece exists; a roster test checks that every slot of every kit makes a glyph |
| B | 7 drawings, reviewed on the contact sheet | The validator test passes or fails the file |
| C | 7 renders on the owner's Mac | A follow-up issue with the generation commands, since an agent run cannot render |

A third and a fourth path are not separate options. B can override A for one
ability (an SVG file for a kit and slot replaces its glyph), which is how the
owner would fix a glyph that is too alike without drawing 63; and the glyphs of A
can be reused by the kit panel of the select, which is on `main` (package I4).

A small choice inside A is the colour.

| Choice | Option | Consequences |
|--------|--------|--------------|
| Colour of the glyph | The HUD text colour (recommended) | Already in the palette (`--hud-text`, 17.3:1 against black), checked by `hud-palette.test.ts`, no table. The champion is told by the key and the name, and the model |
| | The champion's body colour | The owner's own wording. The client has no colour table, so a table of nine hex values joins the client with a test that ties it to `gen_champion.py`, and one row for each later kit. Against pure black (WCAG relative luminance, computed from the nine hex values; the row panel is black at 65 percent alpha and the box track at 60 over the floor, `--hud-panel` and `--hud-track` in `hud.css`, so the real contrast is a little lower: a background lighter than black only lowers these ratios, which are the highest the colours can reach), Skerrow's `#303030` reads 1.59:1 and Ysmeer's `#004571` 2.09:1, both under the 3:1 that graphics need, and Hargrim's `#a63027` 3.07:1; the other six read 4.4 to 10.6. It also paints colours the palette test rejects by rule ("at least 80 from every body colour", which keeps the HUD from confusing the e2e pixel counts), through an inline style it cannot see, so the rule would need a new test. A tint of the box's border only, not the glyph, avoids the contrast and keeps the colour table |

Recommendation: option A with the HUD text colour. It is the only option that
costs nothing per kit, needs nothing from the Mac, can be checked in CI and scales
with the window; its weakness (sameness) is real and is the reason B stays open as
a per-ability override. If the owner wants a hand-made look for every ability, B is
the next best, and C is the one to avoid for 63 small pictures that a Mac must make.

## 11. Decision 5: the HUD box

The box has to carry a picture, the key and the name, and the name is the hard
part: a 4 unit box is about 8 characters wide at the 0.9 unit key font (an assumed average
character width, not measured), and the longest name is 14.

| # | Option | Layout | Consequences |
|---|--------|--------|--------------|
| H1 | **A larger box with the name under the picture** (recommended) | 6.5 units wide, 6 tall (starting values). The glyph, 4 units square, is centred; the key label stays in the top left corner at 0.9 units; the name sits under the glyph at 0.75 units, one line, centred; the cooldown seconds sit over the glyph, which the existing opacity rules already dim | The row is 49.5 units wide (7 boxes of 6.5, 6 gaps of 0.5, a padding of 0.5 each side): 634 px at 1280 by 720 and 950 px at 1920 by 1080, at most 49.5 percent of the window width at any aspect ratio, since a unit is at most 1vw. It is 7 units tall against 5, so it rises 2 units (26 px at 720p). The longest name, 14 characters, is estimated at 5.5 units (14 times 0.52 of an em times 0.75 units, the 0.52 an assumed average for a sans font and not measured) in 6.2 units of inner width; the build package measures with the real font (an e2e check that no name's `scrollWidth` exceeds its width) and shrinks the font if one does |
| H2 | **The 4 unit box and a caption** | The box stays 4 units: glyph and key. The name of the slot last cast or pressed shows in a line above the row | The row is unchanged (32 units, 5 tall). A name shows only for a slot that has been used, so a player learns a kit by casting it, and a new player sees pictures without names. The caption needs one more element and a table of names, written on a change |
| H3 | **Today's box, the picture inside, no name** | The glyph fills the 4 unit box, key in the corner, seconds over it | The smallest change. The name is only in the kit panel of the select, which is not in a match |

Common to all three:

- **Key label.** The label shows the key bound to the slot (`keyLabel` in
  `packages/client/src/bindings.ts`) for SPACE, Q, E, R and F, and `M1` and `M2`
  for the two mouse buttons, which cannot be rebound. It is rewritten when the
  bindings change, which is event code, not the frame path. Today's label is the
  slot name, so after a rebinding the HUD names a key the player no longer presses;
  this fixes that. The link between the two does not exist: `Menu` takes only
  `Pick<InputCore, 'bindings' | 'setBindings'>` (`menu.ts`) and no handle of the
  HUD, and `main.ts` builds the HUD before it applies the saved bindings
  (`input.setBindings(settings.bindings)`, after `await platform.loadSettings()`).
  It lives in `MenuActions`, the object the page already hands the menu for what the
  menu must not hold itself (`setPaused`, `restart`, `releaseInput`): a new member
  `bindingsChanged(bindings)`, called by `Menu.capture` after `setBindings` and by
  `Menu.resetBindings`, which `main.ts` wires to a `Hud` method that writes the seven
  labels when one differs from what it last wrote. `main.ts` calls the same method
  once after it applies the saved bindings. The callers that change are the ones in
  package I3. The kit panel of the select (`kit-panel.ts`) keeps the slot names;
  its doc comment "as the HUD boxes show it" is reworded in I3, because the HUD then
  shows the bound keys.
- **EX.** The two boxes of a kit with an EX variant carry a small static EX pip,
  and there is no second picture (decision 4).
- **Name text.** From `abilityText(id)` in `packages/client/src/ability-text.ts`
  (#337, on `main`), which holds the 63 names read from the roster documents and a
  test against them. An EX variant has no name of its own: the table keeps the name of
  its base ability, and the kit panel shows it as `<name> EX`.
- **Colours.** Only the HUD palette; sizes only in `--hud-u`; nothing takes the
  pointer. The rule that the silenced style is the last slot rule keeps.
- **The picture is built once.** The local champion's kit is fixed for the match
  (as `localCounterCap` is in `main.ts`), so the seven glyphs are built in
  `buildHud`, not in a frame.

Recommendation: H1, because the owner named the icon, the key and the name together.
H2 is the answer if the owner finds the larger row too much HUD for the names; H3 if
names are not wanted in the match.

## 12. Package map, part 2

Sizes are estimates on a planning scale and were not measured: S is one module and
its test, M is two to four modules with tests and a document, L is more than that
or needs an owner decision on the way. Each package is one pull request. The rows are
for the recommended options: glyphs generated at startup in the HUD text colour, and
the larger box H1.

| # | Package | Size | Blocked by |
|---|---------|------|------------|
| I1 | `client`: `ability-glyphs.ts`, the walk of an ability to glyph pieces (all ten members of the union, an `unreachable` default), a table test over the 63 slots and 18 EX variants of the real kits (each makes a piece, the EX variants match their slot's primary glyph), a pinned distinct-glyph count per kit, no shared state | M | this spec |
| I2 | `client`: the SVG builder (`createElementNS`, once at startup) and the glyph CSS in `hud.css` (stroke and fill from `--hud-text`, sizes in `--hud-u`), the pure part (pieces to SVG attribute text) unit-tested, and the DOM part by `e2e/scene.spec.ts`, since the unit tests run in the node environment with fakes (`vitest.config.ts`, `hud.test.ts`) and no DOM | S | I1 |
| I3 | `client`: the box: `buildHud` gains the local kit (its one caller is `main.ts`), the sizes and layout in `hud.css`, the name from `abilityText` (`ability-text.ts`), the EX pips, and the key labels following the bindings, which is a link that does not exist yet (section 11, "Key label"): `HudHandles` gains the key element of each slot (`hud-dom.ts`), and `hud.test.ts`, `hud-scene.test.ts` and `hud-ring.test.ts`, which build a `Hud` from handles, change with it; `Hud` gains a method that writes the labels on a change (`hud.ts`); `MenuActions` in `menu.ts` gains `bindingsChanged`, called by `Menu.capture` and `Menu.resetBindings`; `main.ts` supplies it, and also writes the labels once after it applies the saved bindings; `menu.test.ts` and `menu-dom.test.ts` build the actions object by hand and gain the member; `e2e/menu.spec.ts` gains a case that a rebound key shows in its box; the comment of `kit-panel.ts` is reworded; `e2e/scene.spec.ts` (the slot width test at two viewports, a name-fits check, `scene.png` regenerated), `rules.md` section 8 (the Cooldown icons row), `client.md`, the amendment of section 13 | M | I2. Pull request 364 (#339) is merged (`cc7dd11`): I3 starts from a `Menu` that takes a volume |
| I4 | `client`: `kit-panel.ts` (`kitPanelLines` and `buildKitPanel`) shows the same glyphs beside each ability's text, and `kit-panel.test.ts` and `e2e/select.spec.ts` with it | S | I2. Optional |

Order: I1, I2, I3, then I4. If the owner picks B instead of A, I1 and I2 are
replaced by an SVG validator with a contact-sheet script (S) and one package of
seven drawings for each of the nine champions (S each, nine in parallel), and I3
reads files in place of glyph pieces. If the owner picks C, they are replaced by a
Blender script (M, run on the owner's Mac), 63 renders (the owner's, one follow-up
issue), a PNG validator (S), and the same I3.

## 13. The amendment of section 5, drafted

Nothing is amended by this pull request. When the owner has approved a part, its
first build package writes the block below into section 5 of the design spec, in
the form of the camera amendment already there, with the date it lands and the
batch and issue links. The two blocks are independent: the first is written only
if Part 1 is approved, the second only if Part 2 is. In both, the first
`YYYY-MM-DD` is the date the package lands and the second is the date of the owner's
approval, which is the merge of this pull request; the dates are filled in when
they are known, and the date the owner asked for the feature (2026-12-03) is neither.

The block for Part 1, after the Camera bullet of section 5 (the words in square
brackets follow the option chosen):

> - Aim and range preview: the local champion's casts are previewed on the floor.
>   Amended YYYY-MM-DD by [batch #359](https://github.com/sv-tmueller/claudeline-champions/issues/359)
>   ([#341](https://github.com/sv-tmueller/claudeline-champions/issues/341)), on the
>   owner's design approval of YYYY-MM-DD (the merge of the design pull request,
>   #365): a pool of flat, translucent shapes made at startup from the local kit's
>   data draws what a cast will make, in the
>   footprints of the kit data: a lane for a projectile, a circle for an area, a
>   wedge for a melee arc, a lane and a ring for a dash, a ring for a teleport, and
>   nothing for the effects that land on the caster. It shows during the windup of a
>   cast in progress [and while the preview key is held]. It is drawn from the pose
>   and the aim of the frame, never steps the sim, sends nothing and changes no
>   rule; the frame path allocates nothing. [The preview key is a rebindable
>   action; while it is held the slot buttons are not sent.]

The block for Part 2, which replaces the clause of the HUD bullet "cooldown icons
per slot":

> - HUD: ... one box per slot (the former cooldown icons), each with a glyph
>   generated from the ability's effects, the key bound to the slot and the name of
>   the ability. Amended YYYY-MM-DD by batch #359 (#341), on the owner's design
>   approval of YYYY-MM-DD (the merge of the design pull request, #365). The glyph
>   is built once at startup from the kit data in the HUD text colour; there is no icon file. The box shows the cooldown, the
>   windup, the silence and the energy block as before.

Other documents each part's packages change, so that none goes stale:

- Part 1: `docs/design/rules.md` section 6 (only with the preview key: the keys
  table, the ten rebindable keys become eleven) and one sentence of 2.3;
  `docs/architecture/client.md` (Scene: the preview views; Input: the held slot);
  `docs/architecture/testing.md` (the counted code of the probe gains two modules);
  `CLAUDE.md` (the `npm run e2e` screenshot list gains `preview.png`).
  Decision 2, option 4, were it chosen, would change `rules.md` sections 2.3 and 6
  in the way section 6 describes and nothing else outside the client.
- Part 2: `docs/design/rules.md` section 8 (the Cooldown icons row);
  `docs/architecture/client.md` (HUD); `tools/blender/README.md` and
  `docs/architecture/assets.md` only if option B or C is chosen; and, for B or C, the
  `assets:validate` or `assets:test` scripts of `package.json`.
- No option amends the online design: the preview is local, the HUD is local, and
  option 4 alone would touch how the client turns keys into the existing `input`
  message (its section 7), not the message.

## 14. What merging approves

Merging this pull request approves the recommendations of section 2 as the design of
the preview and of the icons, and permits the packages of sections 8 and 12 to be
filed. It changes no behaviour and no other file. If the owner prefers another
option, the consequences above are the list of what changes, and the pull request is
the place to say so before it is merged. A part can also be approved alone: say so on
the pull request, and the other part's packages are not filed.

The choices that are cheap to reverse by eye, and not worth blocking on: the sizes,
opacities and heights of the preview, the 6.5 by 6 unit box, the font of the names,
the glyph vocabulary, the colour of a glyph. The ones that are not cheap: the
preview key of decision 2 (a new binding and a rule for the saved settings, which
is why V4 is its own package and can be dropped), and, much more, cast on release
(decision 2, option 4), which this design does not recommend because it changes
when every cast starts. Of the icon options, A can be mixed with B per ability later
at the price of that ability's drawing; C cannot be reversed without the owner's Mac.

## 15. How the counts were made

Every count of kit data in this document comes from the first script below, saved
as a file and run with Node from the repository root at `fa84931`
(`node counts.mjs`). It prints, in order: 81 abilities (63 slots and 18 EX
variants); 21 with a windup of 0 and 60 above it, from 6 to 60 ticks; shapes per
ability `{ 0: 3, 1: 68, 2: 10 }` with Hargrim R, Quillon R and Wrenna R as the
three with none; 9 of the 18 EX variants differing in geometry and 17 with the
effect types of their slot; 3 distinct arc angles and teleport cooldowns of 540 to
960 ticks; 3 (Quillon) to 7 (Hargrim) distinct glyphs per kit, 44 in all, 48 with
the marks. A shape is one for each effect that has a place (the four types that do
not, five union members, are in section 5), one more for a projectile's `endArea`, and a dash's `then`
list added. The glyph signatures are the effect types with an area's placement
(44), and with an area's targets and a projectile's pierce, ally effects and end
area added (48).

```js
import fs from 'node:fs';

const SLOTS = ['M1', 'M2', 'SPACE', 'Q', 'E', 'R', 'F'];
const kits = fs.readdirSync('data/kits').sort().map((f) => JSON.parse(fs.readFileSync(`data/kits/${f}`, 'utf8')));
const NONE = new Set(['applyStatus', 'shield', 'heal', 'consumeCounter']);
const shapes = (list) =>
  list.reduce((n, e) => (NONE.has(e.type) ? n : n + 1 + (e.endArea ? 1 : 0) + (e.then ? shapes(e.then) : 0)), 0);
const coarse = (a) => a.effects.map((e) => e.type + (e.placement ? ':' + e.placement.type : '')).join('+');
const fine = (a) =>
  a.effects.map((e) => [e.type, e.placement?.type, e.targets, e.pierce, !!e.allyEffects, !!e.endArea].join(':')).join('+');
const geo = (e) => [e.type, e.speed, e.lifetimeTicks, e.radius, e.endArea?.radius, e.placement, e.distance, e.range, e.fixed, e.cosHalfAngle, e.then?.map(geo)];

const abilities = [];
let exCount = 0;
let exGeoDiffers = 0;
let exTypesSame = 0;
const arcs = new Set();
const teleportCooldowns = [];
for (const kit of kits) {
  for (const slot of SLOTS) {
    const spec = kit.slots[slot];
    abilities.push({ ...spec, id: `${kit.id}.${slot}` });
    if (spec.ex) {
      exCount++;
      abilities.push({ ...spec.ex, id: `${kit.id}.${slot}.ex` });
      if (JSON.stringify(spec.effects.map(geo)) !== JSON.stringify(spec.ex.effects.map(geo))) exGeoDiffers++;
      if (spec.effects.map((e) => e.type).join() === spec.ex.effects.map((e) => e.type).join()) exTypesSame++;
    }
    for (const e of spec.effects) {
      if (e.type === 'teleport') teleportCooldowns.push(spec.cooldownTicks);
      if (e.type === 'meleeArc') arcs.add(e.cosHalfAngle);
    }
  }
}
const histogram = {};
for (const a of abilities) histogram[shapes(a.effects)] = (histogram[shapes(a.effects)] ?? 0) + 1;
const windups = abilities.map((a) => a.windupTicks).filter((t) => t > 0);
console.log('abilities', abilities.length, 'EX variants', exCount);
console.log('windup 0:', abilities.length - windups.length, 'windup above 0:', windups.length, 'range', Math.min(...windups), Math.max(...windups));
console.log('shapes per ability', histogram, 'none:', abilities.filter((a) => shapes(a.effects) === 0 && !a.id.endsWith('.ex')).map((a) => a.id).join(' '));
console.log('EX: geometry differs', exGeoDiffers, 'same effect types', exTypesSame, 'of', exCount);
console.log('distinct arc angles', arcs.size, 'teleport cooldowns (ticks)', Math.min(...teleportCooldowns), Math.max(...teleportCooldowns));
let totalCoarse = 0;
let totalFine = 0;
const perKit = kits.map((kit) => {
  const base = SLOTS.map((slot) => kit.slots[slot]);
  const c = new Set(base.map(coarse)).size;
  totalCoarse += c;
  totalFine += new Set(base.map(fine)).size;
  return `${kit.id} ${c}`;
});
console.log('distinct glyphs per kit (type and placement):', perKit.join(', '));
console.log('total', totalCoarse, 'with marks', totalFine);
```

The names (63, the longest 14 characters, 24 above 10 and 10 above 12) come from the
second script, run the same way. It reads the first table cell of each ability row of
`docs/design/roster-v1.md`, `roster-v2.md` and `roster-v3.md`, skipping the EX tables.

```js
import fs from 'node:fs';

const names = [];
for (const file of ['roster-v1.md', 'roster-v2.md', 'roster-v3.md']) {
  let inEx = false;
  for (const line of fs.readFileSync(`docs/design/${file}`, 'utf8').split('\n')) {
    if (/EX variants/.test(line)) inEx = true;
    if (/^\*\*Abilities/.test(line) || /^## /.test(line)) inEx = false;
    const m = /^\| (M1|M2|SPACE|Q|E|R|F) \| ([A-Z][^:|(`]+?)(?: \(ultimate\))?(?::| \|)/.exec(line);
    if (m && !inEx) names.push(m[2].trim());
  }
}
const lengths = names.map((n) => n.length);
console.log(names.length, 'names, longest', Math.max(...lengths), 'above 10:', lengths.filter((l) => l > 10).length, 'above 12:', lengths.filter((l) => l > 12).length);
```

The contrast figures are the WCAG relative luminance of each body colour of
`tools/blender/README.md` against pure black, `(L + 0.05) / 0.05` with `L` the sum of
0.2126, 0.7152 and 0.0722 times the linearised red, green and blue
(`c / 12.92` up to 0.03928, else `((c + 0.055) / 1.055) ** 2.4`): Hargrim 3.07,
Quillon 5.66, Lumeth 10.57, Skerrow 1.59, Ondrel 5.47, Brimwick 5.85, Durnhal 4.40,
Wrenna 4.48, Ysmeer 2.09, and the HUD text colour `#e6e9ee` 17.25. The HUD unit
sizes are `min(1vw, 1.78vh)` of each viewport: 12.8 px at 1280 by 720, 19.2 px at
1920 by 1080 and 38.4 px at 3840 by 2160. Row widths are the units of section 9 and
section 11 times that. The 424 KB is `du -sh assets/models/champions` on the host this
was written on (disk use, so it rounds up to blocks). The estimates (SVG and PNG file
sizes, the width of 14 characters, the sizes S, M and L) were not measured and are
marked where they are used.
