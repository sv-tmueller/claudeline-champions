# Settings, pause and result implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: ecf991b2546aa468b6ee1a180b1df91ba801fa1f

**Goal:** Settings before and in a match, the pause and the menu of an online match, and the result, all in the new look and with the champion screen over them. Today's Escape menu and result are gone.

**Architecture:** What `Menu` knows about keys, sound and zoom becomes `PlayerSettings`, one per page, so the settings screen works without a match and the match reads live values. `Menu` keeps opening, pausing and resuming. Pause, result, settings and numbers are screens of `menus/screens.ts`, built hidden before the match runs.

**Spec:** `docs/superpowers/specs/2026-12-25-new-menus.md`. The drawing decides look and words: `claudeline-alpha-assessment/Menu-Mockups/site/`, in `d.js` the functions `settings`, `dial`, `pause`, `result`, `backdrop`, and their rules in `d.css`.

## Done means

- "Settings" on the start screen changes sound, volume, the zoom a round starts with and all 13 keys. They work in the match and after a reload.
- Against bots, Escape opens the pause: Resume, Restart, Change champion or arena, Settings, Leave the match, with the own abilities and keys beside it. With friends the menu covers only the left side and the match goes on: Resume, Abilities, Settings, Leave the room.
- The result shows "Victory" or "Defeat" with the score. "Play again" is one click. With friends there is only "Back to the lobby". If the online menu is open when the match ends, the result takes its place.
- Pause and result open the champion screen with the setup of the match, and Back returns to them.
- `menu-dom.ts`, `result-dom.ts`, `menu.css`, `result.css`, `#menu` and `#result` are gone.

## Not now

Friends, room and the lost connection (friends-and-room): `lobby-dom.ts` stays, with `buildKitPanel`, which only it still uses. Its notice of a lost connection must show over the new menus. The architecture pages (menu-proof). The look of the match display and the scoreboard.

## Review focus

- A changed setting must survive every way out of the settings: Back, Escape, the result taking their place, and leaving the page while a slider is held.
- While a menu is open no click or key reaches the match, and no key of the match may stop the menus from working.

## Global constraints

- No new dependency, no `innerHTML`, colours only as custom properties of `#menus`, as in menu-base.
- Nothing is built while a match runs. The champion screen opens only over a paused or finished match. The heap probes keep their limits.
- Marks keep their names: `data-binding`, `data-rebind`, `data-action` `"volume"`, `"zoom"`, `"reset"`, `"back"`, `"resume"`, `"restart"`, `"leave"`, `"lobby"`, and `data-part` `action`, `key`, `title`, `score`. New: `data-sound="on|off"`, `data-action` `"settings"`, `"change"`, `"numbers"`, `"again"`. Screens: `pause` (bots), `menu` (friends), `settings`, `numbers`, `champions`, `result`.

### Task 1: Settings, also before a match

**Files:** Create `player-settings.ts`, `player-settings.test.ts`, `menus/settings.ts`, `menus/settings.css`, `e2e/settings.spec.ts`. Modify `menus/screens.ts`, `menus/start.ts`, `page.ts`, `test-page.ts`, `main.ts`.

```ts
// player-settings.ts
export interface Refusal { code: string; reason: 'duplicate' | 'reserved'; /** Who has the key. */ holder?: Action }
/** The player's settings while the page lives. A change applies at once and is saved, a slider when it is released. */
export class PlayerSettings {
  constructor(stored: Settings, platform: Pick<Platform, 'saveSettings' | 'sound'>);
  get bindings(): Bindings; get muted(): boolean; get volume(): number; get zoom(): number;
  /** Runs after every change of any of them, of `asking` or of `refusal`. */
  onChange(listener: () => void): void;
  /** The action that waits for its new key. */
  get asking(): Action | undefined;
  get refusal(): Refusal | undefined;
  ask(action: Action): void;
  /** Gives the waiting action a key. Escape keeps the old one, a refused key keeps waiting. */
  press(code: string): void;
  resetKeys(): void;
  setMuted(muted: boolean): void;
  setVolume(volume: number): void;
  setZoom(zoom: number): void;
  /** Saves a slider that moved. */
  commit(): void;
  /** The settings close: nobody waits for a key any more, and `commit`. */
  leave(): void;
}

// menus/settings.ts
export function addSettings(screens: Screens, settings: PlayerSettings): Screen;

// menus/screens.ts, what is new
add(name: string, options?: { back?(): void; closed?(): void }): Screen;   // `closed` runs after every closing
readonly top: string | undefined;                                          // the topmost open screen
clear(): void;                                                             // closes all, the topmost first
createScreens(menus: HTMLElement, window: Window, changed?: (top: string | undefined) => void): Screens;
// Screen gets `readonly isOpen: boolean`
```

