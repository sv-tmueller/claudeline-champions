# Champion screen implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: be6c1609bf69eb9aa53154c6b26dfdbe1d5d9c49

**Goal:** "Play against bots" opens the one champion screen: the champion in the ring, all seven abilities with the player's own keys, every number one click away, and everything a match is played with. Today's select is gone.

**Architecture:** `menus/screens.ts` stacks screens: a new one opens over the others, which rest until it closes. The champion screen is built once per opening and then only updated, so a pick never moves the focus. Its parts (choices, medallion, ability list, numbers) are units of their own, because the pause, the result and the room use them next.

**Spec:** `docs/superpowers/specs/2026-12-25-new-menus.md`. The drawing decides look and words: `claudeline-alpha-assessment/Menu-Mockups/site/`, in `d.js` the functions `champions`, `numbers`, `list`, `opened`, `maps`, `scale`, `medal`, `plinth`, and their rules in `d.css`.

## Done means

- From the bare address, Enter opens the champion screen as drawn, at 1280 × 720 and 1920 × 1080. The keyboard alone chooses champion, arena, teams, bots and graphics and starts the match.
- The list shows all seven abilities with the player's own keys. The needle turns to the row under the pointer or the focus, its text stands below, and no row ever moves.
- "All numbers" shows every text and number that today's ability page shows, for all nine champions.
- The screen stays until the match shows its first picture. If the match cannot load, the screen works again.
- Back and Escape return to the start screen, and the picks are still there afterwards.
- `select-dom.ts`, `select.css` and `#select` are gone.

## Not now

The champion screen over the pause and the result, and settings (settings-pause-result). "Take ..." from the room (friends-and-room). The Escape menu and the result keep their own rows until then, so `buildSelect` and `buildKitPanel` stay. The architecture pages (menu-proof).

## Review focus

- A match that cannot load must never leave the player on a screen that does nothing.
- While a match loads, no click or key may start a second one or change the setup that is loading.

## Global constraints

- No new dependency, no `innerHTML`, colours only as custom properties of `#menus`, sizes in `px` of the board, as in menu-base.
- Marks keep their names: `data-champion`, `data-arena-id`, `data-team-size`, `data-difficulty`, `data-available`, `data-action="start"`, and in the numbers `data-part="kit-panel"`, `data-kit`, `data-part="ability"`, `data-kit-slot`, `data-ex`, `key`, `name`, `text`, `stat`, `label`, `value`. New: `data-graphics`, `data-action="back"` and `"numbers"`. The chosen entry has `aria-checked="true"`, an open ability `aria-pressed="true"`.
- `launch.ts` keeps its names. Only sentences in its comments that speak of the select change.

### Task 1: Screens over each other, and choices

**Files:** Create `menus/screens.ts`, `menus/choices.ts`. Modify `menus/stage.ts`, `menus/keys.ts`, `menus/start.ts`, `main.ts`.

```ts
// screens.ts
export interface Screen {
  /** Covers the window: `data-screen`, `data-visible`. */
  readonly root: HTMLElement;
  /** The 1280 x 720 board in it. */
  readonly stage: HTMLElement;
  /** Opens it over the open ones, which rest (`inert`) until it closes. The focus goes to `focus`. */
  open(focus?: HTMLElement): void;
  /** Closes it, and gives the focus back to what had it before. */
  close(): void;
  /** Closes it and takes it out of the page. */
  remove(): void;
}
export interface Screens {
  /** Adds a closed screen. Once open it lies above those opened before it. `back` answers Escape while it is the topmost. */
  add(name: string, options?: { back?(): void }): Screen;
}
/** Fits the menus to the window and hears their keys, as long as the page lives. Called once. */
export function createScreens(menus: HTMLElement, window: Window): Screens;

// choices.ts
export interface ChoiceEntry { value: string; label: string }
export interface Choices {
  readonly root: HTMLElement;
  /** Marks the chosen entry, and greys those that cannot be chosen. Builds nothing. */
  update(value: string, enabled?: (value: string) => boolean): void;
}
/** One of several, as one Tab stop (`role="radiogroup"`): arrow keys move, Enter or a click picks. */
export function addChoices(parent: HTMLElement, options: {
  label: string;
  /** The attribute that holds an entry's value, like `data-team-size`. */
  mark: string;
  look: 'gallery' | 'maps' | 'scale';
  columns?: number;
  entries: readonly ChoiceEntry[];
  /** Fills a button. Without it the button shows its label. */
  fill?(button: HTMLElement, entry: ChoiceEntry): void;
  pick(value: string): void;
}): Choices;

// start.ts
export function openStart(screens: Screens, actions: { bots(): void; online(): void }): Screen;
```

