# Matchmaking: Quick Play and Ranked

Design for #525. Nothing is built.

**Result for players:** you press one button and play. With two friends online you get a match with bots after half a minute; with six you get a full 3v3 at once. You can look for a Ranked match while you do something else: play Quick Play, train, read about a champion. When a fair group is there, a small plate asks you, and your running match goes on until everybody has said yes.

**In one line:** Quick Play finds you a match soon, Ranked finds you a fair one, and neither makes you sit and wait.

The rules have numbers (M1 to M168), so that later issues can name them. Numbers in *italics* are proposed tuning values; all of them stand together in [Tuning values](#tuning-values). Everything else is a fixed decision.

| Word | Meaning here |
| --- | --- |
| **Ticket** | One search: a player or a party, one queue, the wanted team sizes |
| **Party** | Two or three players who chose each other and stay in one team |
| **Service** | The matchmaking process. It knows accounts, tickets, ratings. It never runs a match |
| **Router** | The process with the public port of the game server. It exists today and starts one child process per room |
| **Managed room** | A room that the service ordered. It has no code that can be typed |
| **Held seat** | A place in a Quick Play match that a bot plays while its player tries to move to Ranked |
| **E** | The expected result of a team, from 0 to 1. 0.5 is an even match |
| **RD** | Rating deviation: how unsure a Glicko-2 rating is. New players have 350, regular ones about 80 |

## The sheets

| Sheet | Shows |
| --- | --- |
| [1 Start](2026-12-29-matchmaking/01-start.webp) | The start screen with "Find a match" |
| 2 Queue selection | [1280×720](2026-12-29-matchmaking/02-find-a-match-1280.webp), [1920×1080](2026-12-29-matchmaking/02-find-a-match-1920.webp) |
| [3 Status](2026-12-29-matchmaking/03-status.webp) | The indicator in every state it can have |
| [4 Status in a match](2026-12-29-matchmaking/04-status-in-a-match.webp) | Looking for Ranked while playing Quick Play |
| 5 Ready check in a fight | [1280×720](2026-12-29-matchmaking/05-ready-check-1280.webp), [1920×1080](2026-12-29-matchmaking/05-ready-check-1920.webp) |
| [6 Ready check, state by state](2026-12-29-matchmaking/06-ready-check-states.webp) | Accepted, all in, declined, missed, failed lobby, party |
| [7 Arena veto](2026-12-29-matchmaking/07-arena-veto.webp) | Three arenas and the votes of your own team |
| [8 Arena decided](2026-12-29-matchmaking/08-arena-decided.webp) | What each team removed and what is left |
| [9 Champion selection](2026-12-29-matchmaking/09-champion-selection.webp) | Your team visible, the other team hidden |
| [10 Both teams](2026-12-29-matchmaking/10-both-teams.webp) | The reveal before the match |
| [11 Waiting between rounds](2026-12-29-matchmaking/11-waiting-between-rounds.webp) | Who is missing and how much time each team has |
| [12 The next round](2026-12-29-matchmaking/12-next-round.webp) | The normal countdown after a wait |
| [13 After an abandonment](2026-12-29-matchmaking/13-after-an-abandonment.webp) | What the teammates are told |
| [14 Surrender](2026-12-29-matchmaking/14-surrender.webp) | The vote |
| [15 Leaving](2026-12-29-matchmaking/15-leaving.webp) | The question before leaving Ranked |
| [16 Joining a running match](2026-12-29-matchmaking/16-joining-a-running-match.webp) | A backfilled player until the next round |

**What the sheets are:** design targets. They were drawn over the running game with its own menu parts, HUD, champions and a real bot match, so sizes and distances are right.

**What they are not:** screenshots of a feature. Nothing behind them works. The ratings, names and server places are examples, and nobody has heard the sounds.

If a sheet and a rule disagree, the rule counts.

![A ready check during a Quick Play match](2026-12-29-matchmaking/05-ready-check-1280.webp)

## What was checked, and how

The search of section 4 was written as a throwaway prototype and run: small groups that arrive together, single awkward cases, 3000 random groups per row, and 40 simulated runs for each population, 8 hours long for the small groups and 1.5 hours for 100 players. The results are in [section 4](#how-it-behaves). The length of a match comes from the real sim: 60 bot matches in each team size, median 85 s in 2v2 and 96 s in 3v3. People play longer; the evenings assume 3 to 8 minutes.

The scripts are not in the repo. They used invented players: ratings spread by 200 points around 1500, 15 to 80 ms to the server, 90 of 100 ready checks accepted.

What nobody has checked: real waiting times, real latency, whether 400 points of difference still feel fair, and whether a player in a fight notices the plate and is not disturbed by it. Section [Build order](#build-order) names the package that checks each of these.

## Approaches

The issue decides most of the rules. Open was how to build them.

| Question | Chosen | Not chosen, and why |
| --- | --- | --- |
| Where does the search run? | In a service of its own that orders rooms from the router | **Inside the router:** less to run, but the router has the public game port, and every ladder change would restart running matches. **Inside each room:** a room knows only its own players |
| How is a match put together? | A search every second around the player who waited longest, with limits that widen | **First come, first served** (as #524 plans for its first version): simple, but blind to skill and parties. **Fixed skill brackets:** split a group of eight people into groups of two. **One best solution for everybody:** better on paper, but nobody could explain why they wait |
| 3v3 or 2v2? | 3v3 when six fit; 2v2 waits only while a 3v3 is likely soon | **Always 2v2 first:** nobody would ever see 3v3. **A fixed hold of 15 s:** in the prototype only 12 % of the Quick Play matches of 100 players were 3v3, against 44 % with this rule |
| Where do veto and selection run? | In the managed room, the same process that then runs the match | **In the service:** it would need a second set of lobby rules, and players would change servers after the selection, when a failure hurts most |
| How does a player keep a Quick Play match during a ready check? | Nothing moves until all have accepted; then a bot takes the seat and the seat is held | **Leave first, then check:** every failed check would cost six people their match |
| What does a disconnect in Ranked do? | The round goes on. Before the next round the match waits, up to a budget per team | **A bot takes over** (today, and in #524): rejected by the issue, no bots in Ranked. **The match stops in the middle of the round:** it freezes a fight for five others. **Never waiting:** a page that crashes late in a round would cost the next round as well |

## 1. The two queues

| | Quick Play | Ranked |
| --- | --- | --- |
| Promise | You play soon | It is fair, and against people |
| Who may enter | Everybody the server lets in; guests are [open](#unresolved-decisions) | Signed-in accounts without a cooldown |
| Team size | 2v2, 3v3 or Either. Either is preset | The same |
| Champion | Chosen before the search | Chosen in the lobby, after the arena is known |
| Arena | Random, seldom the same twice | Three offered, each team removes one |
| Bots | The same number in both teams | Never |
| Joining a running match | Possible, can be switched off | Never |
| Rating | One per team size, hidden | One per team size, visible |
| Ready check | None. You asked to play now | 30 s, everybody must accept |
| Other things while searching | Menus, Training, a match against bots | The same, and Quick Play |
| Connection lost | A bot plays on, as today | The round goes on, the champion stands still. Before the next round the match waits, up to 60 s per team |
| Leaving | Free once, then a short wait | A defeat, a rating loss and a cooldown |

- **M1.** Both queues use one service, one search and one set of messages. They differ in data (limits, times, what is allowed) and not in code.
- **M2.** Private rooms stay as they are: the same button, the same code and link, the same lobby, bots and results, and no waiting between rounds. Nothing there is rated. The three messages `createRoom`, `joinRoom` and `reconnect` do not change.
- **M3.** A server that runs without a service (`npm run server`, `npm run online`, the home network) shows no "Find a match". Everything else on the start screen works as today.

## 2. Parts and responsibilities

```mermaid
flowchart LR
  C["Client<br/>(browser)"]
  subgraph SVC["Service process"]
    MM["Matchmaking<br/>tickets, search, ready checks"]
    ACC["Accounts #523<br/>identity, conduct record"]
    RAT["Ratings #524<br/>expect, apply"]
    DB[("Database")]
  end
  subgraph REG["Region (one or more)"]
    R["Router<br/>public port, room table"]
    K1["Room child<br/>lobby and match"]
    K2["Room child"]
  end
  C <-- "service connection:<br/>search, ready check" --> MM
  C <-- "room connection:<br/>lobby, input, snapshots" --> R
  R -- "registers, results" --> MM
  MM -- "reserve, open" --> R
  R --- K1
  R --- K2
  MM --- ACC
  MM --- RAT
  ACC --- DB
  RAT --- DB
```

| Part | Does | Does not |
| --- | --- | --- |
| **Client** | Measures the way to each region, shows the state, sends wishes (search, accept, vote, pick), keeps two connections | Decide anything. What it says about itself (latency, "I accepted") is checked or harmless |
| **Matchmaking** (in the service) | Holds tickets and parties, searches, reserves rooms, runs the ready check, hands out seat passes, records results once | Run a lobby or a match, know health or positions, store ratings |
| **Accounts** (#523, in the service) | Says which account a connection belongs to, its name, and its conduct record: cooldown step, closed until when | Know queues |
| **Ratings** (#524, in the service) | Gives rating and RD per account, team size and queue; answers `expect(teamA, teamB)`; turns a result into rating changes, once | Choose matches |
| **Router** (one per region) | Reports its free rooms, starts a room when ordered, lets only valid passes in, relays, keeps results until the service has them | Know ratings, choose players, know why a room exists |
| **Room child** (match server) | Runs lobby, veto, selection, the waits between rounds, surrender and the match on the one sim; is the only one that says who won and who was away | Talk to the service or the database |

- **M4.** The service is one Node process with three modules and one database. It is a separate process from the router, also when both run in the same container. A crash or a restart of the service does not touch a running match.
- **M5.** The rules of the search, the parties and the ready check live in a package without network, clock or randomness of its own (`packages/matchmaking`). Time and random numbers come in from outside, as with `Room` today. So every rule here can be tested in milliseconds.
- **M6.** The router dials the service, not the other way round. A game server needs no open port besides the one for players, and a new region is a new router with an address and a key.
- **M7.** The room child is the only source for a result, and the service the only source for its consequences. No client message contains a result, a rating or a latency that counts for Ranked without a check.
- **M8.** The client has one connection to the service, open on every screen while the player searches, is in a party or in a managed match, and at most one connection to a room, as today. If one breaks, the other goes on.
- **M9.** In one container both can stand behind one public port: `/service` goes to the service, everything else to the router. That fits the one domain of #521.

What each release of the game needs from the others stands in [Dependencies](#dependencies).

## 3. Tickets and parties

```mermaid
stateDiagram-v2
  [*] --> Searching: enter
  Searching --> Searching: change size, regions or champion
  Searching --> Reserving: group found
  Reserving --> Searching: no free server
  Reserving --> Placing: Quick Play
  Reserving --> ReadyCheck: Ranked
  ReadyCheck --> Searching: somebody else declined or missed
  ReadyCheck --> [*]: you declined or missed
  ReadyCheck --> Placing: all accepted
  Placing --> Searching: lobby failed
  Placing --> Lobby: Ranked, all arrived
  Placing --> Match: Quick Play
  Lobby --> Searching: somebody else was missing at the start
  Lobby --> [*]: you were missing at the start
  Lobby --> Match: both teams shown
  Match --> [*]: result stored
  Searching --> [*]: cancel, or away too long
```

### Entering

- **M10.** An account has at most one Quick Play ticket and one Ranked ticket. Both may run at once. A second browser tab takes the search over; the first says "You are searching in another window".
- **M11.** When a player presses the button, the service checks: signed in as needed, no cooldown (Ranked), no Ranked match still running, at least one region in reach, party complete. A refusal says which one, and what to do.
- **M12.** While a Ranked match or its lobby runs, that account searches for nothing. Creating or joining a private room ends both searches; the screen says so before.
- **M13.** A ticket remembers when it started. That moment is the player's **priority** and never changes while the ticket lives: not by a failed ready check, not by a failed lobby, not by a change of champion, size or region.

### Cancelling

- **M14.** The search stops at once, without a question and without a penalty, from: the indicator on every menu screen, the queue screen, the Escape menu in a match. A connection that is gone for more than *30 s* cancels too.
- **M15.** After "all accepted" there is nothing to cancel any more, and the lobby has no way out (M95).
- **M16.** A player who has not moved mouse or keys for *2 min* gets no ready check; the ticket keeps its place and says "away". After *20 min* the page asks "Still looking?" and the search ends after another minute. Otherwise a forgotten tab would keep a sleeping server awake (#521).

### Surviving trouble

- **M17.** A reload of the page keeps the ticket: the service waits *30 s* for the account to come back.
- **M18.** With each ticket the client gets a signed copy of it. If the service restarts, the client sends the copy back and has its old place again. The signature stops anybody from inventing a waiting time. Copies older than *10 min* since the last contact are refused.
- **M19.** Tickets, parties and ready checks live in memory only. The database holds what must survive: accounts, ratings, conduct records, results.

### Parties

- **M20.** A party has two or three members. A party of three can only search for 3v3, whatever is chosen.
- **M21.** A party is one ticket and is never split: one team, one ready check, one way back. It uses the regions that all its members allow.
- **M22.** The leader starts a search; every member can cancel it for all. Everybody sees who did. In Quick Play the members need different champions before the button works.
- **M23.** If somebody joins or leaves the party, the search ends for all. They start again with the new party.
- **M24.** Ranked asks more of a party: nobody has a cooldown, and the best and the worst member are no further apart than the hard limit for skill (M26). The screen names the reason, not the person's rating.

How a party is formed (invitations, friends list) belongs to #532. Until then this design works with solo tickets only.

## 4. The search

### What a good match is

In this order. A later point never beats an earlier one.

1. **Allowed:** the hard limits hold. They never widen, however long somebody waits.
2. **Whoever waited longest comes first.** The others are chosen around that ticket. Only if nothing is allowed for it, the next one gets its turn.
3. **The larger full match:** 3v3 with six people, then 2v2 with four.
4. **People before bots** (Quick Play only), and a fresh match before a place in a running one.
5. **The lowest cost:** even teams, similar skill, equal parties, a short way to the server, long waiting players first.

### Hard limits

| | Quick Play | Ranked |
| --- | --- | --- |
| People in a match | At least one in each team | All of them |
| Difference between two players | *700* rating points | *400* |
| Distance of E from 0.5 | *0.20* (70 : 30) | *0.15* (65 : 35) |
| Way to the server and back (RTT) | *150 ms* | *100 ms* |
| Same champion twice in a team | Never | Never (in the lobby) |
| Party | Whole, in one team | Whole, in one team |

- **M25.** No waiting time, no low population and no setting of a player moves a hard limit in Ranked. If a group cannot be fair, there is no match, and the indicator says why (M149).
- **M26.** In Ranked the difference counts between all players of the match, members of the same party included. So a strong player cannot pull a weak friend into matches of the wrong level, or be carried by one.
- **M27.** In Quick Play it counts only between players who did not choose each other. Friends of very different skill can play together; the balance of the teams accounts for it.

### Soft limits

Each search starts narrow and widens with the waiting time of the ticket it is built around. After the time in the last column the soft limit has reached the hard one.

| | Quick Play | Ranked |
| --- | --- | --- |
| Difference between two players | *250 → 700* in *30 s* | *150 → 400* in *120 s* |
| Distance of E from 0.5 | *0.10 → 0.20* in *30 s* | *0.05 → 0.15* in *120 s* |
| RTT | *80 → 150 ms* in *30 s* | *60 → 100 ms* in *60 s* |
| Largest party of each team | Equal at once, one apart from *10 s*, two apart from *25 s* | Equal at once, one apart from *45 s*, two apart from *120 s* |
| 2v2 waits for a likely 3v3 | at most *30 s* | at most *60 s* |
| Bots | One in each team from *30 s*, two from *60 s* | Never |

- **M28.** No bot joins before the search is at its widest. Otherwise two groups who could have played each other get bots instead: in the prototype this happened to a party of three and three single players.
- **M29.** "Party level" compares the largest party of each team: 1, 2 or 3. Two and one against two and one is equal. Three against two and one is one apart. Three against three single players is two apart.

### Strength and expectation

For a team of n players with rating r and deviation RD:

```
strength  S  = mean(r) + bonus        bonus: 0 alone, 30 with a party of two, 60 with a party of three
doubt     D  = sqrt(sum of RD²) / n
g(x)         = 1 / sqrt(1 + 3 q² x² / π²)        q = ln 10 / 400
E(A beats B) = 1 / (1 + 10^( −g(sqrt(D_A² + D_B²)) · (S_A − S_B) / 400 ))
```

- **M30.** The rating module owns this function, `expect(teamA, teamB)`. The search and the rating update use the same one. If they differed, the search could build matches that the rating thinks are unfair.
- **M31.** The bonus for a party (*30* and *60* points) stands for playing together, not for skill. Alone it moves E from 0.50 to 0.54 (two) or 0.58 (three). It is a guess until there are results to measure it with.
- **M32.** Doubt works twice. In E it pulls the expectation of unknown players towards 0.5. In the cost, a difference in doubt between the teams costs extra, so new players are spread over both teams and do not all sit in one.
- **M33.** Ratings of 2v2 and 3v3 are separate, and so are those of Quick Play and Ranked: four numbers with their own RD. A ticket for Either is judged with the 2v2 rating for a 2v2 and the 3v3 rating for a 3v3.

What a difference in mean strength does, with RD 80: 25 points give E 0.54, 50 give 0.57, 100 give 0.64, 200 give 0.75. So the narrow Ranked limit of 0.05 is about 36 points of team strength, the hard one of 0.15 about 111.

### The algorithm

- **M34.** The service runs one pass per queue every second and at once when a ticket enters.
- **M35.** A pass walks over the tickets from the longest waiting to the newest. The current one is the **anchor**. Its waiting time sets the soft limits.
- **M36.** The candidates are the tickets that fit the team size, the regions and the difference in skill to the anchor. At most the *12* nearest in rating are tried, in every split into two teams. That is exact for small populations and cheap for large ones.
- **M37.** Of all allowed matches the one with the lowest cost wins. Equal costs are decided at random.

```
cost = 3 · |E − 0.5| / hard limit
     +     largest difference between two players / hard limit
     + 0.5 · party level apart
     +     worst RTT / hard limit
     + 0.5 · |mean RD of A − mean RD of B| / 350
     − 2 · min(1, mean waiting time / 120 s)
```

```
for each ticket, longest waiting first, as anchor:
    skip it if it is already used in this pass
    match = best 3v3 of six people around the anchor
    if none, and (anchor does not want 3v3, or waited the hold, or a 3v3 is not likely soon):
        match = best 2v2 of four people
    Quick Play only:
        if none and waited 30 s:  best 3v3 with two people a team, else best 2v2 with one a team
        if none and waited 60 s:  best 3v3 with one person a team
        if none and waited 30 s:  a free place in a running match
    if match: take its tickets out, reserve a room
```

- **M38.** "Likely soon" is a small sum: the missing players for a 3v3, divided by how many entered this queue per second in the last *5 min*. If that takes longer than what is left of the hold, a 2v2 does not wait. So four friends alone in the evening start at once, and a busy queue makes 3v3 matches.
- **M39.** For each group the region is the one with the shortest way for the player who is worst off, among the regions that all allow and that have a free room.
- **M40.** Meeting the same people again costs nothing and makes nobody wait. In a small community they are the point. #524 records repeated match-ups for a later look.

One pass costs less than 1 ms with 6 tickets, up to 9 ms with 20, 35 ms with 60 and 140 ms with 200 (measured in the prototype on a laptop). The service runs no match, so nobody feels it. Above 200 waiting tickets a pass should be split by region and rating; that is far away.

### How it behaves

**People who come at the same moment**, all alone, all "Either", similar skill, nobody else expected:

| People | Quick Play | Ranked |
| --- | --- | --- |
| 1 | Waits. Is told so, and offered Training or a match against bots meanwhile | Waits |
| 2 | After 30 s a 2v2, one person and one bot in each team | Wait |
| 3 | After 30 s two of them as above, the third waits, or joins them in a bot's place (M50) | Wait |
| 4 | 2v2 at once | 2v2 at once |
| 5 | 2v2 at once, one waits and may join when a place gets free | 2v2 at once, one waits |
| 6 | 3v3 at once | 3v3 at once |
| 7 | 3v3 at once, one waits | 3v3 at once, one waits |
| 8 | 3v3 at once, the other two a 2v2 with bots after 30 s | 3v3 at once, two wait |
| 9 | 3v3 at once, two get a 2v2 with bots after 30 s, one waits | 3v3 at once, three wait |
| 10 | 3v3 and 2v2 at once | 3v3 and 2v2 at once |
| 12 | Two 3v3 at once | Two 3v3 at once |
| 16 | Two 3v3 and one 2v2 at once | The same |
| 20 | Three 3v3 at once, two get a 2v2 with bots after 30 s | Three 3v3 at once, two wait |

If people arrive at a rate of one every ten seconds, the 2v2 for four waits: 11 s in Quick Play, 41 s in Ranked. That is the hold at work.

**Parties and unequal skill** (rating 1500 where nothing else is said):

| Who searches | Quick Play | Ranked |
| --- | --- | --- |
| Party of 2, and 2 alone | 2v2 after 10 s, E 0.54 | 2v2 after 45 s |
| Party of 2 and 1 alone, twice | 3v3 at once, E 0.50 | 3v3 at once |
| Party of 3, party of 2, and 1 alone | 3v3 after 10 s, E 0.54 | 3v3 after 45 s |
| Party of 3, and 3 alone | 3v3 after 25 s, E 0.58 | 3v3 after 120 s |
| 1720, 1540, 1480, 1360 | 2v2 after 8 s: 1720 and 1360 against 1540 and 1480, E 0.54 | The same match after 101 s |
| 1880, 1500, 1490, 1480 | After 30 s two of the similar ones with bots; the other two wait or join | Never: even the best split gives E 0.74. The indicator says so |
| One new player (RD 350), 1600, 1540, 1450 | 2v2 at once, E 0.49 | 2v2 at once |

The other two splits of the fifth row would have E 0.70 and 0.76. The search finds the only fair one.

**Whole evenings.** Everybody plays alone and plays Quick Play all the time, half of them also look for Ranked:

| Players online | Quick Play wait, median and 9 of 10 | Only people | 3v3 | Ranked wait, median and 9 of 10 | 3v3 |
| --- | --- | --- | --- | --- | --- |
| 4 | 30 s, 54 s | 18 % | 0 % | No match: only two look | |
| 6 | 30 s, 146 s | 15 % | 0 % | No match: only three look | |
| 8 | 30 s, 50 s | 27 % | 0 % | 62 s, 265 s; in 24 of 40 runs none | 0 % |
| 12 | 30 s, 57 s | 23 % | 1 % | 63 s, 463 s | 12 % |
| 20 | 29 s, 30 s | 32 % | 2 % | 42 s, 323 s | 22 % |
| 40 | 17 s, 30 s | 54 % | 5 % | 35 s, 195 s | 40 % |
| 100 | 10 s, 28 s | 86 % | 44 % | 29 s, 97 s | 55 % |

What this says:

- Below about 40 players, Quick Play is a game with a few bots and few 3v3 matches. That is the price of short waits, and why joining running matches matters.
- Ranked matches are even where they happen: E is 1 to 3 points from 0.5 in the middle, 7 to 9 in the worst tenth.
- With 90 of 100 single accepts, 35 to 40 % of the ready checks fail. A failed check must therefore cost nothing (M73).
- Four regulars are not always a Ranked match. With skills spread by 200 points, a group of four fits within 400 points in 50 % of the cases, five in 82 %, six in 97 %. With a limit of 500 it is 64, 94 and 99 %. The limit starts at 400 and is the first number to change if the same four people keep waiting.

## 5. Quick Play

### Entering

- **M41.** The champion is chosen on the queue screen before the search; the last one is preset. It can be changed while searching, and the waiting time stays.
- **M42.** Each champion appears once per team. The other team may have the same one. The search never moves a player to another champion. If the champion is what keeps a ticket waiting for more than *20 s*, the indicator says that another one would be faster.
- **M43.** When a match is found, the plate says so for *3 s* with a sound, then the page goes there. A match against bots ends, a lesson keeps every passed exercise. There is no ready check. Stopping the search in these three seconds still works.
- **M44.** While a Ranked ready check runs for a player, Quick Play places them nowhere. The search goes on afterwards.
- **M45.** The match starts when all pages have loaded, at the latest after *15 s*. Whoever is missing is played by a bot until they arrive.

### Bots

- **M46.** Both teams always start with the same number of people. Bots fill the rest. Two people never play together against two bots in this queue; "Play against bots" and private rooms are there for that.
- **M47.** The bots' difficulty follows the mean hidden rating of the match: *under 1300* easy, *1300 to 1700* normal, *above 1700* hard. Bots take champions that nobody in their team has.
- **M48.** A bot is named as a bot in the loading screen, on the scoreboard and in the result, as today.

### Arenas

- **M49.** The arena is drawn from those that support the team size (today all three). Each player's last two arenas count: the last with *1*, the one before with *0.5*. The weight of an arena is `1 / (1 + 4 · mean over all players)`.

An arena that everybody has just played gets a weight of 0.2 against 1 for a fresh one: with three arenas and the same six people, the chance of the same arena twice in a row falls from 33 % to about 12 %. It can still happen.

### Joining a running match

```mermaid
sequenceDiagram
  participant P as Player
  participant S as Service
  participant R as Room
  P->>S: Quick Play, Quillon, joining allowed
  Note over S: 30 s, no fresh match possible
  S->>R: backfill: seat 4, Quillon
  R-->>S: yes, 1:1, Quillon is free in that team
  S-->>P: seat pass
  P->>R: claimSeat
  R-->>P: match so far. You are dead until the next round
  Note over R: the bot finishes the round
  R->>R: round ends. Seat 4: player in, Quillon in, bot out
  R-->>P: next round, full health
```

- **M50.** A free place is offered only if all of this is true: no fresh match was possible after *30 s*; the player allows it ("Join running matches", preset Yes); **neither team is one round from winning**; the champion is free in that team; hard limits for skill and RTT hold; the seat is played by a bot and not held for somebody.
- **M51.** The place goes to the team with fewer people. After joining, one team has at most one person more than the other. Among several matches the one with the lowest cost wins.
- **M52.** The room checks the score again when the player arrives. If a round ended meanwhile and a team is now one round from winning, the seat is refused and the search goes on with its old waiting time. So a joining player always gets at least one whole round.
- **M53.** The player enters **as dead**: they see the arena with the sight of their living teammates, nothing more, exactly like a dead player today. The bot plays the round to its end with its own champion.
- **M54.** At the next round reset the bot is gone and the player starts with their chosen champion, full health and no cooldowns. Kills, deaths and numbers of the seat continue in the scoreboard; the new player's own numbers start at 0.
- **M55.** A party joins only if one team has enough bot seats for all of its members and the rule of one person more holds afterwards. In practice that is rare, so parties are mostly placed in fresh matches.
- **M56.** A match that had a bot or a joining player at any time does not change hidden ratings. Only matches that were full of people from start to end do.

### Leaving, dropping out, moving to Ranked

- **M57.** A lost connection works as today: the champion stands still for 10 s, then a bot plays, and the player can come back at any time. After *60 s* the seat may be given to somebody else. Who returns after that reads "Your place was taken" and can search again. No penalty.
- **M58.** Leaving on purpose puts a bot in the seat at once. The first time in 24 hours is free. After that Quick Play pauses for *2, 5, 10 min*. It never touches Ranked, and Training and private rooms stay open.
- **M59.** It costs nothing to leave for Ranked, after a server failure, or when no other person is left in the match.
- **M60.** Players who move to Ranked are replaced by bots at the same moment, however many they are. Their seats are held (M77). The others read "Mika and Jonna moved to a Ranked match".
- **M61.** If several leave, the match goes on with bots, even with unequal numbers of people. New players go to the smaller side first. Nobody is moved between teams.
- **M62.** If the last person leaves, the match ends without a result and the room is free. If only one team still has people, they may go on, and leaving is free for them.
- **M63.** The result screen offers "Next match" (filled), which searches again with the same champion and settings, and "Change champion".

## 6. Ranked: from the search to the lobby

- **M64.** A Ranked match starts only with two full teams of people. No bot and no replacement ever enters it: not at the start, not for a missing player, not after an abandonment.
- **M65.** A player can start and stop looking for Ranked from the queue screen and from the Escape menu of a Quick Play match, a match against bots, a lesson or the Practice Range. From the Escape menu it uses the last team size. The indicator shows how many are looking and how it stands (M146, M149).

### The normal way

```mermaid
sequenceDiagram
  participant P as Six players
  participant S as Service
  participant Q as Quick Play room
  participant R as Router
  participant L as Ranked room
  P->>S: look for Ranked (some play Quick Play)
  S->>R: reserve a room, 45 s
  R-->>S: reserved
  S-->>P: ready check, 30 s
  P->>S: accept (their matches go on)
  S-->>P: 1 of 6 ... 6 of 6
  S->>R: open the room, players and teams
  R->>L: start
  L-->>S: opened
  S->>Q: three players are moving, hold their seats
  Note over Q: bots play on
  S-->>P: seat pass
  P->>L: claimSeat
  L-->>P: lobby: remove one arena
  Note over L: veto, selection, both teams, loading
  L-->>S: match started
  S->>Q: give the held seats free
  L-->>S: result
  S-->>P: rating before and after
```

### Reservation

- **M66.** The service reserves a room **before** anybody sees a ready check. If no server is free, there is no check; the indicator says "group found, waiting for a free server", and the group is searched again every second. A check that nobody could play after is worse than waiting.
- **M67.** A reservation ends by itself after *45 s*. So a service that dies leaves no blocked room behind.
- **M68.** A Quick Play room whose people all belong to the group counts as free, because it is free as soon as they move. Without this rule a server with a single room (#521) could never start a Ranked match for the people who play on it.

### Ready check

- **M69.** All people of the group see the check at the same moment, with *30 s*, the team size and the place of the server. It shows how many have accepted, never who, and no names. Nobody can decline because of a name.
- **M70.** Whatever runs, goes on: a Quick Play match, a lesson, a match against bots, reading. Nothing is paused, moved or covered (M151).
- **M71.** Accept is one key press. Decline is a held key, so that nobody loses a check by a slip. An accepted check cannot be taken back.
- **M72.** The check ends at once when the last person accepts or the first one declines. Otherwise when the time is up.
- **M73.** After a failed check:

| Who | What happens |
| --- | --- |
| Accepted | Nothing changes: same activity, same ticket, same priority. The plate says "Not this time" for *4 s* |
| Had not answered yet, and somebody else declined | The same |
| Declined | The Ranked search ends. No penalty |
| Did not answer in time | The Ranked search ends. No penalty. The plate offers to look again with one key |
| In a party with one who declined or missed | The search ends for the whole party. The others have their old priority back if they look again within *5 min*, alone or in another party |

- **M74.** The next check for the same player comes *10 s* later at the earliest.
- **M75.** Whoever lets *3* checks fail within *30 min* cannot look for Ranked for *5 min*. This is not a cooldown step (M114) and changes no rating.

### Moving over

- **M76.** When all have accepted, the service orders the room, waits until the room says "open", and then sends each player a **seat pass**: a signed note for one seat in one room, usable once, valid for *30 s*. The client leaves its room and enters the new one with it.
- **M77.** A Quick Play seat left this way is **held**: a bot plays it at once, and only its player can take it back. The hold ends when the Ranked match has started, or after *90 s*. There is no penalty and no message that sounds like one.
- **M78.** A lesson, the Practice Range or a match against bots stays paused behind the lobby until the Ranked match starts. Then it ends; passed exercises are stored.
- **M79.** A Quick Play ticket of the same player rests during that time and ends when the match starts.
- **M80.** Everybody has *15 s* to arrive. The lobby opens, and the veto starts, only when both teams are complete. Before that the page shows how many have arrived, and nothing to choose. So a player is either looking or in a full lobby, never in a half-full one.

### When it goes wrong

- **M81.** If the room does not open, or somebody has not arrived after 15 s, there is no lobby and the room closes. Everybody goes back by themselves: into the held Quick Play seat if that match still runs, into the paused lesson, or to the screen where they were. All tickets go on with their old priority.
- **M82.** Whoever accepted and did not arrive is treated like a missed check: their search ends, no penalty, and it counts for M75. If the room was at fault, it counts for nobody.
- **M83.** Coming back into a Quick Play match uses today's `reconnect` with the held token. The champion is where the bot has it. If the match has ended, the player gets its result and stands on the queue screen, still looking for Ranked.

```mermaid
sequenceDiagram
  participant P as Six players
  participant S as Service
  participant R as Router
  participant Q as Quick Play room
  P->>S: 6 of 6 accepted
  S->>R: open
  R--xS: failed (or silence for 5 s)
  S-->>P: the lobby could not open, our fault
  Note over P,Q: nobody has left their match yet
  S->>S: tickets go on, old priority
  rect rgba(128,128,128,0.15)
    Note over P,Q: Or: the room opens, five of six arrive
    S->>Q: hold the seats of three players
    S-->>P: no lobby this time
    P->>Q: reconnect with the held token
    Q-->>P: the match, the bot steps back
  end
```

## 7. Ranked: the lobby

| Step | Time | Ends early |
| --- | --- | --- |
| Arena veto | 10 s | When both teams are unanimous |
| The arena is shown | *3 s* | No |
| Champion selection | 30 s | When all have locked in |
| Both teams are shown, pages load | *5 s*, at most *20 s* | When all are connected and have loaded, not before 5 s |
| Countdown of the match | 3 s, as in every match | No |

From the last "accept" to the countdown this takes about 30 s for a quick group and 78 s at most, arrival included. A held seat (90 s) outlasts it, so the way back is open until the match has started.

### Arena veto

- **M84.** Three arenas that support the team size are offered, the same three for both teams, in the same order. Today there are exactly three. With more, three are drawn with the weights of M49. With two, the same rules apply to two; with one, the step is left out.
- **M85.** Every player has one vote: the arena to **remove**. Teammates see each other's votes at once, with names. Everybody can move their vote until it is locked.
- **M86.** Nothing about the other team's votes is sent to the client, not even that there are any. So no changed page can show them.
- **M87.** If all connected players of a team vote for the same arena, that vote is locked at once. Otherwise the most votes count when the 10 s are over. If two arenas have the same number, one of them is drawn. A team without a vote removes nothing.
- **M88.** What is left decides:

| Votes | Left | The arena |
| --- | --- | --- |
| Two different arenas | One | That one |
| Twice the same | Two | Drawn, equal chances |
| Only one team removed one | Two | Drawn, equal chances |
| No team removed one | Three | Drawn, equal chances |

- **M89.** Then both teams see for *3 s* what was removed by whom, and the arena.

### Champion selection

- **M90.** For 30 s everybody chooses at the same time. Champion, "choosing" or "locked in" of each teammate are visible live. Of the other team only the number of locked players is known.
- **M91.** The first player of a team who locks a champion has it. It turns grey for the teammates, with the name of its owner. If two lock the same one at almost the same time, the server's order decides, and the second is told. A lock is final.
- **M92.** The other team may have the same champion.
- **M93.** When the time is up, a highlighted champion that is still free is locked. If nothing is highlighted, or it was taken, the player gets a random free one. The last champion the player used is highlighted from the start, if it is free, so a slow player does not get a stranger.
- **M94.** Then both teams are shown to everybody: champions, names, arena. Nothing can be changed any more. This is the time to load.

### Lobby rules

- **M95.** **The lobby offers no way to leave.** It has no such button, Escape opens only the settings, and the room ignores a `leave` that a changed page sends. A closed tab is a lost connection. It stops no clock, and the player can come back at any time (M130). Votes and the "unanimous" rule count only the connected; an unlocked champion follows M93.
- **M96.** **The match starts with two full teams or not at all.** It should start when the last step of the table above ends. If a player is not connected at that moment, the lobby closes:

| Who | What happens |
| --- | --- |
| The other players | Back to what they did before, as in M81. They go on looking with their old priority |
| The missing player | The search ends. One cooldown step (M114). No rating change, because no match was played |
| In a party with the missing player | The party's search ends, because one member has a cooldown (M117). The others have their old priority back if they look again within *5 min* |

If the server or its network was at fault (M126, M127), nobody gets a step and everybody keeps the priority. Somebody who is connected and still loading is not missing.
- **M97.** Teams do not change in the lobby. There is no chat; names, votes and highlighted champions are the way to agree.

## 8. Competitive integrity

### Five ways not to be there

| | What it is | Match | Cooldown | Rating |
| --- | --- | --- | --- | --- |
| **Failed ready check** | Declined, missed, or did not arrive | None was played | None. 5 min wait after three in 30 min | None |
| **Missing at the start** | Was in the lobby, but is not connected when the match should start | None was played, the lobby closes (M96) | Next step | None |
| **Temporary disconnect** | The connection is gone, the player did not choose it, and it does not become abandonment | The round goes on. The match waits before the next round while there is budget | None | The normal result |
| **Abandonment** | Left on purpose, was away for 60 s in one go or 120 s in total, or did nothing for 60 s | Goes on without the player, no waiting | Next step | Section [Rating](#rating) |
| **Server failure** | The room, the router or their network broke | Ends as void | None | None |

```mermaid
stateDiagram-v2
  [*] --> Playing
  Playing --> Missing: connection lost
  Missing --> Playing: back in time
  Missing --> Abandoned: away 60 s at once or 120 s in total
  Playing --> Abandoned: 60 s without any input
  Abandoned --> PlayingMarked: comes back
  PlayingMarked --> Abandoned: gone again
  Playing --> Left: leaves on purpose
  Missing --> Left: leaves on purpose
  PlayingMarked --> Left: leaves on purpose
  Left --> [*]: cannot return
  Playing --> [*]: match ends
  Missing --> [*]: match ends, normal result
  PlayingMarked --> [*]: match ends, cooldown stays
  Abandoned --> [*]: match ends, counts as a defeat
```

### Waiting between rounds

- **M98.** **A running round is never paused.** When a connection is lost, the round goes on for everybody. The champion of the missing player gets no input: it stands still and can be hit. If the player is back while it is alive, they play on at once.
- **M99.** Lost means: the connection closed, or no answer to the server's ping (every second) for *3 s*. A page in the background still answers; it is not lost.
- **M100.** Each team has **60 s of waiting for the whole match**, used only between rounds. If somebody is missing when the next countdown should begin, the match waits by itself. The clock of a team runs only while the match waits and somebody of that team is missing. If both teams miss somebody, both clocks run. What is not used stays for later.
- **M101.** The 3 s that show the end of a round are not charged. If somebody is lost **during** a countdown, also the first one of the match, the countdown stops, the match waits by the same rules, and the countdown begins again at three. The part of it that runs twice is charged to that team. So one team can never hold up a match for more than 60 s, however often it drops out.
- **M102.** The wait ends when there is nobody left to wait for: each missing player is back, or has abandoned (M110), or belongs to a team without time. Then the **normal countdown of 3 s** runs, which costs no budget (but see M101).
- **M103.** While the match waits, everybody sees who is missing and both budgets, over the arena as the last round left it. Nobody can act. During a running round only the teammates are told that somebody is missing; the other team reads it when the round is over. Today's `room` message tells everybody which seat is connected; in a running Ranked round it must leave that out for the other team.
- **M104.** Leaving on purpose causes no wait and ends a running one, if nobody else is missing. The same is true for an absence that has become abandonment, also when that player came back and is gone again.
- **M105.** Whoever comes back into a running round starts from "nothing pressed". A key that was held when the connection broke does nothing until it is pressed again.
- **M106.** Quick Play and private rooms never wait between rounds. There a bot plays on.

```mermaid
sequenceDiagram
  participant M as Mika
  participant L as Room
  participant O as The others
  M--xL: connection lost, 20 s before the round ends
  Note over L: the round goes on, Mika's champion stands still
  L-->>O: the round is over (shown for 3 s)
  Note over L: Mika has been away for 23 s
  L-->>O: waiting for Mika, 60 s left
  Note over L: 19 s
  M->>L: reconnect
  L-->>M: the match so far
  L-->>O: Mika is back. 3, 2, 1
  Note over L: next round. 41 s stay for this team
```

**How the room does it:** it does not step the match. A normal wait stands at the last tick of the round's end, before the field is reset. A countdown that was broken off stands at its tick; afterwards the room lets the part that had already run pass again and then steps the rest, so everybody sees three full seconds. The sim knows nothing about it, and a wait cannot change an outcome.

### Without a player

- **M107.** In the round in which a player is lost or leaves, the champion stays and stands still. If a round starts without the player, the champion is **not there**: the team plays two against three, or one against two. No bot, ever.
- **M108.** The player may come back **until the match ends**, also after an abandonment, but not after leaving on purpose. While their champion of this round is alive, they play on at once. Otherwise they watch with the sight of their team and start with the next round.
- **M109.** If nobody of a team is left (all abandoned or left), the match ends and the other team wins. If a whole team is missing at the start of a round but may still come back, it loses that round at once.

### When a disconnect becomes abandonment

- **M110.** At *60 s* away in one go, or *120 s* in total in one match. The time counts from the last answer of the player, in rounds, breaks and waits alike. So the others wait at most 37 s for somebody who was lost 20 s before the end of a round. A single absence that began in a round never uses up a full budget; the rest is there for the next one.
- **M111.** "Leave for good" is abandonment at once. The question before it names the price: the defeat and the length of the cooldown. Closing the tab is a disconnect, not leaving, because the server cannot tell it from a crash.
- **M112.** A connected player who gives no input for *30 s* of running rounds gets a warning. After *60 s* it is abandonment, and any input brings them back as in M108. Time as a dead player and time between rounds do not count.
- **M113.** Nothing that happens because of the server is abandonment (M126).

### Cooldowns

- **M114.** Each abandonment moves the account one step up. So does being missing at the start (M96), but without a rating loss:

| Step | Ranked is closed for | Rating loss is at least |
| --- | --- | --- |
| 1 | *5 min* | *10* |
| 2 | *30 min* | *15* |
| 3 | *2 h* | *20* |
| 4 | *12 h* | *25* |
| 5 and more | *24 h* | *30* |

- **M115.** Every *3* completed Ranked matches take one step away. Completed means: there at the end, won or lost, a surrender included. Waiting alone takes nothing away.
- **M116.** The time starts when the match ends, or at once for somebody who left on purpose or was missing at the start. It closes Ranked only. The indicator shows the time left.
- **M117.** A party cannot look for Ranked while one member has a cooldown. The cooldown belongs to the one who left, never to the party.

### Rating

The formula belongs to #524. This design says which results go into it.

| Player | Their team wins | Their team loses |
| --- | --- | --- |
| There at the end | Full gain | Full loss |
| Connection gone at the end, but no abandonment | Full gain | Full loss |
| Teammate of somebody who abandoned, not in their party | Full gain | **Half the loss** |
| Teammate in the **same party** | Full gain | Full loss |
| Abandoned and not there at the end, or left | Counts as a **defeat**, at least the loss of the step | The same |
| Abandoned, came back, there at the end | Full gain | Full loss |
| Opponents | Full gain or loss, as always | |

- **M118.** The cooldown asks: were you away too long? The rating asks: if so, were you there at the end? So it is always worth coming back, and never free to have been away.
- **M119.** The half loss applies if a teammate from outside the own party abandoned, and was away at the end or for the start of at least one round. Somebody who abandoned gets no half loss.
- **M120.** A party gets no protection from its own members. Otherwise one of three friends could leave each lost match to save the others half of it.
- **M121.** Each match changes ratings at most once, for all its players together (#524).

An example with plain Glicko-2, all six players at 1500 with RD 80: a defeat costs 17 points. The abandoning player on step 1 loses 17 (more than the minimum of 10). An unprotected teammate loses 17, a protected one 9. The winners gain 17.

### Surrender

- **M122.** The remaining players may surrender only while a teammate who abandoned or left is away. In a full team there is no surrender.
- **M123.** One player holds the key, the others have *15 s*. It takes **all** remaining players: two of two, or one alone. A no or no answer ends the vote; the next one is possible after *30 s*.
- **M124.** The match ends as a defeat. For everybody who stayed it is a completed match: normal rules, half loss where it applies, and it counts for M115.
- **M125.** Nothing pushes towards it. Playing on two against three is just as normal, and a victory counts in full.

### Server failures

- **M126.** If the room or the router breaks, the match is **void**: no rating, no cooldown, no step back either. Everybody reads "The server had a problem. This match does not count" and gets the old priority back when they look again within *5 min*.
- **M127.** If at least half of all players, **with somebody from each team**, are lost within *3 s*, it is treated as a network failure. The round goes on as always, but from then on the absence does not count towards abandonment, and a wait before the next round uses no budget. The match is void if at least half are still missing after *60 s*, also in the middle of a round, or at the moment that would decide the match. If not, the normal rules go on. In the lobby nobody gets a step. A single team cannot cause this by pulling the plug together.
- **M128.** If only the service breaks, matches go on. The router keeps each result and delivers it when the service is back, as often as needed; the service counts it once.
- **M129.** If a router comes back and does not know a match any more, or is gone for *10 min*, its open matches are void.

### Coming back, and the end of a match

- **M130.** While a managed match or its lobby runs, its player finds "Return to your match" as the first button on the start screen, whatever happened to the page. In the same tab the normal token is enough, as today. From another tab, browser or computer the service gives a new seat pass for the same seat, and the older connection closes. The offer ends with the match, or when the player left on purpose, or when a Quick Play seat was given away (M57).
- **M131.** A managed room plays one match. Then it reports the result, shows everybody the result screen, and closes when all have gone or after *60 s*. It does not go back to a lobby like a private room.
- **M132.** A match is complete when the room child has named a winner: three rounds won, a surrender, or nobody left in the other team. The router hands the result on, the service stores it once and the rating module changes the ratings of all players in the same step.
- **M133.** The result screen shows the rating before, after and the difference as soon as the service sends it, normally within a second. If that takes longer, it says "Your rating follows", and the queue screen shows it later.
- **M134.** Ranked never searches again by itself. "Look again" starts a new ticket with a new waiting time.

### Abuse, and what stops it

| Trick | What stops it |
| --- | --- |
| Declining until the opponents look easy | The check shows no names; three failed checks give a wait |
| Closing the page in the lobby because of the arena or the teammates | No way to leave, and whoever is missing at the start gets a cooldown step |
| Pulling the plug to stop a fight | Nothing stops. The champion stands still and can be hit |
| Pulling the plug for a longer break between rounds, or to restart the countdown | 60 s per team and match with everything counted, shown with a name; the time away counts towards abandonment |
| Pulling the plug instead of losing | It stays a defeat. After 60 s away it is an abandonment with a minimum loss |
| Losing players void the match together | Needs people of both teams (M127) |
| One friend leaves to halve the loss of the others | No half loss inside a party |
| Strong player pulls a weak friend up | The difference counts inside the party too |
| Standing still in a corner | Idle rule: warning, then abandonment |
| Two tabs, two tickets | One ticket per account and queue |
| Invented waiting time or seat | Tickets and passes are signed, passes work once |
| Faking a short way to the server | The router measures again at the start; its value counts next time (M141) |
| Agreed results between friends | #524 records match-ups and results for a later look. Nothing is punished by itself |
| Moving to Ranked to escape a lost Quick Play match | Allowed: Quick Play has no visible rating, and a held seat never costs the others a person for long |

## 9. Regions and latency

- **M135.** The first version has one region, and nothing in the screens or messages has to change for a second: a region is a router with a name, an address and a key. With one region the server line shows its delay and no choice.
- **M136.** When a search starts, and every *10 min* while it runs, the client opens a short connection to each region and takes the middle value of *5* round trips. It never measures during a fight in a Ranked match.
- **M137.** Regions are chosen automatically: all that are within the limit of the queue and not excluded. The search takes the one that is best for the worst-placed player (M39).
- **M138.** "Choose servers" lists the regions with their delay; each can be excluded. The last one cannot. The choice is stored in the browser and is one setting for both queues.
- **M139.** Quick Play is patient: *80 ms* at first, *150 ms* after 30 s. A player who is further away from every region can press "Play anyway" and gets a personal limit of *250 ms*. Because the server decides everything, a long way hurts mostly the player who has it.
- **M140.** Ranked has a hard limit of *100 ms*, for each player, without an exception. Who is above it reads the measured value and the limit instead of a search that cannot end.
- **M141.** The router measures the same way from its side when the player arrives and during the match, and the result carries the median. If its value is more than *30 ms* above what the client reported, the router's value is used for the next *24 h*.

**Where 100 ms comes from.** Today an action reaches the screen after one round trip plus about 100 ms, since the page draws the past and predicts nothing. A person needs about 250 ms to react. The answer to an attack is then fair up to about 500 ms in total, which would allow 150 ms of round trip. 100 ms leaves room for a restless connection. This is reasoning, not a measurement.

**How it will be checked.** (1) In the first online play, results record median and worst delay of each player; compare wins and complaints above and below 60 ms. (2) Play the same people with 0, 50, 100 and 150 ms added on purpose, and ask without telling them which. (3) After #522 the own champion answers at once; then the limit concerns only dodging and aiming at others and may rise. Until (1) is done, the numbers of this section are guesses.

## 10. What the player sees and hears

### The start screen and the queue screen

- **M142.** "Find a match" is the first and filled button of the start screen if the server has a service. Otherwise it is missing and "Play against bots" stays the filled one (M3). ([Sheet 1](2026-12-29-matchmaking/01-start.webp))
- **M143.** One screen shows both queues side by side: what it is, what you need to choose, how many are searching, one button. No tabs, no second page. The button turns into "Stop looking" while the search runs. ([Sheet 2](2026-12-29-matchmaking/02-find-a-match-1280.webp))
- **M144.** Team size, champion, "Join running matches" and excluded servers are remembered in the browser.
- **M145.** Ranked shows a rating per team size, and "4 of 10 matches" until the account is listed (#524). Quick Play shows no rating and does not hide that it uses one: "Short waits" is the promise, and the help text says that matches are balanced by past results.

![Queue selection](2026-12-29-matchmaking/02-find-a-match-1280.webp)

### The indicator

- **M146.** While a search runs, one small line stands on **every** screen: hanging from the middle of the top edge in menus, in the lower right corner in matches and training. It shows queue, waiting time, how many are looking, and one short state. ([Sheets 3](2026-12-29-matchmaking/03-status.webp) and [4](2026-12-29-matchmaking/04-status-in-a-match.webp))
- **M147.** In menus a click opens a small panel with "Stop looking" for each queue and a way to the queue screen. In a match the mouse belongs to the fight, so the line cannot be clicked; the Escape menu has the same buttons.
- **M148.** The number counts people whose team size and regions overlap with yours, you included. Above *50* it says "50+".
- **M149.** The line always tells the truth about why it takes long. The states: searching; only you; none near your rating yet; another champion is faster; group found, waiting for a free server; reconnecting, your place is kept; away; Ranked closed for 24:10.
- **M150.** The queue screen gives a usual waiting time from the last *20* matches of that queue, and none if there are fewer than *5* from the last two hours. No countdown and no promise.

### Match found

- **M151.** The ready check is a **plate in the lower right corner**, beside the abilities. It covers no champion near the player, no health, no score, no cooldown. It slides in once and then only its bar and its marks change. It does not flash, does not dim the arena, and takes no mouse click during a match. ([Sheet 5](2026-12-29-matchmaking/05-ready-check-1280.webp))
- **M152.** *J* accepts, *K* held for half a second declines. Both can be changed in the settings. In menus the plate has two buttons as well. It never takes the focus, so Space or Enter pressed for something else cannot accept.
- **M153.** While somebody types into a field, the two keys write letters and nothing else.
- **M154.** One own sound: two rising tones, about half a second, pure and quiet beside combat, and not like any ability or warning (#516 calls this a public cue). It sounds when the check starts and once more after *15 s* if there is no answer. An accepted, failed or complete check has a short soft sound each.
- **M155.** If the page is not in front, the tab title says "Match found". If the sound is off, it stays off: title and plate still show it.
- **M156.** Progress is drawn as marks, one per person, with "4 of 6" beside them. So it works without colour and without counting. ([Sheet 6](2026-12-29-matchmaking/06-ready-check-states.webp))

### Lobby, waiting, surrender

![Champion selection](2026-12-29-matchmaking/09-champion-selection.webp)

- **M157.** The veto shows the three arenas from above, side by side, with votes as name tags under them. The question is "Remove one arena", not "vote". ([Sheets 7](2026-12-29-matchmaking/07-arena-veto.webp) and [8](2026-12-29-matchmaking/08-arena-decided.webp))
- **M158.** The champion selection is the champion screen that players know, plus the clock, the own team at the right and the count of the other team at the foot. ([Sheet 9](2026-12-29-matchmaking/09-champion-selection.webp), [10](2026-12-29-matchmaking/10-both-teams.webp))
- **M159.** The wait between rounds dims the arena and shows one plate at the top: who is missing, both budgets, and that the next round starts when the player is back or the time is up. Then the normal countdown takes over, with one line that says who is back and what is left. In a running round the teammates read one small line in the lower right corner: "Mika lost the connection. The round goes on." ([Sheets 11](2026-12-29-matchmaking/11-waiting-between-rounds.webp) and [12](2026-12-29-matchmaking/12-next-round.webp))
- **M160.** News of an abandonment and the surrender vote use the same corner plate and the same two keys as the ready check. The two never meet, because nobody searches during a Ranked match. Starting a vote is a held key. ([Sheets 13](2026-12-29-matchmaking/13-after-an-abandonment.webp) and [14](2026-12-29-matchmaking/14-surrender.webp))
- **M161.** Leaving a Ranked match asks once and names the price. The lobby has no such question, because it has no way out. "Keep playing" is the filled button. ([Sheet 15](2026-12-29-matchmaking/15-leaving.webp))
- **M162.** Whoever joins a running match sees one line at the bottom: when they play, and as whom. ([Sheet 16](2026-12-29-matchmaking/16-joining-a-running-match.webp))

### For every screen

- **M163.** The parts are those of the menus and the HUD: ring, medals, framed buttons, copper for the one main action, plates of the HUD in a match. Own team green with a dot, other team red with a diamond, so that team is never told by colour alone. Everything works at 1280×720 and at 1920×1080 and by keyboard.
- **M164.** Short sentences, no blame, no jargon: "Not this time. Somebody declined. You keep your place and are still looking." Never "error", "queue dodge" or "MMR".
- **M165.** Names, layout, pictures and sounds are our own (ADR-005).

## 11. Interfaces

Names are proposals; what is said is the decision. Times on the wire are always "milliseconds left", never clock times, because the clocks of two computers differ.

### Client and service

One WebSocket. The first message is `hello`.

| Client sends | With | Meaning |
| --- | --- | --- |
| `hello` | version, session (#523), signed tickets | Who I am; my old place, if the service forgot it |
| `enqueue` | queue, sizes, champion (Quick), backfill (Quick) | Start, or change a running search |
| `cancel` | queue | Stop |
| `latency` | region → RTT | Measured values |
| `regions` | excluded | Preference |
| `ready` | checkId, accept | Answer |
| `active` | | Mouse or keys were used, at most every 30 s |

| Service sends | With | Meaning |
| --- | --- | --- |
| `welcome` | name, ratings, cooldown, regions with address, a managed match that still runs | State after `hello` |
| `queue` | per queue: waited, looking, state, signed ticket | Once a second at most, only if changed |
| `readyCheck` | checkId, size, region, msLeft, accepted, of | New and at each change |
| `readyResult` | checkId, outcome | All in, declined, missed, failed |
| `seatPass` | address, pass, held seat yes or no | Go there now |
| `rating` | before, after, step, cooldown | After the result |
| `refused` | reason | Instead of a ticket |

### Service and router

One WebSocket per router, opened by the router, with the region's key.

| Message | From | With |
| --- | --- | --- |
| `register`, `load` | Router | Region, address, version, rooms free and used, matches it still runs, results not yet confirmed |
| `reserve` → `reserved` or `full` | Service | reservationId, TTL, which room counts as free (M68) |
| `open` → `opened` or `failed` | Service | reservationId, `MatchSpec` |
| `release` | Service | reservationId or matchId |
| `backfill` → `seatFree` or `refused` | Service | matchId, seat, account, name, champion |
| `moving`, `moved` | Service | matchId, accounts: hold their seats; give them free |
| `status` | Router | matchId: score, seats, who is away. For M50 and for coming back |
| `closed` → `confirmed` | Router | A lobby that became no match (M81, M96): matchId, the reason, the accounts that were missing. Repeated until confirmed |
| `result` → `confirmed` | Router | `MatchResult`, repeated until confirmed |

```ts
interface MatchSpec {
  matchId: string;               // unique for ever, the key of everything later
  queue: 'quick' | 'ranked';
  teamSize: 2 | 3;
  seats: { team: 0 | 1; account?: string; name: string; party?: number;
           champion?: string; bot?: 'easy' | 'normal' | 'hard' }[];
  arenas: string[];              // one for Quick Play, up to three for Ranked
  seed: number;
}
interface MatchResult {
  matchId: string;
  end: 'played' | 'surrender' | 'forfeit' | 'void';
  winner: 0 | 1 | null;          // null only for void
  score: [number, number];
  arena: string;
  allHuman: boolean;             // from start to end, for hidden ratings
  players: { account: string; team: 0 | 1; party?: number; champion: string;
             status: 'finished' | 'abandoned' | 'left' | 'moved' | 'joined';
                                 // finished: also with the connection gone at the end, if it was no abandonment
             marked: boolean;    // abandoned at some time, also if back at the end
             roundsMissed: number; awayMs: number; rtt: [median: number, worst: number] }[];
}
```

The rating module gets the `MatchResult` as it is and decides from `status`, `marked`, `roundsMissed` and `party` by the table in [Rating](#rating). `finished` with `marked` is "came back".

### Client and room

The existing protocol, with one more way to start and a few messages that only managed rooms use. This raises `PROTOCOL_VERSION`.

| Message | Direction | With |
| --- | --- | --- |
| `claimSeat` | First message | version, pass. Answer: `welcome` with the normal token, so a reload and a reconnect work as today |
| `lobby` | To client | step, msLeft, arenas, own team's votes and picks, number of locked enemies, later the reveal |
| `vote`, `pick`, `loaded` | To server | arena or none; champion and lock; my models are loaded |
| `lineup` | To client | From the next round: seats, champions, kits. For joining players and missing ones |
| `wait` | To client | missing names, both budgets, or the time to the start. Every second while the match waits, which also keeps the connection alive (a page gives up after 4 s without a message). In a running round only to the teammates: who is missing |
| `surrender` | Both | state of the vote; yes or no |
| `leave` | To server | As today. In a Ranked match it means "for good"; in its lobby it is ignored (M95) |

- **M166.** A seat pass is signed by the service with the region's key and names match, seat and account. The router checks it without asking anybody. It works once and is never written to a log.
- **M167.** Service, router and client name their versions first. A router of another version gets no matches but may finish its own. A client of another version is asked to reload.

### One change in the sim

The match fixes its champions when it is made. Two rules here need to change that **at a round reset**: a joining player brings another champion (M54), and a missing one is not there (M107).

- **M168.** The sim gets one new input for the server: a line-up change for a seat, `{ kit }` or `{ out: true }`, that takes effect at the next round reset. The sim resets before a countdown and once more when the round starts, so a change during the countdown still counts. It is part of the recorded input stream like every `PlayerInput`, so replays (#528) and the determinism tests keep working. A champion that is "out" cannot be hit, seen or counted, and does not count for "last team standing". Nothing else in the sim changes: a wait is only a server that does not step.

### What is stored

| Data | Where | How long |
| --- | --- | --- |
| Tickets, parties, checks, reservations | Memory of the service | Minutes |
| Room, lobby, votes, budgets | Memory of the room | One match |
| Results not yet confirmed | Memory of the router | Until confirmed |
| Conduct record: step, clean matches, closed until, last *10* events | Database, per account | With the account (#523) |
| Hidden and visible ratings | Database (#524) | With the account |
| Last two arenas | Database, per account | Overwritten |
| Results | Database, for #524 and #526 | Decided there |
| Team size, champion, backfilling, excluded regions, held token | Browser | Until changed; the token until the tab closes |

Measured delays are kept with the result as numbers. No IP address is stored.

## 12. When something breaks

| What | Players notice | What happens |
| --- | --- | --- |
| Service restarts | "Reconnecting, your place is kept" | Clients return with signed tickets. A running ready check counts as failed for nobody. Matches go on |
| Service away for long | The same line. Private rooms and local matches work | Results wait in the router |
| Router or its computer breaks | The match ends: "does not count" | Void (M126). Tickets of its players start again with old priority |
| One room breaks | The same, for one match | As above, other rooms go on |
| Room does not open in 5 s | "The lobby could not open. Our fault" | M81 |
| All servers full | "Group found, waiting for a free server" | No ready check until one is free. Quick Play groups wait the same way |
| Database away | Ranked button closed: "Ranked rests for the moment" | No new Ranked check. Results wait. Quick Play goes on without rating changes |
| Player's page reloads | Nothing lost | Service: same ticket. Room: same seat |
| Player's connection breaks | See [section 8](#8-competitive-integrity) | Quick Play: bot. Ranked: the round goes on, the match waits before the next one |
| Somebody is missing when a Ranked match should start | "Dana is not here. You keep your place" | The lobby closes (M96) |
| Two answers at the same moment | One of them wins | The service handles one message after another. A check has exactly one outcome |
| The same result arrives twice | Nothing | `matchId` is already stored; it is confirmed again |
| New version is installed | "Please reload" when no match runs | Old router finishes its matches and gets no new ones |

## 13. Worked examples

**1. A Ranked match out of three activities.** Six people look for Ranked, all "Either", ratings from 1430 to 1590, all under 50 ms. Ada, Ben and Cem play Quick Play together against three others. Dana reads about Ysmeer. Eli trains. Finn has waited longest, 3:12.
At 0 s the search around Finn finds a 3v3: E 0.51, largest difference 160. The service reserves a room, and six plates appear with a sound. Ada accepts in the middle of a fight with one key. At 9 s the sixth accept arrives. The room opens. Three bots take over in the Quick Play match, and its other three players read why. At 12 s all six are in the lobby. Team 1 removes The Meridian at once, three of three. Team 2 votes two against one for Quarry Court. The Lockworks is left. After the selection, both teams are shown for 5 s, then the countdown. The seats in the Quick Play match are given free, and two people who search get two of them, because the score is 1:1.

**2. Three friends on a Tuesday.** Gil searches for Quick Play at 20:00:00, alone. The line says "only you. Practise meanwhile". Hana enters at 20:00:20. At 20:00:30 the search around Gil is at its widest: no four people, so a 2v2 with one bot in each team. Ira enters at 20:01:00. No fresh match is possible. At 20:01:30 the running match stands at 1:0, the bot in Hana's team plays Durnhal, and Ira wants Wrenna, who is free there. Ira enters as dead, watches the end of the round with Hana's sight, and starts as Wrenna in round 3. Now it is two people against one with a bot. The match does not count for hidden ratings. All three also look for Ranked. The line says "3 looking", and nothing more happens, because Ranked needs four.

**3. Eight people.** Six get a 3v3 at once. The other two could wait for nobody, so after 30 s they get a 2v2 with bots. When somebody leaves the 3v3, a new searching player takes that place, not one of the two, because they are in a match.
Two 2v2 matches would have given all eight a full match without bots. This design follows the issue and prefers the 3v3 ([My calls](#my-calls)).

**4. A failed ready check.** Four people get a check for a 2v2. Jo, Kim and Lea accept. Max is at the door. At 30 s the check ends. Max is no longer searching and reads "You missed a Ranked match. No penalty", with one key to look again. The others read "Not this time" for 4 s, still in what they were doing. Their waiting times stand at 2:40, 1:15 and 0:50 and go on. Nia entered during the check. 10 s later the next check goes to Jo, Kim, Lea and Nia.

**5. The lobby cannot open.** Six accept, the router does not answer for 5 s. Nobody has left their match yet. The plate says "The lobby could not open. Our fault." If instead the room opens and one page crashes on the way, the lobby closes after 15 s: Ada, Ben and Cem return to their Quick Play match with the held seats, where bots have played for 20 s, and all but the crashed player still look for Ranked with their old place.
Or all six are in the lobby, and Dana's connection breaks during the champion selection. No clock stops. When the match should start, Dana is still gone. The lobby closes, the other five are back where they were and look on with their old waiting times. Dana cannot play Ranked for 5 minutes. No rating changes.

**6. Disconnects.** Ranked 3v3, 1:1. In round 3 Mika's connection breaks. The fight goes on, and Mika's champion stands still. After 8 s Mika is back, the champion still lives, and Mika plays on. The round is lost, 1:2. In round 4 Jonna's page crashes 20 s before the end. The two others win the round without Jonna, 2:2. When the next countdown should begin, Jonna has been away for 23 s, and the match waits. After 19 s Jonna is back. 3, 2, 1, and all six play round 5. The team keeps 41 s. No cooldown for anybody.
In another match a team has already used 50 s. Ruben is lost 15 s before round 2 ends. The match waits the last 10 s, the normal countdown runs, and round 3 starts two against three. 5 s later Ruben is back, 36 s after the loss: no abandonment. Ruben watches the rest of the round and plays from round 4 on.

**7. An abandonment.** Ranked 3v3. Ole and Pia are a party, Quin is alone with them. At 1:1, in round 3, Ole leaves for good. Nobody waits. Ole's champion stands still and falls, and the round is lost. In round 4 it is two against three. Pia and Quin read "Ole left the match". Quin asks to surrender, Pia says "Play on". They lose 1:3. Example values as in [Rating](#rating): Ole loses 17 and cannot play Ranked for 5 minutes. Quin loses 9. Pia loses 17, because Ole was in Pia's party. The winners gain 17 each. Ole has now one step. Three completed Ranked matches later it is gone. If Ole leaves again before that, it is 30 minutes and at least 15 points.

**8. The server breaks.** The computer of the region stops during a Ranked match. All six lose the connection at the same moment. The router does not come back within 10 minutes: void. No rating, no cooldown, and "This match does not count". Whoever looks again within 5 minutes has the old priority.

## Tuning values

Proposed first values. Changing one of them changes data, not code and not this design. Those marked with ✓ were tried in the prototype.

| Value | Quick Play | Ranked | |
| --- | --- | --- | --- |
| Difference between two players, soft → hard, over | 250 → 700, 30 s | 150 → 400, 120 s | ✓ |
| Distance of E from 0.5, soft → hard, over | 0.10 → 0.20, 30 s | 0.05 → 0.15, 120 s | ✓ |
| RTT, soft → hard, over | 80 → 150 ms, 30 s | 60 → 100 ms, 60 s | ✓ |
| Personal limit with "Play anyway" | 250 ms | None | |
| Party levels 0, 1, 2 from | 0, 10, 25 s | 0, 45, 120 s | ✓ |
| Longest hold of a 2v2 for a 3v3 | 30 s | 60 s | ✓ |
| One bot per team, two bots per team from | 30 s, 60 s | Never | ✓ |
| Joining running matches from | 30 s | Never | ✓ |

| Value | Proposed | |
| --- | --- | --- |
| Bonus for a party of two, of three | 30, 60 points | ✓ |
| Weights of the cost | 3, 1, 0.5, 1, 0.5, −2 | ✓ |
| Candidates per anchor | 12 | ✓ |
| Window for the arrival rate | 5 min | ✓ |
| Hint for another champion | after 20 s | |
| Bot difficulty by mean hidden rating | 1300, 1700 | |
| Arena weights | last 1, before 0.5, factor 4 | |
| Quick Play: start waits for pages; seat of a missing player can be given away | 15 s; 60 s | |
| Quick Play: wait after leaving again within 24 h | 2, 5, 10 min | |
| Gap between checks; failed checks; wait | 10 s; 3 in 30 min; 5 min | |
| Reservation, answer of the router, arrival, held seat, seat pass | 45, 5, 15, 90, 30 s | |
| Lobby: arena shown, teams shown, loading at most | 3, 5, 20 s | |
| Lost after | 3 s | |
| Abandonment in one go, in total, without input | 60, 120, 60 s (warning at 30 s) | |
| Cooldown steps | 5 min, 30 min, 2 h, 12 h, 24 h | |
| Least rating loss per step | 10, 15, 20, 25, 30 | |
| Completed matches per step back | 3 | |
| Surrender: time to vote, gap | 15 s, 30 s | |
| Network failure: window, void after | 3 s, 60 s | |
| Old priority when looking again after a void match or without a party member who was missing; result screen before a managed room closes | 5 min; 60 s | |
| Away, "Still looking?" | 2 min, 20 min | |
| Ticket survives a lost connection; age of a signed copy | 30 s; 10 min | |
| Measuring regions; router's value replaces the client's | 5 trips, every 10 min; from 30 ms difference, for 24 h | |
| Notices: Quick Play found; failed check; second sound of a check | 3 s; 4 s; after 15 s | |
| Numbers shown: exact count up to; usual wait from | 50; the last 20 matches, at least 5 in two hours | |
| Conduct record keeps | the last 10 events | |

**Fixed**, and not to be tuned without a new decision: 2v2, 3v3 and Either with Either preset; 3v3 first; parties never split; hard limits exist and never widen in Ranked; no bots and no replacements in Ranked; the same number of people in both teams at the start of a Quick Play match; no joining when a team is one round from winning; 30 s ready check; three arenas, 10 s, one removal per team; 30 s blind selection; no pause in a running round; 60 s of waiting per team and match, only between rounds, and then the normal countdown of 3 s; a Ranked lobby only with two full teams and without a way out; a cooldown step for whoever is missing at the start; return until the end unless left on purpose; half loss for abandoned teammates outside the party; surrender only after an abandonment and only unanimous; no penalty for server failures or for moving to Ranked.

## Dependencies

| Issue | This design needs from it | It gets from this design |
| --- | --- | --- |
| **#521** Hosting | A public address, HTTPS, access control, and the measured cost of a room | The number of rooms: about half as many as people online at most (2v2 with bots uses one room for two people). With one room: a single match at a time, and Ranked only through M68. The service connection keeps a sleeping host awake (M16) |
| **#522** Prediction | A new measurement of what delay feels like | The two latency limits it may move, and three ways to check them |
| **#523** Accounts | A session that a WebSocket can present; a stable account id; a name; a place for the conduct record; what happens to it when an account is deleted | What is stored and for how long |
| **#524** Ranked 2v2 | `expect(teamA, teamB)`; rating and RD per account, size and queue; taking a `MatchResult` exactly once | The queue, the check, the lobby and the integrity rules, which replace parts of #524: [next section](#where-this-differs-from-524) |
| **#526** Seasons | What a new season does to ratings and RD; whether placement matches need wider limits | Results with everything a history needs; higher RD already widens nothing but lowers certainty in E |
| **#532** Parties | Inviting, accepting, seeing who is online | The rules for parties in queues (section 3) |
| #516, #514 | The sound language and the visual language | One public cue, no effect in the arena |
| #528 Replays | | Line-up changes as recorded input |

### Where this differs from #524

#524 is approved and describes a small first version. If it is built as written, these parts are replaced later:

| | #524 | Here |
| --- | --- | --- |
| Who plays | The first four in line | Search around the longest waiting player |
| Ready check | 15 s | 30 s |
| Arena | Drawn at random | Veto by both teams |
| Start | At once when all have locked in | After both teams were shown |
| Disconnect | Bot after 10 s, also in Ranked | The round goes on, the match waits before the next one, then goes on without the player. Never a bot |
| Abandoned champion | A bot plays on | Not there from the next round on |
| Back after an abandonment | Rating loss whatever the result | The normal result if there at the end; the cooldown stays |
| Half loss for teammates | The one teammate | Not for members of the same party |
| Team size, parties | 2v2, alone | 2v2 and 3v3, alone and parties |
| Cooldowns | None | Five steps |

What stays exactly as in #524: the individual rating, the start values, one update per match, only the result counts, abandonment after 60 s, the ten matches before the leaderboard, no automatic punishment for patterns.

### Unresolved decisions

| Question | Depends on | Recommendation |
| --- | --- | --- |
| Is #524 built as written and changed later, or does it start on packages A to D of this design? | Thomas, before #524 starts | The second. Otherwise a queue, a check and a bot takeover are built to be thrown away |
| How many rooms can run at the same time, and what may they cost? | #521 (measured memory and CPU) | Two rooms are the least for Ranked beside Quick Play. More than one room for every two people online is never needed |
| Can guests play Quick Play? | #523 | Yes, with a hidden rating that lives as long as the session |
| How are 3v3 ratings and parties rated? | #524 names 3v3 a separate issue | Same formula, own numbers, with the party bonus in `expect` |
| Do parties need their own ladder? | #526 | No, while the group is small |
| What does a new season reset? | #526 | Not the conduct record |
| Does the Ranked limit of 100 ms rise with prediction? | #522 | Decide with measurements |
| Where is the second region? | #521, players | Open |
| How long are conduct events and results kept? | #523, #526 | Conduct: only the last 10 events |

## My calls

Decisions that the issue leaves open, or that can be read in two ways. Please look at these first.

- **"See and change each other's voting intentions."** Everybody sees all votes of the team live and can change **their own** at any time. Nobody can move the vote of a teammate, since one player could then decide alone. Thomas confirmed this reading on 2026-12-31.
- **Eight people get a 3v3 and two wait**, instead of two 2v2 matches for everybody. The issue prefers 3v3 when there are enough people. Two 2v2 would be a one-line change.
- **A missing Ranked champion is not there in the rounds that start without its player.** The issue decides only the running round, where it stands still. One that stands still for whole rounds would be free energy for the others.
- **A connection lost during the countdown makes the match wait too**, and the countdown begins again. The issue speaks of the moment when the next round should start; I count the three seconds before it as part of that moment.
- **During a round only the teammates are told that somebody is missing.** The others would get a hint whom to hit first.
- **A network failure that hits half of the players stops no round either.** It uses no budget, counts for no abandonment, and after 60 s the match is void.
- **Coming back after an abandonment gives the normal rating result**, with the cooldown staying. Otherwise nobody would have a reason to come back.
- **Members of a missing player's party keep their priority for 5 minutes.** The party itself cannot go on, because one member has a cooldown.
- **An idle player is an abandonment too.** The issue speaks of disconnects only.
- **Three missed checks give a short wait.** The issue wants no penalty for one, and there is none.
- **The champion can be changed while searching.** It keeps the promise "before matchmaking" and helps small groups.
- **Quick Play has no ready check.** Whoever presses "Find a quick match" wants to play now.
- **Bots only with the same number of people in each team.** I read "symmetrical bot filling" this way.

## Build order

Each package can be merged alone and leaves the game whole. Nothing is visible to players before E. The letters are not issue numbers; no issue was made.

```mermaid
flowchart LR
  I521(["#521"]) --> C
  I523(["#523"]) --> D
  I524(["#524 rating"]) --> F & H & K
  A[A Search core] --> D
  C[C Managed rooms] --> D
  D[D Service] --> E[E Client connection]
  E --> F[F Quick Play]
  B[B Line-up in the sim] --> G[G Joining matches]
  F --> G
  E --> H[H Ready check and moving]
  F --> H
  H --> I[I Ranked lobby]
  C --> J[J Waiting between rounds]
  B --> K[K Abandonment]
  J --> K
  I --> N[N Ranked goes live]
  K --> N
  I532(["#532"]) --> L[L Parties]
  F --> L
  D --> M[M More regions]
  N --> O[O Measure and tune]
```

| | Package | Boundary | Done when | Needs |
| --- | --- | --- | --- | --- |
| **A** | `packages/matchmaking`: tickets, limits, search, ready check as pure code | Imports nothing outside itself, and a lint block says so. No network, no clock, no randomness of its own. No screen | Every table row of [How it behaves](#how-it-behaves) is a test; a hard limit is never broken in 10 000 random queues; same input, same output | |
| **B** | Line-up change in the sim (M168) | `sim` only. No server, no client | A seat changes champion or is out at a round reset; a match without line-up changes is bit for bit what it was; replay of a recorded match with changes gives the same checksums | |
| **C** | Managed rooms: router registers, reserves, opens; seat passes; results until confirmed | `server`, `protocol`. Private rooms do not change | A test service opens a match for four clients and gets one result, also after its own restart; a used, foreign or old pass is refused; all existing room tests pass unchanged | #521 |
| **D** | `packages/service`: process, sessions, tickets, reservations, conduct record | Imports `matchmaking` and `protocol`, never `sim`, `bots`, `server` or `client`. Quick search without a screen | Four scripted clients get a match; a restart keeps their waiting time; one account has one ticket; no secrets in logs | A, C, #523 |
| **E** | Client: service connection, "Find a match", queue screen, indicator, cancel | No match yet: against a test service | Sheets 1 to 4 at both sizes; cancel from every screen; without a service the start screen is as before; keyboard only works | D |
| **F** | Quick Play goes live: placing, bots, arenas, hidden rating, leaving | No joining, no parties, no Ranked | 1, 2, 4 and 6 real browsers get what the table says; a match with a bot changes no rating; leaving works as in section 5 | E, #524 rating function |
| **G** | Joining running matches | Quick Play only | Joining at 1:1 works and at 2:1 is refused; the player sees only what the team sees; the setting is respected; a score that changes on the way is handled | B, F |
| **H** | Ranked search, ready check in every place, held seats, moving over | Ends in an empty lobby | Accept in a fight without losing control of the champion; decline, miss and failed lobby bring everybody back; priority is unchanged; sound and plate as in section 10 | E, F, #524 rating |
| **I** | Ranked lobby: veto, selection, reveal, loading | No rules yet for a connection lost in the match; not public | Every row of the veto table is a test; nothing about the other team is in any message before the reveal; two locks at the same moment give one owner; no message leaves the lobby; with one player missing at the start it closes, the others have their place and activity back, and the missing one is reported | C, H |
| **J** | Waiting between rounds | Room and client. Ranked only | A lost connection stops no running round; who is back while the champion lives plays on at once; the budget runs only between rounds and is exact to 0.1 s; every round starts after a full countdown; a match with waits has the same checksums as without | C |
| **K** | Abandonment, cooldowns, surrender, server failures, what goes to the rating | No new screens besides sheets 13 to 15 | Every row of the rating table is a test; steps go up and down as described, also for somebody missing at the start; a killed room gives void and nothing else | B, J, #524 rating |
| **L** | Parties in queues | Rules only; inviting is #532 | A party is never split in 10 000 random queues; one decline ends the search for all; no half loss inside the party | F, #532 |
| **M** | More than one region: measuring, choosing, excluding | One new region as a test | With two regions the group gets the better one for its worst-placed player; an excluded region is never used | D, a second region |
| **N** | Ranked opens for players: 2v2 and 3v3, Either | Joins H to K; replaces the parts of #524 named above | Six people play a Ranked 3v3 from three different activities to a rating change; four a 2v2 | I, K, 3v3 ratings |
| **O** | Measure and tune: waiting times, E against results, delay, party bonus | Data and one report. No new rule | The guesses marked in this design have a number beside them | N, #522 for the last part |

A, B and J have no player-facing dependency on each other and can be built side by side. The shortest way to something playable is A, C, D, E, F.

Review focus for D, C and K: permissions and stored data (seat passes, sessions, conduct record). These are sensitive areas in the sense of AGENTS.md.

## Not in this design

Building any of it. Accounts, the rating formula, the leaderboard, leagues and seasons. Hosting. Prediction. Champion bans, drafts and tournaments. Chat. System notifications outside the browser tab. Watching other people's matches. A penalty for suspicious results. Final art and sounds.
