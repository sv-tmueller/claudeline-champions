# ADR-007: the matchmaking service

## Status

Accepted with the merge of [#525](https://github.com/sv-tmueller/claudeline-champions/issues/525).
Design only, nothing is built. The full design is the
[matchmaking design](../../superpowers/specs/2026-12-29-matchmaking.md).

## Context

Section 7 of the design spec names a separate matchmaking service that owns
accounts, queues and ratings, with one matchmaker for both queues.
[ADR-006](ADR-006-online-first-cut.md) built the other half: a router with the
public port that forks one child process per room. Open was where the search,
the ready check, the Ranked lobby and the result live, how a player keeps a
running match while looking for Ranked, and what a lost connection does there.

## Decision

- One service process holds accounts (#523), matchmaking and ratings (#524) as
  modules on one database. It is a separate process from the router, also in
  the same container. It never runs a match.
- The rules of the search, the parties and the ready check are a pure package,
  `packages/matchmaking`, with time and randomness from outside. The process
  around it is `packages/service`.
- A router dials the service and registers with it. The service reserves a
  room before it asks any player, then orders it. Such a managed room has no
  code and hands out no token.
- **A seat in a managed room opens only for a seat pass.** The service signs
  it for one seat and one account, it works once, and the service gives it
  only to a session of that account (#523). A reload and a return need a new
  one. A seat with a living connection changes hands only after the player
  said yes on the new device, and in one step: the old connection keeps the
  seat until the new one has it. One account has one seat that it gets passes
  for.
- Ranked veto, champion selection and match run in the same room child. The
  child alone decides the result; the router repeats it until the service has
  confirmed it; the service counts each `matchId` once. It writes each match
  down before it orders the room, with the router process that runs it, so a
  restart knows which matches are open and can store one as void when its
  router stays away.
- The client has a second connection, to the service. The room connection and
  the messages of private rooms stay as they are.
- Tickets live in memory. A signed copy at the client keeps the place in the
  queue over a restart of the service.
- A player who moves from Quick Play to Ranked leaves a held seat that a bot
  plays and nobody can enter. The hold names the Ranked match and ends only
  with what became of it: the seat is given free when the match has started,
  and given back when its room is closed for certain. Time alone never gives a
  seat back. After an outage the service hears from the routers which holds
  exist and what became of their matches, and settles them before it gives any
  pass.
- **A router that is cut off ends its managed matches by itself**, 9 minutes
  after it sent the last beat that the service answered. The service calls them
  void after 10 minutes, and only then their players may play elsewhere. So one
  account never plays in two rooms, also when the two cannot reach each other.
- **A router never runs more rooms than it may.** If none is free and all
  people of a Quick Play room move, the same room child carries the Ranked
  lobby and match (change-over). A Quick Play match that all its people left
  stands still until it is clear which of the two goes on.
- **Ranked waits between rounds, never in one.** A lost connection stops no
  running round. Before the next countdown the match waits for the missing
  player, up to 60 s per team and match. A countdown that has begun is never
  stopped, and nothing waits before round 1. The rule "online play never pauses" of
  ADR-006 stays true for every running round. The room does not step the sim
  while it waits, so the sim knows nothing about it.
- **A Ranked lobby is full or it does not exist.** It opens with two full teams
  after the ready check and offers no way to leave. If somebody is not connected
  when the match should start, it closes: the others return with their place in
  the queue, the missing player gets a cooldown step.
- The sim gets one new input at a round reset: a seat changes its champion or
  is out.
- Each `matchId` has its consequences once: the service stores it in the same
  database step as the rating change or the cooldown step, and confirms a
  repeat without doing anything. A stored id stays for ever, in a row that
  names nobody, because nobody can say how long a router repeats.
- For Ranked only a delay that a router measured counts.
- A server without a service offers no matchmaking and works as today.

Alternatives rejected:

- The search inside the router. Fewer processes, but every ladder change would
  restart the process that carries running matches.
- Veto and selection in the service. It would need a second set of lobby rules,
  and players would change servers after the selection.
- Moving players out of their match before the ready check. Every failed check
  would cost people their match.
- The room's own reconnect token as the key to a managed seat, as in private
  rooms. Whoever holds a copy would have the seat, whatever their account.
- A second room for the Ranked match on a server that may run one, or closing
  the Quick Play match first. The first breaks the limit of #521, the second
  leaves nothing to go back to.
- Giving a held seat back after some time without news, the version before. The
  Ranked match may be running, and then one account has two open seats.
- Letting the matches of a cut-off router go on, and ending them when it is
  back, the version before. Until then one account could play in two rooms.
- Bots for missing players in Ranked. Excluded by #525.
- A pause in the middle of a Ranked round, the first version of this design. One
  lost connection would freeze a fight for five others.
- A queue in the database, or a message broker. One process with a few hundred
  tickets needs neither.

## Consequences

- Two packages more, `matchmaking` and `service`, and a database.
- `PROTOCOL_VERSION` goes up when managed rooms are built.
- A crash of the service stops the search and not the matches, as long as it is
  back within 9 minutes. After that the managed matches end as void. A crash of
  the router voids its matches.
- Some rules of #524 are replaced later. The design lists them
  ([Where this differs from #524](../../superpowers/specs/2026-12-29-matchmaking.md#where-this-differs-from-524)).
- The hosting of #521 with one room allows one match at a time. People who
  play Quick Play on it reach Ranked by change-over.
- While the service is away or gives no passes yet, nobody can come back into a
  managed match or its lobby, and held seats stay held. That time does not count
  against the player. The service tells each router for how long it has given
  passes without a break, so the room does not guess it from the connection.
  Only time that an answer has confirmed counts, and an absence decides nothing
  (an abandonment, a budget at zero, a step for the lobby) before the service
  has confirmed its last moment. So nothing that was decided is taken back.
- Without the database the service orders no room, also for Quick Play.
