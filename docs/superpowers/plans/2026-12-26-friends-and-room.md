# Friends and room implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: 1587db2ad07110ec42ab24ec3004c561c7bb12e7

**Goal:** "Play with friends" and the room in the new look, with the champion choice from the room, a link for every network, and the lost connection. Today's lobby is gone.

**Architecture:** `online-flow.ts`, `lobby-link.ts`, `online-lost.ts` and the session stay as they are. `menus/online.ts` runs the flow and passes its view to two screens that are built once and then only written over. The champion screen gets a second form without a setup.

**Spec:** `docs/superpowers/specs/2026-12-25-new-menus.md`. The drawing decides look and words: `claudeline-alpha-assessment/Menu-Mockups/site/`, in `d.js` the functions `friends`, `windows`, `FRIENDS`, `lobby`, `team`, `seat`, `gauge`, `waiting`, the `lost` part of `result`, and their rules in `d.css`.

## Done means

- With a friend you create a room, both change champion there, the ring fills piece by piece, and the match starts. Afterwards both are back in the same room.
- The link is copied with one click. Several networks show one link each, more than three scroll. Without a network the room says so, and a browser that blocks copying shows the link as selected text.
- Guests see the arena, teams and bots of the host dimmed, and who chooses them.
- Wrong code, no server, a full or closed room, someone away and a lost connection each show today's sentence.
- The room stays until the match shows its first picture.
- `lobby-dom.ts`, `lobby.css`, `#lobby` and `buildKitPanel` are gone.

## Not now

Any change to `protocol`, `server`, rooms or messages. Remembering a name or a champion. Kicking players. The architecture pages (menu-proof).

## Review focus

- Names and codes from other players are written as text, never as page code, also in labels and sentences.
- A message from the room must never take the focus or a click away, and no broken connection may leave a screen without a way on.

## Global constraints

- No new dependency, no `innerHTML`, colours only as custom properties of `#menus`, as in menu-base.
- Screens: `friends`, `room`. Marks keep their names: `data-field` `name`, `code`, `link`, `data-action` `create`, `join`, `back`, `copy`, `ready`, `leave`, `data-team="A|B"`, `data-place`, `data-free`, and `data-part` `name`, `tags`, `champion`, `state`, `code`, `message`. New: `data-action` `change`, `switch`, `take`, and `data-lit="true|false"` with `data-seat` on the pieces of the ring.
- The sentences of `online-words.ts` stay word for word, except what a room waits for.

### Task 1: Play with friends, and the room

**Files:** Create `menus/online.ts`, `menus/friends.ts`, `menus/friends.css`, `menus/room.ts`, `menus/room.css`. Modify `online-words.ts` and its test, `menus/parts.ts`, `main.ts`, `e2e/online.spec.ts`.

```ts
// menus/online.ts
export interface OnlineScreensOptions extends Omit<OnlineFlowOptions, 'show' | 'started'> {
  kits: readonly KitDef[];
  settings: PlayerSettings;
  /** The figure beside the form. */
  champion: string;
  /** Where the page is opened as this computer: the addresses a friend can open. */
  addresses?: () => Promise<string[]>;
  /** Back from the form. */
  back(): void;
}
/** Resolves once the server starts a match: the connection is the match's from there. The screens stay, resting, until `remove`. */
export function runOnline(screens: Screens, options: OnlineScreensOptions): Promise<{ match: OnlineMatch; remove(): void }>;

// menus/friends.ts
export function addFriends(screens: Screens, champion: string, actions: {
  create(name: string): void; join(name: string, code: string): void; back(): void;
}): { screen: Screen; update(view: OnlineView): void };

// menus/room.ts
export function addRoom(screens: Screens, actions: {
  change(): void; switchTeam(): void; set(change: Partial<RoomSettings>): void; ready(on: boolean): void; leave(): void;
}): { screen: Screen; update(view: OnlineView): void; links(links: readonly string[], note: string): void };
```

