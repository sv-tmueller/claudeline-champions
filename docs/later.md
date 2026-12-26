- Online: remove the later reaction (about 0.15 s plus the way to the server) — the page would move the champion before the server answers; decide after playing
- Online: load the realistic champions — they are on `dev` since 2026-12-25
- Online: show the delay to the server in the HUD
- Online: whoever stays on the result screen keeps the others from starting — the design wants it that way; decide after playing
- Online: a connection lost on the result screen is not announced, and after 10 s the place is free
- Online: before the game may face the internet it needs HTTPS, limits for connections and rooms, and a check of the host name — `npm run online` is for a network one trusts
- Online: on a Mac `npm run online` may start although `npm run server` holds the port, and the own address then opens the wrong one — not checked on a Mac
- Online: a browser that forbids `sessionStorage` cannot return to a match after a reload
- Online: two clicks on different lobby buttons within one round trip can undo the first — the page then shows the true state
- Online: a player in place 5 or 6 blocks 2v2 even when the teams would fit — the sentence says what to do
- Online: the Enter that confirms Japanese or Chinese input also submits the name, and a pasted name with a control character gets the sentence about 16 characters
- Online tests: the leak test of the server does not check `areaId` or the point of an unseen melee swing — the tests of the sim do
- Online tests: nothing needs the `hiddenA` half of `resumeClips`, and no heap probe covers the online start
- Online tests: two checkouts with neighbouring `CLAUDELINE_PORT` values collide, because the game servers take two ports in a row
- Online: `redactFor` also filters the events of the state, which the snapshot leaves out — a little wasted work
- Realistic champions: Astra's independent review of `6f6a926..3994f39` and the merge `74036a9` — merged on a pre-review by Fable; `docs/milestones/realistic-champions.md` says where to look first
- Realistic champions: Wrenna's Longbow shows no arrow in chained shots — Thomas decides by eye on the Mac; try a 2-tick fade into Longbow, or let the arrow follow the new clip from the start of the fade
- Realistic champions: the feet of all nine dip below the floor — decide the correction again on the new figures; if at all, once in the shared player after blending, which changes Hargrim's and Quillon's recorded poses
- Realistic tests, before the release to `main`: `cast` in `e2e/realistic.spec.ts` waits only 5 s and failed once on a busy machine — give it 60 s; CI has never run this milestone
- Realistic tests: Hargrim's memory scene passes with as little as 100 bytes to spare — if it fails on a runner, repeat it alone before looking for a cause
- Realistic tests: no memory scene holds more than two realistic champions, a 3v3 has six — one scene of six different exports with its own limit
- Realistic tests: only `e2e/teleport.spec.ts` notices when `routeEvents` in `match-scene.ts` stops passing the previous poses on — a unit test for that line
- Trace scanner (#470) — consider wrapped initializers such as `const f = (() => 1)` if they appear in the scanned packages.
- [#483](https://github.com/sv-tmueller/claudeline-champions/issues/483) Measure the arena02 orb match timeout and correct scene positions
- [#473](https://github.com/sv-tmueller/claudeline-champions/issues/473) Measure numeric representation changes in records created mid match
- [#472](https://github.com/sv-tmueller/claudeline-champions/issues/472) Recheck path and movement traces after the state changes
- [#471](https://github.com/sv-tmueller/claudeline-champions/issues/471) Recheck targeting casting and remaining class X traces
- [#356](https://github.com/sv-tmueller/claudeline-champions/issues/356) Refresh balance results after heal cap and bot changes and correct both documentation notes
- [#353](https://github.com/sv-tmueller/claudeline-champions/issues/353) Document bot performance rules and both match warmup periods
- [#350](https://github.com/sv-tmueller/claudeline-champions/issues/350) Investigate class U and chooseEscape at 176 across match configurations
- [#334](https://github.com/sv-tmueller/claudeline-champions/issues/334) Compare Wrenna and Ysmeer balance results with roster version three
- [#217](https://github.com/sv-tmueller/claudeline-champions/issues/217) Apply the approved rear hit bonus of twenty percent excluding area attacks
- [#216](https://github.com/sv-tmueller/claudeline-champions/issues/216) Add incapacitation that breaks on damage alongside stun
- [#214](https://github.com/sv-tmueller/claudeline-champions/issues/214) Add a short global cooldown after casts
- [#452](https://github.com/sv-tmueller/claudeline-champions/issues/452) Decide how to show online aim previews when the lobby is ready
- Menu key art (needs Higgsfield) — generate the main menu artwork; a menu layout with room for it does not have to wait
- Champion portraits (needs Higgsfield) — generate nine for the select screen, with the realistic models as reference
- Music and sound effects (needs Higgsfield) — replace the six oscillator sounds in `packages/client/src/audio.ts` and add music
- Next milestones, in this order (Thomas's decisions up to 2026-12-26; each design is on its own branch on GitHub until its milestone starts):
  1. `larger-arenas` — approved on 2026-12-26: 42 × 28 m, a countdown before every round, three new layouts; starts with three Blender commands on Thomas's Mac; branch `design/realistic-arenas`
  2. `new-menus` — approved on 2026-12-26: a start screen, one champion screen, settings before a match, and pause, result and room in the same look; needs nothing from 1, so it is built while 1 waits for the Mac; design on `dev`, `docs/superpowers/specs/2026-12-25-new-menus.md`
  3. The three realistic courts, rebuilt on the Mac for the new size — only after Thomas has played the larger arenas, then accepted again by Astra; the larger arenas design lists what the scripts need
  4. `realistic-arenas` — first version approved on 2026-12-24, the parts marked "New" not yet; needs 1 to 3 on `dev`; branch `design/realistic-arenas`
  5. `lighting-effects` — waits for Astra's check and Thomas's approval, comes after 4; branch `design/lighting-effects`
- `balance-2v2` — waits for Thomas's playtest of the test page, comes after `larger-arenas`; branch `design/balance-2v2`
- Astra's open reviews: the nine champions and the designs of `larger-arenas`, `realistic-arenas` and `lighting-effects` — `claudeline-alpha-assessment/ASTRA-OPEN-REVIEWS.md`, outside Git, is the page to start from
- Bots that wait at their spawns (review of the countdown, 2026-12-26) — in 2v2 on the small Arena 1 both teams sometimes go back and stand still for about 12 s: 3 of 600 first rounds and 10 of 1,818 later ones; check again on the larger arenas
- Online after a stall of more than about 3.4 s over a round's end (review of the countdown, 2026-12-26) — a fallen champion can lie at the spawn for up to 2.3 s of the next round; it was so before the countdown too
- The memory probe of the fog match can count 11 of its own markers instead of 10 and stop (`e2e/heap-probe.ts`, `splitWindows`; seen once on 2026-12-26 in a full run, then 3 of 3 passed alone) — cause unknown; look into it if it comes back
- A wrong `data/arena-order.json` or `data/orbs.json` does not stop the online server from starting (review of large-layouts, 2026-12-26) — each new room ends at once and only the server's log says why; loading the data once when the router starts would show it. Without `arena-order.json` the server offers every arena it finds
