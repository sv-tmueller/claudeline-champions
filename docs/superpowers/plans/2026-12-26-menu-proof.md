# Menu proof implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: 3d87d237ec825b7bdfca801ce36378d6321907a0

**Goal:** Proof that the finished menus hold together: every control by keyboard, every window shape, every contrast, the hosted page. Nothing of the old look is left, and the architecture pages describe what is there.

**Architecture:** One browser spec opens every state of every screen in the real game and asks the same questions of each. Unit tests cover the contrast where the match shines through. The rest is removal and documents.

**Spec:** `docs/superpowers/specs/2026-12-25-new-menus.md`, and the milestone's own `Done means` in `docs/milestones/new-menus.md`.

## Done means

- With real key presses alone every control of every screen is reached, always with a visible focus.
- Every screen is whole and uncut in windows of 1280 × 720, 1920 × 1080, 1024 × 768, 1366 × 768, 2560 × 1080 and 900 × 1200.
- The page built by `npm run online` gets every font and picture from its own address, with the right type.
- No file, mark, style or sentence of the old screens is left, and `docs/architecture/` describes the new ones.

## Not now

New functions, a new look for the match display, fixes to anything outside the menus. What the walk finds beyond an acceptance failure, a crash or a loss of data goes to the lead as a list.

## Review focus

- The walk must fail when a control cannot be reached, not pass over it: prove it once with a control taken out of the order.
- Documents name only what exists: every file, mark and function in the changed sections is checked against the code.

### Task 1: The walk

**Files:** Create `e2e/menus.spec.ts`. Modify `e2e/support.ts`.

```ts
// e2e/support.ts
/** Presses Tab and the arrow keys only, and fails with the names of the controls it never reached or that showed no focus. */
export async function expectWalkable(page: Page): Promise<void>;
```

- Port `Menu-Mockups/source/reach.mjs`. A control is a visible, enabled button, link or field of the topmost open screen. It counts as focused only if an outline, a ring around the medallion or the line of the field is there, and if it lies uncovered inside the window.
- States: start; champions, over a pause, and from a room; numbers; settings before and in a match, while a key is asked for and refused; pause; the menu with friends; the result as victory, defeat and with friends; the form empty, with a code and with a sentence; the room as host and guest, in 2v2 and 3v3, with several networks and with the field for blocked copying. Those with friends in one test that starts one match, since a match costs the most here.
- [ ] `every control can be reached by keys alone`, `every screen fits every window` (the six sizes, with `expectUncut`), each over all states.
- [ ] Prove both once on a broken page: `tabindex="-1"` on "Settings" and a title made twice as long, set from the test. Commit.

### Task 2: Contrast over a match, and the hosted page

**Files:** Modify `packages/client/src/menus/contrast.test.ts`, `e2e/online.spec.ts` (the hosted test).

- [ ] Every text colour used over the see-through backdrop of pause, result and settings (`--behind`) has at least 4.5:1 with pure white and with pure black of the match behind it. Marks have 3:1.
- [ ] The menu with friends (`--live-near`, `--live-far`) shows the match on purpose. Its words stand on its solid disc, so the browser test that opens it checks that every word lies inside the disc.
- [ ] In the hosted test: each request of the start screen, the champion screen and the room answers 200 from the page's own host, `.webp`, `.woff2` and `.ttf` with their types. Commit.

### Task 3: Leftovers and documents

**Files:** `docs/architecture/client.md`, `testing.md`, `online.md`, `README.md`, `packages.md`, a new `docs/architecture/menus.md`, `docs/design/rules.md` (what it says about the select, the menu and the result), `docs/online-with-friends.md` (names of buttons), `AGENTS.md`.

- [ ] Search the repository for the old names (`select-dom`, `menu-dom`, `result-dom`, `lobby-dom`, `buildSelect`, `buildKitPanel`, `data-select`, `data-menu`, `data-result`, `data-lobby`, `#select`, `#menu`, `#result`, `#lobby`, `--select-`, `--menu-`, `--result-`, `--lobby-`, `data-current`) and for exports nobody imports. Remove what is left in code, styles and tests. Old plans, designs and reviews stay as they are.
- [ ] `menus.md`, at most 150 lines: the board and its scaling, the stack of screens with Escape and focus, the parts, the pictures and their command, settings, what is built when, how the menus and the match keep out of each other's keys, the marks for tests. The sections of `client.md` and `testing.md` about the old screens go, with one line that leads there.
- [ ] Every link between the documents works. Commit.

## Outcome

Built as planned, in three tasks. A real browser now goes through every state of every screen with Tab and the arrow keys alone and measures each in six window sizes. `docs/architecture/menus.md` describes the menus, and nothing of the old screens is left in code, styles, tests or the documents that are kept up to date. No colour had to change: every text over a match has at least 4.5:1 on pure white and pure black, every mark 3:1.