- `createScreens` takes over what `main.ts` called one by one in menu-base (`bindStage`, `addScreen`, `bindGroups`); those become its parts. One `keydown` listener on the window serves all screens.
- Opening an open screen and closing a closed one do nothing. A screen that closes under another one just leaves the stack.
- If the element that had the focus is gone or greyed, the first enabled button of the screen that is now on top gets it.
- Tab stop of a choice: the chosen entry, and while the focus is in the group the focused one, so Tab always leaves the group.
- The start screen now stays open under the next screen, so closing that one brings it back with its focus.
- A press beside the controls leaves the focus where it was, so the arrow keys and Enter go on working.
- The later clicks of a double click count only on the screen where it began. This holds for today's online screen as well, which is not one of these screens yet.

- [ ] Failing browser tests first, in `start.spec.ts`:
  - `a click beside the buttons keeps the keys`: a click on the empty background, then ArrowDown and Enter open the online screen.
  - `a double click presses nothing on the next screen`: a double click on the lower part of "Play with friends", near its middle, opens the online screen without a message.
- [ ] Implement. The rest is proven by the browser tests of Task 4. `npx playwright test start` passes, the older tests unchanged. Commit.

### Task 2: Ability list and numbers

**Files:** Create `menus/abilities.ts`, `menus/numbers.ts`, `menus/abilities.test.ts`. Modify `menus/parts.ts` (`addMedal(parent, champion, size)`, `addPlinth(stage, x, y, radius = 150)`, and `addFigure` with its style rules from `start.ts` and `start.css`, now with the kind of the picture, because the champion screen, the pause and the result draw figures too), `menus/base.css`.

```ts
// abilities.ts
/** What a slot's key is called: `Left click`, `Right click`, or the key the player bound (`keyLabel`). */
export function slotKey(slot: Slot, bindings: Bindings): string;
/** `100 energy, 10 s cooldown.` from the rows of `abilityStats`, with no-break spaces inside each part. */
export function needs(rows: readonly AbilityStatRow[]): string;
/** Where the ring points for a row of the list: the needle's angle, and the point of the ring where the line to the row starts. */
export function reading(index: number): { degrees: number; x: number; y: number };
export interface AbilityList {
  /** Shows this champion with these keys. The open row stays the open one. */
  update(champion: string, bindings: Bindings): void;
}
export function addAbilities(stage: HTMLElement, options: {
  kits: readonly KitDef[];
  top: number;
  wide?: boolean;
  /** Runs with the row that opens. */
  opened?(index: number): void;
  numbers(): void;
}): AbilityList;

// numbers.ts
export interface NumbersScreen { readonly screen: Screen; update(champion: string, bindings: Bindings): void }
/** A closed screen with every ability, its EX form, their texts and all their numbers. Back and Escape close it. */
export function addNumbers(screens: Screens, kits: readonly KitDef[]): NumbersScreen;
```

- Texts, rows and glyphs come from `kitPanelLines`, drawn by `buildGlyphSvg`. The EX form is the EX line of the same slot: `Shift + <key>`, its energy, its text.
- A picture that cannot be loaded is hidden by its `error` event, everywhere in the menus. Otherwise the browser draws an outline of its box.
- A row opens when the pointer comes over it, when it gets the focus, and on a click. The rows are one Tab stop, the open one.
- Geometry as drawn: centre (634, 318), radius 238, list from y 218, rows of 27 px that start 32 px below it.

