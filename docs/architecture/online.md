# Online and ladder

Milestone 6 design. P1, P2, P3, P4a and P4b are built: `packages/protocol` (#151), the
`packages/server` skeleton (#167), the server's transport and processes (#433), the client's net core
(#168, no DOM, in `packages/client/src/net/`) and the client's online match path (#434, `online-start.ts`,
below). The page's way into a room, the lobby's choices, ready and the start of the match are built too
(the online screen, below), so two browsers play one match. A reload, a lost connection and the end of a
match lead back to the same seat (Coming back, below). `npm run online` hands out the page for friends in the
same network (Hosting for friends, below). The approved
source is the [online design](../superpowers/specs/2026-10-17-online-design.md)
(batch #134 decision 1), recorded in
[ADR-006](decisions/ADR-006-online-first-cut.md), and it extends section 7 of
the [design spec](../superpowers/specs/2026-10-01-claudeline-champions-design.md).
See the [roadmap](../roadmap.md#6-online) for the packages and milestone 7.

## Netcode

The first cut, with the numbers (each bullet links the design section that
decides it; timeouts, caps and limits are defaults the owning package may tune,
listed in
[section 4](../superpowers/specs/2026-10-17-online-design.md#defaults-a-package-may-tune)):

- **Process model.** A router process owns the one public WebSocket port and
  the room-code table, and forks one child process per room. The child runs the
  room's lobby and its matches, one at a time, on the same sim at 60 Hz. The
  router relays the JSON text without parsing it after a connection's first
  message
  ([section 4](../superpowers/specs/2026-10-17-online-design.md#4-the-process-model)).
- **Transport.** `ws` on Node, the browser's `WebSocket` in the client, one
  JSON object per text frame, at most 1024 bytes from a client
  ([section 6](../superpowers/specs/2026-10-17-online-design.md#6-the-messages)).
- **Lobby.** A room is found by a five-character code. The host sets the team
  size, arena and difficulty, humans pick a team and a champion and ready up,
  and bots fill the empty seats when everyone is ready. The sim's 3 s warmup is
  the countdown
  ([section 5](../superpowers/specs/2026-10-17-online-design.md#5-the-lobby-and-the-ready-flow)).
- **Inputs.** The client sends one `PlayerInput` per sampled tick with its own
  tick counter. The server keeps up to 6 per seat and uses one a tick, and a
  reconnect resets the seat's counter. `ack` in
  each snapshot is the last input tick applied
  ([section 7](../superpowers/specs/2026-10-17-online-design.md#7-inputs)).
- **Snapshots.** The server sends `GameState` as JSON every third tick (20 Hz),
  as the client's team may have it ([Fog of war](#fog-of-war)), without
  `arena`, `kits` and `events`, which travel once at match start and in
  per-tick batches. With the redaction a snapshot averages 2.5 to 2.8 KB and
  the largest was 5.8 KB; the numbers that follow are of the whole state. In three measured 3v3 runs a snapshot
  averaged 2.7 to 2.8 KB of state and 3.0 to 3.2 KB with its events, and the
  largest message was 8.1 KB (about 61 to 64 KB/s a client on average, 161 KB/s
  at the largest message). With the roster at six champions (P2) the mean is
  3.1 to 3.3 KB, the largest 7.4 KB, and `arena` and `kits` are 16 KB once per
  match. A tick at six seats takes 0.05 to 0.09 ms on average and under 1 ms at
  the 99th percentile on an Apple M5 Pro, against the 16.7 ms it has
  ([section 8](../superpowers/specs/2026-10-17-online-design.md#8-snapshots)).
- **Rendering.** The client draws 6 ticks (100 ms) behind the estimated server
  tick, through the existing interpolation, and releases events when the render
  tick passes them. It holds the newest snapshot when none is newer and does not
  extrapolate
  ([section 9](../superpowers/specs/2026-10-17-online-design.md#9-client-rendering)).
- **No prediction yet.** The local champion is not predicted, so input reaches
  the screen after a round trip plus about 100 ms. Prediction and reconciliation
  come after the interpolation works (packages P6a and P6b), and delta
  snapshots after that (P7), behind a protocol version bump.
- **Reconnect.** A server-issued token, which starts with the room code, holds
  the seat. For 600 ticks (10 s) the champion stands still, then a bot drives
  the seat until the player returns
  ([section 10](../superpowers/specs/2026-10-17-online-design.md#10-reconnect)).
- **No pause online.** Escape opens the menu over the running match, and the
  menu offers Leave where a local match offers Restart
  ([section 9](../superpowers/specs/2026-10-17-online-design.md#9-client-rendering)).
  Built in the online start (P4b, below). A Ranked match will wait
  between two rounds for a missing player, never in a running one
  ([Ladder](#ladder), not built).

`sim` knows nothing about networking.

## Packages

- `protocol` holds the message types, `PROTOCOL_VERSION` and a pure JSON encode
  and decode with validation. No I/O, no transport, no game logic. It imports
  relative paths and `@claudeline/sim` only. It has the host bans of `sim`: the
  globals `Date`, `performance`, `setTimeout`, `setInterval`, `window`,
  `document` and `fetch`, the properties `Math.random`, `Date.now` and
  `performance.now`, no Node built-ins, and no dynamic `import()` or `import()`
  types. It does not have sim's math ban. Its tsconfig has `lib: ["ES2023"]`,
  `types: []` and `erasableSyntaxOnly`. The API is three total decoders
  (`decodeFirstMessage` and `decodeClientMessage` for the server,
  `decodeServerMessage` for the client), which return `{ ok, message }` or
  `{ ok: false, code, reason }` and never throw, two encoders that write the
  keys in the spec's order, and `snapshotStateJson` with `encodeSnapshot`, the
  splice of section 8, byte-equal to the full encoder.
- `server` (the P2 skeleton, #167, and the P3 transport, #433) imports `sim`,
  `bots`, `protocol`, `ws` and `node:` built-ins, never `client`, and may read
  the wall clock. It runs from TypeScript source through Node's type stripping,
  with no build step: its tsconfig has `erasableSyntaxOnly`, so no parameter
  properties, `enum` or `namespace`, and its relative imports have no extension
  (the resolve hook of `tools/balance/register.ts` completes them, and since P3
  covers the protocol and server trees too). What P2 and P3 have is below.
- `client` imports `sim`, `bots` and `protocol`, never `server`. A lint deny
  rule covers static and dynamic imports, and is built.
- `sim` and `bots` are unchanged, except that their lint segment bans now name
  `protocol` and `server`.

The rules and the lint blocks are in
[packages.md](packages.md#dependency-rules) and
[section 3](../superpowers/specs/2026-10-17-online-design.md#3-package-layout-and-rules)
of the design.

## The server skeleton (P2)

`packages/server` holds `Room`, the lobby and ready flow, bot fill, the loop,
the input queue, the snapshot cadence and batches, and a loopback test. None of
these has a transport, a process or a timer: P3 puts the `Room` in a child
(below). The pieces and the rules the package
picked where the spec leaves them open:

- **`Room`.** It takes its transport, clock and entropy as options
  (`send(conn, text)`, `close(conn)`, `now()`, `randomBytes(n)`), an `empty()`
  callback and the room code, and is driven by `open`, `message` and `closed`
  per connection id and by `wake()`. It never throws on input: the decoders are
  total and every branch is total over decoded messages. The room code is
  passed in (the router draws it in P3). The token is the code, a dot and the
  base64url of 16 injected bytes, so `welcome` carries one that decodes (in the
  child, the bytes are `node:crypto`'s). An optional observer (`matchStarted`, `stepped`) is the test's hook and is empty
  in production.
- **The loop.** `wake()` reads `now()` into a fixed-step accumulator with the
  client's epsilon: at most 5 steps per wake, a longer stall drops the backlog,
  and none while no match runs, so `now += 1000 / 60` gives exactly one step.
  Nothing in `Room` calls a timer: in P3 the child process does (see below).
- **Data.** `loadRoomData` reads `data/kits` (all of them, sorted by id, which
  is the roster order) and `data/arenas` through `parseArenaDef`, keeping the
  arenas `data/arena-order.json` lists, in its order (`offeredArenas`; a wrong
  list throws). An arena's `maxTeamSize` is the smaller spawn count capped at 3, and an
  arena under 2 is left out. It also reads `data/orbs.json`, a missing file
  being an empty table, and keeps the energy orb point of each arena that has
  a row (`RoomData.orbs`, by arena id), through the sim's `orbPointFor`, so a
  bad row throws at load (#224).
- **Bot driver.** It stays in `server`, as the client's rule: the bot of
  champion `id` is `createBot(id, difficulty, matchSeed * 100 + id)`, and its
  record goes straight into the inputs array. The match seed is a uint32 from 4
  injected bytes, so `seed * 100 + id` is a safe integer.
- **Bot fill.** The open seats, in seat order, fill team A's missing places
  first and then team B's. Champion ids follow: team A's seats in seat order,
  then team B's. The n-th bot by id takes `roster[n % roster.length]`. A bot
  seat is named `Bot` in the `room` message.
- **Inputs.** The queue is 6 deep with the oldest dropped. A message with a
  `tick` at or below the last received is dropped. An empty queue repeats the
  last move and aim with the buttons cleared, and a seat that has not sent an
  input yet gets the sim's missing input (undefined, not a zeroed record). An
  `input` outside a match (the race after `matchEnd`) is dropped silently and
  counts as valid.
- **Host.** One rule, `moveHost` in `lobby.ts`, for every way a host goes: when
  the host's seat stops being a human's, the human in the lowest seat becomes
  host, or no one (`hostSeat` -1) when none is left. The paths are `leave` in the
  lobby, a closed socket in the lobby, the 20th bad message in the lobby,
  `leave` during a match (the bot takes the seat and the host moves at once) and
  the end of a match that frees a disconnected seat. A host whose socket closes
  during a match stays host until the match ends (nobody can send `settings`
  then). If the only human leaves a running match there is no host, the match
  plays on and `empty()` is called at its end.
- **Bad messages.** The counter counts every `badMessage` answer after
  `welcome`: a codec failure, a `championId` or `arenaId` outside the lists, and
  an arena whose `maxTeamSize` is below the team size. Answers 1 to 19 are
  `fatal: false`, the 20th is `fatal: true` and then the seat closes (in the
  lobby that frees the seat, sends `room` and moves the host). Any other
  message resets the count to 0, including those refused with `notHost`,
  `notInLobby` or `teamFull`. Before `welcome`, any failure is fatal.
- **Snapshots.** `snapshotStateJson` once per team and snapshot, then
  `encodeSnapshot` per client with that client's `ack` and its pending batches. A pending batch
  holds a copy of the events, because `step` clears `state.events` in place.
  A client has one pending list. P3 adds the `congested` flag and the 120-tick
  close (see below).
- **The scoreboard's numbers (#508).** `MatchRun.tally` is the sim's `MatchTally`, counted after every step on
  the whole events. Every snapshot, also the one after a return, carries `numbers`: `damage`, `healing`, `hits`
  and `attempts`, each one whole number per champion id, written per team by `writeNumbersFor`. The enemies' are the
  totals at the end of the last round, and -1 before the first round has ended. A client keeps nothing, so a page that
  loads in mid-match shows the right totals from its first snapshot. The key made `PROTOCOL_VERSION` 3.
- **Since P2.** A socket closed, `leave` in a match and an empty room are under [Coming back](#coming-back).
  A second `createRoom` into a room that has a host is a fatal `badMessage` (the router never sends one).
- **The energy orb.** `Room.startMatch` adds `energyOrb` to the config of every
  match on an arena that has a point in `RoomData.orbs`, and leaves the key out
  otherwise (never `undefined`). `matchStart` carries it (the protocol reads and
  writes a finite `x` and `y` after `roundsToWin`, an absent key staying
  absent; the sim checks the point, the codec only the numbers, and
  it did not change `PROTOCOL_VERSION`), so the client rebuilds the same match, and
  `orbSpawn` and `orbTaken` travel in the event batches like any event (#224).

## The transport and processes (P3)

`packages/server` also holds the router, the room child and the room code, run by
`npm run server` (#433). The pieces and what they picked where the spec leaves
it open:

- **`npm run server`.** `node --experimental-strip-types --import
  ./tools/balance/register.ts packages/server/src/main.ts`: the router on
  `ws://127.0.0.1:8787`, `PORT` and `HOST` overriding (`PORT=0` takes a free
  port, which it prints). SIGINT and SIGTERM close it. It needs Node 22.15 or
  later, as the resolve hook does. The hook (`tools/balance/register.ts`) stayed
  where it is, and its source trees now are the sim, bots and protocol `src` and
  the server's `src` and `test`, so the router and every child load the same way.
- **The router (`router.ts`).** `startRouter(options)` listens with `ws`
  (`maxPayload` 1024, `permessage-deflate` off) and gives each socket a
  connection id. The first message must arrive within 5 s and is decoded with
  `decodeFirstMessage`: a failure, or a binary frame, is a fatal error and a
  close. `createRoom` draws a code, forks a child and attaches the socket; at 16
  child processes still running it is `roomFull` (a room that is empty and has
  dropped its code counts until its child has exited). `joinRoom` and `reconnect` look the code up (a
  token's first five characters), `roomNotFound` when it is not in the table.
  The first message's text goes on to the child unchanged, so the `Room` decides
  the rest (`matchRunning`, a full room, `badToken`). After that each
  text frame goes to the child as `{ t: 'text', conn, text }` and back the same
  way, unparsed; a binary frame goes on as the empty text, which no decoder
  accepts, so it counts as a bad message. A socket silent for 6 s is cut off
  without a closing handshake: a dead network never answers one, `ws` waits 30 s
  for it, and the seat is freed only after that. Every 2 s the router sends each open socket a WebSocket ping, and a
  pong counts as a sign of life once the socket is in a room (never for the
  first message), so a player who only waits stays. The router never reads the match. A child may address only the
  connections of its own room: what it says about another room's socket is
  dropped. An error of the listening socket after the start (`accept EMFILE`) is
  logged and the router keeps running.
- **Room codes (`room-code.ts`).** Five characters, each from the low five bits
  of one `node:crypto` byte; the index 31 has no character and is redrawn, so
  no character is likelier, and a code a live room holds is drawn again. The
  token is the `Room`'s: the code, a dot and the base64url of 16 bytes.
- **The child (`room-child.ts`, `room-child-main.ts`).** `runRoomChild` builds
  one `Room` on `process.send`, `performance.now()` and `node:crypto`, and
  reacts to the router's messages (`open`, `text`, `close` and `congested` per
  connection id, `ipc.ts`). A 4 ms `setInterval` calls `wake()` while a match
  runs or a seat is held (`Room.waiting`), and the `Room`'s accumulator turns the wakes into
  60 Hz steps. When the room reports `empty` the child sends `empty` and then
  closes its IPC channel, which ends the process; the router drops the code at
  the message and tells the test hook (`RouterOptions.onRoom`) when the process
  has exited. A child whose router is gone ends too, and a child that dies
  closes its sockets (code 1011). An `error` of the child (a write that finds the
  channel shut, EPIPE) only drops the code, as `empty` does: the process may still
  be alive, so the sockets, `closed` and the end of `close()` wait for `exit`. A
  child with no process left at the error (an exit code or a signal already set)
  ends there, since `exit` may not follow it.
- **Backpressure.** The router reads each socket's `bufferedAmount` when it
  relays and every 100 ms, and sends the child `congested` when it crosses
  64 KB or falls back. `Room.congested(conn, on)` sets a flag: a congested
  client gets no snapshot and its batches stay pending, and one whose last
  snapshot is more than 120 ticks old (`CONGESTION_CLOSE_TICKS`) is closed like
  a disconnect. The `Room` half is tested on the loopback. The router half is
  tested with `RouterOptions.congestionBytes: -1`, which marks every relay
  congested (a real buffer fills only after the kernel's own do, which takes
  minutes of match): a socket row sees `matchStart`, no snapshot, and the close
  after 120 ticks.
- **Test seams.** `RouterOptions.child` names the child's entry file and extra
  arguments, `congestionBytes` the congestion limit, and `onRoom` receives
  `opened` and `closed` with the child's pid. The production entry takes no
  option: the socket test starts `test/room-child-fast.ts`, the same
  `runRoomChild` with a clock that runs faster than the wall clock, a shorter
  match and seeded entropy.
- **Not in P3.** An Origin check (`npm run online` has one, below), rate
  limits and TLS (P9), a Docker image (P8). `ws` is exact in `packages/server/package.json`, with
  `@types/ws` as a dev dependency: `ws` ships no types and `noImplicitAny`
  fails the typecheck without them.

## Hosting for friends

`npm run online` builds the client and runs `host-main.ts`. The player's side is in the
[guide](../online-with-friends.md). `npm run server` and `npm run dev` are unchanged.

- **One address (`host.ts`).** `startHost` makes an HTTP server and hands it to the router
  (`RouterOptions.server`), so page and WebSocket share it. It listens on `0.0.0.0` unless `HOST` names one
  address; `PORT` as for `npm run server`. The router closes the server with everything else, open and
  half-sent requests included.
- **The page (`page-files.ts`).** Every regular file of `packages/client/dist` is read into memory at the start,
  links left out. A request is a lookup of its decoded path in that list, never a path on the disk. GET and HEAD
  answer with type, `ETag`, `Cache-Control: no-cache` and `nosniff`, and 304 to the same tag. Anything else is
  404, another method 405. A new build needs a restart.
- **Who may connect.** The upgrade needs an `Origin` whose host is the `Host` header, else 403. So a page of
  another site cannot use the server through a friend's browser. It is no protection against a program, which
  writes what headers it likes, nor against a site whose name is made to resolve to this computer.
- **Slow clients.** A request has 10 s to arrive, and a connection where nothing moves for 30 s is closed. `ws`
  takes that limit off a socket it upgrades.
- **The addresses.** `/addresses.json` gives `http://<address>:<port>` for every IPv4 network of the computer
  (no loopback, no 169.254.*), or the one `HOST`. Only this computer gets an answer, anyone else a 404: a
  friend's page never asks, and a friend need not learn the computer's address in another network, such as a
  VPN. A page opened as `localhost`, `127.0.0.1` or `[::1]`, outside the dev server, reads it once and shows
  one link for each, since its own would lead a friend nowhere.
- **Test.** `host.test.ts` sends raw request lines over `node:net`; `host-default.test.ts` checks what
  `startHost` would listen on with a router that is a fake, and what the command prints.

## Hosting on the internet

`packages/server/src/hosted-main.ts` is the command of the Docker image (#521): `startHost` with one room, a rate for
messages and a gate. The owner's side is in the [guide](../hosting.md). `npm run online` and `npm run server` have no gate.

- **The gate (`gate.ts`).** It stands before the page's files and the upgrade. `HostOptions.gate` hands it every request
  first; what it does not answer goes to the files. Without a valid cookie `/` is the form (`gate-page.ts`, 401) and
  everything else an empty 401. `/addresses.json` is 404 behind a gate.
- **Invitations (`invites.ts`).** `INVITE_<NAME>` holds a random salt and the HMAC of the code under it. The cookie is a second
  HMAC under the same salt, so it cannot be computed from a guessed code, and the server keeps no list of sessions: the
  cookie outlives a restart and a sleep, and ends with its variable. A damaged value lets nobody in and does not stop the start,
  because a host keeps the old deployment when the new one fails, and with it a code that was just taken back.
- **The code's way.** `POST /` with a form, from the page's own `Origin` only. The answer is a 303 to the same query, so a
  room's link stays whole. The cookie is `__Host-`, `Secure`, `HttpOnly` and `SameSite=Lax`: Strict would drop it when a
  friend opens a link from a chat.
- **The address.** `PUBLIC_ORIGIN`, or `https://` and `RAILWAY_PUBLIC_DOMAIN`. Another `Host` gets 421, and the upgrade needs
  exactly this `Origin`, scheme included. `/health` answers any host, for the provider's check. TLS ends at the provider's proxy.
- **Limits.** Failed codes for each `X-Real-IP` and for everyone (`token-bucket.ts`), sockets for each invitation and in all,
  and `RouterOptions.messageRate`: a socket over it is cut off, its seat held as after any lost connection. A page sends 60 inputs
  a second, and after a stall at most the 6 s before the idle cut at once.
- **Test.** `hosted.test.ts` has the access, the revocation, the limits, the return to a match and all that the process
  prints; `e2e/hosted.spec.ts` the form, the cookie and the link of a room in a browser.

## The online screen

From "Play with friends" on the start screen, or from an address with `?server=`, `?room=` or `?online=`, the page
shows a name, "Create a room", a code and "Join", and then the room
([client](client.md#the-online-screen), [menus](menus.md)): the code and its link, both teams with their
champions, the match the host sets, and "Ready". It builds no renderer. When the server starts
the match the screen hands the open connection to the online start. Every way it can fail ends in a sentence on
the screen. A lost connection in the room keeps the screen, says so and tries the held seat again (Coming
back, below).

## Fog of war

A browser never receives what its team cannot see. The rules are the sim's
([simulation](simulation.md#what-a-team-may-be-sent)); the room only asks them
(`room.ts`).

- **Sight.** `MatchRun.sights` holds one `TeamSight` a team, written with
  `teamSight` when the match is created and after every step.
- **State.** Every snapshot goes through `redactFor` (`stateJsonFor`), the
  regular one, the one a congested client catches up with and the one after a
  return. It is written once per team with a connected human.
- **Events.** Each team's pending batches hold `filterEventsFor` of the step. A
  team with nothing to hear gets no batch for the tick.
- **Numbers.** The enemies' damage, healing, hits and attempts of the running round are not sent (see The
  scoreboard's numbers above). `room-fog.test.ts` reads every text for them too, also after a return.
- **Bots.** `think` gets the sight of its champion's team, a stand-in included.
- **Public.** `matchStart` with its kills and deaths, `room` and `matchEnd`
  hold no position.
- **Test.** `room-fog.test.ts` reads every text each team was sent in a 3v3 and
  judges it with `lineOfSight` and the server's whole states only. Its list of
  the event fields that may name an unseen enemy is the list of what is
  accepted (fog design section 5.1).

The page computes no sight of its own: it draws what the state's `hidden` list leaves
([client](client.md#the-online-start-p4b)).

## Coming back

A human's seat outlives its socket, and every way back is one: open the page, send `reconnect` with the token,
and go where the server says, into the lobby or into the running match.

- **The hold (`room.ts`).** A closed socket leaves the seat, not ready. After `HOLD_MS` (10 s) a lobby seat is
  freed, and in a match a bot drives the champion, which until then stood still. `wake()` settles both, so the
  child keeps its timer while `Room.waiting`. The end of a match keeps the seats of the absent and starts
  their 10 s anew.
- **The return.** `welcome`, `room` and, in a match, `matchStart` with the kills and deaths so far and one
  snapshot. The stand-in bot goes in the same step, and the seat's input counter and `ack` start again. A
  socket still on the seat gets a fatal `badToken` and is closed. Ready is cleared either way, so the order of
  the old socket's close and the new one's arrival does not matter.
- **The empty room.** `leave` frees at once (in a match a bot takes the champion for good). A lobby with nobody
  left after the hold ends its child. A match with no human connected for `EMPTY_MATCH_MS` (60 s) is dropped,
  and one with no human seat at all is dropped at once.
- **Quiet inputs.** An empty queue repeats the last move and aim for `REPEAT_TICKS` (30), then the champion
  stands still.
- **The page.** The token lives in `sessionStorage` (`online-seat.ts`). The lobby retries after 0.5 s,
  doubling to 4 s, for 60 s, and so does a page that loads with a token. A match is lost on a closed socket or 4 s without a message
  (`net/link-watch.ts`): the page then waits for the server (`online-lost.ts`) and loads itself again. A running
  match is never taken apart in the page.

## The client's two starts (P4b)

`main.ts` of the client is the page and starts one of two paths over the same match scene (the views, the
HUD, the hooks, the camera and the draw): the **local start** (`local-start.ts`) steps the sim and the bots at
60 Hz in the page, and the **online start** (`online-start.ts`) runs no sim. The page is an interface
(`page.ts`), so the online start runs in a unit test with the P4a fake transport and a fake page. The full
description, the split of the files and what each path does with fog, the aim preview and the HUD ability box
are in [client](client.md#starts) and [client, the online start](client.md#the-online-start-p4b).

- **Input.** The online loop samples the input core at 60 Hz with the fixed-step clock and sends one `input`
  a sampled tick through the P4a sender (counted from 0 at the start), the aim sampled once a frame.
- **Drawing.** Each frame: the render clock gives the render tick, the buffer gives the pair of snapshots
  A and B around it, and the frame record gets B's state, A's champions as the poses before it and the
  buffer's alpha. The projectile and area views take A and B by entity id once a pair. The clips read the
  render tick (`updateAnimsAt`).
- **Events.** Each frame the event release hands out the batches the render tick reached; each is routed
  (feedback, sounds, the orb view) on a state whose `tick` and `events` are the batch's.
- **Local champion.** Any id and team (`matchStart.you`): the `data-p0x`, `data-p0y` and `data-f0` hooks, the
  HUD (its score reads the local team first), the sound routing and the colours follow her. They read B, the
  newer snapshot of the pair, so the HUD runs up to one snapshot gap ahead of the drawn poses.
- **Off online.** Drawing the fog (F8), the aim preview (it reads a champion that every snapshot replaces) and
  prediction (P6) are not in the online start. Fog and the preview stay in the local one.
- **Menu.** No pause, and Leave in the place of Restart: it sends `leave`, closes the transport, stops the
  frame loop and calls the start's `onLeave`. While the menu is open the inputs sent have no buttons and no
  step. The result screen has one button, "Back to the lobby", which loads the page again.
- **Check.** `online-start.test.ts`: a scripted server (the real sim, the protocol's encoder) through
  `createFakeTransport` and the fake page, for local champions on both teams.

## Tests

One line a layer
([section 12](../superpowers/specs/2026-10-17-online-design.md#12-test-strategy)):

- Protocol (the `protocol` Vitest project, built): every message encodes and
  decodes to itself and to one golden text, a real 3v3 on arena02 rebuilds to
  the server's `checksum` at every snapshot, and a table rejects each bound
  with its edge pair (size in UTF-8 bytes, aim, buttons, names in code points,
  room codes, tokens, the version and every server field).
- Server headless test (the `server` Vitest project, built in P2): `Room` on a
  loopback transport and a manual clock, from create and ready to `matchEnd`,
  with a checksum match at every snapshot against the state of the client's team. `room-return.test.ts` has the rows of the hold, the return, the
  stand-in and the empty room, in the orders they can arrive in. Its
  matches play with the energy orb on, as the product does. A second spec,
  `loopback-orb.test.ts`, walks a human to the orb point and checks `energyOrb`
  in `matchStart`, `orbSpawn` and `orbTaken` in both clients' batches at the
  server's tick, the taken orb in the rebuilt state and the checksum at every
  snapshot, and that data with no row for the arena gives no key and no orb
  events (#224).
- Socket test (the `server` Vitest project, built in P3): the router on port 0,
  real `ws` clients and one forked room child a room. A host and a guest who
  joined by code ready up and play a match to `matchEnd` against bot fill, with
  inputs, and the child's pid is gone afterwards; a seeded match in the child has
  the checksum of the in-process `Room`'s state for that team at every snapshot; and rows for each
  router refusal (`badMessage`, `version`, `roomNotFound`, `roomFull` at the cap,
  and again at the cap when the one room's child has said `empty` and still runs,
  a token routed to its room, the first-message and idle closes, the 1009 size
  close, the congested close, a child that addresses another room's socket) and a
  start on a taken port (`EADDRINUSE`). `afterEach`
  closes the clients, waits (30 s at most) for each room to end and its child to
  exit, and only then ends the router, so a room that never ends fails the test.
- Client units: the snapshot buffer, the render clock, event release, input
  ticks, and the online start through a fake transport (P4b).
- One Playwright e2e against a local server (`e2e/online.spec.ts`): two browsers enter one room, pick, ready
  up and play into the first round; a reload and a second tab in the lobby; a reload and a cut connection in a
  match; a match of two rounds to its result, back to the lobby and into a second one, on the built page that
  `e2e/short-match-server.ts` hands out as `npm run online` does; and the problems that end in a sentence.

## Ladder

Designed in the [matchmaking design](../superpowers/specs/2026-12-29-matchmaking.md)
and [ADR-007](decisions/ADR-007-matchmaking-service.md). Nothing is built.

- A separate matchmaking service owns accounts, queues and ratings. Casual
  (Quick Play) and ranked queues share one matchmaker. Only ranked updates the
  visible Glicko-2 rating; casual uses a hidden rating for fairness.
- **Service, router, room.** The service searches and asks the players. The
  router registers with it, reserves and opens managed rooms, and repeats each
  result until it is confirmed. The room child runs the Ranked lobby and the
  match, and alone decides the result
  ([sections 2 and 11](../superpowers/specs/2026-12-29-matchmaking.md#2-parts-and-responsibilities)).
- **Search.** Every second, around the player who waited longest. 3v3 before
  2v2. Limits for skill, balance and latency widen with the waiting time up to
  hard limits ([section 4](../superpowers/specs/2026-12-29-matchmaking.md#4-the-search)).
- **Quick Play.** Champion first, no ready check, the same number of bots in
  both teams after a wait, joining running matches at a round reset
  ([section 5](../superpowers/specs/2026-12-29-matchmaking.md#5-quick-play)).
- **Ranked.** People only. A ready check while other matches go on, held seats
  for the way back, a lobby only with two full teams, arena veto, blind champion
  selection. A server with one room carries the Ranked match in the room of the
  Quick Play match that its people left
  ([sections 6 and 7](../superpowers/specs/2026-12-29-matchmaking.md#6-ranked-from-the-search-to-the-lobby)).
- **Seats in managed rooms.** No token: every entry, also a reload, needs a
  seat pass that the service signs for the account of the seat. A seat with a
  living connection changes hands only after a yes on the new device
  ([section 8](../superpowers/specs/2026-12-29-matchmaking.md#coming-back-and-the-end-of-a-match)).
- **Integrity.** A running round never pauses. Between rounds the match waits for
  a missing player, up to 60 s per team and match. A countdown that has begun
  is never stopped. Abandonment, cooldowns,
  surrender, void matches
  ([section 8](../superpowers/specs/2026-12-29-matchmaking.md#8-competitive-integrity)).
- **Cut off.** A router that hears nothing from the service for 9 minutes ends its
  managed matches as void. Only after 10 minutes their players may play
  elsewhere. Time in which the service gives no passes never counts against a
  missing player: only time that the service has confirmed counts, and an
  absence decides nothing before that. The service writes each match down
  before it orders the room, so a restart can void a match whose router stays
  away
  ([section 8](../superpowers/specs/2026-12-29-matchmaking.md#server-failures)).
- Private rooms and servers without a service do not change.

## Anti-cheat

Server authority is the anti-cheat baseline. No client-trusted state. The
server validates each message and caps its size, takes the seat from the
connection, and the sim sanitizes each input again. Rate limits wait for
deployment
([section 11](../superpowers/specs/2026-10-17-online-design.md#11-security-baseline)).

## Related

- [Online design](../superpowers/specs/2026-10-17-online-design.md) and
  [ADR-006](decisions/ADR-006-online-first-cut.md).
- [Matchmaking design](../superpowers/specs/2026-12-29-matchmaking.md) and
  [ADR-007](decisions/ADR-007-matchmaking-service.md).
- [Simulation](simulation.md) for `PlayerInput`, `GameState` and the event
  table.
- [Packages](packages.md) for where `server` and `protocol` sit.
- [Client](client.md#menu-and-keybinding) and [Menus](menus.md) for the menu.
