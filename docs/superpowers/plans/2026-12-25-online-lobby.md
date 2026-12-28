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

- [x] Failing tests first for each rule, plus: a `room` message that makes another player the host lets that player `set`; after `matchStart` a tick a minute later sends no `ping`.
- [x] Implement. Commit.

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

- [x] Failing tests first: `roomLink` with and without `server`; `copyText` with a clipboard, with a clipboard that refuses, without one, and when both fail.
- [x] Implement. Commit.

### Task 3: Into the match

**Files:** Modify `packages/client/src/main.ts`, `lobby-dom.ts` (`runOnline` resolves with `OnlineMatch`).

- `main.ts`: after `runOnline` it builds the page as today and calls `startOnline(page, match.transport, match.start, { onLeave })`. Everything between the message and `setHandlers` runs without a timer, a network request or a frame (`loadSettings` is a promise over `localStorage`), so no snapshot can arrive before its handler. Say so in one comment, and keep it so.
- `onLeave` opens the start of "Play with friends" again by loading the page with `roomSearch(location.search, '')`, or with `?online=1` when that is empty. `opensOnline` accepts that key.
- The lobby's root is emptied before the match draws.

- [x] Implement. Commit together with Task 4 when its test is the first to reach this code.

### Task 4: Two players, one match

**Files:** Modify `e2e/online.spec.ts`, `docs/architecture/online.md`, `client.md`, `testing.md`, `AGENTS.md` (screenshot list), the online design (section 5, if a rule above differs).

- [x] The spec, two pages against the real server:
  - The host picks Quillon and arena02. The guest sees the arena, picks Ysmeer and stays on team B. The guest has no settings buttons. Both press "Ready".
  - Both pages reach `data-phase="round"` on a canvas with `data-arena="arena02"`. The scoreboard has four lines. The HUD names each player's own champion's abilities. Holding W moves the host's own champion (`data-p0y`) on both pages, on the guest's page read through the champion's own hook.
  - Screenshot `online.png` of the guest's page.
  - Leave in the guest's menu shows the start of "Play with friends".
  - The room fits: for each of the nine champions, with the abilities open and closed, the panel stays inside 1280 x 720.
- [x] Look at screenshots of the lobby (host and guest, both middles) and of the match, and fix what is cut off, overlapping or unreadable.
- [x] Documents: only what this plan built.
- [x] Run lint, typecheck, `npx vitest run --project client --project repo`, then `e2e/online.spec.ts`, `e2e/select.spec.ts` and `e2e/menu.spec.ts`. Commit.

## Outcome

Built as planned, in four tasks. Two people pick team and champion in a room, the host sets the match, and it runs in both browsers from "Ready" to the result.

The review found no acceptance failure, no crash and no data loss, so nothing was changed after it.

**Checks** on 9691f87: every part of `npm run check` and the production build pass, with 5,725 unit tests (23 skipped), 225 asset tests (3 skipped) and 102 Playwright tests without a retry. Afterwards only this file changed. By hand, a whole match started from the room ended with "Victory 3 : 0" for the host and "Defeat 0 : 3" for the guest after about 88 s, without a page error. The developer and the reviewer each saw this once. A committed test for it comes with online-return.

**Rulings**
- A team size that not everyone fits into has its own sentence: "Not everyone fits into 2v2. Someone has to switch team, or leave and join again." The server's code `teamFull` stands for that and for a full team, so the flow remembers which request it sent last.
- While everyone is ready there is no sentence. Three or more people read as "Bo, Cem and Dee".
- The room hides the title "Play with friends" and keeps a fixed middle, so host, guests, 2v2, 3v3 and all nine ability panels fit 1280 x 720.
- The guest's page has no hook for another player's position. The browser test reads the host's walk from `data-anim0`.
- The browser test for two players was written after the code, so nobody has seen it fail for a missing match start.

**Moved into online-return**, which changes the same files: "Not ready" on the marked button reads like a state. A host who clicks the setting that is already chosen clears everyone's "ready". "Join this team" moves by 61 px when the host changes the team size.

**Deferred**
- Two clicks on different buttons within one round trip can undo the first, because each request starts from the last `room` message. The page then shows the true state, and one more click repairs it.
- Someone in seat 5 or 6 blocks 2v2 even when the teams would fit. The server never renumbers seats, and the sentence says what to do.

**Not verified:** 3v3 greyed out on an arena with two places a team, because every arena has three. Browsers other than headless Chromium, and a second computer. "Join this team", a change of host, a refusal on the page, "Select and copy" and Leave without `?server=` have no browser test. The reviewer tried each of them by script, and they worked.

**Measurements:** plan started 16:34 UTC, developer 16:34 to 16:49, review 16:50 to 16:56, check done 17:06. Interruptions 0. Agent runs 2: developer Sonnet 5.6 (39 answers, 72,898 output tokens, 7,415,125 input tokens with 7,156,621 from the cache, peak input 258,422), reviewer Opus 5.6 (9 answers, 19,475 output, 955,792 input with 824,881 from the cache), both at medium effort. Findings 2, both minor, fixed 0. Scope changes: one sentence. Added lines: source 675, tests 432, documents 167 (109 of them this plan).