- **Form:** Five windows show what is typed. The field takes a pasted code with spaces or small letters (`tidyCode`) and keeps five characters. Enter in a field creates a room while the code is empty, else it joins, and that button is the filled one. While the flow is busy the two buttons are `aria-disabled` and keep the focus. The page of a link starts with its code, the focus on the name, and "You opened the link to this room. Enter your name and join." Back and Escape load the bare path, as today's link does.
- **Room:** West is team A, East is team B. The own team has the circle and the ally colour, the other the diamond and the enemy colour. Seats in the order of the server, then "Free place" with "A bot plays here". States `Ready`, `Choosing`, `Away`, tags `(you, host)`, `(you)`, `(host)`.
- **Ring:** one piece per place, East clockwise from the top, West counter-clockwise. Lit for a ready player and for a free place.
- **Sentences** (`roomSentence`): "Choose your champion, then press Ready.", "Waiting for Bo.", "Waiting for Bo and Cem.", "Waiting for 3 players." from three on, "Everyone is ready.". A message of the flow takes their place.
- **Own seat:** "Change champion" and "Switch team" stand at it and move with it, and keep the focus when they move. "Switch team" sends the champion to the other team, and a full one answers with today's sentence.
- **Setup:** `addChoices` with the arenas of the server, which are known with the first view of a room. The group is built then, and again only if that list changes. It shows what the server has, not what was clicked. For guests it is disabled and dimmed, with "Ada chooses these.". An arena without a picture here shows its name.
- **Ready** reads "Not ready" once pressed, with `aria-pressed`. Escape does nothing in a room. Leave returns to the form, as today.
- A room opens with the focus on "Copy link" for the host and on "Change champion" for a guest.

- [ ] Failing tests first: `online-words.test.ts` with the new sentences and states. Adapt `online.spec.ts` to the new screens without changing what it proves.
- [ ] New browser tests in `online.spec.ts`:
  - `the room fits full of long names`: 3v3 with six names of sixteen wide letters, filled by `net/session.ts` over `ws` from the test, not by six browsers. `expectUncut` at 1280 × 720 and 1920 × 1080, own side West and East. Screenshots `room.png`, `room-1080.png`, `friends.png`.
  - `a guest sees the setup, the host changes it`: dimmed and disabled for the guest, "Ada chooses these.", and the pieces of the ring light up on both pages as each presses Ready.
  - `the keyboard alone leads into a room and through it`: name, code, join, change team, Ready, Not ready, Leave. Escape stays in the room.
- [ ] Implement. Commit.

### Task 2: Champion, links and copying

**Files:** Modify `menus/champions.ts`, `menus/champions.css`, `menus/online.ts`, `menus/room.ts`, `menus/room.css`, `e2e/online.spec.ts`.

```ts
// menus/champions.ts: a setup, or a room
export type ChampionScreenOptions = { kits: readonly KitDef[]; bindings: Bindings } & (
  | { arenas: ...; launch: Launch; start?(launch: Launch): void; back?(launch: Launch): void }
  | { /** The champion of the place in the room. */ champion: string; take(champion: string): void; back?(): void }
);
```

- "Change champion" takes back an own Ready first, then opens the screen with the champions the server offers. Instead of the setup it says "Your place in the room is kept. The match cannot start while you choose.", with "Take Ysmeer". Taking sends the pick and closes the screen, with the focus back on "Change champion".
- It closes by itself when the match starts, when the room is left behind or when the connection breaks.
- **Links** as in `friendLinks`: one is "Copy link", several are "Copy the link for your network" with one button each that shows the address, three in sight and the others by scrolling. No network shows its note. A copied one says "Link copied" for two seconds.
- `copyText` gets a real field that is in the page. If both ways fail, the field is shown with the link selected and "This browser blocks copying. Copy the link by hand."

- [ ] Failing browser tests first:
  - `both change champion in the room`: a ready guest opens the screen, and the host reads `Choosing`. The host sees Ysmeer only after "Take Ysmeer". Back changes nothing. `expectUncut` for all nine champions.
  - `a match that starts meanwhile closes the champion screen`: the guest's "not ready" is held back with `routeWebSocket`, the host presses Ready. The guest plays the champion they had. This takes the place of the start in the test that plays a match.
  - `a connection that breaks closes the champion screen`: through the relay, with today's sentence, and back in the room after `restore`.
  - `shows one link for each network`: the hosted page with four addresses, three in sight, the last one reached by keyboard and copied. With none, the note.
  - `shows the link when the browser blocks copying`: without `navigator.clipboard` and with `execCommand` false, the field is visible and its text selected.
- [ ] Implement. Commit.

### Task 3: Into the match, and a lost connection

**Files:** Create `menus/lost.ts`. Modify `main.ts`, `index.html`, `kit-panel.ts` and its test, `hud-palette.test.ts`, `AGENTS.md` (screenshots), `e2e/online.spec.ts`, `e2e/support.ts`. Delete `lobby-dom.ts`, `lobby.css`.

```ts
// menus/lost.ts
/** One plate over everything. It takes no click, so what is open keeps working. The returned function writes the sentence. */
export function showLost(menus: HTMLElement): (sentence: string) => void;
```

- The plate is no screen: `page.top()` does not know it. It also lies over a screen that opens after it, although an opening screen becomes the last child of `#menus`.

