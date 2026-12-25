# Online connect implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: 6f6a926029eff36226b0988c2d4cde24842d275f

**Goal:** From the select screen or from a link, two browsers enter the same room on the game server and see each other. Every way this can fail ends in a sentence that says what to do.

**Architecture:** The rules live in three files without DOM: `net/session.ts` (one connection to a room), `online-flow.ts` (what the screen shows and what its buttons do) and `online-words.ts` (the sentences). `lobby-dom.ts` only draws the flow's view and passes clicks on. `socket-transport.ts` is the browser's `WebSocket` behind the existing `Transport`.

**Spec:** `docs/superpowers/specs/2026-12-25-online-friends.md`, on top of `2026-10-17-online-design.md` sections 4 to 6, 9 and 11.

## Done means

- The select screen has "Play with friends" next to Start. It opens a screen with a name, "Create a room", a code and "Join". The offline game starts as before.
- `?room=KQ7RM` opens that screen with the code filled in. `?server=ws://...` opens it too and chooses the server.
- Creating or joining shows the code and everyone in the room. Leaving returns to the screen, with name and code kept.
- Each case in the table of Task 3 shows its sentence.
- A player who only waits is never closed. One who is gone is closed after 6 s.

## Not now

Teams, champions, settings, ready, the start of a match and "Copy link" (plan online-lobby). Reload, retry and held seats (online-return): until then a lost connection returns to the screen with its sentence. The production page's own server and the `Origin` check (online-host).

## Review focus

- A connection that dies at any moment, before the welcome, in the room or while leaving, must end in one sentence and a usable form.
- Nothing after the end of a session may change the screen: no late message, no second end, no running timer.

## Global constraints

- No new dependency. `client` never imports `server`. `net/` has no DOM (`npm run typecheck` checks it), imports only the protocol, the sim's types and its own files, and takes time as `nowMs`.
- Names and codes go into the page with `textContent` or an input's `value`, never as HTML.
- A new stylesheet follows `select.css`: colours only as hex literals in the custom properties of its root, every size from its unit. It joins `SHEETS` in `hud-palette.test.ts`.
- The select panel stays within 720 px for all nine champions (`e2e/select.spec.ts`), so the new button goes into the row of Start.
- `PROTOCOL_VERSION` stays 1 in this plan.

### Task 1: The server notices who is gone

**Files:** Modify `packages/server/src/router.ts`, `src/index.ts`, `test/socket-client.ts`, `test/socket.test.ts`.

- `IDLE_MS = 6000`, new `PING_MS = 2000`, both exported. `RouterOptions.pingMs?: number`.
- Every `pingMs` the router sends a WebSocket ping (`ws.ping()`) to each open socket. A pong refreshes `client.timer` only when `client.room` is set, so it never extends the 5 s for the first message. `close()` stops the interval.
- `SocketClient.open(port, options?: { autoPong?: boolean })` passes `autoPong` to `ws`.

- [x] Failing tests first, in `socket.test.ts`:
  - `keeps a quiet socket that answers pings`: `{ idleMs: 600, pingMs: 150 }`. The host creates a room and sends nothing for 2 s. `closeCode` is null, and a `ping` message then gets its `pong`.
  - `closes a socket that goes silent after welcome, and the empty room ends its child`: the existing row, now with `autoPong: false`.
  - `a ping answer does not extend the time for the first message`: `{ firstMessageMs: 400, pingMs: 50 }`, no first message. Closes with 1008.
- [x] Run `npx vitest run --project server`: the first and third row fail for the stated reason. Implement. All pass. Commit.

### Task 2: The connection to a room

**Files:** Create `packages/client/src/net/session.ts` and `session.test.ts`.