The developer's walk found nothing wrong with the menus, and the review no broken point under **Done means**. 26b9b82 fixes what the review and my own look at the tests found:
- **An invisible focus in the room.** The field for copying by hand kept the focus when the links of several networks took its place. The walk now also asks for a focus before any key, and failed there before.
- **A test that could fail by chance.** The menu with friends was walked in a match of one round, whose end closes the menu. The reviewer delayed the walk by 17 s, as on a computer about four times slower, and it failed. Now it has a match of its own on the real-time server, which lasts at least 47 s (150 matches played without a browser), and the page's clock stands while the menu is walked. Tried with the short match: with the clock running, its end closed the menu after 11 s; with the clock stopped, the menu was whole after 100 s.
- **A test tied to one outcome.** The match against bots had to end in a defeat, although nobody plays: with other champions and arenas 11 of 54 such matches end in a victory. Both are taken now.
- **Documents:** the scoreboard's place over the result, the rows of the key settings, wheel and zoom keys off under every screen, and two facts that had gone with the old text: the last setup is not stored, and a match that cannot load leads back to the champion screen.
- Every control must have a name, which was not asked before.

The first full check on that commit failed at one browser test from plan 2, `Start match is a link`: the tab that a click with Ctrl opens did not come. Repeated 30 times, it hung 5 times. The match did run in the lost tab, and a page without the game lost one of 120 tabs too, so Playwright loses them and players do not. 8dcc8f3 asks for the request of that tab, which came every time: 60 of 60 runs pass, and a game that catches the click itself still fails the test.

**"Done means" of the milestone**, tried by the reviewer in the running game with real key presses, against bots and with two windows: the start by keyboard alone, seven abilities and all numbers for all nine champions, key, volume and zoom in the match and after a reload, pause and result, a room for two that is still theirs after the match, and every sentence. All hold. The volume was read from its slider and not heard, and the several networks were simulated. A second match in the same room is played by `online.spec.ts`. Pictures of 33 states at both sizes were compared with the drawing in the four plans before. I also looked at seven screens at 900 x 1200, 1024 x 768 and 2560 x 1080: whole and in place. No request went to another address.

**Checks** on 8dcc8f3: `npm run check` and `npm run build` pass, that is lint, typecheck, 6,082 unit tests (23 skipped), 227 asset tests (3 skipped) and 169 browser tests, in 899 s. After that, dd5f223 changed only one time limit of a test and one sentence of a document, on the reviewer's word. Lint, typecheck and that test pass on it.

**Rulings**
- Three tests by kind of match instead of one for the keys and one for the sizes, so that no state is loaded twice. With friends there are two tests and two matches, not one: the menu needs a match that lasts, the results need one that ends soon.
- While a key is asked for, every key answers, so there is no walk there. The focus is checked as shown, and Tab is refused.
- `client.md` keeps three short sections on the menu, the result and the online screen, because other documents link to them.
- Comments and `tools/blender/README.md` that named the old screens were corrected too.

**Left alone:** the walk does not notice a control that is missing or disabled by mistake, a cover that takes no clicks, or an outline that is painted over. `testing.md` says so. None of these is in the game today, and other tests cover most of it.

**Not verified:** a Mac, a browser other than Chromium, browser zoom, a second computer, a browser that really blocks copying, a player.

**Try it** (Chrome, Edge or Safari; Firefox opens its own menu on Shift and right click)
1. `npm ci`, `npm run dev`, open http://127.0.0.1:5173. Without the mouse: "Play against bots", choose champion, arena, teams and bots, "Start match".
2. On the champion screen, open all seven abilities, then "All numbers". Is something missing that you need to choose?
3. On the start screen, "Settings": change a key, the volume and the zoom. Play a match. Reload the page. Is all of it still there?
4. In a match, Escape, "Change champion or arena", "Back". After the match, "Play again".
5. With a friend, `npm run online` and `docs/online-with-friends.md`: a room, both change champion, both ready, afterwards "Back to the lobby" and a second match. In that match, Escape: the menu lies over your first two ability boxes, as drawn. Does it bother you?
6. Type a wrong room code. Turn off a friend's Wi-Fi for a moment.

**Measurements:** plan started 15:07 UTC, developer 15:07 to 15:36, review 15:36 to 15:52, fixes 15:52 to 16:08, full check 16:08 to 16:23 with one failure, its cause and fix 16:23 to 16:35, full check again 16:35 to 16:50. Interruptions 0. Agent runs 2: developer Sonnet 5.6 (73 answers, 93,502 output tokens, 16,939,844 input tokens with 16,302,012 from the cache, peak input 359,325), reviewer Opus 5.6 (22 answers, 37,155 output tokens, 4,742,689 input tokens with 4,432,322 from the cache, peak input 310,325), both at medium effort. Review findings: 1 important for the tests and 3 minor for the documents, all fixed; 4 more from my own look and the full check, fixed. Scope changes none. Added lines: source 7, tests 491, docs 402 (500 removed).