- [ ] Failing tests first:
  - `slotKey`: M1 `Left click`, M2 `Right click`, SPACE `Space`, and E bound to `KeyT` gives `T`.
  - `needs` over all nine kits and seven slots matches `^(\d+ energy, )?[\d.]+ s cooldown\.$` with no-break spaces read as spaces. Only F has the energy part.
  - `reading(0)` is about 76.8 degrees at (865.7, 263.5), `reading(6)` about 116.9 degrees at y 425.5.
- [ ] Implement. Lint, typecheck and the client's unit tests pass. Commit.

### Task 3: The champion screen

**Files:** Create `menus/champions.ts`, `menus/champions.css`.

```ts
export interface ChampionScreenOptions {
  kits: readonly KitDef[];
  arenas: readonly Pick<ArenaDef, 'id' | 'name' | 'spawns'>[];
  bindings: Bindings;
  /** The setup it opens with. */
  launch: Launch;
  /** Takes the first plain click on "Start match", after which the screen rests. Without it the link simply loads its address. */
  start?(launch: Launch): void;
  /** Runs when Back or Escape has closed the screen. */
  back?(launch: Launch): void;
}
export function openChampions(screens: Screens, options: ChampionScreenOptions): Screen;
```

- Left the nine medallions in three columns, in `ROSTER_IDS` order. In the ring the figure at (626 plus `NUDGE`, 580) scaled 0.556, on the plinth. Right name, title, role, health, one sentence, then the ability list. Below the arenas with their pictures and names from the arena files, Teams, Bots, Graphics (`Classic`, `Realistic`) and "Start match".
- All nine figures are in the page, only the chosen one shows. The chosen one loads first. So a pick shows at once, and no figure is ever drawn in another one's box.
- "Start match" is a link with the address of the setup (`relaunch`). A click with a modifier key belongs to the browser.
- A champion without a kit file and a team size the arena cannot play (`playableTeamSize`) are greyed. The size asked for is kept, as today, so it comes back with an arena that can play it.
- The focus starts on the chosen medallion.
- With `prefers-reduced-motion` the needle and the line to the row switch at once.

- [ ] Implement. Lint, typecheck and unit tests pass. Commit.

### Task 4: In place of the select

**Files:** Modify `main.ts`, `index.html`, `hud-palette.test.ts`, `graphics-links.test.ts`, `e2e/support.ts` (`openSelect` becomes `openChampions(page, address?)`), `e2e/start.spec.ts`, `e2e/online.spec.ts`, `e2e/realistic.spec.ts`, `e2e/realistic-roster.spec.ts`, `AGENTS.md` (screenshots). Create `e2e/champions.spec.ts`. Delete `select-dom.ts`, `select.css`, `e2e/select.spec.ts`.

- `main.ts` loads the settings before the first menu. "Play against bots" opens the champion screen over the start screen with the setup last picked, at first `selectLaunch`. Start writes the address with `history.replaceState` and goes on as today.
- `startLocal` returns after its first picture is drawn: then both screens are removed. If it fails, the error still reaches the console and the champion screen works again, now with "Start match" as a plain link that loads the page anew.
- "Play with friends" removes the start screen and opens today's online screen.

- `support.ts` gets `expectUncut(page)`, which the next plans use as well: on the topmost open screen no button, heading, paragraph or label is wider than its box, nothing lies outside the window, and the parts named in `Menu-Mockups/source/check.mjs` do not overlap. Port `measure` from there.

- [ ] Failing browser tests first, in `champions.spec.ts`, each with `watchProblems`. What `select.spec.ts` proved and still holds moves here.
  - `opens with the defaults, and nothing is cut or moves`: nine champions in roster order, Hargrim, Arena 1, 2v2, Normal, Classic, the link of `DEFAULT_MATCH`, no canvas. For all nine champions and all seven rows, at 1280 × 720: `expectUncut`, and each row's box is the same as at the start. Screenshots `champions.png`, `champions-1080.png`, `numbers.png`.
  - `the keyboard alone sets up a match and starts it`: from `/` with key presses only to Quillon, Arena 2, 3v3, Hard, Start. The match has them, the address names them, a reload plays them again.
  - `shows the player's own keys, and the needle follows`: with E stored on T the row says T and the EX form `Shift + T`. The needle's angle fits the row under the pointer, then the row under the focus.
  - `all numbers`: for each champion the lines equal `expectKitRows`, seven and two EX, and `expectUncut` at both sizes. Escape returns to the champion screen with the focus on "All numbers", and Tab never reached the screen below.
  - `Back and Escape keep the picks`.
  - `Start match is a link`: a click with Control opens the match in a new tab and the screen stays. Realistic puts `graphics=realistic` into the link, and `?graphics=realistic` opens with it chosen.
  - `stays until the first picture`: with the arena's model held back, the screen is visible and takes no click. Once it arrives, the match runs and no screen is left in the page.
  - `works again when the match cannot load`: the first request for the arena's model fails, then "Start match" loads the page and the match runs.
  - `turns the needle at once with less motion`.
  - `works without its pictures`: with every picture of the menus refused, no box of one is left in sight, on the start screen as well, and Enter still starts the match.
