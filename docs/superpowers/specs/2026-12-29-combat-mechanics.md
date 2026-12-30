# Blind, channels, charged casts and stored uses

Design for #540. Nothing is built.

**Result for players:** four new kinds of ability. A **blinded** champion sees enemies only within 3 metres. A **channel** goes on for as long as you hold the button and stand still. A **charged cast** gets stronger while you hold the button and fires when you let go. An ability with **stored uses** can be cast two or three times in a row and then fills up again, one use at a time.

**In one line for each:**

| Mechanic | The question it asks |
| --- | --- |
| Blind | Whose eyes do I take away right now? |
| Channel | One more pulse, or do I have to move? |
| Charged cast | Now and weak, or later and strong? |
| Stored uses | Both now, or keep one? |

The rules have numbers, so that later issues can name them: B for Blind, N for channels, G for charged casts, U for stored uses, X for what they share. A tick is 1/60 s. The issue calls the fourth mechanic "ability charges". Here it is always **uses**, so that nobody mixes it up with a charged cast. A **hold** is a channel or a charged cast. The **viewer** is a blinded champion, and the player or bot behind it.

## On one page

| | Blind | Channel | Charged cast | Stored uses |
| --- | --- | --- | --- | --- |
| Candidate | Brimwick Q, Flash Powder | Wrenna F, Arrow Storm | Quillon E, Lance | Skerrow M2, Throwing Knife |
| Length | 1.0 to 2.0 s | 2 to 6 pulses, at most 2 s after the first | 0.2 to 1.2 s | 2 or 3 uses |
| Stopped by | Its end, Cleanse | Letting go, a move key, stun, incapacitate, silence | Stun, incapacitate, silence | - |
| Counterplay | Stay near a teammate, keep moving | Interrupt it, walk out of the next circle | Interrupt it, step aside, come close | Count, and attack when it is empty |
| Candidate's numbers | 10 damage, 1.5 s | 4 pulses of 12, one every 0.5 s | 14, 22 or 30 damage after 0.2, 0.5 or 0.8 s | 2 knives, one back every 3.5 s |

The candidates are proposals. This design assigns nothing and changes no kit. Champions, abilities and texts are the game's own (ADR-005). Blind, channel and charge are common words of the genre.

## What was checked, and how

A throwaway copy of the repo, outside the project, got a small version of all four mechanics in the real sim, with the four candidates as kits. Scripts then played it. Nothing of it is in the repo.

| Checked | Result |
| --- | --- |
| The 1673 existing sim tests and 259 server tests in the changed copy, with replays and checksums | All pass. A kit without the new mechanics plays bit for bit as before |
| Every tick in the examples below that is marked "run" | As written |
| The blinded player's data in 24 random fights: 53,383 filtered copies of the state | No enemy, shot or circle beyond the limit of B2, no event with such a place, never more than the team sees |
| A late packet during a hold, with today's input queue | **One packet that is one tick late ends a channel and fires a charge.** X12 solves it |
| The same inputs played twice, one copy sent through JSON every 7 ticks | 600 of 600 equal checksums |
| Cost of the extra copy for one blinded player | 0.09 ms with four champions, on a busy Mac. 2.0 KB instead of 2.4 KB |

Not tried: bots, the client, pictures, sounds, a real network, the kit checks, and whether the candidates are balanced. X12 was tried for a running hold, not for a slot that waits for X3.

**A leak that the design has to close.** Five places work out for themselves what a team sees: `vision.ts`, `redact.ts` (`pointSeen`), the client's `fog.ts` and `floor-overlay.ts`, and the bots' `memory.ts` (`seenByTeam`). Cutting only the sight record would still show a blinded player the places of distant events. See B14.

## Approaches

| Question | Chosen | Not chosen |
| --- | --- | --- |
| What does a blinded player see? | The team's view, cut at 3 m | **Only the champion's own line of sight:** a second set of sight tests, and in close combat a teammate's eyes would suddenly stop helping. **A dark screen only on the client:** the data would still be there for a modified client |
| How does a charge grow? | Two or three levels, each with its own numbers | **A smooth curve:** nobody can read "71%" on an enemy, a late packet changes the damage, and every number needs a formula |
| When do cooldown and energy count? | At the press, as for every cast | **At the end of the hold:** a second rule for two kinds of ability, and waiting would cost twice |
| What does a tap do? | The smallest version: one pulse, or the first level | **Nothing:** a short tap of an ultimate would burn 100 energy for no effect |
| How are uses counted? | One timer for one use at a time | **A timer for each use:** two bursts come back together, and the slot has to show two clocks |

## Rules that channels and charged casts share

- **X1. The start** is that of every cast: the same order of slots, one cast at a time, not while stunned, incapacitated or silenced. Energy and cooldown are paid at the press, in full. Shift counts at the press only.
- **X2. Nothing is given back,** whatever ends the hold. That is today's rule for a windup.
- **X3. One press, one hold.** After a hold has started, the slot starts another one only when its button has been up for at least one tick. This holds after the automatic shot, after the last pulse, after an interruption and across a round reset. A button that was already down before its cooldown ended, and has not made a hold yet, starts one as soon as the slot is ready.
- **X4. Ordinary abilities keep hold-to-repeat.** X3 applies only to slots with a hold.
- **X5. No other cast runs during a hold.** Other buttons are not stored. One that is still down when the hold ends starts its cast in that same tick, as after a windup today.
- **X6. Silence ends a hold.** This is new: today silence stops new casts but not a running windup. Ordinary windups stay as they are.
- **X7. A slot has one new mechanic.** A hold has no stored uses. If a slot with a hold has an EX, the EX is the same kind of hold, so the hand does the same thing with and without Shift. M1 has no hold.

