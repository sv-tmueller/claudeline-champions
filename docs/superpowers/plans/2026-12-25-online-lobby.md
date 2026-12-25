# Online lobby implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: 780700bba475c5adfb5b48c8f6ee187130eb2597

**Goal:** Everyone in a room picks a team and a champion, the host picks the match, and when all are ready the match starts in every browser and runs to its result.

**Architecture:** The flow of plan online-connect gains the three lobby requests and hands the open connection over when the server starts the match. `lobby-dom.ts` draws the room from the server's last `room` message and keeps no choice of its own, so what a player sees is what the server has. `main.ts` then starts `startOnline` over that connection.

**Spec:** `docs/superpowers/specs/2026-12-25-online-friends.md` (Lobby), on top of `2026-10-17-online-design.md` section 5.

## Done means

- The room shows its code, a link with "Copy link", both teams with their places, and who is ready. Free places say that a bot plays there.
- Everyone changes their own team and champion, and reads the same ability texts as offline.
- The host changes arena, team size and difficulty. The others see each change and cannot make one.
- When everyone is ready the match starts for all, with the right champion and team on each screen, and runs to Victory or Defeat.
- Leave in the match menu returns to the start of "Play with friends".
- The whole room fits 1280 x 720 for all nine champions.

## Not now

What follows the result ("Back to the lobby"), reload, retry, held seats and "away" (plan online-return). Fog (online-fog-server, online-fog-view). Links for other networks (online-host). A ping number, chat, removing a player.

## Review focus

- No message between `matchStart` and the first frame may get lost, and the lobby must not touch the connection after it.
- A `room` message at any moment (someone joins, leaves, changes the match) must not lose a click, move the focus or show a choice the server does not have.

## Global constraints

- `net/` stays without DOM. Names go into the page with `textContent`.
- The stylesheet rules of plan online-connect hold for `lobby.css`.
- The heap probe's counted files do not change, and nothing of the lobby runs in a frame.
- `PROTOCOL_VERSION` stays 1. The server does not change in this plan.

### Task 1: The lobby requests and the start

**Files:** Modify `packages/client/src/net/session.ts`, `online-flow.ts`, `online-words.ts` and their tests.

```ts
// session.ts
interface SessionHandlers { /* as before */ matchStart(message: MatchStartMessage): void } // once, and no handler runs after it
// online-flow.ts
export interface OnlineMatch { transport: Transport; start: MatchStartMessage }
interface OnlineView { /* as before */ roster: readonly string[]; arenas: readonly ArenaListing[] } // from `welcome`, empty outside a room
interface OnlineFlowOptions { /* as before */ started(match: OnlineMatch): void }
interface OnlineFlow { /* as before */ pick(team: TeamId, championId: string): void; set(change: Partial<RoomSettings>): void; ready(on: boolean): void }
// online-words.ts
export const TEAM_FULL = 'That team is full.';
export function roomSentence(room: RoomMessage, seat: number): string;
```

- `pick` sends `select`, `set` sends the room's settings with the change, `ready` sends `ready`. All three do nothing outside a room. `set` does nothing for a player who is not the host. An arena whose `maxTeamSize` is 2 also sets the team size to 2.
- A refusal shows its sentence until the next `room` message: `teamFull` gives `TEAM_FULL`, anything else the general sentence.
- `roomSentence`: not ready, "Pick a team and a champion. The match starts when everyone is ready." Ready, "Waiting for Bo." or "Waiting for Bo and Cem.", naming the humans who are not ready, in seat order.
- `matchStart` ends the session without closing: no more ticks, no `ended`, and `started` gets the transport and the message in the same task the message arrived in.

- [ ] Failing tests first for each rule, plus: a `room` message that makes another player the host lets that player `set`; after `matchStart` a tick a minute later sends no `ping`.
- [ ] Implement. Commit.

### Task 2: The room

**Files:** Modify `packages/client/src/lobby-dom.ts`, `lobby.css`. Create `lobby-link.ts` and its test.