```ts
export type Entry = { kind: 'create'; name: string } | { kind: 'join'; name: string; roomCode: string };
export type SessionEnd = { why: 'refused'; code: ErrorCode } | { why: 'unreachable' } | { why: 'lost' };
export interface SessionHandlers {
  /** The room as it is now, with every `room` message. */
  room(room: RoomMessage, welcome: WelcomeMessage): void;
  /** The server refused one request and the session goes on (`fatal: false`). */
  refused(code: ErrorCode): void;
  /** At most once, and no handler runs after it. Never after `leave`. */
  ended(end: SessionEnd): void;
}
export interface Session {
  send(message: SessionMessage): void;
  /** Call about once a second. */
  tick(nowMs: number): void;
  leave(): void;
}
export const ANSWER_LATE_MS = 8000;
export const PING_EVERY_MS = 5000;
export const PONG_LATE_MS = 6000;
export function openSession(transport: Transport, entry: Entry, handlers: SessionHandlers, nowMs: number): Session;
```

- On `open` it sends `createRoom` or `joinRoom` with `PROTOCOL_VERSION`. `closed` before `welcome` ends as `unreachable`, after it as `lost`. A fatal `error` ends as `refused`.
- A text that does not decode closes the transport: code `version` ends as `refused` with `version`, anything else like a closed connection.
- `tick`: no `welcome` within `ANSWER_LATE_MS` of the start ends as `unreachable`. In the room it sends a `ping` every `PING_EVERY_MS`, ids from 1. While one is unanswered it sends no other, and after `PONG_LATE_MS` without its `pong` it ends as `lost`. Measuring from the ping, not from the last tick, keeps a background tab alive whose timer runs once a minute.
- `leave` sends `leave` and closes. Ending always closes the transport and does not wait for its `closed`, which can take a browser a minute on a dead network.

- [x] Failing tests first, over `createFakeTransport`: one per rule above, plus:
  - `a tick a minute apart keeps the session when each ping was answered`.
  - `nothing reaches the handlers after the end`: after `lost`, after `refused` and after `leave`, a `room` message, a second `closed` and ticks for 60 s call nothing and send nothing.
- [x] Implement. `npm run typecheck` passes. Commit.

### Task 3: Address, socket and sentences

**Files:** Create `packages/client/src/online-address.ts`, `socket-transport.ts`, `online-words.ts` and a test for each.

```ts
// online-address.ts
export const DEV_SERVER = 'ws://127.0.0.1:8787';
export function serverAddress(location: { search: string; protocol: string; host: string }, dev: boolean): string | null;
export function opensOnline(search: string): boolean;             // a non-empty `server` or `room`
export function roomOf(search: string): string;                   // tidyCode of `room`, or ''
export function tidyCode(text: string): string;                   // upper case, no spaces, no hyphens
export function roomSearch(search: string, roomCode: string): string; // keeps `server`, sets `room`, drops the rest
// socket-transport.ts
export function createSocketTransport(url: string): Transport;
// online-words.ts
export function endSentence(end: SessionEnd, entry: Entry): string;
export function nameProblem(name: string): string | null;
export function codeProblem(code: string): string | null;
export const BAD_SERVER: string;
```

- `serverAddress`: a non-empty `?server=` must parse as a `ws:` or `wss:` URL, else null. Without it `DEV_SERVER` when `dev`, else the page's own host, `wss:` for an `https:` page and `ws:` otherwise.
- `roomSearch(search, '')` drops `room`, and gives `''` when nothing is left.
- `createSocketTransport`: `send` on a socket that is not open does nothing. A constructor that throws (the browser refuses the address) reports `closed` in a microtask. A frame that is not text is ignored.
- `nameProblem` and `codeProblem` ask the protocol's own rule through `decodeFirstMessage(encodeClientMessage(...))`, so there is no second copy of it.

| Case | Sentence |
| --- | --- |
| name empty | Enter a name first. |
| name refused by the protocol | A name has at most 16 characters. |
| code refused by the protocol | A room code has 5 letters and digits, like KQ7RM. |
| `BAD_SERVER` | The server address in this link is not valid. It has to start with ws:// or wss://. |
| `unreachable` | The game server does not answer. Check that it is running and that you are in the same network, then try again. |
| `lost` | The connection to the room is lost. Join again with the code KQ7RM. |
| `version` | This page is older than the game server. Reload the page. |
| `roomNotFound` | There is no room KQ7RM. Check the code, or ask for a new link. |
| `roomFull`, joining | Room KQ7RM is full. Ask the host to make a place free, or create your own room. |
| `roomFull`, creating | The game server has no space for another room. Try again later. |
| `matchRunning` | Room KQ7RM is in the middle of a match. Join when it is over. |
| any other code | The game server refused that. Reload the page and try again. |

