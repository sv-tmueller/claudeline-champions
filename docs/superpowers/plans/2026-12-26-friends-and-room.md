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
