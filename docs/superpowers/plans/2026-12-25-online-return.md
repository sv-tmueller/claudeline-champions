# Online return implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: 05d2368825ad1f13ca7c343067f3752df1db8f4a

**Goal:** Nobody loses their place by accident. A reload, a dead connection and the end of a match all lead back to the same place in the same room.

**Architecture:** The server keeps a human's seat for a while after the socket is gone, and `reconnect` puts a new socket on it. The browser tab remembers the token. Every way back is one path: open the page, send `reconnect`, and go where the server says, into the lobby or into the running match. A running match in the page is never taken apart. The page waits until the server answers and then loads itself again.

**Spec:** `docs/superpowers/specs/2026-12-25-online-friends.md` (Approaches, After the match, Lost connection, and the table), on top of `2026-10-17-online-design.md` section 10.

## Done means

- F5 in the lobby or in a match brings the player back to the same seat, with team and champion kept.
- In a match the champion of an absent player stands still for 10 s, then a bot plays, and the returning player gets the champion back with the first key press.
- After a reload in a match the scoreboard, the energy orb and the fallen champions are as on the other pages.
- In the lobby and after a match the seat is kept for 10 s, not ready. Then it is free.
- The page says when the connection is lost and tries for 60 s.
- "Back to the lobby" on the result leads to the same room, and a second match can start.
- A second tab takes the seat over, and the first one says so and stops.
- A champion whose player sends nothing for 0.5 s stands still.
- A room ends when nobody is left: at once when the last one pressed Leave, 10 s after the last connection was lost in the lobby, 60 s in a match.

## Not now

Prediction, a ping number, joining a running match with a new seat, removing a player, a longer hold for a friend whose computer restarts.

## Review focus

- Any order of leaving, reloading, returning, the end of a match and the end of the hold must leave a room that plays on, starts or ends, and never one that hangs.
- A returned player's inputs, counted from 0 again, must reach the champion, and the stand-in bot must stop in the same tick.

## Global constraints

- `Room` takes its time from the injected `now()` only and calls no timer.
- `PROTOCOL_VERSION` becomes 2 here, because `matchStart` gains two fields. The fog plans change what the messages may hold and keep the 2.
- The server suite must not get slower by more than 5 s in total: tests that end by closing sockets send `leave` first or use a short hold.

### Task 1: The server keeps the seat

**Files:** Modify `packages/protocol/src/constants.ts`, `messages.ts`, `codec.ts` with their tests and samples, `packages/server/src/room.ts`, `lobby.ts`, `room-child.ts`, `input-queue.ts`, `index.ts` and the tests that state the old rule (`room.test.ts`: the rows on a closed socket, `bad-messages.test.ts`: the reconnect row, `socket.test.ts`: the token row, the idle row and `afterEach`).

- `HOLD_MS = 10_000`, `EMPTY_MATCH_MS = 60_000`, both exported, `RoomOptions.holdMs?` and `emptyMatchMs?`. Both are measured with `now()`.
- `LobbySeat.awaySince: number | null`. `closed(conn)`: `conn` null, `ready` false, `awaySince = now()`, `room` to the others. In a match the queue and the pending batches are dropped as today.
- `Room.waiting: boolean`: a match runs or a seat is held. `room-child.ts` runs its timer while `waiting`.
- `wake()` first settles the absent, then steps:
  - lobby, away for `HOLD_MS`: the seat is freed as `leave` does (host moves, `room`, start if the rest is ready, `empty()` when nobody is left).
  - match, away for `HOLD_MS`: `createBot(id, difficulty, seed * 100 + id)` plays the champion. The seat stays the human's (`kind: 'human'`, `connected: false`).
  - match, no human connected for `EMPTY_MATCH_MS`: the match is dropped, every seat is freed, `empty()`. When the last human seat of a match leaves for good, that happens at once, because nobody can come back.
- `reconnect`: the human seat with this token, else a fatal `badToken`. A seat whose socket is still open gives the old one a fatal `badToken` and closes it. Then `welcome` with the same token and seat, and `room` to everyone. In a match also: the stand-in bot goes, the queue is reset, then `matchStart` with the seat's champion id and at once one snapshot without events. What happened before it is in the state and in the counts.
- `MatchStartMessage` gains `kills: number[]` and `deaths: number[]`, one entry per champion id, zeros at the start of a match. The room counts them from the `death` events by the rule of `CombatFeedback.tally`: a kill only for another champion. The decoder wants whole numbers from 0 and one entry per player of the config.
- `endMatch`: absent humans keep their seat, and their hold starts anew.
- `leave` frees the seat at once and its token dies. In a match a bot takes it for good, as today. The twentieth bad message counts as `leave`.
- `InputQueue.take` repeats the last input for at most `REPEAT_TICKS = 30` takes in a row, then gives undefined until the next input.