- Order on the panel: code and link, the champion row, then either the match (teams and settings) or the abilities of the picked champion, then the sentence, "Ready" and "Leave". Two buttons switch the middle, `data-action="show-match"` and `"show-abilities"`. The full ability panel is up to 410 px tall, so both together do not fit 720 px.
- Teams: `data-team="A"` and `"B"`, one `data-place` line per place of the team size. A human shows name, "(you)", "(host)", the champion's name and "ready" or "not ready". A free place shows "Bot". A button `data-action="join-a"` or `"join-b"` stands in the other team while it has a free place.
- Champions: a button per `roster` id, `data-champion`, `data-current` on the picked one, names from `championName`. The abilities are `buildKitPanel` over the kits `main.ts` already loads.
- Settings: arena, team size and difficulty with the same `data-arena-id`, `data-team-size`, `data-difficulty` and `data-current` as the select. Buttons for the host, plain text for the others. 3v3 is greyed on an arena without three places a team.
- "Ready" turns into "Not ready" while the player is ready (`data-action="ready"`, `data-current`).
- The link: a read-only field with `roomLink(location, code)` and "Copy link", which says "Copied" for 2 s.

```ts
// lobby-link.ts
export function roomLink(location: { origin: string; pathname: string; search: string }, roomCode: string): string;
/** Copies through the clipboard, or from the selected field where the browser has none (a plain http address). True when it worked. */
export function copyText(text: string, field: HTMLInputElement): Promise<boolean>;
```

- When copying fails the field stays selected and the button says "Select and copy".
- A `room` message rebuilds only what changed. The focused button keeps the focus, found again by its hook. When the room opens, the focus goes to "Copy link" for the host and to the picked champion for the others.

- [ ] Failing tests first: `roomLink` with and without `server`; `copyText` with a clipboard, with a clipboard that refuses, without one, and when both fail.
- [ ] Implement. Commit.

### Task 3: Into the match

**Files:** Modify `packages/client/src/main.ts`, `lobby-dom.ts` (`runOnline` resolves with `OnlineMatch`).

- `main.ts`: after `runOnline` it builds the page as today and calls `startOnline(page, match.transport, match.start, { onLeave })`. Everything between the message and `setHandlers` runs without a timer, a network request or a frame (`loadSettings` is a promise over `localStorage`), so no snapshot can arrive before its handler. Say so in one comment, and keep it so.
- `onLeave` opens the start of "Play with friends" again by loading the page with `roomSearch(location.search, '')`, or with `?online=1` when that is empty. `opensOnline` accepts that key.
- The lobby's root is emptied before the match draws.

- [ ] Implement. Commit together with Task 4 when its test is the first to reach this code.

### Task 4: Two players, one match

**Files:** Modify `e2e/online.spec.ts`, `docs/architecture/online.md`, `client.md`, `testing.md`, `AGENTS.md` (screenshot list), the online design (section 5, if a rule above differs).

- [ ] The spec, two pages against the real server:
  - The host picks Quillon and arena02. The guest sees the arena, picks Ysmeer and stays on team B. The guest has no settings buttons. Both press "Ready".
  - Both pages reach `data-phase="round"` on a canvas with `data-arena="arena02"`. The scoreboard has four lines. The HUD names each player's own champion's abilities. Holding W moves the host's own champion (`data-p0y`) on both pages, on the guest's page read through the champion's own hook.
  - Screenshot `online.png` of the guest's page.
  - Leave in the guest's menu shows the start of "Play with friends".
  - The room fits: for each of the nine champions, with the abilities open and closed, the panel stays inside 1280 x 720.
- [ ] Look at screenshots of the lobby (host and guest, both middles) and of the match, and fix what is cut off, overlapping or unreadable.
- [ ] Documents: only what this plan built.
- [ ] Run lint, typecheck, `npx vitest run --project client --project repo`, then `e2e/online.spec.ts`, `e2e/select.spec.ts` and `e2e/menu.spec.ts`. Commit.