`KQ7RM` stands for the room's code. Whoever created the room gets its code in `lost` too, so the flow passes a `join` entry with that code once it is known.

- [x] Failing tests first: a table for `serverAddress` (own host over http and https, dev, a valid and an invalid `?server=`, an empty one), one for `opensOnline`, `roomOf`, `tidyCode(' kq7-rm ')` and `roomSearch`, one for every sentence, and the socket over a stubbed `WebSocket` class.
- [x] Implement. Commit.

### Task 4: The screen

**Files:** Create `packages/client/src/online-flow.ts` with its test, `lobby-dom.ts` and `lobby.css`. Modify `select-dom.ts`, `select.css`, `main.ts`, `index.html` (`<div id="lobby"></div>` after `#select`), `hud-palette.test.ts`.

```ts
// online-flow.ts
export interface OnlineView {
  step: 'start' | 'busy' | 'room';
  message: string;                 // the sentence under the form, '' for none
  code: string;                    // what the code field holds
  room: RoomMessage | null;
  seat: number;                    // this player's seat in `room`, -1 outside
}
export interface OnlineFlowOptions {
  server: string | null;           // serverAddress
  code: string;                    // roomOf
  connect(url: string): Transport;
  now(): number;
  show(view: OnlineView): void;    // at the start and after every change
  rename(roomCode: string): void;  // the room the address should name, '' for none
}
export interface OnlineFlow { create(name: string): void; join(name: string, code: string): void; leave(): void; tick(): void }
export function createOnlineFlow(options: OnlineFlowOptions): OnlineFlow;
// lobby-dom.ts
export function runOnline(root: HTMLElement, options: Omit<OnlineFlowOptions, 'show'>): Promise<never>; // online-lobby lets it resolve with the match
// select-dom.ts
export function runSelect(...as today): Promise<'local' | 'online'>;
```

- The flow checks name and code before it connects, tidies the code, ignores `create` and `join` while busy or in a room, and shows `BAD_SERVER` at once when `server` is null. An end returns to `start` with its sentence and the code. `leave` returns to `start` with the code and no sentence. `rename` gets the code on entering, `''` on leaving, and nothing on a lost connection, so a reload still names the room.
- The screen: root `#lobby`, panel `data-lobby="panel"` with `data-step`. A form with labelled inputs `data-field="name"` (`autocomplete="nickname"`) and `data-field="code"`, buttons `data-action="create"` and `"join"`, a link `data-action="back"` to `?`, and `data-part="message"` with `role="status"`. In the room: `data-part="code"`, one `data-seat` line per human with name, "(you)" and "(host)", and `data-action="leave"`. Enter joins when the code field holds something, else it creates. With a code in the link the name field has the focus. The buttons are disabled while busy, and the message says "Connecting".
- `runOnline` ticks the flow once a second. A `room` message must not rebuild the inputs or move the focus.
- `select-dom.ts`: Start and the new `<button data-action="online">Play with friends</button>` share one row, `data-part="actions"`. The button empties the root and resolves with `'online'`, without touching the address.
- `main.ts`: `opensOnline(location.search)` is asked before `opensSelect`. Online runs before any renderer exists.

- [x] Failing tests first for the flow, over `createFakeTransport`: every rule above, a `create` that ends in the room with its code renamed, a double `create`, and an end while busy.
- [x] Implement. Commit.

### Task 5: Two browsers

**Files:** Create `e2e/online.spec.ts`. Modify `e2e/port.ts`, `tests/port.test.ts`, `playwright.config.ts`, `docs/superpowers/specs/2026-10-17-online-design.md`, `docs/architecture/online.md`, `client.md`, `testing.md`.