- [ ] Implement, delete the select, adapt the other specs' selectors without changing what they prove.
- [ ] Look at the screenshots beside the drawing (`champions` and `numbers` at 1280 × 720).
- [ ] `npx playwright test start champions online realistic.spec realistic-roster menu match-end` passes. Commit.

## Outcome

Built as planned, in four tasks. "Play against bots" opens the champion screen. `select-dom.ts`, `select.css`, `#select` and `select.spec.ts` are gone.

Compared with the drawing at 1280 × 720, the page of numbers is the same in every pixel. The champion screen differs in the row of arenas, whose names and pictures the drawing took from the next milestone, and slightly in 929 other pixels.

The review found one gap against this plan, and it is fixed in aa50afa: **the way back after a match that cannot load worked only once.** "Start match" then loads the address of the setup, which starts the match without menus, and the second failure ended on an empty page. Every match against bots that cannot load now leads to the champion screen with its setup, also when an address started it. `works again every time the match cannot load` failed before.

The same commit adds to the tests alone:
- What `select.spec.ts` proved and had not moved over: the glyphs of all nine champions, now in the list and in the numbers, and an address with an unrelated key.
- One figure in the ring after every pick, the one that was picked, and Shift+Tab never reaching the screen below.
- `expectUncut` also notices text that is hidden in part and settings that overlap.

Seven places were broken on purpose, one at a time, and the tests noticed each.

**Two small findings go into settings-pause-result**, which gives the keys of match and menus one owner: after a match that could not load, the Space bar presses nothing on the screens until the page loads again (Enter does), and Enter held on "All numbers" opens and closes them in turns.

**Checks** on aa50afa: all pass, in 841 s. 6,141 unit tests (23 skipped), 227 asset tests (3 skipped) and 147 Playwright tests, none repeated.

**Rulings**
- The first ability is the open one at first. The plan names none.
- "All numbers" shows EX names without " EX", as drawn. "Shift + key" marks them.
- A picture that cannot be loaded becomes invisible and keeps its place, so nothing moves.
- The whole building of a match lies in the `try`, the renderer included, so a browser without WebGL also leads back to the screen.
- After a match that could not load, "Play with friends" loads `?online=1`, because the page start that waited for the choice has ended.
- The settings load before the first menu, and so before the online screen as well.
- Browser tests are called by their file name (`champions.spec`). The folder's own path contains "champions".

**Deferred**
- A model that never answers leaves the screen resting, without a message. Only a reload helps, as before.
- No test shows that a team size is greyed which the arena cannot play. All arenas can play both.

**Not verified:** a Mac, a browser other than Chromium, browser zoom.

**Measurements:** plan started 10:19 UTC, developer 10:19 to 10:58, review 10:58 to 11:32, fixes 11:32 to 11:36, full check 11:36 to 11:50. Interruptions 0. Agent runs 2: developer Sonnet 5.6 (61 answers, 87,974 output tokens, 14,820,034 input tokens with 13,909,587 from the cache, peak input 312,518), reviewer Opus 5.6 (24 answers, 22,472 output tokens, 3,725,576 input tokens with 3,169,783 from the cache, peak input 205,031), both at medium effort. Review findings: 1 important, fixed, and 4 minor, of which 2 are fixed as tests and 2 go into the next plan. Scope changes none. Added lines: source 1,324 (550 removed), tests 533 (409 removed), documents 195 without this section.