| What happens | Channel | Charged cast |
| --- | --- | --- |
| The button goes up | Ends | Fires the level that is reached, at the earliest the first |
| A move key goes down | Ends, also when rooted or held in place | Goes on. The champion walks by the ability's movement rule |
| Stun, incapacitate | Ends at once | Lost, nothing fires |
| Silence | Ends at once. During the windup before the first pulse: the windup finishes, one pulse comes, then it ends | Lost, nothing fires |
| Root, slow, haste | Goes on | Goes on. Only the walking changes |
| Knockback, pull | Goes on from the new place | Goes on, fires from the new place |
| An own dash that began before | Runs to its end, is no move key | The same |
| Damage, bleeding, ring, orb, shield | Goes on | Goes on |
| Blind | Goes on | Goes on |
| Death, end of the round | Ends | Lost |

- **X8. No refund by Cleanse.** Cleanse removes the silence, but not the interruption.
- **X9. Incapacitate** (#216, option A: 1.0 to 2.5 s, breaks on direct damage, stuns then last 0.3 to 1.0 s) counts as a stun for all four mechanics. Direct damage from a pulse or a charged shot wakes an incapacitated target, as every direct hit does.
- **X10. Global cooldown** (#214, option A). If it is built, its 18 ticks count from the **end** of a hold, not from its start. Otherwise a hold would be the one cast without a pause after it. For stored uses, the pause between two uses and the global cooldown run side by side and the longer one counts.

### Controls

- **X11.** No new control or bit in the client input.
  - **Self-cast (C)** works during a hold. Each pulse, or the shot, reads the aim of its own tick.
  - **Preview (V)** normally hides the slot buttons from the game, which would end a hold. Once the client has sent a hold button down, V cannot mask that button until its physical release, even after automatic fire (X3). This works before the server confirms the cast. Press V first to preview as usual.
  - **An open menu or a lost window** lets go of all buttons, as today. A channel ends and a charge fires. There is no way to cancel a charge.

### Late packets online

- **X12.** The server takes one input per tick. When none is there, it repeats the last move and aim with all buttons up. For a hold that looks like letting go. New rule for such a gap:
  - Repeat only the **running hold** button, including its windup, if it was still down. Repeat it for up to 12 empty ticks in a row (0.2 s). From empty tick 13 send all buttons up. This ends the hold under N1 to N3 or G3 to G4, but leaves X3 locked.
  - For X3, set the slot latch at cast start. Clear it only on a real input with that button up, including during cooldown or between rounds. Mark each gap input as synthetic, even after 30 empty ticks when motion stops. Missing input during disconnection also preserves the latch and immediately releases the hold. Never repeat a latched button just to preserve the latch.
- **X13.** The server decides the timeout. Pass an optional per-seat synthetic flag alongside the resolved input to the sim and record both in the replay. Only latch clearing reads the flag. It defaults to false for ordinary inputs and never comes from the client. A full queue can drop a release alone. If the next sample is already down, X3 waits for another real release.
- **X14.** When a bot takes over a seat, it takes over the running hold and ends it by its own rules.

## Channels

*Arrow Storm, held to the end:*

```
tick    0          36         66         96         126
        press      pulse 1    pulse 2    pulse 3    pulse 4, free again
        |- windup -|------------ stands still ------|
```

- **N1. The windup** comes first and is an ordinary windup. Neither letting go nor a move key ends it, so a running player can start a channel. The channel begins with the first pulse.
- **N2. Pulses.** The first comes at the end of the windup, the others at a fixed distance, up to a fixed number. The last pulse ends the channel in its own tick. The champion may walk and cast in that tick.
- **N3. The check comes before the pulse.** From the tick after the first pulse on, each tick asks in this order: silenced, button up, move key down, pulse due? Letting go in the tick of a pulse means no pulse.
- **N4. Standing still.** From the first pulse on, the champion does not walk, whatever its speed. The windup uses the ability's own movement rule.
- **N5. Aim.** Free all the time, without a limit on turning. Each pulse reads aim and place in its tick.
- **N6. What a pulse may be:** a shot, a circle, a swing or a heal. Never a dash, a teleport or a shield, and it never spends Focus. A pulse may slow. It never carries a stun, incapacitate, root, silence or Blind, as with lasting circles today.
- **N7. Forced movement** does not end a channel. A knockback is a nuisance, a stun is the answer.
- **N8. Energy.** The price is paid at the press. The gain is once per target for the whole channel, as for every cast with several hits.
- **N9. What is already out stays out:** flying shots and placed circles finish after the channel ends, also if the caster dies.
- **N10. Scoreboard.** A channel is one attempt and at most one hit. An interrupted windup is no attempt.

| Limit for a kit | Value |
| --- | --- |
| Pulses | 2 to 6 |
| Time between pulses | 12 to 30 ticks |
| First to last pulse | At most 120 ticks |
| Windup | 12 to 60 ticks |
| Damage or healing of all pulses on one target | 8 to 30, on F up to 60 |
| Circles of the slot at the end of a tick | At most one, as today |
| Cooldown | Longer than the windup, the channel and what the last pulse leaves together |

## Charged casts

*Lance:*

```
tick    0          12              30              48
        press      level 1         level 2         level 3, fires by itself
        |-- a tap --|--- let go: 1 ---|--- let go: 2 ---|
```

- **G1. Levels.** A charged cast has two or three levels. Each has a time and a full list of effects. The shot has the highest level reached. Nothing lies between two levels.
- **G2. Time.** The press is tick 0. Letting go in tick 30 counts as 30 ticks held and gives a level that starts at 30.
- **G3. Shortest charge.** Whoever lets go before the first level still fires, when the first level is reached. A tap is therefore a normal cast with a short windup.
- **G4. Longest charge.** In the tick of the last level the shot fires, whether the button is down or not. Then X3 applies: let go before the next charge.
- **G5. What may grow:** damage, healing, radius, reach, pierce, the length of a status. A later level is never weaker in any of them. Each level keeps to the limits for its slot (8 to 30 damage, 60 on F).
- **G6. Movement.** One of today's three rules, free, slowed or locked, for the whole charge.
- **G7. Aim** and place count in the tick of the shot.
- **G8. The cooldown runs from the press,** so holding costs time and risk but no cooldown. The price is the same for every level, 0, 25 for the EX or 100 on F, and so is the energy a hit gives.
- **G9. EX.** It has its own levels. Letting go of Shift later changes nothing.
- **G10. Focus** (Wrenna's counter) is spent when the shot fires. An interrupted charge keeps it.
- **G11. Scoreboard.** One attempt when it fires.

| Limit for a kit | Value |
| --- | --- |
| Levels | 2 or 3 |
| First level | 12 to 30 ticks |
| Last level | At most 72 ticks |
| Between two levels | At least 12 ticks, so a normal delay online does not skip one |
| Cooldown | Longer than the last level by 60 ticks or more |

## Stored uses

- **U1.** A slot stores 2 or 3 uses and starts every round full.
- **U2.** Each cast takes one use when it starts, normal or EX. Both draw from the same store. An EX costs its 25 energy as well. Without the energy nothing starts and no use is lost. Without a use the slot is passed over, like a slot on cooldown.
- **U3. Refill.** One timer for the slot. It starts when the first use is spent. A second cast does not restart it. At 0, one use is back and can be cast in that same tick. If one is still missing, the timer starts again in full.
- **U4. Pause between two uses.** Its own short number, counted from start to start. At least 18 ticks, and at least 12 more than the windup. A normal click therefore spends one use.
- **U5. Holding the button** repeats, as for every ordinary ability: one cast per pause until the store is empty, then one for each use that comes back.
- **U6. An interrupted windup** loses its use, as it loses its cooldown today.
- **U7. Shorter cooldowns** (Wrenna's Fade Step cuts the cooldown of Tumble) take ticks off the running refill. If that finishes it, one use is back, the rest of the cut is lost and the next refill starts in full. The pause is never shortened. A full store gains nothing.
- **U8.** Stun, silence and root do not stop the refill. It runs when cooldowns run: in the round, for living champions.
- **U9. Round reset.** Full store, no timers.
- **U10. Not on** M1, F and holds. Not on an ability whose circle outlives the pause, because a slot keeps at most one living circle.
- **U11. Scoreboard.** Every use is its own cast: energy, attempt and hit.

**Rule of thumb for balance:** two uses refill more slowly than the one cooldown they replace. The champion gets a burst and pays with less over time.

## Blind

- **B1. The limit** is 3 m from centre to centre. Exactly 3 m is seen.
- **B2. The viewer sees what the team sees, cut at 3 m.** Walls hide as they do today. A teammate's eyes help inside the 3 m and never beyond. A circle counts as inside when any part of it comes within 3 m of the viewer.
- **B3. The viewer's eyes are weak for the team, too.** A blinded champion adds only what is within 3 m to the team's view. Teammates keep everything they or other teammates see. If the blinded champion was the only one who saw an enemy, the team loses that enemy.
- **B4. Attacks stay accurate.** The sim never asks who is blind. A shot into the dark hits like any other.
- **B5. Length:** 60 to 120 ticks in a kit. A Blind of 90 is there at the end of exactly 90 ticks.
- **B6. Stacking.** The longer remaining time wins, as for stun, root and silence. Two Blinds do not add up and do not shrink the 3 m. There is no immunity afterwards.
- **B7. Protection.** Invulnerable blocks a new Blind and leaves a running one. A shield does not help. **Removed by Cleanse: yes** (rule C9 of its draft), because it takes control away.
- **B8.** Blind interrupts nothing, and no lasting circle or pulse carries it.
- **B9. The dead see normally.** A blinded champion that dies gets the team's view.
- **B10. Where it counts.** In the round of a match. Also in free play and the Practice Range, where there is no fog: there walls hide nothing and only the 3 m count, so a player can learn it. Not in the countdown and the pauses, where everybody sees everything and no status runs.
- **B11. Fairness between the two sides.** Rule 1.4 of the game rules says that a lone champion sees an enemy exactly when that enemy sees it back. Blind is the one exception.

### What a blinded player still gets

| | Within 3 m | Beyond |
| --- | --- | --- |
| Own champion, teammates, their health, casts and statuses | Yes | Yes |
| Enemies | If the team sees them | **No** |
| Shots and circles, **of both teams** | Yes | **No.** An own shot vanishes at 3 m, otherwise the place where it stops would show an enemy |
| Hits on yourself | Yes | Yes. An unseen attacker stays unseen, as in the fog |
| Hits on a teammate | Yes | Only that the teammate loses health, not from where |
| Hits by yourself | Yes | No number and no spark. The energy still rises: **you know that you hit, not whom and not where** |
| Warnings: fuses, windups, threats in the sound | Yes. The circle you stand in is always seen | **No.** That is a large part of what Blind does |
| Floor | As today | Dark, like floor nobody sees. Walls and the arena stay visible |
| Ring, orb, deaths, score, round messages | Public | Public |

- **B12. Last seen.** The marker for the last seen place of an enemy works as today: 120 ticks, and it does not move. All enemies that vanish through Blind get one. That gives the viewer something to shoot at.
- **B13. HUD.** Energy, cooldowns, uses, aim preview and camera stay untouched. The scoreboard, too: it never shows a place.

### How everybody gets the same rule

- **B14. One function in the sim decides,** for the game, the server and the bots. Today's `teamSight` gets B3. A new `personalSight(state, viewer, teamRecord, out)` copies the team's record and cuts it. The result can only hold less than the team's record, never more. The question "does this team, or this viewer, see this point?" becomes one exported function, and the places named above use it. The bots keep their own copy of the sight test, because it allocates nothing. It gets the same rule, and a test compares the two.
- **B15. Offline.** The whole state is in the page. The client uses the viewer's record in place of the team's for drawing, sounds, floor, markers and events. An enemy that is not in the record is not drawn, not heard and not named.
- **B16. Online.** The server writes one more record, state and event list for each blinded human. Everybody else keeps the shared one of the team. Hidden enemies are emptied exactly as for the fog, so a modified client finds nothing. The event list is chosen for each tick, not for each snapshot, because Blind can start between two snapshots.
  - The personal record must set `sight.fog` even in free play. First compute team marks under B10, then apply B2. Otherwise the client and bots ignore the marks when fog is off.
  - Apply B2 after the team rules, including their allied exceptions. In `redactFor` and offline drawing use the personal marks even for allied shots and circles. Filter place events before delivery, including `projectileExpired` and bursts from a previously seen fuse (V48). A hidden impact must leave no coordinates in the snapshot or event batch. Keep the public and teammate information in the table above.
- **B17. Bots.** A blinded bot gets its own record in `think(state, sight)`. Its memory keeps the last seen places, like the marker of a human. The test "this place is empty" also uses the 3 m, otherwise the bot would know through its team that an enemy has left.
- **B18.** What friends tell each other by voice is not prevented. That is teamwork.

## The four together, and with everything else

| | Blind | Channel | Charged cast | Stored uses |
| --- | --- | --- | --- | --- |
| **Stealth** (#539, draft) | A hidden enemy stays hidden within 3 m | Its rule H11: starting any cast ends stealth, a hold included | The same | Each use ends it |
| **Riposte** (#537, draft) | P41 answers "what the holder's team knows". For a blinded holder it has to ask B14's function with the holder as viewer | Pulses that are circles go through a stance. A shot or swing is caught, one per stance | Caught like any shot, whatever the level | One knife opens the stance, the second lands |
| **Cleanse** (#538, draft) | Removes it | Does not bring a channel back | The same | - |
| **Shield, invulnerable** | B7 | Taken pulse by pulse | One hit | One hit each |
| **Back hits** (#217, option A) | An unseen flank | The caster faces the aim and stands still, so the back is open | The same | - |
| **EX** | An EX may blind for longer, never closer | An EX may have more pulses or a stronger one, within the same limits | Own levels (G9) | One store (U2) |
| **Blind** | B6 | The channel goes on. Its circles beyond 3 m are not seen | The charge goes on | Nothing changes |
| **Channel** | - | One at a time | One at a time | The refill of another slot goes on |

### Order inside a tick

The order of a tick stays: champions by id, then shots, then circles. Nothing new gets its own phase.

| Case | Result | |
| --- | --- | --- |
| The button goes up in the tick of a pulse | No pulse | run |
| The button goes up in the tick a level is reached | That level | run |
| A silencing shot lands one tick before the automatic shot | The charge is lost | run, for both teams |
| It lands in the same tick | The charge has fired, because champions come before shots | run, for both teams |
| A swing or dash interrupts in the same tick | The lower id is first. That is today's order for all casts | |
| A use comes back while the button is down | Cast in that tick | run |
| Blind lands in tick 13 | The view is cut at the end of ticks 13 to 102, for 90 ticks | run |

Sight is worked out after the step, so nobody is blinded "half a tick" earlier than anybody else.

## In the data

```ts
// kit.ts
type HoldSpec =
  | { type: 'channel'; pulses: number; intervalTicks: number }
  | { type: 'charge'; levels: { atTicks: number; effects: AbilityEffect[] }[] };
// AbilitySpec: hold?: HoldSpec
// SlotSpec:    stock?: { uses: number; rechargeTicks: number }   cooldownTicks is then the pause (U4)
// StatusSpec:  { type: 'blind'; ticks: number }

// state.ts
// CastState:     channel?: { pulses: number; nextIn: number }
//                charge?: { held: number; released: boolean }
// ChampionState: latch?: number                                  slot bits that wait for "button up" (X3)
//                stock?: ({ uses: number; recharge: number } | null)[]
// events:        castFired gets level?; new castPulse and holdEnded { reason: 'released' | 'moved' | 'complete' }
//                castInterrupted gets the reason 'silence'
```

- **X15. Keys only where they are needed.** `latch` and `stock` exist only if the kit has a hold or a store, `channel` and `charge` only while one runs. They are left out, never `undefined`, because the checksum refuses that. So the state of all other kits, their checksums and their replays stay the same.
- **X16. Whole numbers only.** All new values are ticks and counts. No random number, no clock, no new mathematics. 3 m is compared as a square.
- **X17. The cast record** of a hold lives until the hold is over, so that energy is paid once (N8).
- **X18. Where a charge keeps its numbers.** `effects` is empty and `windupTicks` is 0 beside a charge, because the levels say both. Everything that reads an ability today (texts, preview, bots) must ask one helper for "the effects at this level". Otherwise it would show an ability that does nothing.
- **X19. What an enemy receives.** A seen enemy is sent whole today, cooldowns included, and that stays. An unseen one gets `latch` 0 and an empty store. The page never shows the uses of an enemy.
- **X20. Protocol.** The messages keep their form, but an old page cannot draw the new state. So the version goes up by one with the first of these mechanics.

| Check | Where | What |
| --- | --- | --- |
| Shape | `validateKit`, throws | Whole ticks in the known range. 2 or more pulses. 2 or 3 levels, times rising. 2 or 3 uses. X7, N6, U10 (M1 and F). `effects` and `windupTicks` as in X18. A pause shorter than the refill |
| Catalog | Roster tests | The two tables of limits above, Blind 60 to 120, U4, totals over all pulses, every level on its own, circles of a slot |

## What everybody sees and hears

The picture follows #514 (V1 to V52), the sound the draft of #516 (S1 to S45).

| | You, as the one who acts or suffers | Everybody who sees the champion | Sound |
| --- | --- | --- | --- |
| **Blind** | The floor goes dark beyond 3 m within 6 ticks. No white flash (V31). A closed eye with the seconds left beside your health | A closed eye beside the health bar. If several apply, the first of: stun, incapacitate, silence, Blind | A dull lid that closes, on you only. Then no muffling: what you still hear is true. Everything beyond 3 m fades within 3 ticks (S36) |
| **Channel** | A thin bar under your champion that empties, with a notch for each pulse | The windup pose, then a held pose with the champion's material moving at the hands. Each pulse shows its own circle or shot | A quiet loop that follows the state (S17), one accent for each pulse |
| **Charged cast** | A thin bar that fills, with a notch for each level | The same held pose and material throughout | A steady loop for others. Only the caster hears each step up |
| **Stored uses** | Two or three pips on the slot. The clock on the slot is the refill. The slot is grey only when empty | Nothing. Counting is the skill | A small click when a use comes back, for you only |

- **X21. How a hold ends.** Released: the normal release. Interrupted: material and pose are gone within 12 ticks and it must not look like a shot (rule "Casting" in #514). The end by the player is quiet: the pose drops within 12 ticks.
- **X22. The EX looks like the normal version until it fires,** as for every windup. The caster alone sees the level bar.
- **X23. Colour is never the only sign:** notches are lines, the eye is a shape (V50).
- **X24. Fog.** All of it belongs to the champion and vanishes with it (V48). Lost from sight in the middle of a charge, it fades like everything else and says nothing about the shot.
- **X25. Crowded fights.** Held pieces count as basic air, at most 6 (V51, V52). Keep the caster’s level notches in every setting. The pieces on the weapon never change with the level under #514.
- **X26. The ten questions of #514** are answered for a candidate when its kit change is planned. Circles, shots and swings keep the signs of today: a pulse of Arrow Storm is a fused circle with teeth, a Lance stays the narrow dart at every level (V19, V22). Only the stun sign of Flash Powder goes. Pictures to check: Classic and Realistic, ally and enemy, calm and crowded, and Blind on all courts.

**By default, opponents see a charge and hear its loop without learning its level**, following “Casting” in #514. Bots use the same cues. A possible exception for Thomas to decide later is to show one to three pieces on the weapon as levels are reached. That would warn opponents how strong a shot to expect, but different EX timings could give away the variant. Until approved, keep the pieces constant.

S19 of the sound draft says that only a stun, a death and the end of the round interrupt a cast. With X6, silence joins them, for holds only.

## Bots

Bots know what a player in their place would know: the state through their own sight. All rules below respect the limits of today's bots. `think` allocates nothing, new branches are warmed up, and equal information leads to equal play (the metamorphic fog test).

New for all holds: a bot remembers "I am holding slot X until ..." and presses that slot on every think. Without this it would let go on the next think.

| | Use | Recognise | Counter |
| --- | --- | --- | --- |
| **Blind** | At an enemy shooter who sees a teammate, or at an attacker right before the own escape. Not at somebody already blinded or stunned | The status on a seen enemy | **Blinded:** walk to the nearest living teammate, or away from the last seen enemy if there is none. Cast only at what it sees. Hard bots may fire once at a last seen place in the first 30 ticks. **Against a blinded enemy:** stay beyond 3 m if the own reach allows it |
| **Channel** | If the target is seen and in reach, no seen enemy is within 5 m and no shot is about to hit. Aim ahead by the fuse of the pulse. Stop when the target has been out of sight for 15 ticks, an enemy is within 3 m, or the bot decides to dodge | `cast.channel` on a seen enemy | Prefer this target for a stun, silence or incapacitate. **Leave the circle by the shortest way** |
| **Charged cast** | Choose the level at the start. Easy: always the first. Normal: the second. Hard: the last if the target is held in place or no enemy is within 6 m, otherwise the first. Let go when the level is reached and the line is clear, otherwise wait for the automatic shot | The held pose of a seen enemy (`cast.charge` present). Ignore level, EX and release intent | Interrupt it, like a channel. Otherwise the normal dodge when the shot flies |
| **Stored uses** | Easy: whenever ready. Normal and hard: keep the last use, unless it can kill or the next one is back within 60 ticks | From a known full store, count seen cast starts of the slot, normal and EX together. Estimate the first refill from the first spend (U3). Never read enemy stock | After seeing the full store spent before that refill, attack during the gap. If sight breaks or a cooldown cut could restore a use, assume one is ready until a full refill is certain |

- **X27. Reaction.** Recognising takes a bot as long as its cast delay does today: 15, 8 or 3 ticks.
- **X28. Leaving a circle is new.** Today no bot avoids any circle. Without it every pulse of Arrow Storm hits a bot, and the balance numbers say nothing. The chance is that of dodging a shot: 25%, 50% or 75%. It applies to circles with a fuse that the bot sees, so it also changes fights with Falling Star and Supernova. That is why it belongs in a package of its own, before the channel.

## Candidates

Win rates are those of the bots in the committed balance block. They are a hint, not a verdict. No candidate was played for balance.

### Blind: Brimwick, Flash Powder (Q)

| | Today | Proposed |
| --- | --- | --- |
| Effect | 10 damage, stun 0.75 s (45 ticks) | 10 damage, **Blind 1.5 s (90 ticks)** |
| Shot, windup, cooldown | 24 m/s, 10 m, 6 ticks, 11 s | The same |

- **The choice.** Today the stun is good against anybody. Blind asks for whom sight matters: the Quillon in the back who is about to fire, or the Skerrow in front of you. Against Skerrow it only helps together with Flare Step: 6 m away, you are gone.
- **Counterplay.** Dodge the shot. Blinded: go to a teammate, keep moving, attack what is close. Skerrow and Hargrim fight on within 3 m almost as before.
- **Risks.** Brimwick loses her only quick stop. The bots' numbers say where that hurts: in 2v2 on arena01 she wins 90 to 95% against Hargrim, Durnhal and Skerrow, and 18 to 28% against Quillon, Wrenna and Ysmeer. The change takes from the first group and gives to the second, which is the right direction. Overall she stands at 50.9%. Being blinded can feel worse than it is, so watch in playtests how often it lasts to the end.
- **Second choice:** Smoke Pot (R), Blind in place of the slow. She keeps the stun and disappears in her own smoke. Weaker choice, because it is nearly always used the same way.

### Channel: Wrenna, Arrow Storm (F)

| | Today | Proposed |
| --- | --- | --- |
| Shape | One circle that stays for 2 s, 4 pulses | **Channel of 4 pulses,** 30 ticks apart. Each places its own circle that lands after 30 ticks |
| Radius | 3 m | 2.5 m |
| Damage | 12 per pulse, 48 at most, slow 30% for 1 s | The same |
| Wrenna stands | 36 ticks, then she is free | 36 ticks, then up to 90 more |
| Reach, price, cooldown | 13 m, 100 energy, 10 s | The same |

- **The choice.** Today she fires and leaves. Now each half second asks: follow the target with the next circle, or save myself?
- **Counterplay.** Stun, silence or incapacitate her. Threaten her, so that she stops. Or leave the circle: in 30 ticks a champion walks 2.75 m and must be 3 m from the middle. So whoever stands a little more than 0.25 m off the middle gets out. Slowed by the first hit it takes 1.1 m, or a dash.
- **Risks.** The most damage stays at 48, but more of it will land, because the storm follows. Against perfect aim, walking alone is not enough: in the trial, a target that walked straight away took 3 of 4 pulses, and only the 13 m of reach saved it from the last. Wrenna is already at 67.2%. If it is too strong, first make the circle smaller, then the slow shorter. A tap costs 100 energy for a single circle. That is hard, but it is as clear as an ultimate that misses.
- **Second choice:** Ondrel's Mire (M2). It costs nothing, so a mistake hurts less, but Ondrel already owns ground by placing it and leaving.

### Charged cast: Quillon, Lance (E)

| | Today | Proposed |
| --- | --- | --- |
| Lance | 36 ticks, 28 damage | **12 ticks: 14. 30 ticks: 22. 48 ticks: 30** |
| EX Lance | 18 ticks, 30 damage, pierces | **12 ticks: 22. 24 ticks: 30.** Both pierce |
| Movement | Locked | Locked |
| Shot, cooldown | 25 m/s, 18 m, 8 s | The same |

- **The choice.** A quick Lance as an answer, or a full one that needs a good moment and a safe place. Today every Lance is the same.
- **Counterplay.** React to the held pose. Come close and force a weak one, break the line, or interrupt it. Standing locked for 0.8 s in the open is a real price.
- **Risks.** Quillon is already strong at 73.3%. That is why she stays locked, although a slowed walk would feel better, and why 36 ticks now give 22 and not 28. A quick Lance is close to a second Rod Bolt (11 damage). If it is used only that way, lower the first level. The training lessons of #530 use Lance with a fixed windup and 28 damage in several exercises and must be read again.
- **Second choice:** Wrenna's Heartseeker (E). A bow that is drawn is the better picture, but Focus already grows its damage, and two things that build up are hard to read.

### Stored uses: Skerrow, Throwing Knife (M2)

| | Today | Proposed |
| --- | --- | --- |
| Uses | 1, cooldown 3 s (180 ticks) | **2, one back every 3.5 s (210 ticks)** |
| Pause | - | 18 ticks |
| Knife | 12 damage, slow 20% for 1 s, flies 10 m, windup 6 ticks | The same |

- **The choice.** Two knives now for 24 damage in a third of a second, or one to get close and one for the enemy who runs away.
- **Counterplay.** Count. With throws at ticks 0 and 18, the first refill is due at 210. That leaves 192 ticks (3.2 s) after the second throw. Waiting longer between throws shortens that opening.
- **Risks.** More burst for a champion built on burst: with EX Rend, two knives may kill somebody who feels safe. Over a minute it is a little less than today (19 knives instead of 20). Skerrow stands at 15.4%, so there is room. The slow of the second knife replaces the first and does not add up.
- **Second choice:** Hargrim's Rush (SPACE), which has an EX, so both draw from one store. Hargrim is the weakest at 12.9%, but two dashes in a row change what he is. The rule for the shared store does not depend on it: a test kit covers it.

## Examples to test

"run" means that this case ran in the throwaway copy with exactly this result.

**Blind**

| Given | When | Then | |
| --- | --- | --- | --- |
| Enemies at 2.9 m, 3 m and 3.0001 m, all seen by a teammate | The viewer looks | Seen, seen, not seen. The teammate sees all three | run |
| A wall. Only the viewer sees an enemy at 8.5 m | The viewer is blinded | The team loses that enemy, too | run |
| A blinded Quillon fires at an enemy 8 m away | The bolt hits | Full damage. The team gets shot, hit and damage. The viewer gets only the energy, without a target | run |
| Blind with 90 ticks left | Another of 60, then one of 120 | The first changes nothing, the second sets 120 | run |
| An invulnerable champion | Blind lands | Nothing | run |
| The viewer dies | - | The team's view | run |
| Free play without fog, a wall in between | A champion is blinded | An enemy at 2.5 m is seen through the wall, one at 8 m is not. In a round neither is | run |
| Random fights with many Blinds | Every copy for a viewer is searched | No place of an enemy, shot or circle beyond the limit | run |
| Online, Blind starts between two snapshots | The next snapshot | Its events are cut from the right tick on | |
| An allied shot crosses 3 m and expires against a wall at 4 m | Inspect the local view, bot marks, online state and event batch | No distant shot, expiry point or sound for the viewer. The ally still sees the shot | |
| Two states that differ only in what a blinded bot cannot see | `think` | The same input | |

**Channel** (Arrow Storm)

| Given | When | Then | |
| --- | --- | --- | --- |
| Button held | - | Pulses in ticks 36, 66, 96, 126. Over in tick 126. 48 damage, one energy gain, one attempt, one hit | run |
| A tap | - | One pulse in 36, over in 37 | run |
| Let go in tick 66 | - | No second pulse | run |
| A move key down from the start | - | One pulse, over in 37, walking from 37 | run |
| Rooted, a move key in tick 80 | - | Over in 80 | run |
| Silence in tick 20, longer than 36 | - | One pulse in 36, interrupted in 37 | run |
| Stun or silence in tick 80 | - | Over at once, two pulses came | run |
| Knocked back 2 m in the middle | - | Goes on from the new place | run |
| Held on for 1500 ticks with full energy | - | One channel. Another only after the button was up for a tick | run |
| M1 held as well, F let go in tick 70 | - | M1 starts in tick 70 | run |
| One packet a tick late, in tick 70 | X12 is built | All four pulses. Without X12: over in tick 70 | run |
| Packets 12 ticks late, and 13 | X12 is built | Goes on. Over at the 13th empty tick | run |

**Charged cast** (Lance)

| Given | When | Then | |
| --- | --- | --- | --- |
| Let go in tick 1, 11 or 12 | - | Level 1 in tick 12 | run |
| Let go in tick 29, 30, 47 | - | Level 1, 2, 2, each in its own tick | run |
| Held on | - | Level 3 in tick 48, once. Nothing in tick 480 when the cooldown is over | run |
| Up for one tick at 300, then held | - | The next charge starts in tick 480 | run |
| Stun or silence in tick 20, button held for 700 ticks | - | No shot, no second charge, the cooldown runs from tick 0 | run |
| Silence in tick 47, and in tick 48 | - | Lost. Fired | run |
| EX, Shift up in tick 5 | - | Still the EX, level 2 in tick 24 | run |
| Let go in tick 35 during a gap from 32 to 40 | X12 is built | Fires in tick 40 with level 2, not earlier | run |
| 13 empty ticks starting at 20, still no packet after 30 empty ticks | E returns down at 60 and stays down | Level 2 fires at 32. No restart at tick 480, also on replay | |
| Automatic fire at 48, E still down | Tap V, or drop the only E-up sample from a full queue | Neither unlocks E. A delivered E-up tick does | |
| The round ends during a charge, button held into the next round | - | Interrupted. No new charge until the button was up | run |

**Stored uses** (Throwing Knife, and a test kit with an EX)

| Given | When | Then | |
| --- | --- | --- | --- |
| Button held for 700 ticks | - | Casts in ticks 0, 18, 210, 420, 630 | run |
| Stun interrupts the first knife during windup at tick 3 | No further casts | No knife. One use left, refill at 210 | |
| A bot sees both knife starts at 0 and 18 | No sight break or cooldown cut | After X27 it can attack the empty slot until tick 210. Hiding the second cast removes that inference | |
| Taps in 0 and 100 | - | Uses back in 210 and 420 | run |
| Pressed in tick 10, held to 18 | - | The second cast in tick 18 | run |
| EX in tick 0, normal in 60, a press in 120 | Refill 300 | Two casts, the third press does nothing. Uses back in 300 and 600. 25 energy paid once | run |
| EX without 25 energy | - | No cast, no use lost | run |
| Refill at 240 of 540, a cut of 360 | - | One use back, the next refill starts at 540 | run |
| Refill at 480, a cut of 360 | - | 120 left | run |
| Both used, the round ends | - | Two uses at the start of the next round | run |

## Building it later

### Order

Each row is one issue for the plan session, if Thomas approves the mechanic. Mechanics and candidates are separate, so that a rule can land without a kit change.

| | Package | Needs | Why here |
| --- | --- | --- | --- |
| 1 | **Stored uses:** sim, HUD, bots, test kit | Nothing | Smallest. No new input and nothing that depends on the delay online. Only the protocol version goes up (X20) |
| 2 | **Foundation for holds:** X3, X6, X12 to X14, the bots' held slot | Nothing | Both holds need it. The gap must be solved before the first hold is online |
| 3 | **Charged casts** | 2. Use #514 unless a visible level is approved | No new way to end a cast by moving |
| 4 | **Bots leave circles** (X28) | Nothing | Changes balance on its own, so it needs its own numbers |
| 5 | **Channels** | 2, 4 | |
| 6 | **Blind** | Best after stealth (#539) | Touches the most: sim, filter, server, client, bots. Independent of 1 to 5. Both change `teamSight`, so not at the same time |
| 7 | **One candidate at a time** | Its mechanic, a valid balance block (#356) | Two kit changes at once cannot be told apart |

### Depends on

| | For | If it is missing |
| --- | --- | --- |
| #216, incapacitate | X9 | Leave out its row. Whoever builds second adds it |
| #214, global cooldown | X10 | Nothing to do |
| #356, new balance block | Every candidate | The comparison has no base |
| #514 and #495, signs and effects | The closed eye, held pieces | Bars and a plain sign first |
| #516, sound draft (S19) | X6 | Silent holds, never the only sign (S45) |
| #537, #538, #539, drafts | The table of interactions | Whoever builds second adds the line |
| #522, own movement without delay | Not needed | Letting go reaches the server late. G1 and the 12 ticks between levels are made for that |

### Proof for each mechanic

| | All | Blind | Channel | Charged cast | Stored uses |
| --- | --- | --- | --- | --- | --- |
| Sim tests | The examples above, the order inside a tick for both teams | B1 to B11 | Every way to end it | Every edge of a level | Refill, pause, cut, reset |
| Kit check | One failing kit for each line of the check table | Length | Totals, circles | Every level | Pause, U10 |
| Replay | All old fixtures unchanged. One new scripted one with a test kit | Blind in it | A full, a released and an interrupted one | Every level | Normal and EX |
| Online | A match over the loopback with late packets | The random search for leaks, on the server's real messages, also the events between snapshots | X12 with 1, 12 and 13 ticks | The same, and an overflowing queue | - |
| Bots | No allocation, no slow first run, each tier uses it in a match | The metamorphic test with a blinded bot | Stops in danger | Every level occurs | Keeps the last use |
| Client | Unit tests of the views, one e2e picture each | Nothing drawn or heard beyond 3 m, floor, markers, free play | Bar | Private bar and steps, unchanged enemy pose and loop at each level | Pips |
| By hand | Thomas plays each candidate for ten rounds | Does it feel fair to be blinded? | Is one more pulse a real question? | Are all levels used? | Can an enemy count them? |

### Balance checks for each candidate

The usual run: fixture search for the kit, then `npm run balance`, compared with the block before. The band is 40 to 60% for each pairing. No candidate may move a pairing further out of the band. In addition, each mechanic has to show that its question is real:

| Candidate | Count in bot matches | A warning sign |
| --- | --- | --- |
| Flash Powder | Time blinded per round, deaths while blinded, who gets hit | Over 10% of a round blinded, or over 80% of the hits on the same kind of target |
| Arrow Storm | Pulses per channel, damage per channel, how each one ends | Over 80% run to the end, or over 40 damage on average |
| Lance | Share of each level, hits per level | One level over 70% or under 10% |
| Throwing Knife | Share of double throws, time with 0, 1 and 2 uses | Over 80% double throws, or full for more than half of the round |

### Documents that change with the build

| Document | Change |
| --- | --- |
| `docs/design/rules.md` | 1.4: B2, B3 and the exception to the symmetry. 2: holds and uses, X3 beside hold-to-repeat, silence and holds. 4.1: Blind in the catalog. 6: V and holds, attempts. 8: bars, pips, eye |
| `docs/architecture/simulation.md`, `bots.md`, `client.md` and the online pages | State, events, `personalSight`, the input queue, the bots' held slot |
| The visual language (#514) and the sound language (#516) | "Casting", if Thomas allows the visible level. S19 |
| The roster document and ability text of a candidate | Only when its kit changes |

## My calls

Decisions the issue left open. Thomas can overrule each of them.

1. **Teammates stay visible to a blinded player,** at any distance. Blind takes the enemy away, not the team.
2. **Own shots vanish at 3 m.** Otherwise they would mark enemies.
3. **The blinded champion counts for 3 m in the team's view** (B3). It makes a lone scout worth blinding.
4. **A tap gives the smallest version** (N1, G3), so the windup of a channel cannot be cancelled.
5. **Silence ends holds** but not ordinary windups (X6). For channels the issue says so. For charged casts I chose the same.
6. **Being pushed does not end a channel** (N7).
7. **Charges cannot be cancelled** (X11).
8. **Levels in place of a curve** (G1).
9. **0.2 s of patience for late packets** (X12). Longer would let a lost connection go on channelling.

## Open for Thomas

1. **May an enemy see the level of a charge?** The default follows #514 and keeps it private.
2. **May Brimwick lose the stun of Flash Powder?** If not, take Smoke Pot.
3. **Which of the four mechanics go ahead,** and in this order?

## Risks

- **Blind costs the most and leaks the easiest.** Every later feature that shows an enemy has to ask B14's function. The random search for leaks has to run in the test suite, not once.
- **3 m may be too little or too much.** At 25 m/s a shot is visible for 7 ticks before it hits. That is no time to dodge. If playtests say it is too hard, shorten the Blind before widening the circle, because the 3 m are part of the approved issue.
- **Holding online feels late.** Without #522 the bar shows the server's time. The level shown is never higher than the real one, so whoever lets go when the bar reaches a level gets at least that level.
- **More to read in a fight.** Four new signs at once would be too much. That is one more reason to build them one after the other.

## Not now

Building any of this, changes to schema, kits, balance or recorded matches, final candidates, incapacitate itself, fear, summoned objects, a new kind of pull, new champions, pictures, sounds and models, and follow-up issues.