- `serverPort(port: number): number` in `e2e/port.ts`: `port + 3614`, or `port - 3614` above 65535, so 5173 gives 8787 and checkouts with their own `CLAUDELINE_PORT` do not meet. Failing unit test first.
- `playwright.config.ts`: `webServer` becomes a list: Vite as today, and `npm run server` with `PORT` and `port` set to it and the same `reuseExistingServer`.
- [x] The spec, with no canvas in any row:
  - From `/`, "Play with friends" opens the screen, and Back returns to the select.
  - One page creates a room under `?server=ws://127.0.0.1:<port>`. A second opens the first page's address, finds the code filled in and joins. Both show both names, and the right one "(you)" and "(host)". The guest leaves, and the host sees one name.
  - Three problems show their sentence: a code that no room has, a port where nothing listens (take a free one and close it again), and `?server=http://127.0.0.1`. The browser logs the refused connection as a console error, so only that line is allowed.
  - A name like `<b>Ada</b>` shows as typed.
- [x] Look at a screenshot of both steps at 1280 x 720 and fix what is cut off, overlapping or unreadable.
- [x] Documents: dated amendments in the online design for section 4 (the two defaults, the ping) and section 9 (address), and what the four architecture passages above say about the idle close, the missing lobby and the missing socket. Describe only what this plan built.
- [x] Run lint, typecheck, `npx vitest run --project client --project server --project repo`, then `e2e/online.spec.ts` and `e2e/select.spec.ts`. Commit.

## Outcome

Built as planned, in five tasks. A browser creates a room, or joins one by code or link, and everyone in it sees who is there.

| Finding of the review | Fix | Test, red before and green after |
|---|---|---|
| A player whose network dies kept the seat for 36 s, not 6 s. The idle timer closed the socket with a handshake that a dead network never answers, and `ws` waits 30 s for it | 7d0a053: the timer cuts the socket off (`router.ts`) | `socket.test.ts` "frees the seat of a player whose network died when the idle time is over" |

**Checks** on 7d0a053: every part of `npm run check` and the production build pass, with 5,699 unit tests (23 skipped), 225 asset tests (3 skipped) and 101 Playwright tests without a retry. The parts ran side by side, Playwright alone. Afterwards only this file changed.

**Rulings**
- A connection that dies after `welcome` and before the first `room` message has no code to name. The sentence is then only "The connection to the room is lost."
- `roomNotFound` and `matchRunning` on a create cannot happen and get the general sentence.
- The code field is written only when the code of the flow changes, so what someone types stays.
- Enter in the form joins when the code field holds something, else it creates.
- Two sentences in `docs/architecture/README.md` and `packages.md` that this plan made wrong were corrected too.

**Measured for the whole milestone:** a key press moves the player's own champion about 0.15 s later online than offline (median 166 ms against 11 ms, 20 presses each, both on one computer). Thomas had been told about 0.1 s and has the corrected number. The distance to a friend comes on top.

**Deferred:** the focus when a room opens (online-lobby). A round trip number in the HUD, which the older online design mentions and the approved one does not list. Enter that confirms a Japanese or Chinese input also submits the form. A pasted name with a control character gets the sentence about 16 characters.

**Not verified:** a second computer, a real background tab, a page served over https, and the server address of a built page (online-host tests it).

**Measurements:** approved 15:54 UTC, plan started 15:55, developer 15:59 to 16:10, review 16:13 to 16:16, fix 16:20, check done 16:31. Interruptions 0. Agent runs 2: developer Sonnet 5.6 (30 answers, 51,068 output tokens, 4,140,017 input tokens with 3,929,750 from the cache, peak input 210,207), reviewer Opus 5.6 (5 answers, 11,396 output, 382,919 input with 289,841 from the cache), both at medium effort. Findings 1, fixed 1. Scope changes 0. Added lines: source 636, tests 823, documents 342 (269 of them the milestone, the design and this plan).
