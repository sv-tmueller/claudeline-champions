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

- [ ] Failing tests first, on the loopback harness with its manual clock. One per rule above, plus:
  - `a player who returns after the bot plays from input 0 on`: the bot's champion moves, the player returns, sends tick 0 and moves the champion in that tick. `ack` goes from -1 to 0.
  - `the counts of a player who returns`: equal to a count over all events the observer saw, also when a champion dies in the very tick before the return, and that death does not come again as an event.
  - `everyone reloads at once in the lobby and in a match`: all close in the same millisecond, all return, nobody lost a seat, the host is the same.
  - `the hold ends while the others are ready`: the match starts without the absent one.
  - `the match ends while someone is away`: 9 s later they return into the lobby, 11 s later the seat is free.
  - `the hold of a lobby seat ends in a forked child`: over real sockets with a short hold, the child exits.
- [ ] Implement. `npx vitest run --project server` passes. Commit.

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

- [ ] Failing tests first for each rule, the store over a fake storage, and the flow with a manual clock. Implement. Commit.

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

- [ ] Failing tests first: `a page that starts in the middle of a round` over the fake transport (kills and deaths in the cells, `data-orb` at 1100 and at 1300 ticks and after the pickup, a fallen champion reads `Death`, one in a dash reads `Run`, no line in the feed), the watch, `startOnline` over the fake transport for each end, and `buildResult` online with its one button. Implement. Commit.

### Task 4: In two browsers

**Files:** Modify `e2e/online.spec.ts`, `playwright.config.ts`, the online design (sections 4, 5, 6, 7, 10), `docs/architecture/online.md`, `client.md`, `testing.md`. Create `e2e/short-match-server.ts`: `startRouter` on `serverPort(port) + 1` with `packages/server/test/room-child-fast.ts`, one round to win.

- [ ] The spec:
  - F5 in the lobby: same seat, team and champion, the other page never shows them gone for good.
  - F5 in a match: the canvas comes back with the same `data-` champion and arena, holding W moves the champion, and the scoreboard's cells equal those of the other page.
  - The connection is cut: the page reaches the server through a small TCP relay in the test (`node:net`, about 15 lines), which drops its sockets and refuses new ones for 3 s. The sentence shows, the page comes back by itself, and the match goes on with the same champion.
  - A short match to its end: both click "Back to the lobby", both are in the same room, the host changes the arena, both press "Ready", and the second match starts on it.
  - The same address in a second tab: the first says it is open elsewhere.
- [ ] Look at a screenshot of the result with its button and of the lost sentence over a match.
- [ ] Documents: dated amendments and what the architecture pages say about reconnect, the hold, the empty room, the repeat of an input and the result.
- [ ] Run lint, typecheck, `npx vitest run --project client --project server --project repo`, then `e2e/online.spec.ts` and `e2e/match-end.spec.ts`. Commit.
