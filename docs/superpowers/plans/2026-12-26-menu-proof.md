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