- `PlayerSettings` saves the object it got, with its version, and names no version itself. `Page.settings` becomes a `PlayerSettings`. Today's Escape menu keeps working on it until Task 2.
- `main.ts` calls `leave` on `pagehide`.
- While an action waits, a listener on the window in the capture phase gives every key to `press` and stops it there, so neither the match nor another menu hears it.
- Keys in the order of the drawing, first column up to `Preview (hold)`. Labels: Move up, Move left, Move down, Move right, Zoom in, Zoom out, Preview (hold), Mobility, First ability, Second ability, Third ability, Ultimate, Cast on yourself (hold).
- Sentences, with the action as "moving up", "moving left", "moving down", "moving right", "zooming in", "zooming out", "the preview", "mobility", "the first ability", "the second ability", "the third ability", "the ultimate", "casting on yourself":
  - `Press the new key for the second ability, or Escape to keep E.`
  - `R belongs to the third ability. Press a different key, or Escape to keep E.`
  - `This key is reserved. Press a different key, or Escape to keep E.`
  - For an action without a key the end is `or Escape to leave it without one.`
- A held key presses nothing: the screens stop a repeated Enter or Space on a button or link.

- [ ] Move the tests of `menu.test.ts` about keys, mute, volume, zoom and preview to `player-settings.test.ts`, on the new names, with what they expect unchanged. Add: `leave` while a slider moved and a key is asked for saves once and ends the question, `refusal` names the holder.
- [ ] Failing browser tests in `settings.spec.ts`:
  - `changes a key, the volume and the zoom before a match`: from `/` with the keyboard alone to Settings, E on T, volume and zoom with arrow keys, sound off and on. Escape returns to "Settings" on the start screen. The champion screen shows T. The match shows T in its box, casts with T, starts on the zoom and plays at the volume (fake audio of `menu.spec.ts`, moved to `support.ts`). A reload keeps all.
  - `a held key presses once`: with Enter held on "All numbers" the numbers open once and stay.
  - `says who has a key`: the three sentences, Escape keeps the key and the screen, a second Escape goes back.
  - `keeps a slider that is still held when the page goes`.
  - `expectUncut` at 1280 × 720 and 1920 × 1080, also with the longest sentence. Screenshots `settings.png`, `settings-1080.png`.
- [ ] Implement. Commit.

### Task 2: The pause and the menu with friends

**Files:** Create `menus/pause.ts`, `menus/pause.css`. Modify `menu.ts`, `match-scene.ts`, `input.ts`, `local-start.ts`, `online-start.ts`, `page.ts`, `test-page.ts`, `main.ts`, `index.html`, `hud.css`, `lobby.css`, their tests, `hud-palette.test.ts`, `launch.ts` (takes `DIFFICULTY_LABELS`). Adapt `e2e/menu.spec.ts`, `camera.spec.ts`, `tooltip.spec.ts`, `online.spec.ts`. Delete `menu-dom.ts`, `menu-dom.test.ts`, `menu.css`.

```ts
// menu.ts
export interface MenuActions { setPaused(on: boolean): void; restart(): void; releaseInput(): void }
export class Menu {
  constructor(screen: Pick<Screen, 'isOpen' | 'open' | 'close'>, actions: MenuActions);
  get isOpen(): boolean;
  open(): void; resume(): void; restart(): void;
}
/** Escape opens the menu while `free()`, and the two buttons. */
export function bindMenu(win: EventTarget, menu: Menu, buttons: { resume: EventTarget; restart: EventTarget }, free: () => boolean): () => void;

// menus/pause.ts
export interface PauseOptions {
  champion: string; kits: readonly KitDef[]; settings: PlayerSettings;
  /** Opens the settings, and the champion screen. Without `change` it is the menu with friends. */
  openSettings(): void; change?(): void; leave(): void;
}
/** Built hidden. `restart` is "Leave the room" in the menu with friends, as today. */
export function addPause(screens: Screens, options: PauseOptions): { screen: Screen; buttons: { resume: HTMLElement; restart: HTMLElement } };

// page.ts, in Page
/** The topmost open screen over the match, if any. */
top(): string | undefined;
// input.ts
bindInput(win, canvas, core, blocked: () => boolean = () => false)   // blocked: no keydown, no mousedown
```

