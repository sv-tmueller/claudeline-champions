# Client

`packages/client`. Source: spec section 5. The client imports `sim` and `bots`
and owns all rendering, input, audio and UI. See [packages](packages.md).

## Loop

Fixed-step accumulator. The sim steps at 60 Hz, rendering runs at the display
rate and interpolates positions between the last two ticks. Rendering never
steps the sim.

A teleport has no way between its ends: in the event pass of each tick the
offline start puts the champion's previous place at the destination of its
`teleport` event (`snapTeleport` in `interpolate.ts`), seen or not, so the view,
its bar and the camera are there from that tick on. A blocked teleport moved
nobody. The online start does not ask for it.

`createFixedStepClock(scale)` takes an integer time scale, 1 by default, which
multiplies the elapsed time and the step cap (5 steps per frame, times the
scale). Only the dev-only launch sets it, from `?timescale=<n>` (1 to 200, see
Launch and match), so the e2e specs can play a whole match in a few dozen
frames. A production page always runs at scale 1.

## Input

Keyboard and mouse map to a `PlayerInput` each tick. Mouse aim is a ray from
the camera to the ground plane, quantized to centimeters. The camera follows
the champion (see Camera), so the aim is taken after the camera moves and a
resting pointer aims at new ground as she walks. The record is
defined in [simulation](simulation.md). `toPlayerInput` fills one shared
object per input core and returns it, so a frame allocates nothing; a caller
that keeps inputs (a replay, a bot) must copy them. `step` copies it through
`resolveInput`.

The aim sampling allocates nothing either, with a pointer present. `camera.ts`
copies the canvas's client rect into an object once per resize
(`refreshCanvasRect`, called by the resize handler in `main.ts` after
`setSize`), because `getBoundingClientRect` makes a new `DOMRect` on every
call, and `groundAimFromPointer` casts the pointer's ray through that copy and
writes the ground point into a scratch record (`aimHit`), returning only
whether the ray hit the plane. For the aim sampling, the entity drawing, the
champion placing, the overlay circles, the rings' `spawn` and position, the
animation state machine and the clip sampler the rule is that no raw double
crosses a call: objects go in and fields are read out, since a double passed to
a call that V8 does not inline is boxed.
`match-scene.ts:draw` places each champion view through `placeChampion` in
`interpolate.ts` (the fields of the position, and the facing through
`rotation.fromArray` over a preallocated tuple of doubles), the overlay hands
its circles group back once from the build and `updateChampionCircles` writes
the fields of each position, and the loop clock's `alpha` is read by field in
`interpolatePoses` and in the `draw` of the entity views and the rings, which
take the clock record. `routeEvents` passes the sim's event records to `hit`
and `expire`. A hit is rare, so its code runs in V8's interpreter, where every
load of a double field allocates: `ImpactRings.spawn` only keeps the record,
and the rings' `draw` reads its coordinates. It is not a rule of the whole
frame path: `interpolatePoses` still passes three raw doubles to `lerpAngle`,
and the rings' `draw` passes two to `scale.set` per live ring, which read 0 B
once hot (the rings' `draw` logs 24 B in sandbox window 1, see
[testing](testing.md)) because V8 inlines them, and the probe's mutations catch
a regression there. The two animation modules hold their doubles in
`Float64Array`s and pass records and indices, see Animation. The hook's
`frameMany` boxes one timestamp per frame (9 to 18 B, see
[testing](testing.md)). The copy assumes the canvas fills `#app`, so
only a resize moves its rect; a layout change without a resize event would
leave it stale. The mapping itself is unchanged, and `camera.test.ts` keeps
the two functions it replaced as an oracle, compared to the new path with
`Object.is` over a grid of canvases and pointers.