- [x] Failing tests first, on the loopback harness with its manual clock. One per rule above, plus:
  - `a player who returns after the bot plays from input 0 on`: the bot's champion moves, the player returns, sends tick 0 and moves the champion in that tick. `ack` goes from -1 to 0.
  - `the counts of a player who returns`: equal to a count over all events the observer saw, also when a champion dies in the very tick before the return, and that death does not come again as an event.
  - `everyone reloads at once in the lobby and in a match`: all close in the same millisecond, all return, nobody lost a seat, the host is the same.
  - `the hold ends while the others are ready`: the match starts without the absent one.
  - `the match ends while someone is away`: 9 s later they return into the lobby, 11 s later the seat is free.
  - `the hold of a lobby seat ends in a forked child`: over real sockets with a short hold, the child exits.
- [x] Implement. `npx vitest run --project server` passes. Commit.

### Task 2: The tab remembers

**Files:** Create `packages/client/src/online-seat.ts` and its test. Modify `net/session.ts`, `online-flow.ts`, `online-words.ts`, `lobby-dom.ts`, `lobby.css`, `main.ts` and their tests.

```ts
// online-seat.ts, over sessionStorage. A storage that is missing or throws behaves like an empty one.
export interface SeatStore { load(server: string, roomCode: string): string | null; save(server: string, token: string): void; forget(): void }
export function createSeatStore(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined): SeatStore;
// session.ts
export type Entry = /* as before */ | { kind: 'return'; token: string };
// online-flow.ts
interface OnlineFlowOptions { /* as before */ seats: SeatStore }
```

- One key, `claudeline-champions.seat`, holds the server and the token. `load` gives the token only for this server and this room. An empty `roomCode` matches any room, for a page opened without a code.
- `welcome` saves. `leave`, `badToken` and `roomNotFound` forget.
- The room shows "away" for a human who is not connected (`connected: false`), and `roomSentence` names them like any other who is not ready.
- Three small things left from the plan before: "Ready" keeps its text while the player is ready, and only `data-current` shows it ("Not ready" on a marked button reads like a state). `set` sends nothing when arena, team size and difficulty stay the same, because the server clears every ready flag on any settings. `[data-part='places']` keeps the height of three places, so "Join this team" does not move when the host changes the team size.
- The flow starts with `return` when the store has a seat for the address, and shows "Back to room KQ7RM". A link to another room wins over the remembered seat.
- A lost connection in the lobby shows "The connection is lost. Trying again." and returns after 0.5, 1, 2, 4, 4 ... s for at most 60 s from the loss, then ends with the `lost` sentence and the form. `unreachable` during these tries is one more failed try.
- Sentences: `badToken` after a `return`, "Your place in room KQ7RM is gone. Join again." `badToken` in the room, "You opened this room in another tab. Go on there." `roomNotFound` after a `return`, "Room KQ7RM is closed. Create a new one."

- [x] Failing tests first for each rule, the store over a fake storage, and the flow with a manual clock. Implement. Commit.

### Task 3: Out of the match and back

**Files:** Modify `packages/client/src/online-start.ts`, `feedback.ts`, `result-dom.ts`, `result.css`, `match-scene.ts` only if a handle is missing, `main.ts` and their tests. Create `net/link-watch.ts` and its test.

```ts
// link-watch.ts: is the match still connected? No timer of its own.
export const SNAPSHOT_LATE_MS = 4000;
export function createLinkWatch(nowMs: number): { heard(nowMs: number): void; closed(): void; lost(nowMs: number): boolean };
// online-start.ts
interface OnlineStartOptions { onLeave(): void; /** The connection is gone, or the seat went to another tab. Once. */ onLost(why: 'lost' | 'elsewhere'): void }
// feedback.ts, CombatFeedback: what a page learns from events and one that starts in the middle of a match has missed
resume(state: GameState, kills: readonly number[], deaths: readonly number[]): void;
resumeChampion(tick: number, champion: ChampionState): void;
```

- `online-start.ts` calls `resume` once, when it shows the first pair, before the scoreboard is written. It takes over the counts, sets the orb to warning or up from `match` (`phase`, `phaseTicks`, `orb.taken`) and calls `resumeChampion` for everyone: dead, the Death clip without a line, a count or a sound. `dash` set or not, `dash(tick, id, 1 or 0)`. A running wind-up, its cast clip. At the start of a match all of that changes nothing.
- The match is lost when the socket closes or no message came for `SNAPSHOT_LATE_MS`, checked once a second by a timer and not by the frame loop, which stops in a hidden tab. After `matchEnd` the watch stops: the server sends no snapshots in the lobby.
- `onLost('lost')`: `main.ts` shows `data-lobby="lost"` over the match with "The connection is lost. Trying again.", opens a socket after the same waits as the lobby, and loads the page again as soon as one opens. After 60 s: "The game server does not answer. Reload the page to try again." The address names the room, so the page finds its seat.
- `onLost('elsewhere')`: the sentence of the second tab, no retry.
- The online result has "Back to the lobby" (`data-action="lobby"`), which loads the page again. Leave in the menu forgets the seat first.
- After `matchEnd` the page keeps its connection, and with it the place in the room, until the player leaves the result. The browser answers the server's ping by itself.