- Input, wheel, zoom keys, ability tooltips, the idle input online and Escape all ask `page.top()`. The scoreboard listens while it is `undefined` or `'result'`. The first screen that uses an Escape stops it, so one press goes one step.
- `startRoundZoom` reads `settings.zoom`, and keys go to the input core and the match display through `settings.onChange`.
- `#hud` gets `data-behind="true"` while a screen other than `menu` is open. Then only the scoreboard can show.
- "Leave the match" loads the bare path (`location.pathname`).
- `#menus` loses its `z-index: 10`: it is last in the page anyway, and the scoreboard (`z-index: 1`) has to show over the result. `#lobby` gets `z-index: 1` as long as it exists, so its notice of a lost connection lies above the menus.
- `createScreens` loads the four fonts at once (`document.fonts.load`). A hidden screen does not ask for them, and "Play again" starts without any other menu, so the first pause would open in the wrong letters.

- [ ] Adapt `menu.test.ts`, `online-start.test.ts` and the browser tests. They keep proving what they prove, on the new screens. The three tests that start another arena, 3v3 and Hard from the menu become one that changes all three, starts, and restarts.
- [ ] New browser tests, failing first:
  - `Back returns to the pause`: "Change champion or arena" shows the setup of the match, with Realistic too. Back and Escape return with the focus on that button, and the match has not moved on.
  - `keys of the match still work the menus`: with Enter on an ability and the arrow keys on movement, Enter resumes and an arrow key moves the volume.
  - `a key held while the pause opens presses nothing`: Space down, Escape, repeats of Space, Space up. The pause is still open.
  - `leaves the match`: the start screen on the bare path.
  - In `champions.spec.ts`, `works again when the match cannot load` also picks with the Space bar: what is left of the match that failed no longer takes the keys, since a screen is open.
  - In `online.spec.ts`: the menu shows its four buttons and no Restart, the other half of the match stays in sight and goes on, Abilities shows the numbers with the own keys.
  - `expectUncut` at both sizes for all nine champions. Screenshots `pause.png`, `pause-1080.png`, `online-menu.png`.
- [ ] Implement, delete the old menu. Commit.

### Task 3: The result

**Files:** Create `menus/result.ts`, `menus/result.css` (the old `result.css` goes). Modify `result-screen.ts` and its test, `page.ts`, `test-page.ts`, `main.ts`, `index.html`, `hud-palette.test.ts`, `AGENTS.md` (screenshots). Adapt `e2e/match-end.spec.ts`, `match.spec.ts`, `scene.spec.ts`, `realistic.spec.ts`, `online.spec.ts`, `support.ts`. Delete `result-dom.ts`, `result-dom.test.ts`, `online-dom.test.ts`, `graphics-links.test.ts`.

```ts
// result-screen.ts
export interface ResultHandles { title: HudElement; score: HudElement; show(won: boolean): void; hide(): void }
// menus/result.ts
/** Built hidden. Without `change` it is the result with friends. */
export function addResult(screens: Screens, actions: { again(): void; change?(): void; leave(): void }): ResultHandles;
```

- `show` closes what is open, then opens the result, with the closed ring and the orb or the broken ring. For 500 ms its buttons are `inert`, then the first gets the focus.
- "Play again" and "Back to the lobby" (`data-action="lobby"`) load the page again, "Back to start" loads the bare path. Escape does nothing here.