Keys match on `event.code`, and the thirteen movement, slot, self-cast, zoom and
preview actions can be rebound: `bindings.ts` (pure) holds `Action` (up, left, down,
right, SPACE, Q, E, R, F, selfCast, zoomIn, zoomOut, preview), `DEFAULT_BINDINGS` (the table of rules.md section 6), `rebind`
(refuses a code another action holds, `duplicate`, and a reserved code,
`reserved`: Escape, Tab, F3, F4, both Shift keys, Control, Alt, Meta and the
empty code of a key the browser cannot identify) and `keyLabel`. The mouse
buttons and Shift stay fixed: Shift modifies any slot and is two physical keys
for one bit. `InputCore` has a `bindings` getter and `setBindings`, and
translates the physical code of an event into the default code of its action
before it joins `held`, so `toPlayerInput` and its tables are the same whatever
the bindings, except the two zoom actions (#344), which are presses and stay
out of the translation (see Camera). A key held across a rebinding is cleared by
the `releaseAll` the menu runs on close. Escape opens the menu (see Menu and
keybinding).

`parseBindings` requires the ten actions before the zoom keys, as #162 decided for
the self-cast key, and fills `zoomIn` and `zoomOut` with `Equal` and `Minus` when a
stored set lacks them, so a version 1, 2 or 3 store keeps its bindings. The fill
runs after every stored code is read: when a stored action already holds `Equal`
or `Minus`, the set reads as undefined, so the settings read the defaults whole,
as any other duplicate does. `keyLabel` shows `=` and `-` for the two codes.

The preview key (#436, V4 of the [aim preview and icons design](../superpowers/specs/2026-12-07-aim-preview-and-icons-design.md),
option 2 of section 6) is the action `preview`, default `KeyV`, filled by the same read
under the owner's rule at the sign-off of batch #431/#432, which is not the zoom keys' and not the
design's recommendation: a stored set that lacks it keeps every binding and gains `KeyV`, and when
another stored action already holds `KeyV` the preview key reads `UNBOUND` (the empty
string) instead of failing the set, so nobody loses a binding to a new key. A stored `UNBOUND` for
`preview` is read as it is (what a save after that fill writes) and takes no part in the duplicate
check; no other action may hold it. `rebind` still refuses the empty code as reserved, so it
cannot be chosen, only read; `translationOf` in `input.ts` skips an unbound action, so a key the
browser cannot identify (its code is also empty) never holds it; `keyLabel` shows `unbound`, and
the keys view shows it so. Rebinding the preview key from there works as for any action, and Reset
puts `KeyV` back. `platform.test.ts` and `bindings.test.ts` pin one case for each branch (the action
missing with `KeyV` free, the action missing with `KeyV` taken, the action present).

While the preview key is held `toPlayerInput` sends no slot bit (M1, M2, SPACE, Q, E, R, F): the
movement, the aim and the SHIFT bit go as before, the key sets no bit, and `Button`, `PlayerInput`,
the replay format and the protocol are unchanged. The slot the sim would try first among the slot
buttons held (F, R, E, Q, SPACE, M2, M1, rules.md 2.3) is the highest set bit of the mask, so it is
`31 - Math.clz32(bits)`, an integer with no table walk. `InputCore.previewSlot` is that index into
`SLOTS` (0 for M1 to 6 for F), -1 with the key not held or no slot held, and `InputCore.previewEx` is 1
when Shift is held with it, both read after the last `toPlayerInput` as `selfCast` is. Both starts honour the key
because both map their input through `toPlayerInput`: `local-start.ts:stepSim` and the online start (no slot
bit goes to the server while it is held, `online-start.test.ts`). The preview itself is drawn in
`match-scene.ts:draw` only (see Aim preview below): the online start draws none, so online holding the
key only stops casting.
The HUD box does not show the preview key: the design does not ask for it, and the boxes' key labels
(I3) follow the slot rebinds only.

The held self-cast key is the action `selfCast`, default `KeyC` (rules.md
section 6, design spec section 7.1 of roster-v3). It sets no button bit:
`KEY_BUTTONS` has no entry for it, so `Button`, `PlayerInput`, the replay
format and the protocol are unchanged. The contract is
`toPlayerInput(aimX, aimY, self?)`: when `selfCast` is held and `self` is
given, the aim is `self` as `Math.round(x * 100) + 0` and the same for y, the
quantization of `groundAimFromPointer` inlined so that no raw double crosses
the call; otherwise it is the cursor aim. `InputCore.selfCast` reads 1 after a call
that did so and 0 after one that did not (and before the first): the integer flag the aim
preview takes, so that it tells the key from a pointer that lies on her. `local-start.ts:stepSim` samples the cursor
once per frame but maps the human's input before every step, with
`state.champions[0]`, not once per frame: a cast reads the stored aim before
the caster moves in that step (`step.ts` runs `advanceWindup` and `startCast`
before movement), so a mapping once per frame would let a walking caster drift
by every step of a long frame (0.37 m after 4 steps at 5.5 m/s, 0.48 m with
Glide's 30 percent haste, past the 0.5 m circle at any dev `?timescale`). Per
step the aim is exact to the centimetre rounding, at most 0.0071 m. At scale 1
it is one call per frame, as before, and it allocates nothing. No spec pins the
once-per-step mapping (a paused-clock frame in e2e runs one tick); it is a
review item at that call site. The keys view has a tenth row, "Self-cast
(hold)", and a thirteenth, "Preview (hold)", built from `ACTIONS` like the others.

Every shipped ability that has `allyEffects` is an ally projectile, and C
changes the outcome for exactly these: Lumeth's Mend Bolt (M1), Soothing Surge
(M2) and its EX (Shift, C and M2). The effects around the caster that already
include her (Aegis Veil and its EX, Dawnbloom, Hargrim's Q haste circle) and
the effects on the caster herself (the shields of Hargrim, Quillon and Ondrel's
R, Brimwick's R haste, the dash hastes) are not changed by C. There are no
exceptions: the one effect that could not reach its caster, a projectile's
`allyEffects`, is the sim half of #162 (#191). `self-cast-scene.test.ts` plays
Mend Bolt, Soothing Surge, the EX and Aegis Veil with the held key on the real
sim and the real Lumeth kit and reads the events (no `projectileSpawned`, then
`heal` with `targetId === sourceId`, then the hot); `e2e/self-cast.spec.ts`
reads what the page shows. The EX is headless only, because its 25 energy only
hits on bots earn; Dawnbloom costs 100 energy and C does not change it.

Known effects of holding C, recorded and not fixed:

- Facing. `step.ts` turns the champion toward the aim after she moves, so while
  C is held a walking champion faces backwards and a standing one faces along
  the rounding residue (or keeps her facing when it is 0). This is cosmetic,
  since the sim reads facing nowhere else. A fix, with facing ignoring an aim
  inside her circle, is a sim change that moves fixtures, so it is a follow-up.
- Enemy skillshots. An aimed ability with enemy effects cast with C gets a
  residue direction, or the team's forward direction when the aim is exactly on
  her (`fireFrom`). Spec 7.1 calls this the player's choice.
- Online. There is no prediction until P6a and P6b (online.md), so the local
  position lags the server by the 100 ms render delay and a round trip, and a
  walking online self-cast can miss the 0.5 m circle. The online client
  packages own it; the protocol is untouched.

Tab is reserved and fixed (rules.md section 6) and is no `Action`: the input
core ignores it, since it is not in the translation. While it is held,
`bindScoreboard` (`scoreboard-dom.ts`) shows the scoreboard (see HUD,
Scoreboard). A keydown of Tab, repeats included and not with Ctrl, Alt or Meta
held, calls `preventDefault` and `show`; a keyup hides it, and so do a blur and
a visibility change, which can swallow the keyup. While the menu is open the
listener does nothing and leaves the default alone, so Tab keeps moving focus
in the menu. The listener is event code, not frame path.

Two keys are not game input. F3 toggles the debug overlay. F4 fires a debug
shot from the local champion towards the aim point, and Shift+F4 spawns a fused
one-hit area at the aim point (fuse 90 ticks, radius 2.5 m, 30 damage to the
enemy team, through `debug.spawnArea`): only Ysmeer's kit has fuses (45 ticks on her
M2 and its EX, 90 on F; she is in the select since #307), and the sandbox plays the
Hargrim and Quillon kits, so this is how `e2e/fuse.spec.ts` shows the armed look. Both
are dev-only keys.
`main.ts` imports `debug-shot.ts` behind `import.meta.env.DEV`, so a
production build contains neither the key nor the module. No CI step checks
that; it is a review step: run `npm run build`, then
`grep -rE 'debugShots|debugAreas|spawnProjectile|spawnArea|runProbeFrames|fireDebugFrom|performance\.now|timescale' packages/client/dist`,
which must print nothing. The pattern has no `"F4"` and no `fireDebugShot`: a
build minifies function names, and the key code `F4` also ships in the reserved
list of `bindings.ts`, so neither tells the debug shot from the rest. The terms
that survive minification in any quote style are the property names `debugShots`,
`debugAreas`, `spawnProjectile` and `spawnArea`. The same guard hides the dev-only probe hook,
`window.__runProbeFrames`, which `combat.spec.ts` and `live-probe.spec.ts` use
to run their heap-probe windows (see [testing](testing.md)), the dev-only
`window.__fireDebugFrom(ownerId, area, xcm, ycm)`, which `fog.spec.ts` uses to
spawn an enemy's bolt or area (F4's shot and Shift+F4's area, owned by any champion
and aimed at a point), and the time scale and the `fog=off` parameter of
`dev-launch.ts` (`timescale` is the string that survives minification: the
function names do not; `fog=off` is read only in a dev build, so a production
page always has the fog).

## Launch and match

`main.ts` builds the page and starts one match, the local one or, from the lobby, the
online one (see Starts). Three functions read the address, and all
of them take the string, so a later platform layer can pass its own arguments
instead:

- `opensSelect(location.search, import.meta.env.DEV ? DEV_LAUNCH_KEYS : [])` in
  `launch.ts` decides whether the pre-match select comes first (see Pre-match
  select).
- `parseLaunch(location.search, kitIds, arenaIds, import.meta.env.DEV)` in
  `launch.ts` reads the setup of the match. After the select, it reads the
  address Start wrote, so a select launch and a parameter launch take the same
  path.
- `readDevLaunch(location.search)` in `dev-launch.ts` reads `?timescale`, in a
  dev build only.

`relaunch(champion, difficulty, arena, teamSize)` in `launch.ts` is the writer:
the query of every select link and of Start, which writes all four keys. The
address is the whole setup (batch #91 decision 5).

The entry rule: the select opens exactly when the query string has none of
`champion`, `difficulty`, `arena` or `teamsize`, and in a dev build none of
`scene` or `timescale` either. "Has" is `URLSearchParams.has`: a key with any
value, an empty or unknown one included, skips the screen, so `?champion=`,
`?difficulty=brutal` and `?teamsize=4` play a match as they always did. A bare
`/`, `/?` and unrelated keys (`?utm_source=x`) open the select. Keys are
case-sensitive, as `parseLaunch` reads them. The dev keys sit in
`DEV_LAUNCH_KEYS` (`dev-launch.ts`), not in `launch.ts`: the name `timescale`
must not reach a production file (the dist grep).

`parseLaunch` reads these keys:

- `?champion=<id>`: the champion the human plays. It must be an id with a loaded
  kit; anything else reads as the first kit in roster order (Hargrim). The sandbox reads it
  too, so the pick shown is the pick played. Hargrim (or no pick) and Quillon
  play the sandbox's four with its two kits. Any other pick is champion 0 beside
  Hargrim, against Lumeth and Skerrow, with its own kit added; when it is Lumeth
  or Skerrow, Ysmeer takes that enemy's place, so no enemy has a kit and none
  deals damage.
- `?difficulty=easy|normal|hard`: the tier of every bot. Anything else
  reads as normal. The select offers the three tiers and every link writes
  the one it keeps (see Result screen and champion select).
- `?arena=<id>`: the arena of the match, `quarry`, `lockworks` or `meridian`; anything
  else reads as the first offered one, `quarry`. The dev server also takes the small
  test arenas arena01, arena02 and arena03. The sandbox ignores it and always plays
  arena01, since the walk spec and the heap probe stand on its coordinates.
- `?teamsize=2|3`: the team size of the match, 2v2 or 3v3. Only the exact
  string `3` reads as 3; anything else (empty, `4`, `3v3`, `03`) reads as 2,
  and so does the sandbox, whose roster is four champions. The address asks and
  the arena decides: `playableTeamSize(asked, arena)` in `match-setup.ts` gives
  3 only when both teams of the arena list three spawns, and 2 otherwise, so an
  arena file with two spawns a team (legal, arenas.md section 3) plays 2v2 and
  the sim's missing spawn error never reaches the page. Both shipped arenas
  have three.
- `?scene=sandbox`: the dev-only scene of the heap probe and the walk spec,
  honoured only when `import.meta.env.DEV` is true. A production build has one
  scene. The sandbox roster and its read of the address are still in the
  production bundle, as unreachable code: `parseLaunch` takes the dev flag as an
  argument instead of the build dropping the branch. The sandbox keeps its
  place in `match-setup.ts` for now and moving it behind `import.meta.env.DEV`
  stays open (the dist grep finds the string `sandbox` for that reason).
- `?timescale=<n>`: dev-only, read by `dev-launch.ts` (`readDevLaunch`), which
  `main.ts` calls only as `import.meta.env.DEV ? readDevLaunch(location.search) :
  undefined`, so a build drops the module. An integer from 1 to 200 is the time
  scale of the loop clock; anything else reads as 1.

The kits are the files under `data/kits/`, read with an eager `import.meta.glob`
in `main.ts`. A later kit file joins the match without a client change, reached
by `?champion=<id>` on the placeholder model, if it has no roster entry. The
client registers nine champions in `ROSTER_IDS` (`roster.ts`): Hargrim, Quillon,
Lumeth and Skerrow in the order of roster-v1.md, then Ondrel and Brimwick of
roster-v2.md, then Durnhal, Wrenna and Ysmeer of roster-v3.md, each with a name and a model, so
`?champion=ondrel`, `?champion=brimwick`, `?champion=durnhal`, `?champion=wrenna` and
`?champion=ysmeer` play their own model, health and name (batch #177, package C; Durnhal in
#212; Wrenna in #281, the first pick whose HUD shows counter pips, three of them; Ysmeer in
#307, the first pick with a fused area and an end area, and the roster's last). The select
shows those nine, each available once its kit file exists, so a kit without a
roster entry is not on it until the client registers it (batch #147 decision 3,
part 3). The roster is frozen at nine (roadmap, 2026-11-13), so the champion row of the select, the result
panel and the menu is one line of nine, the final case: the entries take 0.8u of horizontal
padding (1.2u for the arena, team and difficulty entries) and the row a gap of 1.0u (1.5u), in
`select.css`, `result.css` and `menu.css`. At 1280 x 720 the select panel is 1216 x 647 px (704 px with
the longest kit panel, see Pre-match select) with a
row of 1114 px, the result panel 1208 x 679 (a row of 1106 px) and the menu's select 1208 x 666 (the same row), so the panels keep their
heights (a 3x3 grid would have added at least 104 px to panels with 56 and 40 px to spare, as they were
before the stat rows of the kit panel). `e2e`
(`expectChampionRowFits` in `support.ts`, called by `select.spec`, `match-end.spec` and `menu.spec`)
measures that the nine entries are on one line, inside the panel's padding, and the panel inside
the viewport, and that the row's gap and the entries' padding are the tight ones, not a shared
rule's (the rules of the champion row come after the shared ones in all three files, since a later
rule of the same specificity wins); a tenth entry would need the grid or a two-column panel. `ENEMY_ROSTER` and the
sandbox roster hold none of the five, so no bot team and no probe scene plays an Ondrel, a
Brimwick, a Durnhal, a Wrenna or a Ysmeer (a pick of any of them gets bot allies and enemies of the
usual rows). `createMatch`
validates the kits, and a bad kit file shows up as a page error. The arenas work
almost the same way: every file under `data/arenas/` goes through `parseArenaDef` (a
bad file is a page error too; the dev build reads `data/test-arenas/` too and can play
those by their address, without listing them), `pageArenas` in `arenas.ts` keeps the ones
`data/arena-order.json` lists, in its order (a wrong list is a page error), and
`arenaById` hands the chosen one to `createLocalMatch`. `arenaModelUrl(arena.id)` and
`data-arena` follow the id, so `arena02.glb` loads with no change in
`models.ts`. Of the pure modules, `launch` takes the kit ids and the arena ids,
`match-setup` takes the kit list and the arena, and `result-dom` and `menu-dom`
take ids and `{ id, name, spawns }` records (`bot-driver`, `models` and `roster`
take none of them), so the unit tests load the files statically instead:
`tsconfig.tools.json` has `types: ["node"]` and rejects `import.meta.glob`.

`match-setup.ts` builds the match with `roundsToWin: DEFAULT_ROUNDS_TO_WIN` (the
sim's constant, 3). `createLocalMatch` takes an optional fifth parameter,
`energyOrb?: OrbPoint`, which `main.ts` reads from `data/orbs.json` through the
sim's `orbPointFor` (a static JSON import, so a bad row is a page error, and an
arena without a row plays without the orb): the standard match plays with the
energy orb on (rules.md section 3.3, #224), the config gets the `energyOrb` key
only when there is a point (never `undefined`), and the sandbox ignores it.
Free play does not exist in the client. The bots contest the orb since #225 (see
[bots](bots.md), The energy orb), so the standard match is the one in which the bots contest the orb. The headless tests of the standard match (`playToTheEnd` in
`match-setup.test.ts`) pass the point too, so the four `*_END_TICK` rows
measure the match the page plays; every other client unit test is orb-off. The
orb's view is `orb-view.ts` (see Scene):
- Champion 0 is the human, the local pick, on team A. It stays champion 0, so
  the first team A spawn, (-12, 2) on arena01 and (-11, 2) on arena02, and the
  e2e coordinates hold.
- Team B is one row of `ENEMY_ROSTER` by team size: Hargrim and Quillon in a
  2v2, Hargrim, Quillon and Lumeth in a 3v3. Team A is the pick plus that row
  without the pick's own entry, or without its first entry when the pick is not
  in the row. So the 2v2 ally is the other of Quillon and Hargrim (Quillon for
  Hargrim, Skerrow and Lumeth, Hargrim for Quillon), and in a 3v3 the Hargrim
  pick has a Quillon and a Lumeth ally, which is the bots package's headless
  `lumeth3v3` (`configLumeth3v3` in `packages/bots/test/helpers.ts`, mirrored
  as a literal in `match-setup.test.ts`, since the client cannot import a bots
  test). The 2v2 row has no healer, so the 2v2 matches and the live scene do
  not move. The 3v3 tests pass the Lumeth kit with the other two
  (`LUMETH_KIT` in `test-kits.ts`): `createMatch` accepts a champion with no
  kit, so a test that left it out would play a Lumeth with no abilities.
- Every champion has a kit. The bots are champions 1 to 2n-1 for n a side:
  three in a 2v2 and five in a 3v3. The local team is always A, so the score
  reads local against enemy. (The HUD reads the local team first whichever team she is on, since an
  online player can be on B: see HUD.)
- The sandbox is the old roster (Hargrim and Quillon against Lumeth and Skerrow)
  with match flow and the Hargrim and Quillon kits, named in the code, so a later
  kit file never changes it. `?champion=quillon` swaps the two on team A, so
  Quillon is champion 0 and the human (the probe of the preview key needs a teleport
  slot, and Hargrim has none; #436). Any other loaded kit is champion 0 beside
  Hargrim and brings its kit; Ysmeer stands in for Lumeth or Skerrow when the pick
  is one of them.
  Champions 0 to 2 stand and champion 3 is a
  bot without a kit, which deals no damage. It is the heap probe's steady-state
  scene, since a match of bots is never in one (see the frame path below);
  the live match is the probe's second scene.

The bots run in the main thread, through `bot-driver.ts`. `createBotDriver(ids,
difficulty, seed)` makes one bot per driven id with the seed `seed * 100 + id`
(the local seed is 1), and `think(state, inputs, sights?)` writes `inputs[id]` for each
before `step` in every tick, each bot reading the sight of its own team when `sights` is given (see
[Fog of war](#fog-of-war)). The human's entry is the shared input object and
is left alone. The glue is one indexed loop over a list built once. A bot's
`think` allocates 0 B in the optimizing tiers in the steady state (a first-time deopt drops it to
baseline code for some hundred ticks; see [bots](bots.md#what-the-rule-guarantees-in-a-match-290)) and returns the bot's own
`PlayerInput`, which its next think overwrites; `step` copies it, so the driver
writes the bot's record into `inputs` as it is.

Each champion has its own model: `championModelUrl(id)` in `models.ts` gives
`models/champions/<id>.glb` for a roster id and the placeholder for any other
id. The fallback goes by the id list and not by a failed load, since a 404 is a
console error and the e2e specs treat that as a failure. `loadModels` loads each
distinct URL once and clones one view per champion in id order, with
SkeletonUtils' `clone`: a plain `Object3D.clone` of a rigged model shares the
source skeleton, so every view would draw at the arena origin. It then binds the
six clips of the model to the view's bones (`createClipRig`, see Animation); a
model without one of the clips is a page error at load.

## Starts

Since #434 (P4b of the [online design](../superpowers/specs/2026-10-17-online-design.md#9-client-rendering))
the page has two starts that share one scene. `main.ts` used to be both the page and the match, in one
module; it is now five files:

- **`main.ts`, the page.** The address, the select gate, the `import.meta.glob` of the arenas and kits, the
  DOM roots, the `WebGLRenderer`, the three `Scene` with its lights, the camera, the platform and the
  settings (loaded before the `CameraRig`), the input core, the model loader (`loadViews`: GLTF, the clone
  of each champion view and its clip rig) and the DOM builders. It builds one `Page` and calls
  `startLocal(page, { launch, arena, kits, orb, devLaunch })`. It is the only module that reads
  `location.search`, and it reads `import.meta.env` for the dev time scale and the select gate (the dev-only
  hooks of `local-start.ts` sit behind the same flag). Before the select gate it asks `opensOnline`: an
  address with `?server=`, `?room=` or `?online=` runs the [online screen](#the-online-screen) instead, as
  does the select's "Play with friends" button. The screen resolves with the connection and the server's
  `matchStart`, and `main.ts` then calls `startOnline` in place of `startLocal`. From that message to the
  handlers of `startOnline` it waits for no timer, request or frame, so no snapshot is lost.
- **`page.ts`, the seam.** Types only: `Page` (the renderer, the window, the scene, the camera, the input
  core, the platform and settings, the `CameraRig`, the address zoom, `now()`, `loadViews` and the `MatchDom`
  builders for the HUD, the scoreboard, the result panel and the menu), and the three small ports the page
  needs of the browser (`PageRenderer`, `PageCanvas`, `PageWindow`; `WebGLRenderer`, the canvas and `window`
  are each one). The starts and the match scene take a `Page`, so the online start runs in a unit test in
  node over `test-page.ts` (a fake page: the real three scene, camera and input core, a counting canvas, a
  renderer that only keeps its loop, a manual clock and fake DOM handles), as the net core runs over a fake
  transport.
- **`match-scene.ts`, what the paths share.** `createMatchScene(page, init)` builds the views, the health
  bars, the HUD, the scoreboard, the result screen, the orb view, the fog's floor and ghost markers, the F3
  overlay, the camera resize, the input binding and the hooks, and returns the draw. It is the body of the old
  `main.ts`, moved with its comments and its order. It owns no loop, no sim and no network. A start feeds it
  one record, `scene.frame` (`DrawFrame`): `state` (the tick shown: the HUD, the hooks, the flashes, the bars
  and the camera read it), `previous` (the poses one tick or one snapshot before), `alpha` (the fraction
  between them: the poses and the projectile and area views read it), `tick` and `tickAlpha` (what the rings,
  the ghost markers and the flashes age by) and `drawn` (online only, the render tick for the clips). Then it
  calls `draw()`, and `writeHooks()`, `writeCombatHooks()` and `updateUi()` after it changes the state.
  `routeEvents(state)` is the event pass of one tick (feedback, sounds, the orb view) and `bindControls(...)`
  builds the Escape menu from the controls the paths share (the release of the input and of the scoreboard,
  the HUD key labels, the wheel, the zoom keys and Tab); each path gives it only what differs.
- **`local-start.ts`, the local path.** `HUMAN_ID = 0`, `createLocalMatch`, the bots, the fixed-step clock,
  the fog's update and the bot sights, `stepSim`, `frame`, `frameMany` and the dev-only hooks
  (`__runProbeFrames`, `__fireDebugFrom`, `__floorBytes`, F4), the pause and the reload of the menu. This is
  `main.ts` as it was, moved: the frame path and the figures of the heap probes are the ones of #424 and
  before. The start-up order changed in three places, none of which a frame can see: the settings load
  before the match and the HUD are built (the scene reads them), `data-zoom` is first written when the scene
  is built, and `startRoundZoom` falls back to `settings.zoom` while the menu does not exist yet. Since the
  larger arenas the scene calls `startRoundZoom` itself when it is built, which writes the first `data-zoom`.
- **`online-start.ts`, the online path.** See Online.

What each path does with the features that main gained after the design was written:

| Feature | Local | Online |
|---------|-------|--------|
| Fog of war (F3, F4, F9) | on (the dev address may turn it off): `Fog`, the floor, the ghosts and the bot sights are updated in `stepSim` | on: `Fog.fromServer` fills the record from the snapshot's `hidden`, and the floor and the ghosts are updated once a pair (see Online). The bots and the redaction are the server's |
| Aim preview (V3, V4) | built for the local kit, drawn in `draw`, for the windup and for the slot of the held preview key | left off: the preview reads the champion's `cast` and cooldowns of the state it was built for, and the online state is replaced by every snapshot; it would show each windup a round trip and the render delay late. `data-preview` reads 0. The preview key (V4, #436) is honoured all the same, since it is the input mapper's: no slot bit goes to the server while it is held. A key preview online needs the ready test against the snapshot's champion and the plans on the state shown, which is P6's (prediction), so online it stops casting and draws nothing |
| HUD ability box (I3) | tooltips and glyphs from `state.kits`, keys from the bindings | the same, from `matchStart.kits` (the kit of `you`), and the slot state from the state shown |
| F3 overlay | the circles on the drawn poses | the same, from the poses drawn |

The heap probe counts `match-scene.ts` and `local-start.ts` next to `main.ts` (`COMBAT_CODE` in
`e2e/heap-probe.ts`): V8 inlines the frame into `frameMany`, which is in `local-start.ts` now, and the
draw and the hook writers are in `match-scene.ts`, so the function names of the older figures in
[testing](testing.md) (`main.ts:frameMany`, `main.ts:draw`, `main.ts:writeCombatHooks`) read
`local-start.ts:frameMany`, `match-scene.ts:draw` and `match-scene.ts:writeCombatHooks` from #434 on. Where
this document says `main.ts` for the per-match wiring (the views, the hooks, the draw, the HUD and the
menu), read `match-scene.ts`, and for the sim loop `local-start.ts`.

## Camera

Tilted about 55 degrees from horizontal, with a vertical field of view of 40
degrees, and it follows the local champion (spec section 5, amended 2026-12-07,
[#336](https://github.com/sv-tmueller/claudeline-champions/issues/336)). No
rotation and no free panning. The view has one number, the zoom, from 0 to 1:

- The look-at point is the champion's drawn (interpolated) position times
  `1 - zoom`, so zoom 1 looks at the arena centre.
- The distance from the look-at point runs from `CLOSE_DISTANCE` (12 m) at zoom
  0 to the whole-arena distance at zoom 1, the one `fitCamera` gives the
  viewport: `fitDistance * zoom + CLOSE_DISTANCE * (1 - zoom)`. The tilt and the
  field of view do not change.
- At zoom 1 the camera, its matrices and so the pointer aim are `fitCamera`'s,
  to the last bit (`camera.test.ts` compares them with `Object.is`, and keeps the
  old aim functions as the oracle above it).
- A match and every round of it start on the default zoom of the settings
  (`Settings.zoom`, `START_ZOOM` 0.24 until the player sets another: about 25 m
  of ground across at 16:9 on 42 x 28 m). The stored zoom is meant for an arena
  42 m wide or wider; `startZoom(zoom, arenaWidth)` divides it by 0.6 (two
  decimals, at most 1) on a narrower one, which only tests play, so 0.24 is 0.4
  there and the camera distance at the start is the same on both sizes. The address parameter `zoom` (0 to 1, a plain
  decimal; anything else reads as absent, so the stored zoom stands) overrides
  it for that match (`parseZoom(search, stored)`), and the e2e specs that map
  pixels to ground points launch with `zoom=1`, which is never divided. `main.ts`
  loads the settings before it makes the `CameraRig`; the match's scene sets the
  zoom for the arena it plays (online the server's) when it is built, and it is
  set again at the start of the countdown of every later round: `CombatFeedback`
  calls a hook that `match-scene.ts` gives it, which writes `cameraRig.zoom` (the
  address zoom parsed once at startup, else `startZoom` of `Menu.defaultZoom`, the
  stored zoom or the slider's last save) and `data-zoom`. That runs once per round (see
  Getting ready for a round), and the wheel and the zoom keys change the zoom
  only until the next countdown. Only the menu's default-zoom row stores one (see
  Menu and keybinding), and it sets where the next countdown starts, not the
  running round.
- The wheel steps the zoom by `ZOOM_STEP` (0.1) per event, whatever the size of
  the delta (`zoomAfterWheel`): wheel up zooms in, wheel down zooms out, clamped
  to 0 and 1 and rounded to hundredths, so ten steps from 0 land on exactly 1.
  `bindWheel` in `input.ts` skips a wheel with Ctrl or Cmd held (the browser's
  zoom and the trackpad pinch), and `main.ts` ignores it while the menu is open.
  The zoom keys (`zoomIn` and `zoomOut`, `=` and `-` until rebound) step it the
  same way: `InputCore.zoomDelta(code, mods)` gives the `deltaY` a wheel would
  (-1 for zoom in, 1 for zoom out, 0 for any other key and for a key with Ctrl,
  Cmd or Alt held), and `bindZoomKeys` in `input.ts` hands it to the same
  `stepZoom` handler of `main.ts` as the wheel, which ignores it while the menu
  is open and prevents the browser default when it takes the key. The zoom
  actions are presses, not held state, so the core's translation table leaves
  them out: `keyDown` does not see them, `held` never holds them, and the
  handler allocates nothing (a string compare of the code against the two bound
  codes). A key held
  down steps again with each repeat the system sends, as each wheel event does.
  The canvas carries the zoom as `data-zoom`, written by the wheel and key
  handler and not per frame, and the camera's mode as `data-view`: `follow`, or `arena` at
  zoom 1 and while she is dead. `writeHooks` writes it on a change, from a
  table of two texts.
- While the local champion is dead the view is the whole arena (the zoom is 1
  for the follow), and the session zoom is back from the round that revives her.

The module keeps the session zoom and the whole-arena distance in a `CameraRig`.
`fitCameraRig` is the resize path (`fitCamera`, plus the distance), and
`followCamera` is the frame path. It allocates nothing: the rig and the pose are
records whose fields are read inside, and the look-at point is a module-level
vector passed to `lookAt` as a vector, so no raw double crosses a call (see
Input). `main.ts` calls it twice in a frame: at the top of `sampleAim`, with the
pose drawn last frame, so the aim is the ground under the pointer for a camera
that already has this frame's zoom and life state, also while the pointer rests;
and in `draw` right after `interpolatePoses`, so the picture is centred on the
pose it draws. The resize handler refits and puts the camera back on the
champion.

## Scene

Arena model and champion models loaded from glTF under `assets/models/`.
Projectiles and areas are simple meshes. Effects start as meshes and
billboards. The champion models are rigged with six clips (Idle, Run, Attack,
Cast, Hit, Death), which the client plays itself: see Animation and
[assets](assets.md).

The combat view is made of small modules that `main.ts` wires together. The
sim steps first and the views read its state afterwards.

- `entity-views.ts`: pooled meshes for projectiles and areas, matched to sim
  entities by id and interpolated between ticks. Lingering areas are the first
  areas a match draws: every area of v1 and of Brimwick lasts one tick
  (`durationTicks` 1), so it is made in step 3 and removed in step 6 of the same
  tick ([simulation.md, Tick order](simulation.md#tick-order)) and never reaches
  `sync`, while Ondrel's lingering areas last 120 to 300 ticks and a sync sees
  each for one tick fewer. An unfused one-hit area never gets a view, so Reed
  Fence (Q), a one-hit circle and a 120 tick one, shows one disc and not two. The
  disc is the translucent team colour of the area for its whole life and is
  static between pulses: there is no pulse cue, and the pulses are the sim's
  (batch #177 decision 2). It is released at its expiry, or in the frame of a
  round decision, which clears the areas. A fused area (rules 2.7) is armed
  while `fuseTicks > 0` on the area entity, with no event and no new DOM hook:
  the disc takes a fainter fill, a ring outlines it and a child disc grows from
  nothing to the full area as `1 - ticksToNextApply / fuseTicks`, all pooled
  meshes and materials made at startup, so the frame path creates no object; no
  heap-probe window plays a fused area, so that path is not measured. The
  armed look ends in the step of the first `areaTick`, and a fused one-hit area,
  which pulses and expires in that step, is released from the armed look to
  nothing. Only Ysmeer's kit has fuses (#271; she is in the select since #307, and no e2e
  plays her cast); `entity-views-fuse.test.ts`
  plays the armed look on the real sim and `e2e/fuse.spec.ts` (`fuse.png`) in
  the browser. The pool of 16 covers the most Ondrel has alive, five, since each
  lingering duration is shorter than its slot's cooldown (roster-v2.md section
  0), so a slot never has two of its own areas alive.
  `entity-views-lingering.test.ts` plays each path of Ondrel on the real sim and
  kits and reads the radius, the placement and the release;
  `e2e/lingering.spec.ts` reads `data-areas` in the browser.
- `fog.ts`: the fog of war (fog of war F3, below; online see the online start).
- `floor-overlay.ts` and `ghost-markers.ts`: the unseen floor and the ghost marker of the fog (fog of war F4,
  below).
- `health-bars.ts`: a world-space bar above each champion, green for allies
  and red for enemies. A champion whose kit declares an on-hit counter (rules.md
  section 2.6) also gets one pooled pip row, built once in the constructor from the
  per-champion caps `main.ts` reads, filled from the count the frame reads out of the
  state. Filled pips reuse the champion's team material and empty slots the bar back,
  so no colour is new; `counterCount(i)` and `counterChanged(i)` mirror `percent` and
  `changed`. The pips sit between the bar and the head, so a model must clear
  `BAR_Y`, `BAR_HEIGHT` and the pip row (cf. the `wrenna` roster entry).
  The recoverable band (rules.md section 5, #354) is one more pooled sprite per champion, the
  last children of the group, in the lighter shade of the team's bar colour
  (`ALLY_BAND_COLOUR` `#8cffbe`, `ENEMY_BAND_COLOUR` `#ff7d7d`, two shared materials made with
  the bars). It starts where the fill ends, is `recoverable / maxHealth` of the bar wide, cut at
  the bar's end, and is hidden at an empty band, with the bar of a dead or unseen champion, and for
  a value that is negative or not a number. The server redacts `recoverable` with the health of an
  unseen enemy (`redact.ts` zeroes both), so a redacted champion reads an empty band and the
  fog's marks hide its bar anyway; no band is ever drawn from a stale value, because `update` reads
  the state it is given and keeps no copy. `update` computes it in the same loop body, through the
  sprite's own fields: a helper that took the fill's width as an argument read 1.1 to 1.3 KB per
  window of the sandbox probe (a double that crosses a call is a heap number in the lower tiers),
  and the inline version reads 0 B.
- `impact-rings.ts`: a fixed pool of rings that grow and fade where a
  projectile ended, aged in sim ticks. A hit on the owner's own team (a heal
  bolt) draws its ring in the owner team's projectile colour.
- `preview-views.ts`: the meshes of the aim and range preview
  ([design](../superpowers/specs/2026-12-07-aim-preview-and-icons-design.md),
  section 7 option A, package V2). It draws the `Placement` that `preview-plan.ts` (V1)
  writes, for `preview.ts` (V3, below). Four pools of four flat meshes
  (disc, ring, lane, wedge: 16 meshes in one group) and six `MeshBasicMaterial`s (a
  fill and an outline for each of ready, not ready and blocked) are made once from
  the `PreviewPlans` of the local kit; the geometries are a unit disc, a unit ring, a
  unit lane that starts at its origin and one wedge per distinct `cosHalfAngle` of
  the kit, shared by every mesh. `PreviewViews.draw(placement, ready)` takes the next
  free slot of a pool for each part of each placed shape, and writes the position, the
  scale and `visible` by field and the yaw through `rotation.fromArray` over a
  preallocated tuple (the meshes turn in `YXZ` order, flat and then about the vertical,
  so the yaw is the sim's direction); no object, array, closure or string is made, and a
  material or a wedge geometry is assigned only when a slot's state differs from what
  it last held. `partsOf` is the one switch from a `ShapeKind` to its pools, and `draw`
  reads the module-level tables of parts it returns (the same arrays on every call): an `area`
  or `endArea` is a disc and its outline ring, a `lane` a lane, a `wedge` a wedge, a
  `dash` a lane and a ring at its landing, a `teleport` a thin line (a lane of
  `TELEPORT_LINE_WIDTH`, in the outline material so that 0.1 m is seen) and a ring at
  its landing, and `self` a ring. Two parts of one pool at the same place, size and
  direction are drawn once (Ondrel's Reed Fence), a pool with more than four draws the
  first four, and a roster test pins that no ability or EX variant of the nine kits
  needs more than four of one pool. The looks: ready is
  `PROJECTILE_ALLY_COLOUR` (the fill at the faint opacity of the armed look,
  `ARMED_OPACITY`, the outline at 0.9), not ready is `NOT_READY_COLOUR` and blocked is
  `ENEMY_BAR_COLOUR`; a teleport the block test refuses takes the blocked look even when
  the slot is not ready, since the block is about the aim, and the shapes after it keep
  the look of the slot. They sit at `PREVIEW_Y` (0.05), above the overlay at 0.02, the
  areas at 0.03 and the impact rings at 0.04. `preview-views.test.ts` pins the counts,
  draws every slot and EX variant of the nine kits from `planKit` and `placePlan` against
  an oracle written from the design's table, counts the material and geometry
  assignments, and keeps the same objects through a run of frames (the "no new object
  after startup" check; the byte count of a frame is the heap probe's, which counts the
  module since V3).
- `preview.ts` (package V3, option 1 of the design's decision 2, and V4, option 2): the wiring of the
  preview, `createAimPreview(plans, caster, block)` and `AimPreview.update(pose, aimX,
  aimY, selfCast, previewSlot, previewEx, phase)`. With the preview key held and a slot previewed
  (`InputCore.previewSlot` and `previewEx`, see Input; `match-scene.ts:draw` passes them with
  `state.match?.phase`), `update` draws that slot's plan (its EX plan when Shift is held and the slot
  has one, as `startCast` does) with no cast in progress, in the ready look when `isReady` says a held
  button would start the cast in the next step and dimmed otherwise; the windup preview is not drawn
  while a slot is previewed, and returns once none is. The four-argument form of the windup is the
  default of the last three parameters. The three instant teleports (Brimwick's and Quillon's SPACE, Skerrow's
  R) show their marker this way, red when the block test says the sim would block it. `prime()` places each plan
  in both looks. (The text below is V3's, for the windup.) `main.ts` builds it once at startup, for the local champion's kit only
  (`planKit` over the kit of `HUMAN_ID`; a champion with no kit has none), adds its
  `group` to the scene, and calls `update` in `draw`, after `followCamera`, with the
  drawn pose (`humanPose`) and the aim the sim was last given, `localChampion.aimX` and
  `aimY` (`step` writes the input's aim to the champion every step): that is the aim
  the cast will read, at most one tick behind the pointer. While the self-cast key is
  held it is her own position rounded to the centimetre, a tick behind her when she
  walks (Hargrim's M1 is `slowed`), so it gives no direction. The key is told by
  `InputCore.selfCast`, the integer flag the last `toPlayerInput` set (1 when it gave
  the aim as her own position, else 0), which `main.ts` passes as the fourth argument:
  the aim cannot tell it, because the sim's `aimsAtSelf` covers only a projectile with
  `allyEffects` and every other effect fires along `aim - position`, so a pointer 0.3 m
  from her without the key is a direction (rules.md section 6). Only while the flag is
  1 does `AimPreview` drop every placed shape whose place depends on the direction (`byDirection` on the record: a
  lane, a wedge, a dash, an end area, an `ahead` area, a `fixed` teleport, and any
  shape after a dash or a `fixed` teleport) and draws the self ring (`SELF_RING`) in
  place of them, unless a kept shape already has a ring at her feet; the circle of an
  `aim` area and the ring of a teleport that is not `fixed` stay (design section 7,
  "Where it runs"); with the key not held every shape is drawn toward the aim, the
  pointer within 0.5 m of her included (the lane of an ally projectile alone is swapped for
  the ring by `preview-plan.ts`, as `aimsAtSelf` does). It shows the preview of the cast in her
  windup (`champion.cast`, the plan of its slot or its EX variant) in the ready look,
  since a cast that has started will fire whatever the slot's state is now, and hides it
  when no cast is in its windup or she is dead; a hidden frame writes nothing. Holding a
  cast key starts the cast at once, so the preview shows for the windup ticks of an
  ability that has one (60 of the 81 abilities); an instant ability (windup 0) draws
  nothing, and the preview of a slot before it is cast is the preview key's (V4, above),
  which is also the one caller of `isReady`. `update` returns the
  number of shapes drawn, and `main.ts` writes it to `data-preview` only on a change
  (`0` when none). The block test of the teleport marker is `arenaBlockTest(state)`, the
  sim's allocation-free `lineOfSight` (`vision.ts`) bound to the match's state: a
  `BlockTest` is true when blocked and `lineOfSight` is true when clear, so it is
  negated there, once, and `preview-plan.test.ts` holds the negation against
  `lineOfSight` and `hasLineOfSight` over a grid of segments and the arena it reads. A shape after
  a teleport is placed from the landing, unless the block test refuses that segment: `placePlan` then
  leaves the origin where she stands, as the sim does (#427), so the marker is red and the arc after
  it starts at her feet; it asks the block test once more for each such shape, with no allocation.
  Only Skerrow's F is a teleport with a windup (18 ticks), so it is the one marker this
  option shows; the three that fire at once show only under the preview key. The shapes
  do not dim after a blocked teleport: the marker turns red and the shapes after it keep
  the look of the slot (V2). Dimming would say that the slot is not ready, which is
  another fact. They are drawn from her own position, since a blocked teleport leaves her
  where she stood and the sim fires the later effects from there (#427, above). The frame path of the preview allocates nothing
  once hot, and it is hot only after `AimPreview.prime()`: the code runs only in the
  windups of a cast (a quarter of the frames of a held M1), so it stayed in V8's
  interpreter, where every double allocates, and read 4.4 to 6.0 KB a window in the
  sandbox probe (limit 580 B); `prime()` places and draws every plan of the kit 500
  times over at five aims (four directions and the key held at her own spot, so the
  direction shapes get 400 calls, as they did before the self-cast round existed) at
  startup (`main.ts`, once, after the scene add) and the
  windows read 0 B for `preview.ts`, `preview-plan.ts` and `preview-views.ts`.
  `placePlanFrom` takes the position as a record (a `Pose` or a champion) and keeps the
  aim and the reach in the fields of the cursor, whose numbers are doubles from
  creation, as the rule of the frame path asks; `placePlan` is the two-number form for
  tests. `preview.test.ts` plays the real sim (the wedge
  of Hargrim's M1 on every tick of its windup, the EX plan, a dead champion, the self-cast key held by
  a walking and a standing caster, which leaves the self ring and no wedge, lane or dash, and Skerrow's
  F across the arena01 pillar and clear of it, against the `teleport` event's `blocked`), and for V4 the key's
  slot on the real input core and sim (casts nothing while V is held, previews the slot the sim would try
  first, casts again on release), the ready and dimmed looks, the EX variant, and the marker of Brimwick's SPACE
  blocked and clear;
  `e2e/preview.spec.ts` holds M1 and E in the sandbox and takes `preview.png`, and holds V with E for the key.
- `orb-view.ts`: the energy orb. Two meshes of one material (`ORB_COLOUR`,
  `#2f4bff`), built once from `state.match.orb` and never added to or removed:
  a flat ring on the floor at the point, as wide as the reach of a champion
  circle that touches the orb (0.5 m plus 0.5 m), and a sphere of the orb's
  radius on it. No glb. The mode is a small integer, `ORB_HIDDEN`,
  `ORB_WARNING` (the ring) or `ORB_UP` (the ring and the sphere). The handlers
  of `CombatFeedback` write it: `orbSpawn` sets the warning, and `orbTaken`,
  `roundEnded` and getting ready for a round set hidden. `OrbView.sync(state)`, called by
  `stepSim` after every step's events, moves the warning to up once
  `match.phaseTicks` reads 1200 (`ORB_COLLECTIBLE_TICKS`). `step` adds one to
  `phaseTicks` after the orb, so the state that emits `orbSpawn` reads 1021 and
  the state that reads 1200 is one step before the first that can take the
  orb; `orb-view.test.ts` pins both on the real sim. Visibility is written
  only when the mode changes, and `data-orb` (`hidden`, `warning` or `up`, from
  `ORB_TEXTS`) only when it changed, so a steady frame writes nothing and a
  view that is hidden costs nothing in the probe's windows (they fall 120 to
  270 ticks into a round, before the warning). A match without an orb gets a
  view that nothing shows.
- `feedback.ts` and `champion-look.ts`: `routeEvents` turns the step's events
  into the hit flash, the rings, the hit and death counters, the kill feed and
  the orb view's mode (an event the fog does not tell the team of starts no flash and no
  ring and counts no hit, see Fog of war);
  `champion-look` swaps a champion's materials between its own, the white flash
  and the faded dead grey.
- `debug-shot.ts`: the dev-only F4 shot and Shift+F4 fused area above.
- `champion-anim.ts` and `clip-sampler.ts`: which clip of each champion plays,
  and the sampler that poses its bones; see Animation.
- `bot-driver.ts`, `match-setup.ts` and `launch.ts`: see Launch and match.
- `audio.ts`: the first-pass sound, `routeSounds` over the step's events
  after `routeEvents`, and the unlock on the first gesture; see Audio.
- Canvas data hooks: `data-tick`, `data-p0x` and `data-p0y` (the human's position
  in centimetres), `data-f0` (its facing in radians, three decimals),
  `data-projectiles`, `data-areas` (the views drawn, so an unseen enemy's are not counted), `data-hits`, `data-deaths`, `data-flashing`,
  `data-rings`, `data-orb` (hidden, warning or up), `data-fog` (`on`, or `off` under `fog=off`),
  `data-preview` (the shapes the aim preview draws), `data-seen` (the ids of the champion views that are drawn, as `flashTexts` writes a mask: `0,1,3`), `data-ghosts`
  (the ids of the champions whose ghost marker shows, in the same text; empty for none), `data-floor` (`on` while the
  unseen floor is drawn, else `off`), `data-bar0` to `data-bar3`, or to `data-bar5` in a 3v3 (a
  champion's fill percent, "x" for a bar that is not drawn: a dead champion's or an unseen enemy's), `data-anim0` to `data-anim3`,
  or to `data-anim5` in a 3v3 (what a champion's clips play, see Animation),
  `data-overlay`,
  `data-debugShots`, `data-phase` (the sim's phase string: warmup, round,
  roundEnd or matchEnd), `data-round` and the readiness flags `data-rendered`
  and `data-arena`. The e2e specs read them and pace themselves by `data-tick`.
  A per-tick hook is written only when its value changes, with `setAttribute`
  and text from the tables of `hook-text.ts` (integers, signed centimetres,
  facing in milliradians, percents), `flashTexts` in `feedback.ts` and
  `ANIM_TEXTS` in `champion-anim.ts` and `ORB_TEXTS` in `orb-view.ts`, all made once at startup, so a change
  write builds no string. A table falls back to the formatter past its range. A
  position is two hooks and a bar is one hook per champion because a combined
  "x,y" or "a,b,c,d" text cannot come from a table.

### Fog of war

The client hides what the human's team does not see, in the `round` phase of the local match
([fog of war design](../superpowers/specs/2026-12-07-fog-of-war-design.md), sections 5, 8 and 10;
fog of war F3, #410, and F4, #412; `rules.md` section 1.4 is the rule and sections 7 and 8 are the client's).
The sim owns the question: `teamSight` and `lineOfSight` (`vision.ts`, F1) and `filterEventsFor`
(`redact.ts`, F2) are the sim's, and the client reads them.

- **The sight.** `stepSim` calls `fog.update(state)` after every `step`, which is `teamSight` of the
  human's team written into one `TeamSight` record that `Fog` (`fog.ts`) allocates once: the marks of
  the champions by id, of the projectiles and of the areas by their index in the state's arrays. So a
  tick with two steps computes two sights, and the events of a step are read against the sight of the
  state after that step. The sight is the sim's `round`-phase rule and is not read from the camera, so a
  moving camera costs the fog nothing. A dead local champion gives no sight and her living allies do
  (`teamSight` tests the living champions of the team), so the dead player, whose view is the whole arena
  (#336), sees what the team sees. With the fog off (`fog=off`) `update` does nothing, the record keeps
  `fog = false` and every `Fog.*Marks()` is `undefined`, which each view reads as "draw everything"; the
  same happens outside the `round` phase, where `teamSight` writes `fog = false`.
- **The views.** A mark of 1 is drawn. `match-scene.ts` `draw` passes `fog.championMarks()` to
  `showChampions` (the champion views, `fog.ts`: it returns the mask of the drawn ones, which
  `data-seen` writes when it changes), to `HealthBars.update` (the bar and its pip row: a bar that is not
  drawn reads -1, `x` in `data-barN`, like a dead one's) and to `updateChampionCircles` (the debug overlay:
  the F3 key ships in production, so a circle is shown only while its champion is drawn; the arena's and the
  obstacles' outlines are public and stay). `stepSim` passes `fog.projectileMarks()` and `fog.areaMarks()`
  to the `sync` of the two `EntityViews`, whose `count` is the views drawn. Every one of them writes a
  visibility only when it changes, as `orb-view.ts` does, so a steady frame writes nothing: a hard cut,
  no fade. A hidden champion's clips, flash look and pose are still maintained, so a view that comes into
  sight is where it is and doing what it does. `data-flashing` is the flashes masked with the champions drawn
  (`drawnMask`, `fog.ts`), so an enemy hit while it was seen stops reading as flashing the step it leaves sight,
  and not up to 8 ticks later.
- **The unseen floor.** `FloorOverlay` (`floor-overlay.ts`, design 5B) is a plane at y = 0.02, above the floor and
  under the area discs (0.03), the impact rings and the orb ring, drawn before the other transparent things
  (`renderOrder` -1). Its texture is 84 by 56 bytes on the offered arenas (60 by 40 on the small test arenas), one a cell of the bots' grid
  (`NAV_CELL_SIZE`, 0.5 m, row 0 south), 0 where a living ally has a line of sight to the cell's centre and 255
  where none has; the texture is `RedFormat`, one channel, and the material is black with its map chunk patched to read the red channel as alpha (an alpha-only texture cannot be immutable storage), so the byte is the plane's
  alpha (opacity 0.55 at 255), with linear filtering, so the edge of a shadow is soft by about a cell. `stepSim`
  calls `floorOverlay.update(state, fog)` after `fog.update`, which refreshes on the first tick of the fog and
  then on the ticks divisible by 3 (20 Hz): 4704 cells (2400 on a small arena), each tested against the living allies and stopping at the
  first that sees it, with the sim's allocation-free `lineOfSight` (the test `teamSight` calls), written in
  place into one `Uint8Array` that the texture holds, and the texture flagged for one upload of a byte a cell. "Allocation-free"
  covers the client's write and not three's upload: each 20 Hz upload calls `getTextureCacheKey` in three's `initTexture`
  (three 0.186.1), which builds a 14-item array and a joined string, and three is not in the heap probe's `COMBAT_CODE`,
  so the probe never counts it. The
  plane is hidden outside the fog (`fog.sight.fog` false: free play, the warmup, the round end, `fog=off`) and
  nothing is computed then. The texture only paints: the exact test decides what is drawn, so the edge can
  disagree with it by up to a cell, and a champion can be hidden a hair inside a lit area. Three ticks at
  5.5 m/s is 0.275 m, under a cell, so the lag is inside the softness of the edge.
  The refresh measured 0.23 to 0.28 ms in Node (one run 0.44 ms) on the three arenas with three allies each,
  on a shared 6-core host at a load average of 38, against the design's 0.12 to 0.13 ms on a quiet one:
  at 20 Hz that is 0.5 percent of a core under that load. `floor-overlay-allocation.test.ts` is the Node allocation test of the refresh (arena01 and arena03, with
  `hasLineOfSight` as the control). `data-floor` reads `on` while the plane is drawn, and the dev-only hook
  `__floorBytes()` copies the bytes for `e2e/fog.spec.ts`.
- **The ghost marker.** `GhostMarkers` (`ghost-markers.ts`, design decision 2) is one pooled ring a champion by id
  (flat on the floor, the enemy projectile's orange, a width of 0.15 m, at y = 0.045). `stepSim` calls
  `ghosts.update(state, fog.championMarks())` after every step: a living enemy whose mark is 1 has its position
  copied into the marker's memory (two `Float64Array`s), and the update its mark turns to 0 starts the ring
  there, at the place it was last seen and never at the place it is now. `draw` places a live ring and fades it
  over `GHOST_TICKS` = 120 ticks (2 s, a starting value, by the tick and the clock's `alpha`), and the ring is
  gone at once when the enemy is seen again or dies. An enemy that was not seen alive in the fog leaves no ring
  (so a round that starts with an enemy out of sight shows none), a corpse leaves none, and the memory is
  cleared the update the fog is off, so nothing crosses a round. The visibility is written only when it changes.
  `data-ghosts` reads the ids of the champions whose ring shows. It is the client's memory of what it was shown,
  so it tells nothing the team had not seen.
- **The events.** `delivered(state, fog, event)` (`fog.ts`) is the answer of `filterEventsFor` for one event,
  without allocating: the three classes of design section 5.1 (public, by champion, by place), judged by
  the sight record of the state after the step and, for a place, by the sim's `lineOfSight` from each living
  ally. `fog.test.ts` runs it against `filterEventsFor` on every one of the 26 event types in every
  combination of ally, seen enemy, unseen enemy, unknown champion, seen point and unseen point, and on the
  expiries of entities the step removed. `routeEvents(state, handlers, fog)` asks it for `damage` (the
  flash), `projectileHit` (the ring and the hit counter) and `projectileExpired` (the ring), and
  `routeSounds(state, sound, localId, fog)` for `projectileHit` and `meleeArc` (the hit sound). The clips
  are not gated, except that the Hit clip follows the gated `damage` event: an unseen champion's cast, dash and
  death still move its clip, which no one sees, so no clip is left running when a dash ends out of sight. Its
  `data-animN` hook reads `x` while its view is not drawn, as `data-barN` does. The death, round,
  orb-warning and local cast sounds are global or local, as before.
- **The bots' sight** (F9, #413). The local bots see what their team sees. `createBotSights` makes a
  `BotSights` record pair, `A` and `B`, in `main.ts`: the human team's is `fog.sight` as it is, and the other
  team's is one `TeamSight` allocated once. `stepSim` fills the other one with `updateBotSights` after
  `fog.update`, so a step costs one more `teamSight` for the enemy team, and passes the pair to
  `bots.think(state, inputs, botSights)` (`bot-driver.ts`), which gives each bot the record of
  `state.champions[id].team`. The sights written after a step are those of the state the next think reads,
  so a bot never thinks on a stale record. The bots keep a memory of 5 s and search the last seen place
  ([bots](bots.md)), so an enemy behind a pillar is not read but is not forgotten at once. With `fog=off`
  (and so with `devLaunch.fog` false) `botSights` is `undefined`, the driver passes no record and the bots
  read the whole state: `think(state, inputs)` is the old call. The driver's path allocates nothing
  (an indexed loop and a property read of a record); `bot-driver.ts` is in `COMBAT_CODE`, but its sight path
  runs only in the fog-on scene of `e2e/fog.spec.ts`, since both older probe specs run with `fog=off`.
  Since the bots of that scene no longer see through pillars, its match is no longer the one of
  `live-probe.spec.ts`.
- **`fog=off`.** The dev address parameter `fog=off` (`readDevLaunch`, a dev build only) draws everything,
  as `zoom=1` frames the whole arena for the specs that map pixels. A spec that reads an enemy's hook (a bar,
  a clip, the projectiles drawn) runs with it, the two heap-probe specs among them: `FOG_OFF` in
  `e2e/support.ts`. `fog=off` gives the bot driver no sight record either, so the local bots keep full vision under it (see
  The bots' sight).
- **What the spec says and the code does differently.** An enemy's `projectileExpired` carries no owner,
  so one whose projectile the step removed is judged by its point alone, as `filterEventsFor` does: an
  ally's bolt that ends at a place no living ally has a line to makes no ring. The `damage` of an unseen
  enemy starts no flash, which the design's table (hit flash hidden with the champion) reads as the same
  thing. Design 5 keeps an enemy's hit flash and bar with the champion; both go with its view here.
  The debug overlay's rule is decision 7's.
- **The probe.** `fog.ts`, `floor-overlay.ts` and `ghost-markers.ts` are in `COMBAT_CODE`. `e2e/fog.spec.ts` plays
  the fog on: a visibility test and a ghost marker test on the sandbox, a screenshot of the floor for each
  arena, a heap-probe scene on the live match, which counts the refresh and the markers' draw, and a heap-probe
  scene of five windows that each hold a change of what the team sees, the hide and show path (see
  [testing](testing.md)).

The frame path allocates nothing in steady state: views are pooled, text comes
from tables and is written only on a change, and the numbers a frame carries
live in object fields. The two heap-probe specs measure it, see
[testing](testing.md). A match of bots is never in a steady state: hook and HUD
values change in every window. The change writes come from tables and so build
no string. The probe has two scenes: the sandbox, where a casting champion in a
stationary scene changes almost nothing, and the live match, which counts those
table writes with real changes (`live-probe.spec.ts`, issue #77). The live scene
is measured in a round after about 2100 ticks of play, because the engine needs
that long to reach its optimized tier, and with a pointer that moves before
every window, so the aim sampling and the entity drawing are counted:
`sampleAim` used to allocate about 2.5 KB per window whenever a pointer existed
(issue #87) and `EntityViews.draw` boxed the three doubles of `position.set` on
the runner (issue #89), and both now read 0 B, as do the two animation modules
but for one-off windows (1 of 135 sandbox and 2 of 135 live windows, 144 to 468
B, in `blendChannel` or `slerpFlat`; no median moved). The HUD writes its state
with `setAttribute` and not `dataset`: in the probe a `dataset` write allocated
about 100 B per window whenever a slot changed, and `setAttribute` allocated
none. The two status reads of the HUD, the silence scan in `readSlotViews` and
`readShieldView`, read the human's `statuses`, an array of objects of five
shapes that is empty at first. In the live probe they first deopted on a shape
or an array map their loads had not seen (`--trace-deopt`: "wrong map" at
`statuses.length` and `.type`) and boxed numbers in the lower tier until the
next compile, 48 to 480 B a window, so `main.ts` runs both once at startup
(`primeStatusReads`) over empty and filled lists of six shapes. The shield sum
is an `Int32Array` slot of per-shield ceilings: the function is called once per
frame, so it stays in the lower tiers for its first thousand frames, where every
double boxes, and a `Float64Array` sum read 636 to 936 B a window in a scratch
run with the shield showing (testing.md).

The colours that the world view draws are constants in these files. Champion
model colours must stay clear of them, and `tools/blender/test_champion_models.py`
copies all of them but `BAR_BACK_COLOUR`, so a change here changes that list in the
same commit.

| File | Constants |
|------|-----------|
| `health-bars.ts` | `ALLY_BAR_COLOUR`, `ENEMY_BAR_COLOUR`, `BAR_BACK_COLOUR`, the recoverable band's `ALLY_BAND_COLOUR` and `ENEMY_BAND_COLOUR` (lighter shades of the two bar colours, at least 80 from every roster body, arena floor and trim; `test_champion_models.py` copies them; `combat.spec.ts` counts the enemy band's pixels in `combat.png`), with `BAR_Y`, `BAR_HEIGHT`, the border and the pip row's `PIP_SIZE`, `PIP_GAP` and `PIP_Y` that fix where a model must end |
| `impact-rings.ts` | `RING_COLOUR`; a heal bolt's ring reuses the projectile colours below |
| `champion-look.ts` | `FLASH_COLOUR`, `DEAD_COLOUR` |
| `entity-views.ts` | `PROJECTILE_ALLY_COLOUR`, `PROJECTILE_ENEMY_COLOUR` |
| `preview-views.ts` | `NOT_READY_COLOUR` (`#606060`, a dark neutral grey that keeps 80 from every arena floor, trim and roster body, and sits 17 from `DEAD_COLOUR`, which is accepted; `test_champion_models.py` copies it); a ready preview reuses `PROJECTILE_ALLY_COLOUR` and a blocked one `ENEMY_BAR_COLOUR`; all three stay out of the white, ring and overlay boxes of the e2e specs (`preview-views.test.ts`) |
| `orb-view.ts` | `ORB_COLOUR` (`#2f4bff`, the orb and its warning ring; no other colour of the client or of a champion model, arena floor or trim is within 80 of it, and it stays out of the e2e pixel boxes) |
| `debug-overlay.ts` | the magenta overlay `#ff00ff` |

## Animation

The six clips of a champion model (Idle, Run, Attack, Cast, Hit, Death) play
through the client's own sampler on the clip data, not through three's
`AnimationMixer`: the mixer allocated 12 to 104 KB per heap-probe window, and it
averages the clips that play where an upper-body strike must replace the arms
and leave the legs alone
([batch #105 decision 11](https://github.com/sv-tmueller/claudeline-champions/issues/105#issuecomment-6221276811)).
The mixer is the test oracle: `clip-sampler.test.ts` compares the sampler to it
with `Object.is` per component, for every clip of all nine models at 60 times
per clip, with `action.time` and `update(0)`. Two counted modules, both on the
frame path rules above:

- `champion-anim.ts` is pure, with no three. One record per champion holds the
  state as small integers (the run mode, the overlay that plays, the pending
  triggers) and every double in one `Float64Array` (clip times, weights, the
  scale of Run). `updateAnims(anims, state, clock)` takes the triggers and moves
  the clips on to the drawn time `(state.tick + clock.alpha) / 60`, read from
  those fields inside the module, so no `dt` or `t` crosses a call and a pause,
  `?timescale` and the probe hook all follow it. A frame longer than 0.2 s
  counts as 0.2 s, and a clock that goes back stands still.
- `clip-sampler.ts` binds the clips of a view at load and poses its bones.
  `createClipRig` looks the six clips up by name (`AnimationClip.findByName`:
  the glb exports them alphabetically, and a missing name throws), binds each
  track to its bone's `quaternion`, or to the `position` of `Hips`, with a key
  cursor, saves each bone's rest pose before any write and turns
  `frustumCulled` off on every `SkinnedMesh`. `poseChampion(rig, anim)` samples
  the clips that play (LINEAR: the slerp is `Quaternion.slerpFlat` ported
  operation for operation, and the translation a lerp), blends them and writes
  each bone once with `fromArray(buffer, 0)`. Nothing else poses a bone, and
  `placeChampion` stays the only writer of a view's root: the sampler never
  touches it.

The transitions are tuned constants in ticks at 60 Hz:

| Trigger | What plays | Blend |
|---|---|---|
| walk speed under 0.5 m/s | Idle, 2 s, loops | 9 to and from Run |
| 0.5 m/s or more, or a dash | Run, 20 frames, loops, entered at its first passing key (frame 5) at weight 0 | in 9 |
| the walk stops | Run plays on at its last scale to its next passing key (frame 5 or 15), holds there, then fades | out 9 |
| castStarted of M1, a champion or a bot | Attack from time 0; the next M1 restarts it | in 3, out over its last 6 of 24 |
| castStarted of any other slot | Cast, 30 ticks | in 3, out over its last 6 |
| castInterrupted | the Attack or Cast fades from its weight | 6 |
| a cast while an overlay plays | the new overlay, entered from the weight the last frame showed, with Spine and both arms crossfaded from the pose last drawn | 3 |
| damage with `sourceId >= 0`, when no Attack or Cast plays and no Hit runs | Hit, 18 ticks | in 2, out over its last 6 |
| death, the ring's included | Death, held on its last frame | in 6, from the pose of the moment |
| countdown of the next round (or roundStarted, for a page that missed it) | Idle at time 0 | snap |

Run's time scale is `speed * 2 / 5.5`, so it is 2 at 5.5 m/s: a step covers
1.83 m of ground against 0.92 m of foot travel in the clip, and the feet would
slide at scale 1. It is at most 3 (a haste at its cap) and a dash plays at that
cap. It is negative, so Run plays backward, when the velocity opposes the
facing (for a dash, the displacement of the frame does, and a frame with no step
keeps the sign of the last one that had a direction). A dash ends with the sim's
dashEnded, and with the round's end, which freezes a dash and emits none. The
facing is the direction to the aim point, which the sim turns it to every tick,
so the sign needs no trigonometry. There are no strafe clips.

The blend has no additive part anywhere:

- The base layer crossfades Idle and Run with weights that sum to 1. A channel
  only Run keys (the legs) blends from the rest pose, as three does.
- The upper overlay (Attack, Cast or Hit) replaces the channels its clip keys,
  Spine and both arms, with `slerp(base, overlay, w)`. At w = 1 the strike
  reads fully while the legs and Hips keep Run's. A cast that replaces an
  overlay that plays goes on from the weight the last frame showed (the clip's
  last 6 ticks cut it, so a held M1 restarts in 3 ticks and not in one), and
  Spine and both arms crossfade over 3 ticks from the pose last drawn to the
  new overlay's, since its first key is the rest pose: Quillon's Cast over an
  Attack at its 8th tick turned Arm_R 77 degrees in one tick before, and now
  turns it 27.6 degrees a tick at most. That figure is that pair's: at the
  worst replacement tick Cast then Attack turns 41.0 degrees, Attack then
  Attack 39.3 and Cast then Cast 27.3, so the pin bounds every Attack and Cast
  pair at 42.
- Death goes over everything. Its five channels (Hips rotation and translation,
  Spine and both arms) blend from the pose of the moment by its weight, and the
  legs, which it does not key, blend to rest. Its time stops at the clip's end
  and never wraps, so the corpse lies on its last frame until the countdown starts.

The passing-key rule is why Run is entered and left where it is. The floor
holds for one clip alone at weight 1 (assets.md). A crossfade between Run and
Idle or rest breaks it when Run is blended away from a pose with turned legs:
a Run at weight 0.07 on its split key puts the feet 0.67 mm under the floor,
and 0.44 mm on the frame next to a split. So Run is entered at frame 5, whose
legs and Hips are at rest, and when the walk stops it plays on at its last scale
to its next passing key, holds there while the weight fades, and the feet stay
at or above the floor. `clip-sampler.test.ts` samples every transition (every
stop phase of Run at four speeds and both directions, every overlay at every
offset over Idle and Run, interrupts, Death from every state, a dash, the snap)
for all ten models (Wrenna's and Ysmeer's pass the same pins, under 1.91 m), and the lowest skinned vertex stays at or above -1e-4 m
(the lowest figure is -9e-15 m). The highest stays under 1.91 m: every
transition reaches 1.735 m on the three plain models, 1.8695 m on Lumeth,
1.8758 m on Ondrel, 1.8641 m on Brimwick and
1.735 m on Durnhal (his clips alone top out at 1.7228 m),
but an overlay over Run adds the bounce of Run's Hips (up to 35 mm) to
Quillon's staff at the strike, 1.9051 m in the sweep and 1.9078 m at the worst
phase, 6 cm under the health bar at 1.97 m. Entering Run at its split, leaving
it with no hold and an additive Arm_R are the mutation rows of these pins.

`frustumCulled` is false on every skinned mesh because three computes a skinned
mesh's bounding sphere from the bind pose, once. The Death corpse lies along the
aim axis, from -1.03 to +0.81 m in x and from -0.78 to +1.31 m in z in model
space (the +1.31 m is Quillon's staff), outside that sphere, so a culled corpse
would vanish near the edge of the screen. `death.png` of `combat.spec.ts` shows
the corpse drawn.

Where it runs. The triggers ride `routeEvents`' existing pass: `CombatFeedback`
takes the animation records and its handlers write pending integers per
champion in the step loop (`cast` and `interrupt` take the sim's event record
and read the champion id and the slot only, `damage` and `death` forward their
ids, `dash` follows `dashStarted` and `dashEnded`, getting ready for a round snaps), and
`stepSim` has no line of its own for it. The handlers run cold, a few times a
window, in V8's interpreter, where every double a function loads or computes
allocates a heap number, so they store integers. The dash is an event and not a
read of `champion.dash`: that object is a load V8 has no type feedback for until
the first dash, and the first dash of a live match deoptimized the frame path
and cost 25 KB per window for four windows. `draw` runs `updateAnims` and then
`poseChampion` for each view, and writes the hooks. Run and its hold are decided
in the frame that is hot, so a stop flips two integers.
`createClipRig` also primes both modules at load: a scripted match through a
throwaway record (`scriptAnims`) poses every state once, a crossfade included,
and the bones go back to rest, so V8 has seen every branch before the first
frame, which makes such a deopt in a measured window rare, not impossible.

One rule came out of the probe for every function of these modules. V8's Maglev
gives a double that is the result of a branch merge with an integer constant
on one side (`x = cond ? 1 : w`, or a `let` assigned in an `if`) a tagged
representation, and boxes it: 12 to 16 B per call, 150 KB in a bench of 12 000
calls. So no double in the frame path of these modules is a merge of a branch
with an integer: a branch stores into the `Float64Array`, and a choice between
two values is arithmetic on a 0 or 1. The probe counts it: a regression reads
over 1 KB a window. The same tier boxes every double it loads at a place that
has seen objects of two shapes. Wrenna's champion has a key of its own
(`counter`), so `stepRun` reads each shape in a function of its own.

The hooks `data-anim0` to `data-animN` hold one of nine texts, in this order:
`Idle`, `Run`, `Idle+Attack`, `Run+Attack`, `Idle+Cast`, `Run+Cast`,
`Idle+Hit`, `Run+Hit` and `Death`. They say what each champion is heading for
(Run is shown while the walk or a dash lasts, not while Run is still playing out
a stop) and are written only on a change. With the fog on, the hook of a champion whose view is not drawn
reads `x` instead (a tenth text), as its `data-barN` does.

## Realistic champions

A champion may also be drawn with a textured export (`assets/realistic/<id>/`,
[assets](assets.md)) in place of its classic model, offline and only when asked
for. All nine champions have one. The canvas then reads `data-realistic`, such
as `0:quillon 1:hargrim 3:hargrim 4:quillon` (and `data-hargrim-views`, the
count of Hargrims).

- **The setting.** `?graphics=realistic`, that exact value, draws every champion
  of the match that has an export with it. It is part of the launch
  (`Launch.graphics`), not a launch key: a bare address with it opens the select,
  and every link of the select, the menu and the result panel writes it on
  (`relaunch`). `?hargrim=realistic` is the older key, Hargrim's alone: it skips
  the select and no link keeps it. No other champion has such a key, and an
  online match is always classic.

- **Files** (`packages/client/src/realistic/`): `rig.ts` samples and mixes poses,
  `animator.ts` is the player (one locomotion layer, one action layer, fades),
  `hand-constraint.ts` keeps the off hand on a two-handed haft, `string-hand.ts`
  keeps a drawing hand on a bowstring, `motion.ts`
  steps the action clock to each sim event, `load.ts` loads and releases,
  `roster.ts` picks the profiles of a match, and `profile.ts` is the type of a
  champion's file, such as `profile-hargrim.ts`. No shared file names a
  champion, a clip other than Guard, Run, Backpedal, StrafeLeft, StrafeRight,
  Hit and Death, or an arm or weapon joint.
- **A profile** holds what is special about one champion: the export's two
  fingerprints, the joint that turns the legs and the first joint of the upper
  body, the full-body clips, the clip of each slot and EX (the manifest's
  `actions` with the profile's on top, an EX without its own using the slot's),
  an optional constraint applied after blending and an optional rule for how an
  action starts, runs and lands (Hargrim's two dashes; Durnhal's Last Bastion,
  which a walk ordered before he has risen ends with the interrupt fade, while a
  knockback does not). A profile may name a held
  weapon (`held`), whose direction is then blended in model space like the upper
  body's: Quillon turns the hand half a turn on the rod in Lance and Sunspear, and
  without it the rod twirls when such a cast is cut off. A profile may also name,
  per full-body clip, the tick from which the legs follow movement again
  (`legsFree`, Quillon's four locked casts, whose release frees her in the
  simulation while the clip runs on). They hand over across the usual move fade.
  Five more fields are optional: `fadeIn` (ticks of the fade into a clip when
  it is not 3, 0 cuts), `holdGait` (a gait that fades out keeps its last turn of
  the hips, so a reversal does not spin them), `bar` (the champion's own place
  for the health bar), `fadeLand` (ticks of the fade into a landing when it is
  not 2) and `release`, for a hand that some clips take off its hold.
- **A hand off its hold** (Wrenna). `release` names the manifest field with the
  ticks a clip has the hand off, `string_free_ticks`, and two fade lengths: a
  fade into a clip (`in`, 6 in place of 3) or after an interrupt (`stop`, 10 in
  place of 6) that starts with the hand off. A clip's own `fadeIn` and Death's
  fade stay. The constraint is told whether the hand is held: the playing clip
  has it on, and so had the frozen pose of a running fade. Held, `string-hand.ts`
  turns `upperR` and `foreR` (the elbow's skinning joint takes half of the
  forearm's extra bend) so that `pinch_R` meets `nock`, keeps the hand's turn,
  and turns the arrow's +Y axis to `rest`. Else it changes nothing.
- **A fade keeps its arc side.** Its first frame takes the shortest arc from the
  frozen pose, and later frames continue that side while the live target moves,
  the long way once it has passed 180 degrees. Otherwise a joint frozen half a
  turn from the target flips sides in one tick. The gait blend and an action's
  own fade out are unchanged.
- **Scale** hides a prop, so it is never mixed by weight. A clip that plays an
  action gives its own scale, ramps included. While a fade runs, a joint is
  drawn whole or hidden (0.001): one the frozen pose hides (below 0.5) stays
  hidden until the fade ends.
- **Fallback.** The profiles of a match load together. `loadRealistic` never
  rejects: unknown bytes, a parse error, a missing map, clip or joint, or a
  manifest that does not fit the skeleton (one rig is built at load, and every
  launch joint it names has to exist) leaves that
  champion alone on its classic model. So does a download that takes longer than
  20 s (`DOWNLOAD_LIMIT_MS`, one limit for the champion's two files, bodies
  included): the match waits for these files, so open requests are then aborted.
- **Health bar.** The bar, pip row and recovery band of a champion whose export
  loaded sit 1.6 m up and 1.4 m north of it (`HealthBars.anchor`), clear of the
  weapon at release, or where its profile's `bar` puts it. A classic champion's
  stay 2.1 m up over it, in a mixed match and after a fallback too. `bar-sweep.test.ts` projects every launching
  or striking cast of every export through the client's camera over the arena.
  Durnhal's sits 1.6 m north: at 1.4 m it covers over a quarter of the hammer
  head he throws northward near the north edge.
- **Launch flash.** A profile lists the casts that flash (`flashes`, Quillon's
  seven shots). On the sim's `castFired`, gated by the fog like the other
  events, `launch-flash.ts` puts a soft sprite in the team's projectile
  colour on the drawn pose, over the bar: midway between the clip's
  `launch.midpoint_of` joints when the manifest names them, else on its
  `launch.anchor` joint.
  It lasts 8 ticks and ends with a death, a new round or the fog.
  `data-flashes` counts those showing.
- **Release.** A failed asset releases whatever the parsed scene held. A loaded
  one releases its geometry, material, textures, images and every clone's
  skeleton once, when the page is left or a classic model fails to load.
- **Pose proof.** `test-pose-script.ts` drives the player through every clip,
  direction and event, and `pose-fixture.test.ts` replays 46 of its poses,
  recorded from the sampler this player replaced (`a51a01d`), within 1e-6. At
  the move, both ran the whole script in one process and every one of the
  818958 numbers was identical.

## HUD

An HTML and CSS overlay under `#hud`, built once at startup by `hud-dom.ts`.
It has nine elements, named by `data-hud` after
[rules.md](../design/rules.md) sections 6 and 8: `health-bar`, `energy-bar`,
`cooldown-icons`, `round-score`, `round-timer`, `countdown`, `ring-warning`,
`kill-feed` and `scoreboard`. `hud-dom.ts` builds the first eight and
`scoreboard-dom.ts` the ninth, under the same root.

- Health bar: the local champion's health as `ceil(health) / maxHealth` and a
  fill. The shield segment sits in the same track (`data-part="shield"`, with a
  `shield-fill` child). The sim has no total absorb: shields are `statuses`
  entries `{ type: 'shield', absorb }` that add, so `readShieldView` sums the
  rounded-up absorb of each into a `ShieldView`. The segment is `min(absorb,
  max)` wide and starts at `max(0, min(health, max - width))`: just past the
  health, sliding back over its end when health plus shield pass the maximum.
  At full health 40 absorb on 160 covers the last quarter. Its colour is
  `var(--hud-text)`, so no colour is new. It is hidden at 0 absorb and keeps
  its last transforms; `data-visible` and `data-absorb` say what it shows.
  The recoverable band sits in the same track, before the shield, so the shield draws
  over it (`data-part="band"`, with a `band-fill` child, built hidden at 0). It is the
  damage the local champion can still heal: it starts at `ceil(health)`, is `ceil(recoverable)` wide
  and is cut at the end of the track, so it is empty at a full bar, covers all the missing
  health when the band holds it all, and is at most 0.4 of the track (the cap of 40 percent).
  It empties as a heal drains it and as a heal moves the health up. It is hidden at 0, for a dead
  champion and for a redacted one, which holds 0 with its health (the local champion is never
  redacted, since a team always sees its own). Its colour is `var(--hud-band)`, `#8cffbe`, the one colour
  the segment adds to the HUD palette: a light green, lighter than the health fill's
  `var(--hud-ally)` and the same as `ALLY_BAND_COLOUR` of the world bars
  (`hud-palette.test.ts` pins both). The start is the shield's `translateX` table and the width the
  health fill's text, so a frame builds no string; the rounded-up width is read through an
  `Int32Array` slot, like the shield's sum, since `Math.ceil(x) | 0` of a double read 64 B in a live
  window. The frame part (`updateBand`) only reads the band and compares it with the last one, with the
  health key and the maximum; the writes are in `writeBand`. With both in one function the engine
  tiered it up only after about 1000 frames, and the fog probe's hide windows (tick 931 to 1051)
  read 312 to 432 B in it, in the lower tier where every double load boxes; the small function tiers
  up like `updateHealth` and reads 0 B (fog.spec.ts, 3 runs: 312 to 480 B counted, limit 580).
  A steady frame allocates nothing, but a change does, as it does for `updateHealth`: in the live
  probe's windows where the health changes (`live-probe.spec.ts`, `--repeat-each=3`), `hud.ts:updateHealth`
  reads 32 B (main shows the same) and `hud.ts:writeBand` 32 to 64 B, in some of them. Keeping the
  band's numbers in an `Int32Array`, with the table maximum, did not remove it (three runs, still 32 to
  64 B), so the figure is documented instead; the live probe's counted-code median stays under the limit of 780 B.
  `data-visible` and `data-recoverable` (whole health) say what it shows.
- Energy bar: a fill with marks at 25 (EX ready) and 100 (ultimate ready). A local
  champion whose kit declares an on-hit counter (`counterCap(kits, championId)` in
  `hud-views.ts`, read once from `state.kits` in `main.ts`) shows it as pips under
  the bar: `data-part="pips"` carries `data-visible` and each pip `data-filled`,
  written only on a change like every other HUD value. A kit with no counter builds
  no pips at all and the container stays hidden.
- Cooldown icons (the ability boxes): seven, in `SLOTS` order. A box (`data-slot`) is 6.5
  `--hud-u` wide and 5.4 tall, in a `data-part="cell"` of the same width, so the row of seven is 49.5
  units (`e2e/scene.spec.ts` reads the box, the glyph and the row at 1280x720 and 1920x1080). It holds
  the glyph (a `<svg data-glyph>` child, 4 units, centred, see Ability glyphs), the key label
  (`data-part="key"`, top left), the seconds (over the glyph) and, on the two slots of the kit's `ex`, a
  static EX pip (`data-part="ex"`, top right); the name is under the box (below). `buildHud` takes the
  local kit file as its last argument (`main.ts` finds it in `state.kits`, one caller) and builds the
  glyphs and pips once at startup; a champion with no kit has neither. An EX variant has no glyph of its
  own. The key label starts as the slot's name and follows the bindings: `HudHandles.slots[i].key` is the
  element, and `Hud.writeKeys(bindings)` writes `keyLabel(bindings[slot])` for SPACE, Q, E, R and F (M1
  and M2 are the mouse buttons and are never written), only where it differs from the label last written.
  It is event code, not the frame path: `main.ts` calls it once after it applies the saved bindings, and
  the menu calls it through `MenuActions.bindingsChanged` (see Menu and keybinding), so the heap probe
  sees no write. The same call writes the key into the tooltip of the slot (`tip-key`) and into its EX line
  (`tip-ex-key`, `Shift + <key>`, in a span of its own so that the rest of the line is not rewritten); a
  slot with no tooltip or no EX line has no such handle (`HudHandles.slots[i].tipKey` and `exKey`), and M1
  and M2 keep their own names there too. The kit panel is still the slot's name.
  `hud-views.ts` turns a champion into seven `SlotView`s: whole seconds
  of cooldown left, a windup flag, a blocked flag and a silenced flag. Its
  source is the sim's own fields, `Pick<ChampionState, 'energy' | 'cooldowns' |
  'cast' | 'statuses'>`, so a rename in the sim breaks the build. A slot shows
  its seconds from the cooldown (up to 99, then the number itself), the
  ultimate shows as blocked while energy is below 100, and every slot dims
  during a windup. While the champion has a
  `silence` status (an indexed scan of `statuses`) all seven slots read
  silenced and carry `data-silenced="true"`, drawn dim with an enemy-colour
  border by the last of the slot rules in `hud.css`; `data-blocked` stays the
  energy gate alone. The energy marks and the ultimate cost are the sim's
  `EX_ENERGY_COST`, `ULTIMATE_ENERGY_COST` and `MAX_ENERGY`.
- Ability names and tooltips (`hud-tooltip.ts`). Each box sits in a
  `data-part="cell"` with the ability's name under it (`data-part="ability-name"`, 0.75 units, one
  line), cut with an ellipsis at the cell as a safeguard, so no name changes the width of the row;
  the cell is as wide as the box (6.5 units), where the longest of the 63 names (14 characters) fits
  uncut (`e2e/scene.spec.ts` writes each of the 63 into a cell and compares `scrollWidth` with
  `clientWidth`). `tooltipModels(kits,
  id)` builds the seven models once at match start for the local champion: the
  key, name and description of `kitPanelLines`, the rows of `abilityStats` (never
  a copy) and, on the two slots of the kit's `ex`, the EX line (`Shift + <key>`,
  the sim's `EX_ENERGY_COST` and the EX text). `buildHud` turns each model into a
  hidden `data-tooltip="<key label>"` under `#hud` (not a `data-hud` element) with
  `tip-head` (`tip-name`, `tip-key`), `tip-text`, `tip-rows` (a `tip-label` and a
  `tip-value` per row) and `tip-ex` (`EX (`, the `tip-ex-key` span, then the cost and the text). The two
  key spans start as the slot's name and follow a rebind (`Hud.writeKeys`, see Cooldown icons). All seven sit in one place, right of the row
  of boxes (25.5 units from the centre, 23.5 wide) and on its bottom line, growing upward, so none covers the champion in
  the middle of the screen. A champion with no kit or no text has no names and no
  tooltips.
  The HUD stays `pointer-events: none`, so a click or right click over a box
  reaches the canvas and casts. The hover is therefore a hit test, not a `:hover`:
  `HudTooltips` compares the pointer of `InputCore.pointer` with the rectangle of
  each box. `measure()` reads the rectangles (`getBoundingClientRect`) and runs
  from `resize()` in `main.ts`, which also runs at startup, so a window change
  moves them with the HUD; `update(pointer)` runs once per frame, after `draw`,
  reads no rectangle, and stops at one compare while the pointer is the same
  object as at the last update (a move makes a new one). Only a change of the
  hovered box writes, `data-visible` true on one tooltip and false on the old one
  through `setAttribute`, so a steady frame allocates nothing; `hud-tooltip.ts` is
  in `COMBAT_CODE` of the heap probe. The Escape menu stops the animation loop, so
  no frame would hide a tooltip: `setPaused(true)` calls `hide()`, and the first
  frame after Resume shows it again if the pointer still rests over a box.
  `e2e/tooltip.spec.ts` covers it, with `tooltip.png`.
- Round score and timer: a `RoundView` read from `state.match`. The score is the local team's rounds
  first, `score.A : score.B` for a local champion on team A and `score.B : score.A` for one on team B
  (the `Hud` reads the team of its `localId` at construction, as `ResultScreen` does with its `localTeam`),
  with "first to N" from `match.roundsToWin` at startup. The local match is always team A, so only an
  online match reads the second way (#434). In
  the warmup the timer shows 1:30, since the round clock has not started. In a
  round it shows `ceil((ROUND_TICKS - phaseTicks) / TICK_RATE)` and holds at
  0:00; once `match.ring` exists it shows "Sudden death" and the timer's
  `data-sudden` is true (rules.md section 8). After a round and after the match
  it keeps its last text. A state without `match` reads 0 : 0 and 1:30.
- Countdown: `RoundView.countdown`, `ceil((WARMUP_TICKS - phaseTicks) / TICK_RATE)`
  in the `warmup` before every round (3, 2 and 1, a second each) and 0 in every
  other phase and in free play. One large digit on the HUD's dark panel in the
  upper middle, under the timer and the ring warning, clear of the local
  champion and of the ability boxes; `data-visible` and the number as its text,
  written only when the number changes. No animation. The menu, the scoreboard
  and the result panel draw over it.
- Ring warning: a `RingView` read from `state.match` and the local champion by
  `readRingView` (`hud-views.ts`), visible only in the round phase. In the 600
  ticks before sudden death it counts down "Sudden death in 10" to 1 from
  `phaseTicks` (one tick before the ring is made it still reads 1, since the sim
  makes the ring in the step that starts at 5400 phase ticks). Once `match.ring`
  exists it shows "Ring 25.2 m", the ring's own radius, which falls to 3.0 m. While
  the local champion is alive and outside the ring (`dx² + dy² > r²`, the sim's
  own test: exactly on the radius is inside) `data-outside` is true: the distance
  past the edge shows ("1.3 m outside") and a red edge draws along the viewport.
  The element carries `data-visible`, `data-counting` and `data-outside`, and the
  spans `ring-countdown`, `ring-radius` and `ring-distance`. Lengths are
  decimetres from the table of `hook-text.ts` (`dmText`).
- Kill feed: up to 5 lines for 300 ticks each. `feedback.ts` pushes a death as
  killer and victim, and names come from `roster.ts`. An orb pickup is a line
  too: `KillLine` has an integer `kind` (`KILL_KIND_DEATH` or `KILL_KIND_ORB`),
  `pushOrb(tick, takerId)` writes the taker as the killer, and the line carries
  `data-kind` (`death` or `orb`, built as death). For an orb line the killer
  part is the taker's name with its `data-team`, and the victim part reads
  "Energy orb" with `data-team="orb"`, drawn in `var(--hud-energy)`, so no
  colour is new. The HUD's cache keys on the kind as well as the ids, so a line
  that changes kind rewrites both parts. The pickup is no death: the tallies
  and `deaths` do not move. `routeEvents` makes no ring
  for a `projectileExpired` with the reason `roundEnd`: that shot was cut off by
  the round, and nothing was hit. The deciding death still reaches the feed,
  since the sim emits the deaths before `roundEnded`.

### Scoreboard

The ninth element, `data-hud="scoreboard"` (rules.md section 6, Tab), shows
every champion with its state, kills and deaths while Tab is held.
`buildScoreboard` (`scoreboard-dom.ts`) builds it hidden (`data-visible`): a
header row (`data-row="header"`, Champion, K, D) and one row per champion, the
local team first and each team in id order. A row is `data-row=<id>` with
`data-team` (`ally` or `enemy`, coloured by the HUD's team rules) and
`data-alive`, and its cells are `data-part` `team` (Ally or Enemy), `name`,
`state` (Alive or Dead), `kills` and `deaths`. The local team is a parameter
of `buildScoreboard`, not the human's id.

The counts come from the sim's events. `CombatFeedback` keeps `killCounts`
and `deathCounts`, an `Int32Array` per champion, and `tallyChanges`, which
its `death` handler writes: a death counts for its victim, and a kill for the
source only when that is another champion of the match, so a death by the
ring (`RING_SOURCE_ID`) counts a death and no kill. They are match totals and
never reset: a page is one match, and Restart reloads it. The constructor of
`CombatFeedback` has an optional sixth parameter since #224, the `OrbView`
(a feedback built without one, as most tests do, writes the feed and skips the
view) and an optional seventh, a round-start hook that it calls once a round
(#344: `match-scene.ts` sets the camera's start zoom in it, see Camera).

**Getting ready for a round.** A round's countdown (the sim's `warmup`) stands
everyone at their spawns, so the page gets ready at its start and not at
`roundStarted`, 3 s later: launch flashes cleared, realistic champions reset,
the orb view hidden, the clips snapped to Idle and the start zoom. Both starts
call `MatchScene.standReady(state, tick)`, the local one after the events of
every step and the online one once a frame after the released batches. It runs
when the phase is `warmup`, the page is not ready for the next round yet and
`tick` is past the deciding step of the round before, so that a death still to
be told online cannot lay a champion down again. `roundStarted` does it only for
a page that was not ready for that round, one that slept through the countdown.
A new page stands ready for round 1.

`Scoreboard.update` (`scoreboard.ts`, in the heap probe's counted code) runs
once per stepping frame after `Hud.update`, and once at startup. It writes
only on a change: `data-alive` and the state text when a champion's `alive`
flipped, and the kills and deaths cells that changed while `tallyChanges`
moved (the count loop is skipped otherwise). It writes while hidden too, so
showing the board needs no catch-up, and the DOM is built with the start
values, so the first update writes nothing. `show` and `hide` write
`data-visible` once per change.

The scoreboard works in every phase, `matchEnd` included, because the final
tally is the useful one there. It draws above the result panel: its rule has
`z-index: 1`, since `#hud` has no stacking context and `#result` comes later
in the page. It takes no pointer events, so the result links under it still
click; Tab's focus movement over those links is given up while it is held.
Opening the menu hides it: the menu's `releaseInput` action also calls
`scoreboard.hide()`.

### Pre-match select

A fourth root, `#select`, follows `#menu` in `index.html`. `main.ts` gates on
`opensSelect` right after the kit ids are read and before `parseLaunch`, so
before any renderer, match, HUD or model exists. On a bare address it awaits
`runSelect` (`select-dom.ts`), which builds the panel
(`data-select="panel"`, `data-visible="true"`): a title, the select of the
result panel and the menu (`buildSelect` in `result-dom.ts`, so there is no
third copy of the rows, with the label "Play as") and a Start link
(`data-action="start"`). The first choice is `selectLaunch`: Hargrim,
normal, Quarry Court, 2v2, plus the graphics setting of the address. The champion row is `selectEntries`, that is the roster
ids in roster order, each available once its kit file loads; it lists every
registered id, and a kit file the client has not registered is not on it.

A pick is a plain click on a row entry, handled by one listener on the panel. An
entry's href already is the next whole setup, so the click reads it back with
`parseLaunch`, rebuilds the rows from the new choice, puts the keyboard focus on
the same place of the same row and sets the Start href to `relaunch(choice)`. A
greyed entry is a span with no href, so availability comes for free. The page
address does not change on a pick. A click with a modifier key is left to the
browser and opens that setup in a new tab, straight into a match. Start calls
`preventDefault`, writes the Start href with `history.replaceState`, empties
`#select` and resolves; `main.ts` then builds the match from the address with
the one reader, and the page looks like a parameter launch: the Restart of the
menu and a reload play the same setup, and the result and menu links reload with
full addresses, which skip the screen. The cost of Start not reloading is that
Back from the match leaves the site, as `/` always did. A reload Start would
need a top-level await that never settles in `main.ts`. The match itself has left `main.ts` since #434
(see Starts), and the heap probe counts `match-scene.ts` and `local-start.ts` with it.

The rows are a grid of three columns in `select.css`: the champion row (its label and the row) spans
all three, below it the arena, team size and difficulty rows are one column each (a label over its row),
and the kit panel of the picked champion spans the three again (`data-part="kit"` in the rows, the last
child, built by `buildKitPanel` from `kit-panel.ts` over the kit files `main.ts` passes to `runSelect`; see
Ability text). A pick builds the rows again, so it writes the panel again for `choice.champion`. The kit
panel has no `data-champion` hook, which belongs to the row's entries, but `data-kit` with the id. The panel
flows its abilities in four CSS columns, each ability one block that is never split: the key label (`M1` ...
`F`, and `Shift + M2` for an EX line) and the name on one line, the sentence under them and, under that, the
stat rows of the ability as a wrapping line of label and value pairs (`contain: inline-size`, so a long row
never widens the panel). The select panel is 647 px tall at Hargrim and 704 px at most (Ondrel), over the
nine kits, inside the 720 px of the viewport; `e2e/select.spec.ts` picks each of the nine and measures it,
so a longer sentence or a longer row set that pushes a kit out of the viewport fails there. Its title,
gaps, Start button and padding are tighter than before the stat rows (`select.css`), which is what the rows
cost in height.

The last choice is not stored: the settings stay
`{ version: 5, bindings, muted, volume, zoom }` and the select opens on the defaults on every
visit. A stored choice added later may only pre-fill the select, never skip it
or override the address, and needs a later version with a migration. The online
design's lobby follows this screen (section 9), which is why it is built in the
page from the shared row builder and not as reload-only links.

`select-dom.ts`, `launch.ts` and `result-dom.ts` are outside the counted heap
code: they never run in a frame, and `select-dom.ts` never runs in either probe,
whose addresses carry a key (testing.md). `select.css` is the palette of
`result.css` with `--select-u` and `#select`, and `buildSelect` writes
`data-current` on the champion entries, which only `select.css` draws, so the
result and menu pictures do not move. `e2e/select.spec.ts` covers the screen.

### Result screen and champion select

A second root, `#result`, sits next to `#hud` in `index.html` and is built once
by `result-dom.ts`. Its panel is hidden (`data-visible="false"`) until the phase
is `matchEnd`, and `ResultScreen.update` (`result-screen.ts`), called after
`hud.update`, then shows Victory or Defeat (the local team against the team that
reached `roundsToWin`) and the final score, local first, written once. The panel
holds the select, built by `buildSelect` in `result-dom.ts`, which the menu
builds again for its own select view. The champion row has one entry per roster id
in roster order. An id with a loaded kit is a link to
`?champion=<id>&difficulty=<current>&arena=<current>&teamsize=<asked>`
(`data-available="true"`);
following it reloads the page, so the kill feed, the views and the bots start
fresh and the tick never goes back to 0 within a page. A roster champion without
a kit file is greyed (`data-available="false"`) until its file exists. The arena
row has one link per loaded arena in id order, labelled with `ArenaDef.name`, to
`?champion=<current>&difficulty=<current>&arena=<id>&teamsize=<asked>`
(`data-arena-id`), and the arena being played carries `data-current="true"`.
The team row (`data-part="team-select"`, label "Teams") has a 2v2 and a 3v3
entry (`data-team-size`, from `teamEntries`) linking to the same address with
their own size, and the size being played carries `data-current="true"`. Every
link writes `teamsize`, 2 included, so the address stays the whole setup; the
champion and arena links keep the size the address asked for, which on an arena
that cannot play 3v3 is not the size played. That arena's 3v3 entry is greyed
(`data-available="false"`, no link, as for a champion without a kit) and 2v2 is
the current one. The difficulty row follows (`data-part="difficulty-select"`,
label "Difficulty"): an Easy, a Normal and a Hard entry (`data-difficulty`, from
`difficultyEntries`, in `DIFFICULTIES` order), each linking to the whole setup
with its own tier and the champion, arena and asked size kept. The launch's
tier carries `data-current="true"`. A tier needs no file, so an entry is always
a link and has no `data-available`. The tier reaches the bots through
`createBotDriver` as before; the row only writes the address. The champion
entries carry `data-current` too, the launch's champion, for the pre-match
select (above), which builds the same rows. Only the visible panel takes
pointer events; the HUD takes none.

`e2e/match-end.spec.ts` plays the default match to this screen in a browser, on
`/?timescale=100` (see Launch and match), once per arena and team size (arena02
on `/?arena=arena02&timescale=100`, a 3v3 with `teamsize=3` in the address),
with the human idle: a 16 ms frame runs 96 ticks, so a match of 4936 to 15 773
ticks is some 52 to 165 frames at 5 frames a read, where without the scale it
would be thousands of frames. The range is the end ticks the headless matches of
`packages/client/src/match-setup.test.ts` give: 4936 for the 2v2 on arena01 (the
test's console line, no constant; its budget is 14 000) to 15 773
(`ARENA02_3V3_END_TICK`, the 3v3 on arena02), with 12 191 for the 2v2 on arena02
(`ARENA02_END_TICK`) and 5774 for the 3v3 on arena01 (`ARENA01_3V3_END_TICK`);
the dodge of the bots moved them all (5053, 4198, 5349 and 11 095 before). It
reads the panel hidden until `data-phase` is `matchEnd`, then the title, the
score (equal to the HUD's), the select, takes `result.png` and follows the
Quillon link, which keeps the arena and the team size (a 3v3 has `data-bar5`
after the reload). The headless integration tests (`match-setup.test.ts`: one
round to win and three on arena01, three on arena02, and a 3v3 on each) give the
tick budget of each row, and the result screen's unit tests the Victory and
Defeat cases that the idle human cannot reach.

`Hud.update` runs once per stepping frame, after all of that frame's sim steps,
and `Scoreboard.update` right after it.
It compares integers and booleans held in cache fields with the new values and
writes the DOM only when one changed, so a steady frame writes and allocates
nothing. The texts come from tables made in the constructor: the health text and
fill per whole health up to the local champion's maximum, the energy fill per
whole energy, the shield's start (`translateX`) per whole health, and the score
per pair up to the rounds to win (`scoreTexts` in `hud-views.ts`, shared with
the result screen). The shield's width is the health fill's text for that
width, and the band takes both of its texts from the same tables. A value past a table builds its text, so nothing is wrong outside the
range, only slower. The kill feed counts
its pushes and expiries, and the HUD skips its line loop while that count has
not moved. The e2e specs read the states from data attributes: `data-ready`,
`data-windup`, `data-blocked` and `data-silenced` on a slot, `data-ready` on an
energy mark, `data-visible` and `data-absorb` on the shield segment, `data-visible` and
`data-recoverable` on the recoverable band,
`data-visible` on a kill-feed line, `data-team` on its names, `data-sudden` on
the timer, and on the scoreboard `data-visible`, and `data-alive` and
`data-team` on a row.

`hud.css` sizes everything from one viewport unit, `--hud-u`
(`min(1vw, 1.78vh)`), so the HUD scales with the window, and sets
`pointer-events: none` on everything, so a right click reaches the canvas.
`result.css` follows the same rules with `--result-u` and `#result`, and one
difference: the visible panel takes pointer events. So do `menu.css`, with
`--menu-u` and `#menu`, and `select.css`, with `--select-u` and `#select`. The
colours are hex custom properties on `#hud`: the text, the ally, the enemy and the
energy colour, the two neutral panels, and `--hud-band`, the light green of the recoverable band. Panels are neutral black with alpha
and every foreground element sits on one, with one exception: the ring warning's
red edge, an inset shadow in `var(--hud-enemy)` along the viewport that shows
while the local champion is outside the ring (rules.md section 8 asks for an
edge, which cannot sit on a panel). The warning's text is on a panel. Text is
off-white, below 250 in every channel. Allies and enemies use the health-bar
colours. No colour is blue, purple or magenta, none falls in the pixel boxes the
e2e specs count (white, the yellow ring, the magenta overlay) and none is within
80 of a champion body colour. `hud-palette.test.ts` checks all of this over the
four style sheets.

A debug overlay draws collision circles, obstacles, projectiles and line of
sight. It draws as lines in the 3D scene, not in the HTML HUD, so its shapes
line up with world-space footprints under the perspective camera.

## Menu and keybinding

A third root, `#menu`, next to `#hud` and `#result`, built once at startup by
`menu-dom.ts` and hidden. Escape toggles it in every phase (rules.md section 6).
A pure `Menu` (`menu.ts`) holds the state and takes element handles (the tests
pass fakes, as for the HUD) and four actions from `main.ts`: `setPaused`,
`restart`, `releaseInput` and `bindingsChanged`. `bindMenu` connects the window keydown (Escape, and
the key of a capture) and a plain DOM click on each button.

- **Pause.** `setPaused(true)` is `renderer.setAnimationLoop(null)`: no frame runs,
  so the sim, the bot driver and the views all stop, and the canvas keeps its last
  picture. `setPaused(false)` calls `clock.reset()` (`loop.ts`) and starts the loop
  again. After a reset the next `advance` returns 0, so the paused time is never
  caught up (without it the first frame would run the full 5 steps of a stall). The
  input is released on open and on close, and the scoreboard is hidden on
  open. Pausing this way keeps `frame`, `stepSim`, `draw` and the hook writers
  as they are: nothing in the menu runs per frame, and
  its DOM is written only on events. The heap probes never open it.
- **Resume** is Escape again or the button. **Restart** is `location.reload()`: the
  address is the setup (champion, difficulty, arena, team size and the dev time
  scale), and the tick still never goes back to 0 within a page. **Back to
  select** (the button reads "Champion, arena, teams and difficulty") shows the
  menu's own select view, the champion, arena, team and difficulty links of the
  result panel built by `buildSelect`, with the match still paused; a pick
  follows a link and reloads.
- **Views.** The panel carries `data-visible` and `data-view` (`main`, `select`, `keys`
  or `kit`), the sections are `data-section`, and the buttons carry `data-action`
  (`resume`, `restart`, `select`, `keys`, `kit`, `mute`, `volume`, `zoom`, `back`, `reset`). The panel
  always opens on the main view.
- **Kit view.** The Kit button of the main view shows the kit of the local champion: a title
  (`data-part="kit-title"`, `<name>: kit`) over the kit panel (`buildKitPanel` for `launch.champion`,
  over the kit files `main.ts` passes to `buildMenu`) and a Back button. It is built once at startup, hidden,
  since the champion is the launch's and a pick in the select view reloads the page; it holds no state,
  and `Menu.showKit()` only sets the view, so nothing runs per frame and the match stays paused. Escape in
  the kit view goes back to the main view (the keys view's Escape closes the menu, apart from a capture
  it cancels, so the kit view is the one view Escape leaves for the main view), and the next Escape closes
  the menu. The panel is wide (92 `--menu-u`) with the abilities in four columns, and 629 px tall at most
  (Ondrel) at 1280 x 720. It shows the local champion only.
- **Sound.** The main view has a button, `data-action="mute"`, whose
  `data-muted` and text ("Sound: on" or "Sound: off") the `Menu` constructor
  writes from the stored mute, since the DOM is built before the settings load.
  `toggleMute()` works only while the menu is open: it flips the mute, calls
  `platform.sound.setMuted`, rewrites the button and saves once, with the
  current bindings, volume and zoom. Every save carries `bindings`, `muted`,
  `volume` and `zoom`, so a rebind after a mute keeps the mute and a rebind after
  a slider keeps the slider's value.
- **Volume.** Under the mute button the main view has a row (`data-part="volume"`)
  with a label and a range input, `data-action="volume"`, from 0 to 1 in steps of
  0.01. The `Menu` constructor writes the slider's `value` from the stored volume
  (the DOM is built before the settings load) and `main.ts` gives the sound the
  same volume before the first gesture. `bindMenu` connects two events: `input`
  calls `Menu.setVolume`, which tells `platform.sound.setVolume` at once, so the
  gain follows the slider while it moves, and saves nothing; `change`, the
  release, calls `Menu.commitVolume`, which saves once if the volume moved since
  the last save. Closing the menu commits a move that was not released, so
  Escape in the middle of a drag loses nothing. The volume is a separate switch
  from the mute: `setMuted` and `setVolume` touch different state, a muted sound
  is silent at any volume, and the unmute returns to the slider's volume. A
  value that is not a number from 0 to 1 is ignored, and both methods do
  nothing while the menu is closed.
- **Default zoom.** Under the volume row the main view has a row
  (`data-part="zoom"`, the label "Default zoom") with a range input,
  `data-action="zoom"`, from 0 to 1 in steps of 0.01, built as the volume's is.
  The `Menu` constructor writes its `value` from the stored zoom, and `bindMenu`
  connects `input` to `Menu.setZoom` and `change` to `Menu.commitZoom`. `setZoom`
  keeps the value for the next save and tells nobody: the session's zoom (the
  `CameraRig`) is not moved, since the stored zoom is where the next round
  starts (`Menu.defaultZoom` reads it), and the loop is stopped while the menu is open anyway. `commitZoom`,
  the release, saves once if a slider moved since the last save; one flag covers
  both sliders, since a save carries both, and closing the menu commits a move
  that was not released. A value that is not a number from 0 to 1 is ignored,
  and both methods do nothing while the menu is closed.
- **Keys view.** One row per action (`data-binding=<action>`, `data-part="key"`
  and a `data-rebind` button, thirteen rows with the two zoom actions, "Zoom in" and
  "Zoom out", and the preview key, "Preview (hold)", whose text reads `unbound` for a saved
  set that bound V to another action) built at startup and written only when its text
  changes. The rows run down two columns of seven and six (a grid with `grid-auto-flow:
  column` and seven rows), since thirteen in one column are 975 px tall and push the title and the
  Back button out of a 1280 x 720 viewport (`menu.spec.ts` checks the panel lies
  inside it). A click on a rebind button waits for the next key (`data-capturing` on
  the keys section and the row): a key that applies is saved once, Escape cancels
  the capture and leaves the menu open, and a duplicate or reserved key sets
  `data-error` and changes and saves nothing. Reset restores the defaults and
  saves them. A key that applies and Reset also call `MenuActions.bindingsChanged(bindings)`, after
  the input core holds the new set and before the save; `main.ts` wires it to `Hud.writeKeys`, so the
  HUD boxes show the new keys at once. A refused key and Escape do not call it. `main.ts` also calls
  `Hud.writeKeys` once after it applies the saved bindings.
- **Pointer.** The menu reads no pointer position and calls no
  `getBoundingClientRect`. The window `mousemove` listener of the input core
  keeps setting `input.pointer`, so after a menu click `match-scene.ts:sampleAim`
  samples it exactly as it does for any mouse, and allocates nothing (issue
  #87).

The menu pauses in local matches only. Online play never pauses: Escape opens
the menu over the running match, and the menu offers Leave in place of Restart
([batch #134 decision 1](https://github.com/sv-tmueller/claudeline-champions/issues/134#issuecomment-6232034441), designed in the
[online design](../superpowers/specs/2026-10-17-online-design.md#9-client-rendering);
built in #434). The `Menu` class is the same in both: the difference is what the page gives it.
`buildMenu(..., online)` titles the panel "Menu" (not "Paused"), builds the Restart button as a Leave
button (`data-action="leave"`, still the `restart` handle of `MenuButtons`, so `Menu.restart` is what it
clicks) and hides the select button, since a select link starts a local match. The online start's
`setPaused` only hides a tooltip, and the frame leaves it hidden while the menu is open (the loop and the input sender keep running under the menu, and the
held keys are released on open, as locally), and its `restart` action is Leave: `leave` is sent, the
transport is closed and the start's `onLeave` runs, which loads the start of "Play with friends" again. The
online result panel (`buildResult(..., online)`) has no select links and one link, "Back to the lobby"
(`data-action="lobby"`), which loads the page's own address again and so leads back into the room.

## Ability text

`ability-text.ts` is the table of what each ability is called and does, for the nine
champions of `ROSTER_IDS`: `ABILITY_TEXT[id]` holds `slots`, a name and one sentence for each of the
seven slots (M1, M2, SPACE, Q, E, R, F), and `ex`, a sentence for each of the two slots of the kit's
`ex` (an EX variant keeps the name of its base ability and shows as `<name> EX`). `abilityText(id)` reads
it and returns nothing for an id it does not know. The names are those of the three roster docs and the
sentences are worded from them.

**The no-digits rule.** A sentence has no digit and no number written out as a digit; it says what
the ability does in words that stay true when a value moves ("a short way", "hits harder", "slows more,
for longer"). Every number a player sees (cooldown, damage, range, a status strength) is read from kit data
by the stat rows, so a balance change cannot leave a sentence stale. `ability-text.test.ts` enforces
it with `digitsIn`, which lists the places of a digit and which the test also runs on a table with a
planted one, so the rule cannot pass by checking nothing. The same test reads the three roster docs,
takes the first table row of each slot in each champion's section, and fails when a name differs from the
document's, when a champion lacks a slot, and when the EX slots are not exactly the kit's `ex`. A
balance change that renames nothing needs no change here.

`kit-panel.ts` is the panel built from the table and the stat rows. `kitPanelLines(id, kits)` is the pure
model, one line per slot with an EX line right under its base ability: `key` (the HUD's label, or
`Shift + <label>`), `name`, `text` and `rows`, which are the rows `abilityStats(kit, slot, ex)` returns for
the kit of that id in `kits`, unchanged (the energy cost of an EX variant and of the ultimate is one of
them), and `glyph`, the pieces `abilityGlyph(kit.slots[slot])` returns, the same walk as the HUD box (an
EX line has its slot's, since an EX variant is drawn as its slot); an unknown id has no lines, and a
champion with no kit file in `kits` has its lines with no rows and no glyph.
`buildKitPanel(root, id, kits)` is the DOM builder over it, with `data-part="kit-panel"`, `data-kit`, one
`data-part="ability"` per line (`data-kit-slot`, which is not `data-slot`, the HUD boxes' hook that the e2e specs read over the whole page, and
`data-ex`) with the glyph (`buildGlyphSvg` of the line's pieces, a direct `<svg data-glyph>` child, the first
one, built with the panel and so once per pick in the select and once at startup in the menu, never in a
frame; see Ability glyphs), the `key` and a `body` of `name`, `text` and
`stats`, one `stat` (`label` and `value`) per row, and no title, state or listener. It takes the root, the
id and the kits, so the select and the Escape menu build the same panel: the pre-match select builds it
once per pick and the Escape menu once at startup, never in a frame (like the select, outside the counted
heap code). The names under the HUD boxes and the hover tooltip read the same table and `kitPanelLines`
(see HUD), not the DOM builder. The panel adds no number of its own: the text has
no digit (above) and every number is in a row. `kit-panel.test.ts` compares the rows of each line of the
nine champions with `abilityStats` for the same kit and the glyph of each with `abilityGlyph`, and the e2e
specs (`expectKitRows` in `support.ts`) do the same for the rows of the panel in the page. `select.spec.ts`
also checks, at 1280 x 720 and 1920 x 1080 and for every champion, that the panel box is inside the viewport
and that each of the nine lines has one glyph, equal to the walk over the kit file, inside the panel, in the
line's text colour and taking no pointer; every solid piece (`data-fill="solid"`) is filled in that colour
and every other piece is an outline (fill `none`), and some glyph of the roster has a solid piece.
`menu.spec.ts` checks the Escape menu's panel on a Quillon match at 1280 x 720 the same way for the walk, the
size, the position and the pointer, and that the panel holds exactly nine `svg` elements, one glyph a line,
and nothing else drawn as an svg. The CSS of the
glyph is in `select.css` and `menu.css` (`stroke: currentColor`, a size in the panel's own unit, a negative
vertical margin so the glyph does not make the key and name line taller): the `#hud` rules do not reach it.

## Ability stat rows

`ability-stats.ts` turns one kit slot into display rows, with no DOM:
`abilityStats(kit, slot, ex)` returns `{ label, value }` text rows for the slot,
or for its EX variant (`ex` true; it throws for a slot without one). The kit
panel reads it (`kitPanelLines`, see Ability text) and so does the hover tooltip
of the HUD boxes (`tooltipModels`, see HUD). Call it when a panel or a tooltip is
built, never in a frame, since it allocates a row array and strings.

No number is typed in the module. Every value is read from the kit data or from
a sim constant, so the rows follow every balance change, and a row that
disagreed with the sim would make the module useless, so `ability-stats.test.ts`
holds the rows to the numbers of the roster docs (Hargrim's M1: 12 damage, 2.5
m, 0.6 s cooldown, 0.15 s windup, slowed). The rows, in order:

- **Cooldown and windup.** The cooldown of the slot (its EX variant shares it)
  and the windup with its movement rule (`0.15 s, slowed`; `instant` for a windup
  of 0). Then `Energy cost`: `EX_ENERGY_COST` on an EX variant,
  `ULTIMATE_ENERGY_COST` on F, no row on the others.
- **Seconds** are ticks over `TICK_RATE`, to two decimals with no trailing zeros
  (36 ticks is `0.6 s`, 8 ticks `0.13 s`). A projectile's `Range` is its speed
  times its lifetime over the tick rate (Rod Bolt: `13.93 m`), the reach the
  roster docs list, not the rounded range they were tuned from.
- **Effects**, in the order of the data. A projectile gives `Range`, `Speed`,
  `Radius`, `Pierces`, its hit effects, the `Ally ...` rows of its `allyEffects`
  and the `End area ...` rows of its `endArea`. An area gives `Centre`,
  `Radius`, `Targets` (every area, enemies included, so a second area of the same
  ability says who it hits), `Fuse`, then, for a lingering
  one, `Duration` and `Pulses` (`ceil(durationTicks / intervalTicks)`, as the
  sim fires them) with its damage and heal as `... per pulse`. An arc gives
  `Range` and `Arc` (degrees, from the cosine of the half-angle). A dash gives
  `Dash` and then the rows of its `then` effects as `Dash end ...`. A teleport
  gives `Teleport` (`up to` when it is not fixed). What lands on the caster at
  the top of an ability reads `Self shield`, `Self haste`, `Self heal`. Hit
  effects give `Damage`, `Heal`, `Shield`, `Knockback` (away from the hit, or
  toward the caster), `Bonus energy` and one row per status with its strength and
  duration; a damage or heal over time reads its pulse, its length and its total.
  Both `consumeCounter` verbs give a `Spends counter` row. The rows that build
  the counter, from `KitDef.counter`, are not part of the module.
- **Closed by the type checker.** The `switch` statements cover every member of
  `AbilityEffect`, `Effect`, `StatusSpec`, `AreaPlacement` and `AreaTargets` with
  a `never` check, so a new effect type breaks the build until it has a row.

## Ability glyphs

`ability-glyphs.ts` reads an ability's effects into glyph pieces (`abilityGlyph`: one of 11 primary glyphs
and up to two of 10 badges, plain names with no DOM, colour or size). `glyph-svg.ts` draws them in two
parts. The pure part, `glyphSvg(pieces)`, returns the view box (`0 0 24 24`) and, for the primary glyph and
each badge, the elements with their attributes as text: only geometry (`cx`, `cy`, `r`, `x1`..`y2`, `d`,
`points`) and `data-fill="solid"` for an element that is filled; a number is written with at most two
decimals and a `NaN` throws. It is unit-tested in the node environment for every primary glyph, every badge
and the 63 slots and 18 EX variants of the nine kits. The DOM part, `buildGlyphSvg(parent, pieces)`, makes
the `<svg>` with `document.createElementNS` (never `innerHTML`): `data-glyph` the primary glyph's name, a
`<g data-primary>` and a `<g data-badge>` for each badge. It allocates every element, so it is for startup
code, once per icon, and never for a frame. `hud.css` gives the svg its size (`--hud-u` units) and strokes it
in `--hud-text`, filling the solid elements with it, so a glyph adds no colour; nothing takes the pointer.
The kit panel of the select and of the Escape menu builds the same glyph on each line (package I4, see Ability
text) and draws it in `select.css` and `menu.css` in the panel's text colour, since `--hud-text` and the `#hud`
rules are the HUD's.

`glyphSvg` throws for a third badge (`abilityGlyph` returns at most two), as its doc comment says; it does
not drop it quietly.

`buildHud` builds the glyph of each ability box, from `abilityGlyph(kit.slots[slot])`, once at startup
(package I3 of the
[icons design](../superpowers/specs/2026-12-07-aim-preview-and-icons-design.md#12-package-map-part-2), see
HUD). The DOM part is tested by `e2e/scene.spec.ts`: one case reads the seven boxes of the default match
(the glyph and its badges from the same walk over the kit file, the name, the key, the EX pips on the two
slots of the kit's `ex`, the glyph inside its box); another loads the module from the dev server with a
dynamic `import()` in the page, builds every glyph and badge in a container under `#hud`, checks that each
has a box and is drawn in the text colour, and removes the container, which leaves the seven of the HUD. That
case reads no `pointer-events`: `#hud *` sets none on every descendant, so the computed value of the svg
reads none with or without the glyph rule, and a read of it would not notice the rule's `none` being
deleted. The case of the default match hit-tests instead. It checks the middle of the Q box (the canvas must be
the topmost element, `scene.spec.ts:337`) and the middle of a line or a solid piece of every glyph in the
boxes with `document.elementFromPoint`, and each hit must be the canvas (the `hits` loop, `:351`). The two
mutations are told apart by level. `pointer-events: auto` on `#hud svg[data-glyph]` makes the svg take the
pointer over the whole box, so the Q-box check at `:337` fails first and the loop never runs. The loop is
the one that catches the piece-level mutation, `pointer-events: visiblePainted` on
`#hud svg[data-glyph] line, #hud svg[data-glyph] [data-fill='solid']` (it fails with, for example, "the M2
glyph's <circle> takes no pointer"); with `none` both pass.

## Platform interface

Steam readiness: `Platform { identity(), loadSettings(), saveSettings(),
unlockAchievement(id), openUrl(url), sound }`. `BrowserPlatform` is the only
implementation until milestone 8.

Only the two settings methods and `sound` are built, in `platform.ts`;
`identity`, `unlockAchievement` and `openUrl` join with their first user. The
settings methods return Promises, so an Electron renderer reaches files over IPC
with no change of signature. `sound` is a sub-object, `SoundOutput` (see Audio),
so a desktop build can swap it; it is an amendment under spec section 5, and
`createBrowserPlatform(storage, makeContext = browserAudioContext)` builds the
browser one. `Settings` is `{ version: 5, bindings, muted, volume, zoom }`, `volume` a number from 0 to 1 (the master volume, 1 by default) and `zoom` a number from 0 to 1 (the default zoom a match starts on, `START_ZOOM` 0.24 by default, #344).
`createBrowserPlatform` takes an injected `getItem`/`setItem` pair (`main.ts`
passes `window.localStorage` from inside a try, since reading it can throw) and
keeps one JSON text under the key `claudeline-champions.settings`. The store is
written only on a rebind, a reset, a mute toggle, the release of the volume
slider or of the default-zoom slider, or the menu closing after a slider move
that was not released, and `main.ts` awaits `loadSettings` before it makes the
camera rig and applies the bindings, the mute and the volume before it binds the
input; the rig starts on the stored zoom unless the `zoom` address parameter
overrides it, and so does every round start.
`readSettings` reads the defaults, whole (`muted: false`, `volume: 1`, `zoom: 0.24`), when the
stored text is unusable, since a per-field merge could create a duplicate: no
text, bad JSON, a version other than the numbers 1 to 5, a version 2 or newer
text whose `muted` is not a boolean (`"true"` and `1` are refused), a version 3
or newer text whose `volume` is not a number from 0 to 1 (a string, `null`, a value out of
range and an overflowing literal such as `1e999` are refused), a version 4 or 5 text
whose `zoom` is not one either, a missing action (the two zoom actions and the preview
action apart, which are filled), or a code that is not a string, is reserved or is shared (the
preview action alone may be the empty code, unbound). A
version 1 text, which has bindings only, migrates: its bindings stay, `muted` is
false, `volume` is 1 and `zoom` the default. A version 2 text migrates with its
bindings and its mute, and `volume` is 1 and `zoom` the default. A version 3 text
migrates with its bindings, its mute and its volume, and `zoom` is the default.
A version 4 text keeps everything, and its `zoom`, saved for the 30 x 20 m
arenas, reads multiplied by 0.6 (two decimals), except 1, which stays the whole
arena.
A `zoom` in a version 1, 2 or 3 text is ignored, as a `volume` in a version 2
one is. A text older than 4 holds ten actions, and gains the zoom keys (`Equal`
and `Minus`), or reads the defaults whole when it binds one of them to another
action (`platform.test.ts` and `bindings.test.ts` pin it: a player's rebinds,
mute and volume survive). A text older than the preview key (every version) lacks it, and
gains `KeyV` for it, or leaves it unbound when another action holds `KeyV` (see Input). A set saved
before the self-cast key (nine actions) has a missing action, so it loads as
the defaults whole and `muted` resets to false too, with no version bump
(`platform.test.ts` pins it); a saved rebinding is lost once. Loading never
writes, so a version 1 to 4 store becomes version 5 on its first change, and
until then the factor 0.6 applies on every read of a version 4 text. A throwing
`getItem` reads the defaults, and a throwing `setItem` resolves after a
`console.warn`, because a console error fails every e2e.

## Audio

The first-pass sound is generated in code, with Web Audio oscillators and no
sound files, so there is no license question. It lives in `audio.ts`, behind the
`SoundOutput { unlock(), setMuted(on), setVolume(volume), play(sound) }` of `Platform.sound`.
What plays (tuned values, rules.md section 6; no music, and nothing on
`matchEnded`, which follows the last `roundEnded`, or on `orbTaken`):

| Event | Sound (`SOUNDS`) | Voice, decay |
|-------|------------------|--------------|
| `projectileHit`, and a `meleeArc` with at least one target | hit, 0 | square 220 Hz, 30 ms |
| `castStarted` of the local champion only | cast, 1 | triangle 520 Hz, 50 ms |
| every `death` | death, 2 | sawtooth 110 Hz, 120 ms |
| `roundStarted` | round start, 3 | sine 660 Hz, 80 ms |
| `roundEnded` | round end, 4 | sine 330 Hz, 140 ms |
| `orbSpawn` | orb warning, 5 | triangle 880 Hz, 200 ms |

The warning plays once a round, 3 s before the orb can be taken; the pickup
has no sound, its cue is the feed line. The cast is the local champion's only,
which keeps a 3v3 from turning into noise. The master gain is 0.2 times the volume (the
menu's slider, 0 to 1, 1 by default) and a voice peaks at 0.6. `setVolume` sets the master's
`gain.value` at once, creates no node, and is kept across the unlock (a volume set before the
first gesture is the gain the master is built with). A value outside 0 to 1, NaN included, is
ignored. The mute stays a separate switch checked inside `play`, so a muted sound is silent at any volume.

- **The second event pass.** `routeSounds(state, sound, localId, fog)` is an indexed
  loop over `state.events` with a switch, called by `stepSim` right after
  `routeEvents`, in the step loop, so it sees the same events in the same step.
  `feedback.ts` is not touched. Unlocking and muting are checked inside `play`.
  With the fog on, a hit (a `projectileHit`, or a `meleeArc` with a target) plays only when
  `delivered` says the team is told of the event (see Fog of war), so a hit between two
  unseen champions is silent; the death, the round start and end and the orb warning stay
  global and the cast is the local champion's, as in the table.
- **No allocation per play.** `unlock()` builds one persistent voice per sound,
  an oscillator into an envelope gain into a master gain into the destination,
  and starts each oscillator once. A `play` is then `cancelScheduledValues(0)`,
  a set to the peak and a `setTargetAtTime(0, 0, decay)` on that voice's gain.
  It creates no node and reads no `currentTime` (a time of 0 is now), and every
  argument is a literal or a module constant, since a computed double or a
  double field crossing a call that V8 does not inline is boxed (the rule of
  the aim sampling above). `SOUNDS` are small integers for the same reason.
- **The unlock.** A context made at load would start suspended, and Chrome
  refuses to resume it without a gesture, so nothing is built until one.
  `bindSoundUnlock(window, sound)` listens for `keydown` and `pointerdown`;
  each calls `unlock()`, which makes the context on first use and resumes it
  while it is suspended, and the listeners go once the context is running.
  Chrome does not count Escape as a gesture, so a first Escape press alone
  leaves it suspended and the next key or click unlocks it.
- **Failures are warnings.** The factory is lazy (`browserAudioContext` reads
  `globalThis.AudioContext` at the first unlock, never at load). A factory or a
  node that throws becomes one `console.warn` and the sound stays off, and a
  rejected `resume()` is caught: a console error fails every e2e, and a browser
  with no audio device must still play.
- **The probe counts it.** `audio.ts` is frame-path code and is in the heap
  probe's `COMBAT_CODE` (see [testing](testing.md)), so the limits apply to it:
  580 B on the second-lowest of windows 1 to 4 in the sandbox probe, and 780 B
  on the median of five in the live probe. Both probe specs unlock the audio with a real
  gesture before their measured windows (`live-probe.spec.ts` presses the
  mouse, and the sandbox spec's F4 presses are key gestures), so the counted
  `play` calls reach real Web Audio nodes. The nodes are native, so a
  `createGain` per play stays off the JS heap and the probe does not see it;
  the unit test of `audio.test.ts` (a fake context that counts nodes) is that
  mutation's gate.
- **The e2e fake.** `menu.spec.ts` replaces `window.AudioContext` with a
  counting fake through `page.addInitScript`: a play is one
  `cancelScheduledValues` on a voice, in `SOUNDS` order, and its `currentTime`
  throws. The fake lives in the spec, so a build contains no `__fakeAudio`;
  `grep -r __fakeAudio packages/client/dist` must print nothing, next to the
  dist grep above.

## Online

The client's net core, built in #168 (P4a of the [online design](../superpowers/specs/2026-10-17-online-design.md#9-client-rendering),
see [online](online.md)). It lives in `packages/client/src/net/` and has no
DOM: it takes time as a `nowMs` parameter, and
`packages/client/tsconfig.net.json` (`lib: ["ES2023"]`, `types: []`, on the
`npm run typecheck` line) makes `window`, `document`, `WebSocket`,
`performance`, `setTimeout`, `setInterval`, `requestAnimationFrame` and
`console` type errors in it and in anything it imports. `Date` is in ES2023, so
"time comes in as a parameter" is a review rule. Net files import only
`@claudeline/protocol`, `@claudeline/sim` (types) and each other, never a client
file outside `net/`: `AlphaClock` and `DrawnTime` are met by shape. No file of
`net/` shares a basename with another client file or with an entry of the heap
probe's `COMBAT_CODE` (the probe keys files by basename), and none is named
`server`. The online start (`online-start.ts`, #434, P4b, see below) is the first user of the net
core. `main.ts` reaches the net core through the [online screen](#the-online-screen) (`session.ts`) and then
the online start.

- **`transport.ts`.** The seam to a socket, in strings only: `send(text)`,
  `close()` and `setHandlers({ open, message, closed })`. The browser's `WebSocket`
  behind it is `socket-transport.ts`, outside `net/`. `fake-transport.ts` is the test-only fake: it records the
  sent texts and `deliver(text)` pushes a server text in synchronously.
- **`session.ts`.** One connection to a room: it sends `createRoom` or `joinRoom` when the socket opens,
  hands on each `room` message, pings every 5 s in the room and ends once, as `refused`, `unreachable` (no
  `welcome`, or none within 8 s) or `lost` (closed after the `welcome`, or a ping 6 s without its `pong`).
  On `matchStart` it is over without closing: it hands the message on and leaves the transport to the match.
  The ping's wait is measured from the ping, so a background tab whose timer runs once a minute is not taken
  as lost. Nothing runs after the end.
- **`snapshot-buffer.ts`.** Up to `BUFFER_CAPACITY` (8) snapshots, sorted by
  tick. `add` ignores a duplicate tick and a tick at or below the A of the
  last `select` (the render tick never goes back). `select(renderTick)` writes
  A, B and `alpha = (render - A) / (B - A)` into one reused record, whose
  `alpha` is what the interpolation's `AlphaClock` reads, and drops what is
  below A. Past the newest it holds it (A = B = newest, `alpha` 1, no
  extrapolation); before the oldest it holds the oldest (`alpha` 0). A snapshot
  off the cadence gives an uneven gap and the right alpha.
- **`render-clock.ts`.** `onSnapshot(tick, nowMs)` and `update(nowMs)`; no
  `renderTick` before the first snapshot (`started` is false). The estimate is
  the newest tick plus the elapsed time at 60 ticks a second. A newer snapshot
  corrects it by `CORRECTION_UP` (0.1) of the error when it is ahead of the
  estimate and by `CORRECTION_DOWN` (0.02) when it is behind (late snapshots
  and bursts must not drag it down). A late, duplicate or out-of-order tick
  changes nothing. The render tick is the estimate minus the render delay of
  `matchStart` (6), capped at the newest tick held (a stall holds, it does not
  extrapolate), never backward, and after the first frame it rises at most
  `MAX_CATCH_UP_RATE` (2) times real time, so a jump of the target is a run of
  bounded steps. The three constants are module constants, not rows of the
  defaults table of the design.
- **`event-release.ts`.** `add(batches)` for every snapshot and
  `release(renderTick)` each frame, which hands out the batches whose tick the
  render tick has reached (`tick <= renderTick`), once each and in tick order,
  in one array it reuses. A batch already pending, or at or below the last
  released tick (the high-water mark), is dropped: over an ordered transport it
  can only be a duplicate. A batch that arrives out of order and is above the
  mark still releases in tick order. P4b writes each released batch into the
  state that `routeEvents` and `routeSounds` read.
- **`input-sender.ts`.** One `input` message per sampled tick through
  `transport.send`, with `encodeClientMessage`, counted 0, 1, 2 ... A sender is
  one per `matchStart`, with no reset: a reconnect's match start makes a new
  one. Each aim is clamped to `MAX_AIM_CM` of the protocol on the sender's own
  scratch record, so the input core's shared record is not changed.
- **`updateAnimsAt`.** In `champion-anim.ts`, next to `updateAnims`, which is
  unchanged (see Animation): `updateAnimsAt(anims, champions, drawn)` takes a
  `DrawnTime` record, `{ ticks }`, and moves the clips to `drawn.ticks / 60`.
  Online the two states a draw interpolates are a snapshot gap apart, so
  `(state.tick + alpha) / 60` would jump the gap; the drawn time is the render
  tick. Driven by the render clock over the scripted stream it moves at most two
  frames a frame, and from the tick of B plus the buffer's alpha it would jump
  more than that (the unit tests pin both). The local path keeps `updateAnims`
  until P4b. `scriptAnims` primes it: its odd ticks go through `updateAnimsAt` at the
  time `updateAnims` gives, so both wrappers have run before the first frame. The
  online receive path itself is outside the heap probe in this cut.
- **The tests.** Each unit has a test next to it. They are driven by
  `test-stream.ts`, a test-only module that copies the `matchStart` and
  `snapshot` goldens of `packages/protocol/test/samples.ts` (a test folder, not
  an export, so not imported) and pins each by a round trip through the
  protocol's codec, then builds a stream with `encodeSnapshot` and a fixed
  jitter table, and sends every text through `decodeServerMessage`.

### The online screen

`main.ts` runs it before any renderer exists. The rules are in two files without DOM: `online-flow.ts` (what
the screen shows and what its buttons do, over `net/session.ts`) and `online-words.ts` (the sentences; name
and code are checked with the protocol's own decoder before anything connects). `online-address.ts` reads the
address: the server (`?server=`, else `ws://127.0.0.1:8787` under `npm run dev`, else the page's own host) and
the room (`?room=`). `lobby-dom.ts` draws the flow's view under `#lobby` (`lobby.css`) and writes names and
codes as text. On entering a room the address names it (`history.replaceState`), and leaving takes it out.

- **The seat.** `online-seat.ts` keeps the token in `sessionStorage`. An address that names that room returns
  to it without a click (`session.ts` sends `reconnect`), and a lost connection in the room is tried again
  after 0.5 s, doubling to 4 s, for 60 s. A `badToken` for a seat this tab held says that the room is open in
  another tab.
- **The room keeps no choice of its own.** A click sends `select`, `settings` or `ready`, and the screen
  shows what the next `room` message says. It writes into the elements it has, so a message from anyone moves
  no focus and loses no click. Only which half of the middle shows (the match or the abilities) is the
  page's own.
- **What shows.** The code, the link (`lobby-link.ts`: copied through the clipboard, or from the selected
  field on a plain http address; on a hosted page opened as this computer, one link for each of its
  [network addresses](online.md#hosting-for-friends), in two columns), a button per champion of `welcome`'s roster, then either both teams
  (`data-team`, one `data-place` a place, a free one reads "Bot") with the arena, team size and difficulty
  (buttons for the host, text for the others) or the kit panel of the picked champion, then a sentence,
  "Ready" and "Leave". The panel keeps one size and fits 1280 x 720 for all nine champions
  (`e2e/online.spec.ts`).
- **Refusals.** `teamFull` answers both a `select` into a full team and a lower team size that someone does
  not fit, so the flow remembers which it asked and says so. An arena with two places a team is sent with
  team size 2.
- **The start.** On `matchStart` the flow gives the open transport and the message to `started` in the task
  the message arrived in, and neither sends nor reads on it again. The screen empties `#lobby`.

### The online start (P4b)

`online-start.ts` (#434): `startOnline(page, transport, matchStart, { onLeave, onLost })` plays the match the
server runs, over a `Transport` and the same `Page` the local start takes (see Starts), and returns an
`OnlineSession` (`scene`, and `leave()`). `main.ts` calls it with what the online screen resolved with.

- **Start-up.** The transport's handlers are set first, so a snapshot that arrives while the models load
  is kept by the net core. The views are built from `createMatch(matchStart.config, arena, 0, kits)`: the
  server's match at tick 0, whose champions, arena and kits are what the scene needs (the seed does not
  matter, since every snapshot replaces the state). The local champion is `matchStart.you`, any id on
  either team, and the one place that read champion 0 is `local-start.ts`. The models load, the scene
  draws once, the menu is bound and the loop starts.
- **No sim in the loop.** `online-start.ts` imports `createMatch` for that one start-up state and never
  `step`. Each frame it samples the input at 60 Hz with the fixed-step clock (`sampleAim` once, then one
  `input` message a sampled tick through the P4a sender, the self-cast aim taking the champion's position
  from the newest snapshot), updates the render clock, asks the buffer for the pair the render tick lies
  in and draws. With no new snapshot the tick and the positions stay where the last one put them.
- **The pair.** `scene.frame.state` is snapshot B (with the `arena` and `kits` of the match and no
  events), `frame.previous` is A's champions, `frame.alpha` is the buffer's own record. When the pair
  changes (at most every third tick) the fog, the floor and the ghost markers are written from B (see Fog
  below), and the projectile and area views take `capture(A)` and `sync(B)` once:
  an entity only in B stands where B has it, and one only in A is never drawn. `frame.tick` is the floor of
  the render tick, `frame.tickAlpha` its fraction (what the impact rings and the flashes age by), and
  `frame.drawn` the render tick for the clips (`updateAnimsAt`).
- **Events.** Each frame `release(renderTick)` hands out the batches the render tick reached, and each goes
  through `scene.routeEvents` on a state record of its own, refilled with the batch's `tick` and `events`,
  so a hit lines up with the projectile drawn. Every event the server sent is told: the flash, the ring and
  the sound are not gated a second time. The orb view syncs after the batches. The state shown is
  likewise one record, refilled from B when the pair changes; no frame copies a state.
- **Fog.** The page computes no sight of its own for what it draws or tells. `fog.fromServer(B)` marks the
  champions of `hidden` unseen and every projectile and area seen (the server sends no other), in the `round`
  phase only; the views, bars, circles, hooks and ghost markers read the record as offline, and the floor is
  painted from the allies' positions as offline. A hidden champion's record is zeroed, so `frame.previous` is
  one array of the page's own, refilled per pair with A's record, or with B's for a champion that A hides: who
  comes into view stands there and does not slide. The server does not send what an unseen enemy starts or
  ends, so the clips take it from the state when the pair changes: a living champion that was hidden and is
  shown gets `feedback.resumeChampion`. A corpse is left alone, since `death` is public. A dash can also start
  or end unseen between two snapshots that both show the enemy, so once the batches of a new pair are routed,
  `settleDash` takes it from the pair where A and B agree. Both only run a dash in the `round` phase: the end
  of a round freezes one in the state. A new round clears the ghost markers, since a page in the background
  never drew the pause that does it.
- **What B means for the rest.** The hooks, the HUD, the scoreboard, the result panel, the health bars and
  the camera's `alive` read B, the newer of the pair, so they run up to a snapshot gap (3 ticks, 50 ms) ahead
  of the events and the interpolated poses. The `data-p0x`, `data-p0y` and `data-f0` hooks are B's position
  and facing of the local champion, in centimetres, whatever her id. The clips read B's champions at the
  render tick's time.
- **Menu and Leave.** The menu does not pause (see Menu and keybinding), so the loop keeps sending, but
  while it is open every input has no buttons and no step, and the aim of the moment it opened: the window
  still hears a click on a menu button or a key pressed to rebind, and the input core would take it. Leave,
  from the menu, sends `leave`, closes the transport, stops the input and the frame loop (the last frame
  stays on the canvas) and calls `onLeave`. A `matchEnd` message or a closed transport also stops the input.
  Leave also forgets the seat (`main.ts`). The page keeps its connection after `matchEnd`, and with it the
  place in the room, until the player leaves the result.
- **Starting in the middle.** A player who returns gets `matchStart` with the kills and deaths so far. With the
  first pair drawn, `CombatFeedback.resume` takes them over, sets the orb from the match's phase and gives each
  champion its clip (fallen, dashing, casting), with no line in the feed, no count and no sound.
- **The end of the connection.** `net/link-watch.ts` calls a match lost on a closed socket or 4 s without a
  message, looked at once a second by a timer, since the frame loop stops in a hidden tab. The watch ends with
  `matchEnd`, after which the server sends no snapshots. `onLost('lost')`: `main.ts` shows the sentence over the
  match (`showLost`) and `online-lost.ts` tries a socket after 0.5, 1, 2 and then every 4 s for 60 s, then loads
  the page again. `onLost('elsewhere')`, on a fatal `badToken`: the sentence of the second tab, no retry.
- **Not here.** The aim preview and prediction (P6). A message that does not decode is dropped.
- **The tests.** `online-start.test.ts` runs a scripted server (the real sim from `createMatch`, with the
  snapshots written by the protocol's own `encodeSnapshot`) through `createFakeTransport` and `test-page.ts`
  for local champions 0, 2 and 3 (both teams): the hooks of that champion, the pair `previous` and `state`,
  the champions held still without a snapshot, the inputs counted from 0 with the keys held, the score with
  the local team first, a scripted `death` released when the render tick reaches its batch and not on
  arrival, a snapshot that arrives while the models load, the menu open with no pause, its inputs with no
  buttons and no step, the ability tooltip kept hidden over the frames while the menu is open and shown again once it
  closes (`online-start.test.ts:349`), Leave and the loop it stops, and the two state records refilled in place.
  Its fog tests take their snapshots through the sim's own `redactFor`.
  `online-dom.test.ts` reads `buildMenu` and `buildResult` online and local over a fake document.

## Steam readiness rules

- Game code only talks to the `Platform` interface.
- Assets load relative to the app base path, never from absolute URLs.
- Rendering scales from a browser tab to a fullscreen 4K desktop window:
  resolution-independent camera framing, device-pixel-ratio aware canvas.