- [x] Failing tests first: `a page that starts in the middle of a round` over the fake transport (kills and deaths in the cells, `data-orb` at 1100 and at 1300 ticks and after the pickup, a fallen champion reads `Death`, one in a dash reads `Run`, no line in the feed), the watch, `startOnline` over the fake transport for each end, and `buildResult` online with its one button. Implement. Commit.

### Task 4: In two browsers

**Files:** Modify `e2e/online.spec.ts`, `playwright.config.ts`, the online design (sections 4, 5, 6, 7, 10), `docs/architecture/online.md`, `client.md`, `testing.md`. Create `e2e/short-match-server.ts`: `startRouter` on `serverPort(port) + 1` with `packages/server/test/room-child-fast.ts`, one round to win.

- [x] The spec:
  - F5 in the lobby: same seat, team and champion, the other page never shows them gone for good.
  - F5 in a match: the canvas comes back with the same `data-` champion and arena, holding W moves the champion, and the scoreboard's cells equal those of the other page.
  - The connection is cut: the page reaches the server through a small TCP relay in the test (`node:net`, about 15 lines), which drops its sockets and refuses new ones for 3 s. The sentence shows, the page comes back by itself, and the match goes on with the same champion.
  - A short match to its end: both click "Back to the lobby", both are in the same room, the host changes the arena, both press "Ready", and the second match starts on it.
  - The same address in a second tab: the first says it is open elsewhere.
- [x] Look at a screenshot of the result with its button and of the lost sentence over a match.
- [x] Documents: dated amendments and what the architecture pages say about reconnect, the hold, the empty room, the repeat of an input and the result.
- [x] Run lint, typecheck, `npx vitest run --project client --project server --project repo`, then `e2e/online.spec.ts` and `e2e/match-end.spec.ts`. Commit.

## Outcome

Built as planned, in four tasks, plus one fix after the review. A reload, a lost connection and the end of a match all lead back to the same place in the same room. A bot stands in after 10 s, and the player who comes back takes the champion over again.

**Fixed after the review:** a page that had just loaded itself tried to return only once. If the connection dropped again in that moment, the player landed on the form while their match went on. The first try now counts as one of the tries of the usual 60 s. Two tests in `online-flow.test.ts` failed before and pass now. In two real browsers with a relay that cuts the connection, both cases lead back into the match: a second drop right after the reload, and F5 during the outage. When no server answers at all, the form now appears after 60 s instead of at most 8 s.

**Checks** on f4c9219: every part of `npm run check` and the production build pass, with 5,837 unit tests (23 skipped), 225 asset tests (3 skipped) and 105 Playwright tests without a retry. Afterwards only this file changed.

The reviewer played 1,300 random orders of events against the room (about 25,800 returns, 375 match ends) and found no hang, no lost place and no moment with both a bot and a player in charge.

**Rulings**
- `reconnect` always clears "ready", so it does not matter whether the old connection is reported closed before or after.
- The watch on a match starts when its models are loaded, so a slow load is never taken for a dead connection. A closed socket counts at once.
- While the page tries to get back, the form shows with its buttons greyed out. Only "Back" leaves before the 60 s are over, and the place stays remembered.
- "Back to the lobby" is a link to the same address.
- When another tab takes the place, the old tab forgets it too.
- The server for shortened matches in the browser tests runs the room's clock four times as fast and holds places longer in return.

**Moved into online-fog-view**, which uses the same function: a page that starts in the pause between two rounds shows a champion running on the spot for up to 3 s, if the round ended in the middle of their dash.

**Deferred**
- A connection lost while the result shows is not announced. The place is then free after 10 s, and "Back to the lobby" leads to the form with the code filled in.
- A browser that forbids `sessionStorage` cannot return after a reload. The player has to wait until the match is over.
- Whoever stays on the result keeps the others from starting, because their place counts as not ready. The approved design wants it that way.
- The game servers of the browser tests use two ports in a row, so two checkouts with neighbouring `CLAUDELINE_PORT` values would collide.

**Not verified:** a second computer, other browsers than headless Chromium, and a real network that dies silently. The browser tests for the way back passed on their first run, so nobody has seen them fail for a missing feature. The one for the reload would also accept a champion that moves because a new round began. The reviewer checked by script that the returned champion follows the keys and that the bot takes over after 10 s.

**Measurements:** plan started 17:07 UTC, developer 17:07 to 17:34, review 17:34 to 17:44, fix 17:44 to 17:47, check done 17:59. Interruptions 0. Agent runs 2: developer Sonnet 5.6 (53 answers, 106,738 output tokens, 10,607,104 input tokens with 10,087,353 from the cache, peak input 364,807), reviewer Opus 5.6 (14 answers, 29,007 output, 1,770,951 input with 1,608,049 from the cache), both at medium effort. Findings 2, fixed 1, moved 1. Scope changes none. Added lines: source 657, tests 1,524, documents 232 (126 of them this plan).
