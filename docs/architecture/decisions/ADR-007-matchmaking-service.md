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
  code. Players enter with a signed seat pass that works once.
- Ranked veto, champion selection and match run in the same room child. The
  child alone decides the result; the router repeats it until the service has
  confirmed it; the service counts each `matchId` once.
- The client has a second connection, to the service. The room connection and
  the messages of private rooms stay as they are.
- Tickets live in memory. A signed copy at the client keeps the place in the
  queue over a restart of the service.
- A player who moves from Quick Play to Ranked leaves a held seat that a bot
  plays. It can be taken back until the Ranked match has started.
- **Ranked waits between rounds, never in one.** A lost connection stops no
  running round. Before the next countdown the match waits for the missing
  player, up to 60 s per team and match. The rule "online play never pauses" of
  ADR-006 stays true for every running round. The room does not step the sim
  while it waits, so the sim knows nothing about it.
- **A Ranked lobby is full or it does not exist.** It opens with two full teams
  after the ready check and offers no way to leave. If somebody is not connected
  when the match should start, it closes: the others return with their place in
  the queue, the missing player gets a cooldown step.
- The sim gets one new input at a round reset: a seat changes its champion or
  is out.
- A server without a service offers no matchmaking and works as today.

Alternatives rejected:

- The search inside the router. Fewer processes, but every ladder change would
  restart the process that carries running matches.
- Veto and selection in the service. It would need a second set of lobby rules,
  and players would change servers after the selection.
- Moving players out of their match before the ready check. Every failed check
  would cost people their match.
- Bots for missing players in Ranked. Excluded by #525.
- A pause in the middle of a Ranked round, the first version of this design. One
  lost connection would freeze a fight for five others.
- A queue in the database, or a message broker. One process with a few hundred
  tickets needs neither.

## Consequences

- Two packages more, `matchmaking` and `service`, and a database.
- `PROTOCOL_VERSION` goes up when managed rooms are built.
- A crash of the service stops the search and not the matches. A crash of the
  router voids its matches.
- Some rules of #524 are replaced later. The design lists them
  ([Where this differs from #524](../../superpowers/specs/2026-12-29-matchmaking.md#where-this-differs-from-524)).
- The hosting of #521 with one room allows one match at a time.