- [ ] Failing browser tests first:
  - `match-end.spec.ts`: a click on "Play again" at once does nothing, after half a second it starts the same setup again. "Change champion or arena" starts Quillon on the same arena, teams and bots. Before that Back returns to the result, and Tab moves the focus on the champion screen but shows the scoreboard on the result. Escape changes nothing.
  - `online.spec.ts`: the guest has the settings open and a slider moved but not released when the match ends. The result is there with "Back to the lobby" only, and the value is saved.
  - Both outcomes with `expectUncut` at both sizes. Screenshots `result.png`, `result-1080.png`, `defeat.png`.
- [ ] Implement, delete the old result, adapt the other tests without changing what they prove.
- [ ] Look at the screenshots beside the drawing (`settings`, `pause`, `result` at 1280 × 720).
- [ ] Unit tests, lint and typecheck pass, and `npx playwright test start.spec champions.spec settings.spec menu.spec match-end.spec match.spec scene.spec camera.spec tooltip.spec online.spec realistic.spec combat.spec`. Commit.

## Outcome

Built as planned, in three tasks. The settings open from the start screen, the pause and the menu with friends. `menu-dom.ts`, `result-dom.ts`, `menu.css`, `result.css`, `#menu`, `#result` and their tests are gone.

Compared with the drawing at 1280 × 720, with the same content and nothing behind them: the defeat and the two sentences about a key show no visible difference, the pause differs in 224 faint pixels at the edges of the ring, the menu with friends in 157 and the victory in 63, of 921,600.

The review found nothing under **Done means** that does not hold, no crash and no lost setting. It broke 37 places on purpose, and nine went unnoticed, three of them harmless. 69b1414 fixes what a player can meet:
- **Enter held on "Resume" cast the ability on that key** (only when the player has put one there). The repeats of a key that pressed a button now press nothing anywhere. `what is still held over the pause starts nothing in the match, but a movement key` failed before. The review proposed to ignore every repeat in a match. Then a movement key held while "Resume" is clicked would no longer walk, so the fix is narrower.
- **A right click over a screen opened the browser's own menu.** Right click is an ability, so this happens to whoever still casts when the match ends. A match now blocks that menu on the whole page. The same test and `prevents the context menu all over the page` failed before.

The same commit adds to the tests alone:
- Two proofs that went with the deleted tests: the champion does not turn online while the menu is open, and Enter held on a key row does not become the new key.
- The right ring for victory and defeat, the match display hidden under the pause and shown under the menu with friends, and the fonts ready before the first menu opens.

Eight places were broken on purpose afterwards, one at a time, and the tests noticed each.

**Checks** on 69b1414: lint, typecheck, 6,068 unit tests (23 skipped), 227 asset tests (3 skipped), the build and all 156 browser tests passed. Nothing was flaky.

**Rulings**
- The settings are see-through only over a match. The pause below them is hidden, so two layers never stack.
- Choosing the sound setting that is already chosen saves nothing.
- A Tab held while a screen opens still hides the scoreboard when it is released, or it would stay over the next screen.
- Hidden screens stay in the page from its start, so tests count the visible ones.
- `scene.spec` and `realistic.spec` read the setup of a match from the champion screen of the pause, because the lists and links of the old result are gone.
- `expectUncut` waits until the board has followed the window.
- The menu with friends lies where it is drawn, and its ring covers the first two ability boxes. No ability can be cast while it is open.

**Deferred**
- The notice of a lost connection lies over an open menu, but no test proves it. `friends-and-room` replaces the notice and proves it there.
- After a match that could not load, its pause stays in the page, hidden and out of reach, until the page loads again.

**Not verified:** a Mac, a browser other than Chromium, browser zoom, a player.

**Measurements:** plan started 12:05 UTC, developer 12:05 to 12:59, review 13:00 to 13:18, fixes 13:18 to 13:23, full check 13:24 to 13:38 (865 s). Interruptions 0. Agent runs 2: developer Sonnet 5.6 (86 answers, 138,683 output tokens, 21,884,494 input tokens with 20,904,737 from the cache, peak input 364,772), reviewer Opus 5.6 (25 answers, 36,518 output tokens, 5,628,892 input tokens with 5,341,655 from the cache, peak input 287,189), both at medium effort. Review findings: 7 minor, of which 2 are fixed in the game, 4 as tests and 1 goes into the next plan. Scope changes none. Added lines: source 964 (1,259 removed), tests 1,464 (2,046 removed), documents 169 without this section.