- `main.ts` calls `remove` when `startOnline` has drawn its first picture. The rule stands that nothing waits between `matchStart` and the handlers of `startOnline`.
- If `startOnline` fails, the error reaches the console and the plate says "The match did not load. Reload the page to try again."

- [ ] Failing browser tests first, in the tests that already start a match: the room is visible and takes no click until the first picture, and then no screen is left. The plate shows today's sentence over the running match, and is gone after `restore`. The menu with friends, its settings and "Abilities" work under it, both one that was open when the connection broke and one that opens afterwards, and the plate lies on top of each: `elementFromPoint` in its middle finds it while the test lets it take the pointer.
- [ ] Implement, delete the old lobby and everything only it used.
- [ ] Look at the screenshots beside the drawing (`friends` and `lobby` at 1280 × 720).
- [ ] Unit tests, lint and typecheck pass, and `npx playwright test start.spec champions.spec settings.spec online.spec`. Commit.

## Outcome

Built as planned, in three tasks. "Play with friends", the room, the champion screen over it and the notice of a lost connection have the new look. `lobby-dom.ts`, `lobby.css`, `#lobby` and `buildKitPanel` are gone.

**Beside the drawing**, with the same content on a plain background at 1280 × 720, 14 states: the form looks the same, except that only one of its two buttons is filled (see the rulings). The room looks the same. With several networks, a blocked copy or no network, the sentence in the ring stands 6 to 12 px lower, and without a network "Copy link" is 6 px flatter. The names in 3v3 were smaller than drawn. They now have the drawn size, and a full room of long names still fits.

The review found one thing under **Done means** that did not hold, and six minor ones. 3de9533 fixes what a player can meet:
- **A match could start while the champion screen was open.** "Change champion" took a Ready back only when the server had already answered it. `both change champion in the room` failed before.
- **A page that came back into a running match showed the room** and asked for a champion, although nothing in it could be pressed. Now the form says "Back to room …" until the match shows. `a reload and a cut connection lead back into the running match` failed before.
- **A bad server address in the link** was explained only until a code was typed. Now every try brings the sentence back.
- **A correction of the room code changed another letter** than the marked window showed. Now it takes the last letter, where the mark is. `a code no room has, a server that is not there and a bad address each show their sentence` failed before for both.

The same commit adds proofs to the tests alone: the ring in the order of the places, colour and sign of both teams, a player who is away dimmed, refusals in the warning colour, a code typed while the page connects, the field of a blocked copy that goes with its link, and a second tab that takes the seat in a match for good.

Twelve places were broken on purpose afterwards, one at a time, and the tests noticed each.

**Checks** on 3de9533: `npm run check` and `npm run build` pass, that is lint, typecheck, 6,065 unit tests (23 skipped), 227 asset tests (3 skipped) and 166 browser tests, in 882 s.

**Rulings**
- The page of a link keeps the drawing's sentence "You opened the link to this room. Enter your name and join." The sentence "The match did not load. Reload the page to try again." is new, since none was approved.
- The room opens with the focus on "Copy link" for the host and on "Change champion" for a guest, as before, not on Ready.
- One button of the form is filled at a time: the one that Enter presses.
- A long name takes a second line. The drawing cuts it.
- The code field takes what is pasted and keeps the first five characters without spaces.
- After a blocked copy with one network the button goes and the selected link stays, as drawn.
- The notice of a lost connection dims the match, as drawn, and lies over everything but the scoreboard while Tab is held.
- Reading the abilities in the room takes the own Ready back, because the champion screen does it.

**Deferred**, in `docs/later.md` as well
- When the own place moves up between press and release, that click on "Change champion" or "Switch team" is lost. The next one works.
- With several networks, a blocked copy and two very long names at once, the sentence in the ring runs over its edge.
- A player whose match did not load stands still for the others until the page is loaded again.

**Not verified:** a Mac, a browser other than Chromium, browser zoom, a second computer, a browser that really blocks copying, a player.

**Measurements:** plan started 13:42 UTC, developer 13:42 to 14:19, review 14:19 to 14:37, fixes 14:37 to 14:48, full check 14:48 to 15:03. Interruptions 0. Agent runs 2: developer Sonnet 5.6 (60 answers, 107,623 output tokens, 15,752,614 input tokens with 15,409,002 from the cache, peak input 343,488), reviewer Opus 5.6 (17 answers, 33,266 output tokens, 3,058,124 input tokens with 2,816,326 from the cache, peak input 241,764), both at medium effort. Review findings: 1 important and 6 minor, of which 4 are fixed in the game, 1 as tests and 2 deferred. Scope changes none. Added lines: source 1,253 (938 removed), tests 692 (104 removed), documents 128, most of them this plan, without this section.
