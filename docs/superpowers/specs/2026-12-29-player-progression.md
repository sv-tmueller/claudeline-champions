# Player progression: levels, mastery, titles, borders and achievements

Design for #536. Nothing is built.

**Result for players:** every match you play to its end moves two bars, your level and the mastery of the champion you played. Along the way you earn titles and borders that others see before and after a fight. None of it makes anybody stronger, none of it runs out, and none of it asks you to play today.

**In one line:** one number for how much you have played, one for each champion, and something small to wear for both.

The rules have numbers (P1 to P85), so that later issues can name them. P81 to P85 came with the review and stand where they belong, so the older numbers did not move. *Numbers in italics* are first guesses that may change after a playtest; they are collected under [Tuning values](#tuning-values). Rules of the matchmaking design (#525, draft [PR #543](https://github.com/sv-tmueller/claudeline-champions/pull/543)) are named with their M-numbers, as they stand in its commit `c760887` of 2026-12-31.

| Word | Meaning |
| --- | --- |
| **Experience** | Points for playing matches. Nothing can be bought with them |
| **Level** | How much experience the account has |
| **Mastery** | How much experience one champion of the account has |
| **Title** | A few words under the name |
| **Border** | A drawn ring around the medal of the champion |
| **Deed** | One countable thing in a match, such as "Lance hit from 12 m". Achievements count deeds |
| **Own time** | The round time in which a player took part (P10) |
| **The service** | The process of #525 and #523 that has the accounts and the database |

## MVP and later

| In the MVP, together with accounts (#523) | Later, only recorded here ([section 9](#9-roadmap-after-the-mvp)) |
| --- | --- |
| Account level | Ability sidegrades |
| Mastery of each champion | Champion recolours |
| 53 titles | Weapon variants |
| 30 borders, one of them from the start | Champion skins |
| 33 achievements: 15 for the account, 2 for each champion | Victory animations |
| Profile, result panels, what others see | Optional weekly challenges |

## The sheets

| Sheet | Shows |
| --- | --- |
| [1 Start](2026-12-29-player-progression/01-start.webp) | The way in, at the top right |
| 2 Profile | [1280×720](2026-12-29-player-progression/02-profile-1280.webp), [1920×1080](2026-12-29-player-progression/02-profile-1920.webp) |
| 3 Account level | [1280×720](2026-12-29-player-progression/03-level-1280.webp), [1920×1080](2026-12-29-player-progression/03-level-1920.webp) |
| 4 Champion mastery | [1280×720](2026-12-29-player-progression/04-mastery-1280.webp), [1920×1080](2026-12-29-player-progression/04-mastery-1920.webp) |
| 5 Achievements | [1280×720](2026-12-29-player-progression/05-achievements-1280.webp), [1920×1080](2026-12-29-player-progression/05-achievements-1920.webp) |
| 6 Title and border | [1280×720](2026-12-29-player-progression/06-title-and-border-1280.webp), [1920×1080](2026-12-29-player-progression/06-title-and-border-1920.webp) |
| 7 After a match | [1280×720](2026-12-29-player-progression/07-after-a-match-1280.webp), [1920×1080](2026-12-29-player-progression/07-after-a-match-1920.webp) |
| [8 New rewards](2026-12-29-player-progression/08-new-rewards.webp) | A new level, a new mastery and a done achievement in one match |
| [9 Other endings](2026-12-29-player-progression/09-other-endings.webp) | The texts of twelve cases. A collection, not a screen |
| [10 Room](2026-12-29-player-progression/10-room.webp) | Titles and borders of others in a room |
| [11 Both teams](2026-12-29-player-progression/11-both-teams.webp) | The same before a match |
| [12 Another player](2026-12-29-player-progression/12-another-player.webp) | The card of somebody else |
| [13 All borders](2026-12-29-player-progression/13-borders.webp) | The 30 borders. A collection, not a screen |
| [14 Team and champion](2026-12-29-player-progression/14-team-and-champion.webp) | Borders at four sizes, in colour and in grey |

The sheets at 1280×720 carry numbered notes below the picture. The sheets at 1920×1080 are the bare screen.

**What the sheets are:** design targets, drawn in a throwaway page that is not in the repo. It uses the game's own menu parts, fonts, colours and champion pictures, and the result and room screens of the game. The numbers of the example player fit together and follow the rules below.

**What they are not:** game screenshots. "Find a match", "Training" and "Next match" belong to #525 and #530 and are not built either. The sheets are stills: nobody has seen a bar move.

If a sheet and a rule disagree, the rule counts.

![After a match](2026-12-29-player-progression/07-after-a-match-1280.webp)

## What was checked, and how

- **The curves and the examples** are printed by a small script that contains the rules. In 20,000 random careers the order of the results and a second delivery changed nothing, and no match gave less than 0 or more than 150.
- **The achievements** were measured, not guessed. Bots played 1,680 matches on the three courts with random line-ups, all three difficulties, half 2v2 and half 3v3 (8,400 seats). A probe counted every deed after each tick. The goals in [section 5](#5-achievements) come from those rates.
- **Throwing a match** was measured too: in 120 matches one team only walked at the enemy. Such a match has about 26 s of fighting (median 27.8 s in 2v2, 25.0 s in 3v3), a normal one between bots 67 s and 85 s.
- **What the measuring changed.** Achievements for ultimates were planned, such as "hit two enemies with Sunspear". They happened in 0 to 2 of 100 matches, up to 8 for Arrow Storm, so they are gone.

- **Counting and deleting** were played through on a throwaway PostgreSQL, with the rules of [section 8](#what-is-stored). In 3,640 matches the same result came twice while one of its two players was deleted: the other one always had exactly 150, and nothing of the deleted one was left. In 400 pairs of results that cross a level only together, the border came exactly once. A crash at each of the 18 statements of one counting lost and doubled nothing. In 40 careers whose results were thrown away on the way, the progress was the same as from the whole history. No database is chosen yet (#523), so package E repeats [these cases](#cases-that-must-hold) on the real one.

The probes and the script were throwaway and are not in the repo.

**What nobody has checked:** how long matches between people last, how often people do these deeds, whether the pace feels right, and whether anybody wants these titles. Bots end rounds quickly, so real rates will differ. Package I of the [build order](#build-order) measures them.

## Approaches

| Question | Chosen | Not chosen, and why |
| --- | --- | --- |
| What gives experience? | Finishing a match, and winning it | **Damage, healing, takedowns:** pays for chasing numbers instead of winning, and pays some champions more. **Pure time:** pays for long matches |
| Match of unusual length? | A victory is always whole; a defeat is whole from two minutes of fighting on | **Always the same:** makes giving up the fastest way to level. **All by time:** makes winners slow |
| How do level and mastery relate? | The same points count for both | **Two currencies:** two things to explain, and one of them always feels wasted. **Mastery only by winning:** would look like skill and is not |
| Does the level end? | Never. The rewards end at level 100 | **A cap:** the bar of the most loyal players stops. **Starting over (prestige):** takes something away |
| What is a border? | A few lines of data, drawn by code like the ring of the menus | **Pictures:** 30 files, blurry at other sizes, and hard to keep clear of the team colours |
| Where are deeds counted? | In the room, from the events of the sim, beside the tally of the scoreboard | **In the client:** can be forged. **From replays in the service:** costs a second run of every match |
| Where do the rules live? | A new package `progression` without network, clock or database | **In the service:** the client needs the same curves and names. **In `sim`:** has nothing to do with a fight |
| Do titles and borders show in the fight? | No | **On the HUD or over the champion:** one more ring where health, team and danger are read |

## 1. Fairness

- **P1.** Kits are fixed. Each champion has one set of seven abilities, the same for everybody.
- **P2.** All champions, all abilities, all courts and all modes are open from the first match. Progress never unlocks anything that is used in a fight.
- **P3.** Level, mastery, achievements, titles and borders never reach the sim. No input, state or kit contains them, so they cannot change a fight. A test proves it: the same match with and without them gives the same checksums.
- **P4.** Experience and rating know nothing of each other. The rating (#524) does not give experience, and the search (#525) does not read level or mastery. A level 80 and a level 3 with the same rating are equals.
- **P5.** Nothing expires. There are no daily tasks, login streaks, first-win bonuses, weekend bonuses or daily limits. Whoever comes back after a year finds everything as it was.
- **P6.** Nothing is sold and there is no currency.
- **P7.** Nothing is taken away. Experience never falls, levels never fall, a done achievement stays done and an earned title or border stays earned, even if the curves or goals change later.

**Ability sidegrades** are a future feature and not part of this. A sidegrade is another ability for the same slot with a real trade-off, never a stronger one, and open to everybody from the start. It needs its own balance design first ([section 9](#9-roadmap-after-the-mvp)).

## 2. Experience

### What a match gives

| Your match | Experience |
| --- | --- |
| Victory in Quick Play or Ranked | *100* + *50* |
| Defeat in Quick Play or Ranked | *100*, or less if you fought for under *120 s* |
| You moved from Quick Play to Ranked (M60), and the match went on to a result | Like a defeat, for the time you were there |
| Private room, people on both sides | Like a defeat, won or lost |
| Private room, at least two people together against bots | Half of that |
| Everything else: alone with bots, a match without a result (P81) or without a server, Training, a server without accounts | Nothing |

- **P8.** Quick Play and Ranked, 2v2 and 3v3, court and champion: all give the same. So experience never tells anybody what to play.
- **P9.** Kills, damage, healing, hit rate and the MVP (#509) give nothing. You see them on the scoreboard, and that is their reward.
- **P10.** **Own time** is the time of running rounds in which you were connected and took part. Time as a fallen champion counts. A tick does not count if you were away, or if you were alive and your input had not changed for *15 s*. The time between rounds is no round time, the wait of a Ranked match (M100) included.
- **P11.** A match counts for you if your own time is at least *half* of the round time since you entered, and you used at least one ability. Otherwise it gives nothing. Honest players do not notice: of 8,400 bots one went through a whole match without an ability.
- **P12.** A victory gives the whole 150, however short it was. So no winner has a reason to play slowly.
- **P13.** A defeat gives 100 × own time / *120 s*, at most 100, rounded. A real match reaches that almost always. Below two minutes, holding out pays the losing side, and holding out is what the team needs. Above two minutes, a longer match pays nobody.
- **P14.** Whoever joins a running match (M50) is measured from the moment they enter. A victory counts whole, also with two rounds missed.
- **P15.** A room with friends pays no extra for the victory. So nobody gains by arranging who wins. "People" are signed-in players who took part (P11). A friend without an account can play, but does not count as one of them.
- **P16.** Without an account nothing is kept. The result says so in one quiet line, never in a window, and never before the match.
- **P17.** An account has one seat that earns. Taking a second one makes the first a guest's seat, as the older connection closes in M130.
- **P81.** No result, no experience. If the last person leaves a match, it ends without a result (M62), and nobody gets anything for it, those who moved to Ranked included. To leave **without a penalty** (M59) means only that: no cooldown, and no experience either. The last person may also play on and gets the result like everybody. No screen promises experience to somebody who leaves. After a move to Ranked it comes when the match left behind has ended with a result.

### When a match goes wrong

| What happens | Experience and deeds |
| --- | --- |
| You drop out and come back before the end, also after an abandonment (M108) | Your own time counts; the time away does not (P11 decides) |
| Your connection is gone when the match ends, or your place was given away (M57) | None, also when it was no abandonment and the rating counts the match as usual |
| You leave for good, also when it costs nothing (M59), or abandon a Ranked match and do not come back | None. Never a minus |
| Somebody is missing at the start, and the Ranked lobby closes (M96) | None for anybody: no match was played |
| The last person leaves, so there is no result (M62) | None for anybody, those who moved to Ranked before included (P81) |
| You stand still | None, if it was more than half of the match |
| Your team gives up (Ranked) | A normal defeat, a normal victory for the others |
| A teammate leaves | Yours is not touched |
| The server or its network breaks, the match is void (M126, M127) | None for anybody: there is no result that could be trusted. The screen says "Does not count" |
| The service is away for a moment | "Your experience follows". The result is kept and counted later (P79) |

Cooldowns and rating changes for leaving stay with #524 and #525. Progression adds no punishment of its own.

### What a minute is worth

The table shows that neither giving up nor slow play pays. Minutes contain the fights, 19 s of breaks between rounds, and the way to the next match: 60 s in a queue, 30 s in a room. 76 s and 26 s are the measured lengths of a normal and a given-up match between bots. Four minutes are a guess for people.

| Match | Fighting | Experience | For each minute |
| --- | --- | --- | --- |
| Quick Play or Ranked, won and lost in turn | 240 s | 125 on average | 24 |
| Short match, won | 76 s | 150 | 58 |
| Short match, lost | 76 s | 63 | 24 |
| **Given up from the start** | 26 s | 22 | **13** |
| Room, people on both sides | 240 s | 100 | 21 |
| Room, ended on purpose at the best moment | 120 s | 100 | 36 |
| Room, given up from the start | 26 s | 22 | 18 |
| Friends against bots | 76 s | 32 | 15 |
| Two accounts that meet in a queue and take turns in losing | 26 s | 86 on average | 49 |

Giving up is the worst way to use an evening. The best case for a cheat is two accounts that meet in a queue and take turns in losing. #525 makes meeting on purpose hard, and all there is to win is a border. The service keeps the results, so such pairs can be found by the same look at the data that #524 plans for the rating.

## 3. Account level

- **P18.** The level starts at 1. The step from level L to L + 1 costs *200 + 40 × (L − 1)* experience and at most *1,000*, which is reached at level 21.
- **P19.** Levels have no end. Above level 21 every level costs the same, about eight matches. The rewards end at level 100, so a high level is a long story and nobody misses anything.
- **P20.** The experience of the account is the sum of the experience of its champions. It is not stored a second time, so the two can never disagree. P78 says how the sum stays right when two results arrive at once.

| Level | Experience in all | About matches | Next step |
| --- | --- | --- | --- |
| 2 | 200 | 2 | 240 |
| 3 | 440 | 4 | 280 |
| 5 | 1,040 | 9 | 360 |
| 10 | 3,240 | 26 | 560 |
| 20 | 10,640 | 86 | 960 |
| 21 | 11,600 | 93 | 1,000 |
| 30 | 20,600 | 165 | 1,000 |
| 50 | 40,600 | 325 | 1,000 |
| 75 | 65,600 | 525 | 1,000 |
| 100 | 90,600 | 725 | 1,000 |

"Matches" are finished matches at 125 experience, which is what somebody gets who wins half of them.

- **P21.** Twelve levels carry a reward, titles and borders in turn. Early ones are close together, late ones further apart. All other levels are only a number, and the result screen says it without a fuss.

| Level | Reward | About matches |
| --- | --- | --- |
| 3 | Border **Copper Edge** | 4 |
| 7 | Title **Finds the Gap** | 15 |
| 10 | Border **Ten Marks** | 26 |
| 15 | Title **Court Walker** | 52 |
| 20 | Border **Quarter Turn** | 86 |
| 25 | Title **Ringwise** | 125 |
| 30 | Border **Half Turn** | 165 |
| 40 | Title **Keeps the Hours** | 245 |
| 50 | Border **Full Turn** | 325 |
| 60 | Title **Old Stone** | 405 |
| 75 | Border **Double Scale** | 525 |
| 100 | Title **First Light to Last**, Border **The Long Meridian** | 725 |

### Two players

One wins 45 % and plays 5 matches on two evenings a week. The other wins 55 % and plays 10 matches on five evenings a week. Both play 60 % of their matches with one champion.

| After | Occasional: matches | level | mastery of the main champion | Frequent: matches | level | mastery of the main champion |
| --- | --- | --- | --- | --- | --- | --- |
| 1 week | 10 | 5 | 2 | 50 | 14 | 7 |
| 1 month | 43 | 13 | 6 | 217 | 37 | 16 |
| 3 months | 130 | 25 | 12 | 650 | 92 | 20 |
| 6 months | 260 | 41 | 18 | 1,300 | 175 | 20 |
| 1 year | 520 | 73 | 20 | 2,600 | 340 | 20 |

The first evening of a new player who chose Quillon:

| Match | Result | Fighting | Experience | Level | Mastery |
| --- | --- | --- | --- | --- | --- |
| 1, Quillon | Defeat | 95 s | +79 | 1 (79 of 200) | Quillon 0 (79 of 200) |
| 2, Quillon | Defeat | 140 s | +100 | 1 (179 of 200) | Quillon 0 (179 of 200) |
| 3, Hargrim | Victory | 110 s | +150 | 2 (129 of 240) | Hargrim 0 (150 of 200) |
| 4, Quillon | Defeat | 180 s | +100 | 2 (229 of 240) | Quillon 1 (79 of 300) |
| 5, Quillon | Defeat | 130 s | +100 | 3 (89 of 280) | Quillon 1 (179 of 300) |

So the first evening ends at level 3 with a first border and the first achievement, although four of five matches were lost.

## 4. Champion mastery

- **P22.** Every champion has their own mastery, starting at 0. The experience of a match goes to the champion you played, the same amount as for the level. In Quick Play and in rooms this is the champion you entered with; nobody changes champion during a match.
- **P23.** The step from mastery m to m + 1 costs *200 + 100 × m*. Mastery ends at *20*. After that the experience still counts for the level, and the number of matches goes on.
- **P24.** Four rewards for each champion: a title at *5*, a border at *10*, a title at *15*, a border at *20*. They fit every champion, not only their own.

| Mastery | Experience with the champion | About matches |
| --- | --- | --- |
| 1 | 200 | 2 |
| 5 | 2,000 | 16 |
| 10 | 6,500 | 52 |
| 15 | 13,500 | 108 |
| 20 | 23,000 | 184 |

All nine champions at mastery 20 are 207,000 experience, about 1,656 matches. Nobody has to: every reward names one champion.

| Champion | Title at 5 | Border at 10 | Title at 15 | Border at 20 |
| --- | --- | --- | --- | --- |
| Hargrim | Stone Breaker | Cracked Slab | Foreman of the Court | Quarry Face |
| Quillon | Rod Bearer | Tick Marks | Takes the Measure | Sextant |
| Lumeth | Lamp Lighter | First Petals | Keeper of Mornings | Open Dawn |
| Skerrow | Soft Step | Paired Cuts | Cut from Shadow | Torn Ink |
| Ondrel | Reed Cutter | Reed Ring | Warden of Low Water | High Water |
| Brimwick | Fuse Holder | Spark Line | Maker of Signals | Night Signal |
| Durnhal | Gate Hand | Riveted | Shuts the Gate | The Brass Gate |
| Wrenna | Letter Carrier | Fletching | Over the High Pass | Highland Post |
| Ysmeer | Star Counter | First Chart | Knows the Night Sky | Full Orbit |

### Experience is not skill

- **P25.** Level and mastery answer "how much", the rating answers "how well". The screens never mix them. Mastery always stands with a number of matches: "Mastery 12, 75 matches with Quillon".
- **P26.** Mastery and level are drawn as rings and bars that fill. The rating is a plain number with the word "Rating" and appears only in Ranked. On the result it stands inside the ring; experience stands beside it.
- **P27.** Victories with a champion are shown only to their owner. Defeats are not shown anywhere on the profile. Others see matches and mastery.
- **P28.** Level and mastery never stand beside the name of somebody else: not in a room, not in the Ranked lobby, not on the screen of both teams, not in the fight. Only the card has them (P44). Nobody should give up because of a number, or be blamed for one.

### Quillon as an example, and the other eight

Tove plays Quillon in six of ten matches a week, an occasional player.

| Mastery | Matches with Quillon | After about | Tove gets |
| --- | --- | --- | --- |
| 5 | 17 | 3 weeks | Title **Rod Bearer** |
| 10 | 54 | 9 weeks | Border **Tick Marks** |
| 15 | 111 | 19 weeks | Title **Takes the Measure** |
| 20 | 188 | 32 weeks | Border **Sextant** |

The other eight work the same: the same curve, the same four steps, two achievements each. What differs is only the names, the motif of the border and the deeds. A tenth champion needs four names, two border motifs, one colour and two deeds. No curve, rule, screen or stored number changes. "Every champion" achievements stay at the nine of today (P34).

## 5. Achievements

- **P29.** An achievement has one goal, one number and one reward. All are visible from the first day, with their reward. None is secret.
- **P30.** Deeds, matches and victories count in Quick Play and Ranked, for a match that counts (P11), and only if you are there at the end. Rooms do not count, because friends could arrange everything there. Two achievements look at mastery, and rooms do fill mastery.
- **P31.** Progress is kept for ever, in totals that need no old match (P82). There is no time limit, no "in a row" and no "in one match".
- **P32.** Every deed has a *cap* per match. Above it nothing is counted. So neither a long match nor an easy opponent is worth looking for.
- **P33.** Nothing appears during a match: no counter, no sound, no banner. Progress is shown on the result and on the profile.
- **P34.** The goal is fixed when the achievement is published. A new champion or court gets new achievements and does not reopen old ones. If a change of a kit makes a condition impossible, the condition becomes the nearest possible one, the goal is never raised and the progress stays.
- **P35.** Achievements give no experience. So levels say only one thing.

### What an achievement may ask for

- **P36.** Only what helps the team at the moment it is done. **Takedown** means: an enemy falls to you, or falls within *5 s* of taking damage from you. Whoever hits last makes no difference, so nobody has to steal it.
- **P37.** Never: dying, losing, leaving, being the last one, being behind, a long round, a number in one match, a streak, a time of day, a rating, a Ranked victory, or something a teammate must do badly.

| Left out on purpose | Because |
| --- | --- |
| Win after 0:2, win in sudden death | Rewards playing badly first, or slowly |
| Last one standing | Rewards letting teammates fall |
| Most damage, most takedowns | Sets teammates against each other |
| Win five in a row | One defeat costs an evening, so people leave or search for easy games |
| Hit two enemies with an ultimate | Happens in 0 to 8 of 100 matches, and teaches to hold it back |
| First Ranked match, a certain rating | Pushes people where they do not want to be |
| Finish the lessons | Training has no rewards (T5) |

### For the account

"About" is the number of matches until the goal, for deeds with the measured rate of the bots, for victories with half of the matches won.

| Achievement | Goal | About matches | Reward |
| --- | --- | --- | --- |
| **Step onto the Stone** | Finish one match | 1 | Title: New Face |
| **Regular Hours** | Finish 100 matches | 100 | Title: Court Regular |
| **The Long Day** | Finish 500 matches | 500 | Border: Sundial |
| **Well Begun** | Win 25 matches | 50 | Title: Sure Footed |
| **Settled Matter** | Win 250 matches | 500 | Border: Keystone |
| **Every Court** | Win on each of the three courts | 6 or more | Title: Knows the Ground |
| **Nine Pairs of Boots** | Finish a match with each of the nine | 9 or more | Title: Tries Everything |
| **Nine Ways to Win** | Win with each of the nine | 18 or more | Border: Ninefold |
| **Twos and Threes** | Win 20 matches in 2v2 and 20 in 3v3 | 80 or more | Title: Any Number |
| **Right on the Bell** | Take the orb in 30 rounds your team wins | 167 | Title: Orbkeeper |
| **Everybody Home** | Win 100 rounds with your whole team standing | 124 | Title: Brings Them Home |
| **Joint Effort** | Take part in 500 takedowns together with a teammate | 136 | Title: Good Company |
| **Room for One More** | Finish 10 matches you joined while they ran (M50) | 10 joined | Title: The Stand-In |
| **Three Trades** | Reach mastery 10 with three champions | 156 | Title: Of Three Trades |
| **The Whole Workshop** | Reach mastery 5 with all nine | 144 | Border: Nine Colours |

Take the orb means: you are the one who gets it, and your team wins that round. Standing means: nobody of your team has fallen when the round is won. In a match with bots in the teams, bots count like people.

### For each champion

| Champion | Achievement | Counts | Goal | About matches | Title |
| --- | --- | --- | --- | --- | --- |
| Hargrim | **The Long Arm** | An enemy falls within 5 s of being hit by your Chain Hook | 40 | 97 | Come Closer |
| Hargrim | **Hook and Hammer** | Ground Slam hits an enemy within 2 s of your Chain Hook | 50 | 97 | Hammer Side |
| Quillon | **Long Measure** | Lance hits an enemy from 12 m or more | 100 | 94 | Twelve Paces Off |
| Quillon | **Marked, Then Measured** | Lance hits an enemy you have slowed or rooted | 50 | 94 | Measures Twice |
| Lumeth | **Morning Rounds** | Health really given back to teammates | 50,000 | 85 | Mends by Lamplight |
| Lumeth | **Still Standing** | You heal or shield a teammate below a quarter of their health, and they stand at the end of the round | 60 | 94 | Not Today |
| Skerrow | **Loose Thread** | Takedown of an enemy who bleeds from your Rend | 60 | 94 | Pulls the Thread |
| Skerrow | **Not a Word** | Twin Cut or Rend hits an enemy you have silenced | 300 | 91 | Asks for Quiet |
| Ondrel | **Against the Current** | Mire or Drowned Ground catches an enemy within 2 s of your Undertow | 100 | 101 | Strong Undertow |
| Ondrel | **Wet Feet** | One Mire catches two enemies | 300 | 92 | Mind the Mud |
| Brimwick | **Flash, Then Bang** | Firecracker or Starshell hits an enemy you have stunned | 30 | 100 | Cover Your Eyes |
| Brimwick | **Loud and Clear** | Starshell hits an enemy | 200 | 84 | Heard Next Door |
| Durnhal | **The Gate Holds** | Damage stopped by shields you gave to teammates | 2,000 | 91 | Stands in Front |
| Durnhal | **Third Knock** | Takedown of an enemy with three wounds | 150 | 86 | Knocks Three Times |
| Wrenna | **Full Focus** | Heartseeker hits with all three points of Focus | 175 | 91 | Steady Hand |
| Wrenna | **Pinned Letter** | Heartseeker or Barbed Arrow hits an enemy you have rooted | 30 | 107 | Signed and Sealed |
| Ysmeer | **Where You Will Be** | A Falling Star hits at least one enemy | 1,000 | 95 | Early by a Second |
| Ysmeer | **The Well and the Star** | Falling Star or Supernova hits an enemy in your Gravity Well | 40 | 92 | Charts the Fall |

"You have slowed", "rooted", "stunned" or "silenced" means: the effect comes from your own ability and still runs. "A counts within 2 s of B" starts with the hit of B.

Frontline champions take part in fewer joint takedowns (Hargrim, Skerrow and Durnhal about 2 a match, the others 4 to 5). "Joint Effort" counts over all champions, so it stays reachable for everybody; the pace differs.

## 6. Titles and borders

### How they work

- **P38.** There are three ways: a level, a mastery, an achievement. Every title and border has exactly one way, and the screen names it.
- **P39.** You wear one title and one border, any you own, with any champion. A new account wears no title and the Plain Rim. "No title" can always be chosen again.
- **P40.** One press wears it, at once, on sheet 6 or with "Wear it" on the result. Nothing is ever put on by itself.
- **P41.** What you wear is fixed for a match when the match is made. A change shows from the next one, or at once in a room before the start.
- **P42.** There are no rarity levels, no colours for "epic" and no number of owners. The way it was earned is what it says.
- **P43.** Titles come from a fixed list. Nobody types one, so there is nothing to moderate. A title has at most *24* characters. Ids never change and are never used again; the words can be corrected.

### Where others see them

| Place | Title | Border |
| --- | --- | --- |
| Room (sheet 10) | Under the name | Around the medal |
| Ranked lobby, own team (M90) | Under the name | Around the medal |
| Both teams before the match (M94, sheet 11) | Under the name | Around the medal |
| Result, scoreboard after the match | Under the name | No |
| Card of a player (sheet 12) | Under the name | Around the medal |
| Ready check | No: it shows no names (M69) | No |
| Other team before the reveal | No: it is hidden (M86) | No |
| **The fight:** HUD, nameplates, health bars, kill feed, scoreboard | **No** | **No** |

- **P44.** A press on a name in a room or on the result opens the card, never one in a Ranked lobby. It shows medal, border, title, level, matches, the three champions with the most mastery, the number of achievements and the last one. No victories, no rating, no last visit. There is no search for strangers. A list of friends (#532) can open the same card.

### How they look

- **P45.** A title is quiet text in the colour of secondary lines, `--quiet`, smaller than the name. All titles look the same.
- **P46.** A border is made of the pieces of the menu ring: one or two thin rims, marks or one motif, and for some a small crown at the top. Metals are copper, brass, silver and iron. The borders of a champion use what that champion carries, and a little of their colour: slabs for Hargrim, tick marks for Quillon, petals for Lumeth, paired cuts for Skerrow, reeds and waves for Ondrel, sparks for Brimwick, rivets and gate bars for Durnhal, fletching for Wrenna, star charts for Ysmeer.
- **P47.** A border is data and no picture file: `{ metal, rims, marks?, motif?, crown?, inlay? }`. Twelve motifs and seven crowns draw all 30 ([sheet 13](2026-12-29-player-progression/13-borders.webp)).
- **P48.** From the inside to the outside: picture, ring in the champion's colour, border, ring of the team. The team's ring is always the outermost and whole, outside of everything a border draws. The border stays inside *1.38* times the radius of the medal.
- **P49.** Below *60* pixels a border is only its rims and crown, below *40* only its rims ([sheet 14](2026-12-29-player-progression/14-team-and-champion.webp)).
- **P50.** A border does not move, glow or make a sound.

### Rules for every future cosmetic

These hold for everything in section 9 that can be seen in a fight. A cosmetic that breaks one is changed or dropped.

- **P51.** **Champion first.** Outline, height, posture and length of the weapon stay. At the farthest zoom, a person who knows the nine names the champion as fast as today, tested against all others.
- **P52.** **Team always.** No large area in a team colour: the green and red of the menus, the blue and orange of the fight. The marks of the team are drawn over it, unchanged.
- **P53.** **Same fight.** Hit circle, reach, wind-ups, clips' timing, telegraphs, effects, projectiles and sounds that carry information are the same. The cyan of the orb is not used.
- **P54.** **For all eyes.** It is checked in grey and for the common forms of colour blindness, in both looks, on all courts.
- **P55.** **The viewer decides.** A setting "Show standard champions" replaces all of it on the own screen.
- **P56.** **Same budget.** Loading time, frame time and the limits for models hold with six different ones in a match.
- **P57.** **Own work.** Names, words and art are original (ADR-005). No names, characters or marks of other games, films or brands.

## 7. What the player sees

### The way through

```mermaid
flowchart LR
  S[Start] -->|name at the top right| P[Profile]
  P --> L[All levels]
  P --> M[Mastery]
  P --> A[Achievements]
  P --> W[Title and border]
  M --> A
  R[Result] -->|Wear it| R
  R -->|level, mastery| P
  Room -->|a name| C[Card]
```

- **P58.** The start screen shows medal, name, title and level at the top right. That is the way to the profile. Signed out, it reads "Sign in to keep your progress" and leads to #523. Without a service it is missing, as "Find a match" is (M142).
- **P59.** The five screens lie on each other like the other menus: Escape and Back go one back. The first focus is on the most likely choice: "All levels" on the profile, the worn title on sheet 6.
- **P60.** The medal on the profile shows the champion with the most mastery. In a room and before a match it is the champion you play.

### What comes next

- **P61.** "Coming up" on the profile shows three rewards: the next of the level, the next mastery of the champion you played last, the achievement with the highest share done. If that champion is at mastery 20, the one with the most mastery below 20 takes the place. Each says what is missing, and for levels also about how many matches that is.
- **P62.** Sheets 3 to 6 show every reward with its way, also those far off. Not yet earned is dimmed, never hidden and never a question mark.
- **P63.** Achievements are sorted by share done; done ones come last. Lists longer than their place scroll with the wheel and follow the focus.

### After a match

The result keeps its ring, its score and its buttons. The two free sides show what the match gave: the level at the left, the champion and the achievements at the right ([sheet 7](2026-12-29-player-progression/07-after-a-match-1280.webp)).

- **P64.** Every source has its own line: "Match completed +100", "Victory +50". The lines always add up to the bar. If there is less or nothing, one sentence says why ([sheet 9](2026-12-29-player-progression/09-other-endings.webp)).
- **P65.** The bar shows the part of this match in a brighter tone. It fills once within *0.6 s*. With "reduced motion" it is full at once.
- **P66.** At most *three* achievements that moved are shown, done ones first, then the nearest.
- **P67.** A new level, mastery, title or border is said in words in its place. No window opens and nothing has to be clicked away. "Next match" has the focus from the first moment.
- **P68.** If a match gives more than one title or border, each has its own "Wear it". What does not fit is found on the profile, which marks it "new" until it was seen.
- **P69.** If the service answers late, the sides say "Your experience follows" and fill when it comes. Whoever has gone on already sees it on the profile.
- **P70.** Every ring and bar has its value as text beside it. Done, worn and locked are said in words or signs and not only by colour. Text keeps the sizes of the menus, 15 px and more on the 1280×720 board, which grows with the window as today.

## 8. How it works

### Who does what

```mermaid
sequenceDiagram
  participant R as Room (server)
  participant O as Router
  participant S as Service
  participant D as Database
  participant C as Client
  R->>R: count deeds and own time after every tick
  R->>O: result: status, own time, deeds of each seat
  O->>S: result, again and again until confirmed
  S->>D: store result once (matchId)
  S-->>O: confirmed
  S->>D: one transaction, one at a time for each account: marked as applied, experience, totals, unlocks
  S->>C: progress: before, after, lines, new rewards
  C->>S: equip: title, border
  S->>D: only if unlocked
```

| Part | Does | Does not |
| --- | --- | --- |
| **`sim`** | A pure counter for deeds (`deeds.ts`) beside the tally: reads the events after `step`, writes nothing into the state | Know achievements, goals or experience |
| **Room** (`server`) | Runs the counter, measures own time, puts both into the result. Hands title and border of each seat to the others | Decide what a match is worth |
| **Router** (`server`) | Hands results on and repeats them until confirmed (M128) | Change them |
| **`progression`** (new) | All rules of this design as pure functions: curves, catalogue, `applyMatch(progress, line)`. Imports nothing, and a lint block says so | Network, clock, database, drawing |
| **Service** (#523, #525) | The only one that grants. Stores, applies, checks what is worn, answers for profiles | Count deeds, trust a client |
| **Client** | Shows. Draws the borders. Uses `progression` for names, goals and curves | Report results, experience or deeds. There is no such message |

- **P71.** The room is the only source for what happened, the service the only one for what it is worth (M7).
- **P72.** The counter runs only in the room, for every match with at least one signed-in player. It must not cost more than *2 %* of a tick; the tally that is there is the model.

### The result grows

Additions to `MatchResult` of #525. Names are proposals.

```ts
interface MatchResult {
  // … as in the matchmaking design
  kind: 'quick' | 'ranked' | 'room';
  teamSize: 2 | 3;         // of the match. Bots have no line below, so counting lines does not tell
  players: { // … account, team, champion, status, marked, …
    ownTicks: number;      // P10
    roundTicks: number;    // of all rounds since this player entered
    casts: number;
    connectedAtEnd: boolean;  // at the last tick. The status does not tell, see below
    deeds: Partial<Record<DeedId, number>>;   // raw, not capped
  }[];
}
```

- **P73.** The result carries raw numbers. Caps, goals and experience are applied in the service. So a goal can change without a new server version, and old results can be counted again for a check.
- The status of #525 does not say who was **there at the end**: `finished` also stands for a connection that was gone, if that was no abandonment. So the room reports `connectedAtEnd`. There at the end means here: the status is `finished` or `joined`, and `connectedAtEnd` is true. `joined` is somebody who came in while the match ran; whoever came in and left again is `left`.
- **P74.** Private rooms report too, if their server has a key of the service. The router gives such a match its own `matchId`. Their three first messages do not change (M2). After `welcome` a signed-in client may send `identify` with a pass that the service signed for this account; the room then knows the account, the title and the border. Without it the seat is a guest.
- **P75.** A server at home (`npm run online`) has no key. Matches there give nothing, and the profile entry is missing.

Two things to know for the counter, found by the probe. The event `shieldAbsorbed` names the **attacker** and not the giver of the shield; who gave it is in the shield status before and after the tick. And Focus is spent by the cast, so it has to be read one tick earlier.

### What is stored

| Table | Key | Holds | Deleted with the account |
| --- | --- | --- | --- |
| `champion_progress` | account, champion | Experience, matches, matches and victories in the queues, time of the newest result | Yes |
| `deed_total` | account, deed | Capped sum of each of the 21 deeds. Deeds of a champion have the champion in their id | Yes |
| `match_total` | account, counter | From the queues: victories on each court, victories in 2v2, victories in 3v3, finished matches the player joined while they ran | Yes |
| `achievement_done` | account, achievement | When, in which match | Yes |
| `unlock` | account, reward | From what, when, seen or not | Yes |
| `equipped` | account | Title, border | Yes |
| `result` | match | From #525. One row for each match, with the contents of its result | **No**, only the person in it (P83) |
| `result_applied` | match, consumer | "Progression has counted this", "rating has counted this" | **No**, it names nobody |

Level, mastery and "coming up" are computed, never stored. What others see is only the card (P44).

- **P82.** Level, mastery and all 33 achievements are computed from `champion_progress`, `deed_total` and `match_total` alone, never from old results. So the contents of a result can go once they are counted, and no progress goes with them. An achievement whose progress is in none of the three tables cannot be published.

| Achievements | Their progress |
| --- | --- |
| Step onto the Stone, Regular Hours, The Long Day | `champion_progress`: matches in the queues, all champions together |
| Well Begun, Settled Matter | The same with victories |
| Nine Pairs of Boots, Nine Ways to Win | `champion_progress`: champions with at least one match, or one victory |
| Three Trades, The Whole Workshop | `champion_progress`: mastery, from the experience |
| Every Court | `match_total`: courts with at least one victory |
| Twos and Threes | `match_total`: victories in 2v2, at most 20, and victories in 3v3, at most 20 |
| Room for One More | `match_total`: joined matches |
| Right on the Bell, Everybody Home, Joint Effort, and the two of each champion | `deed_total` |

### When an account is deleted

- **P83.** The rows of the account in the first six tables go. In every stored result the person goes and the line stays: it keeps team, status, own time, round time and number of casts, and loses everything else, the account first of all. The others need these five, because it matters for them whether a person was on the other side (P15). `result_applied` is not touched. A result that arrives after the deletion is stored in the same way: an account that no longer exists becomes a line without a person. Ids of accounts are never used again.
- **P84.** The row of a match in `result` stays for ever, and so do its rows in `result_applied`. They name nobody. Only the contents of a result can be thrown away, which leaves the `matchId`, and only after every consumer has its row: progression, and for a Ranked match the rating too. So nobody's waiting experience is lost. If the router sends an old result again, the service knows the `matchId`, confirms it and stores nothing.

### Once, and only once

- **P76.** The service counts a result in one database transaction: it writes the row in `result_applied` and all changes together. If the row is there already, nothing happens. If anything fails, everything is undone and tried again.
- **P77.** Rating and progression each have their own row. If one fails, the other is not lost and not doubled.
- **P78.** The order in which results arrive changes nothing, and **each account is worked on by one transaction at a time**. Storing, counting and deleting first lock the accounts of the match, always in the order of their ids, and read results and totals only after that. Adding in the database alone is not enough, because a level comes from the sum of all champions (P20). An example: an account has 300 experience, and two defeats of 100 with two champions arrive at the same moment. Copper Edge needs 440. Without the lock each transaction sees 400 and gives nothing, and the account stands at 500 without its border. With it the second one sees 500 and gives the border.
- **P85.** After adding, the service gives every reward and marks every achievement that the totals reach and the account does not have yet. It asks "is it reached?" and not "did this match cross the line?". The keys of `unlock` and `achievement_done` allow each only once.
- **P79.** When the service starts, it counts all stored results that have no row yet. Their contents are still there (P84). So a crash loses nothing, and results stored before progression was switched on can be counted later.
- **P80.** When a goal or a curve becomes easier, one run gives everybody what they have earned by then, account by account, with the lock of P78 and the question of P85. When it becomes harder, nobody loses anything (P7).

### Cheating

| Attempt | What stops it |
| --- | --- |
| A changed client claims experience | No such message exists |
| Wear something not earned | `equip` is checked against `unlock` |
| Send a result twice, or an old one | `matchId` counts once, for ever (P84) |
| A forged server | Results need the key of a region |
| Somebody else's account in a room | The pass is signed, for one account, for a short time, and never written to a log |
| Stand still, or hold a key down | P10 and P11 |
| Lose quickly, many times | Pays least of all ([table](#what-a-minute-is-worth)) |
| Two own accounts in a private room | No victory bonus, no deeds, at most 100 a match |
| Leave a lost match for the next one | Gives nothing |
| A program that plays | Not stopped here. #524 and #525 record what looks odd |

**What remains possible:** with patience, a person with two accounts can earn a border without real opponents. That hurts nobody, because it changes no fight and no rating.

### Messages between client and service

| Message | From | With |
| --- | --- | --- |
| `profile` | Client, answered | Own: everything. Others: the card, only for people met in a room or match |
| `equip` | Client, answered | Title or none, border |
| `seen` | Client | Which new rewards were seen |
| `progress` | Service | matchId, kind of ending, lines, level and mastery before and after, achievements that moved, new rewards |

A client that does not know an id, because it is older, shows no title and the Plain Rim.

### When something breaks

| Broken | The player sees | Afterwards |
| --- | --- | --- |
| Service during a match | The match goes on. "Your experience follows" | The router repeats, the service counts once |
| Service while counting | The same | The transaction is undone and tried again |
| An account is deleted while a result waits, or before it is sent again | The others: nothing | The others get theirs once, the deleted account nothing (P83, P84) |
| Room or router | "Does not count" (M126) | Nothing to repair |
| Client closed before the result | Nothing | The profile has it |
| `equip` fails | The old one stays on, one sentence says so | Try again |

### With the other issues

| Issue | Relationship |
| --- | --- |
| #523 Accounts | **Needed first.** Sign-in, name, session, deletion. Progression adds tables and no way to sign in. Deleting an account does P83 in the same transaction. The account keeps the month it was made, for the profile |
| #524 Ranked | Side by side. Same result, own consumer. If a player is deleted before the rating has counted a result, #524 decides what the others get; P83 only keeps the row. "Ranked rewards" stay outside of #524, and no title here depends on a rating |
| #525 Matchmaking | **Needed.** Gives the service, managed rooms and `MatchResult`. This design adds the fields above and the two ids in `MatchSpec` seats. A match without a result (M62) stays without one and gives nothing (P81). The search never reads progression |
| #526 Seasons | A season never resets level, mastery, achievements or rewards. #526 decides how long the contents of results are kept, within P84. It may later add a title or border as one more way to earn, `season`, that stays for ever |
| #521 Hosting | Works without. As long as the hosted server has no service, nothing counts |
| #509 MVP | An honour on the result, nothing more. Gives no experience (P9) |
| #530 Training | No rewards, and nothing leaves the browser (T5, T17) |
| #528 Replays | Not needed. Can later prove a doubtful result |
| #532 Friends | Uses the card |
| #533 Steam | May copy done achievements to Steam. The service stays the source |

## 9. Roadmap after the MVP

None of this is designed here. Each needs its own design and its own approval.

| Feature | Why | Needs first | Must keep |
| --- | --- | --- | --- |
| **Ability sidegrades** | More ways to play a favourite champion | A balance design of its own, balance runs for all combinations, a way to show the choice to enemies | Open to all at once, never earned (P2). A trade-off, never better |
| **Champion recolours** | The cheapest look that shows in a fight | P51 to P56 as tests, the setting of P55 | Team colours and champion colour stay readable |
| **Weapon variants** | A look for high mastery | Recolours; a weapon as its own part of the model | Same length and same reach in the picture |
| **Champion skins** | The biggest wish of many players | Weapon variants; a pipeline for a second model of a champion | Outline and clips' timing |
| **Victory animations** | A moment for the winners | A free second after the last round; clips in both looks | Never during a round, never aimed at the losers, can be skipped |
| **Optional weekly challenges** | An idea of what to try | Numbers from the MVP; the rules of [section 5](#what-an-achievement-may-ask-for) | Not using them costs nothing. A missed one comes back, and it gives nothing that cannot be earned otherwise |

### What sidegrades do to the balance

Today nine champions make 36 pairs. With three courts and two sizes that is 216 cells, 39,312 matches and 11,790 s of computing on a loaded computer, a bit over three hours.

| Choice | Sets | Cells | Time at the same speed |
| --- | --- | --- | --- |
| Today | 9 | 216 | 3.3 h |
| One other ability for one slot of each champion | 18 | 864 | about 13 h |
| One other ability for each slot, one changed at a time | 72 | 13,824 | about 9 days |

The computing is the small part. Bots must learn each new ability, enemies must be able to read which set they face, and each change of a kit touches several sets. So the first design should ask for *one* slot, and for few champions.

### What the looks cost to make

| Feature | New work for each piece |
| --- | --- |
| Recolour | Textures of the realistic model and colours of the classic one, a check on three courts, new menu pictures (`npm run pictures`) |
| Weapon variant | A weapon model in both looks, a check of every clip that shows it |
| Skin | A second realistic model (today 3.5 to 4.4 MB each, limits 8 MiB, 60,000 triangles and 64 joints), a second classic model (up to 48 KiB, six clips), its own profile and tests, menu pictures |
| Victory animation | One clip in each look for each champion, 18 for one set of nine |

Nine realistic champions are about 35 MB. With skins, the six champions of a match can be six more files of that size.

## Tuning values

A number in this table can change without a new design. Everything else in the rules is a decision.

| Value | Start | Look at |
| --- | --- | --- |
| Match; victory | 100; 50 | Share of experience from victories |
| Fighting time for a whole defeat | 120 s | Length of real matches: 95 of 100 defeats should be whole |
| Together against bots | half | How much of all experience comes from there |
| Idle after; own part; abilities used | 15 s; half; 1 | Honest players who got nothing |
| Level: first step, growth, highest step | 200, 40, 1,000 | Level after ten evenings |
| Mastery: first step, growth, end | 200, 100, 20 | Matches until mastery 10 |
| Levels and masteries with a reward | Tables above | |
| Goals and caps | Tables below and above | Matches until done, for the middle player; share of matches at the cap (bots: under 4 %) |
| Takedown after your last damage | 5 s | |
| Achievements on the result | 3 | |
| Fill of a bar | 0.6 s | |
| Length of a title; border reach; sizes | 24; 1.38; 60 and 40 px | |
| Cost of the counter | 2 % of a tick | |

Caps for each match: Right on the Bell 3; Everybody Home 3; Joint Effort 12; The Long Arm 4; Hook and Hammer 5; Long Measure 6; Marked, Then Measured 4; Morning Rounds 2,000; Still Standing 3; Loose Thread 5; Not a Word 12; Against the Current 5; Wet Feet 10; Flash, Then Bang 3; Loud and Clear 8; The Gate Holds 100; Third Knock 6; Full Focus 6; Pinned Letter 3; Where You Will Be 25; The Well and the Star 3.

## Dependencies

| This needs | For |
| --- | --- |
| #523 | Accounts, session, deletion |
| #525 C and D | Managed rooms with results, the service with its database |
| #525 F | Quick Play, where most experience comes from |
| #524, #525 N | Only for Ranked matches to count. The MVP can start without |

### Unresolved decisions

1. **Do rooms count before the queues are live?** The design allows it: level and mastery would fill, achievements would wait. It needs a hosted server with a key.
2. **May a player hide the card?** Here nobody can. If #523 brings a privacy setting, the card follows it.
3. **When do the contents of results get thrown away?** #526 decides about the match history. Progression needs them only until they are counted (P82, P84).

## My calls

Decisions the issue left open. Each can be turned around without breaking the rest.

- A defeat gives two thirds of a victory. Losing evenings still move the bar.
- The same points for level and mastery, and achievements give no points.
- Quick Play and Ranked give the same. No bonus for playing in a party.
- Rooms with friends count, without a bonus for the victory and without achievements. Playing with friends is why this game exists.
- No result, no experience. If everybody moves to Ranked, the match they leave gives nothing. To pay for it, #525 would have to report a match that nobody finished (M62).
- Whoever is not connected at the end gets nothing, also in a Ranked match that the rating counts as usual. Otherwise closing the page at half-time would pay as much as playing on.
- After an account is deleted, the `matchId` of its matches stays, without the person. It is what protects the others from being counted twice.
- Matches alone against bots give nothing. They run in the browser, and nothing there can be trusted.
- No end of the levels, an end of the rewards.
- Titles and borders never show in the fight, and level and mastery never beside the name of somebody else.
- Victories are private, matches are not.
- Titles and borders of a champion fit all champions.

## Build order

Each package can be merged alone and leaves the game whole. The letters are not issue numbers; no issue was made.

```mermaid
flowchart LR
  I523(["#523"]) --> D & E
  C525(["#525 C"]) --> D
  D525(["#525 D"]) --> E
  A[A Rules] --> C[C Borders]
  A --> E[E Service]
  B[B Deeds] --> D[D Results]
  D --> E
  C --> F[F Profile]
  E --> F
  C --> G[G Result]
  E --> G
  C --> H[H Seen by others]
  E --> H
  F & G & H --> I[I Measure and tune]
```

| | Package | Boundary | Done when | Needs |
| --- | --- | --- | --- | --- |
| **A** | `packages/progression`: experience, curves, catalogue, `applyMatch` | Imports nothing; a lint block says so. No screen, no storage | Every table of sections 2 to 5 is a test; order and repetition change nothing in 10,000 random careers; the progress of all 33 is the same when each result is forgotten after it was counted; ids are unique and titles short enough | |
| **B** | Deeds and own time in `sim`, run by the room | `sim`, `server`. The state and the checksums do not change | Each of the 21 deeds has a scripted match that counts it and one that just misses it; the cost is within the budget | |
| **C** | Borders: data and drawing around the medal | `client`. No screen uses them yet | All 30 at four sizes as sheet 13 and 14; the team's ring is whole; nothing in the fight changes | A |
| **D** | Results with the new fields, `identify` in rooms, title and border in seats | `protocol`, `server`. The three first messages stay | A room match of two accounts reaches a test service once, also after its restart; a foreign or old pass is a guest; guests play as before; the team size is right with bots; a match that the last person left sends no result; a connection that is gone at the last tick is reported, one that came back before is not | B, #523, #525 C |
| **E** | Counting in the service: tables, transaction, `profile`, `equip`, `progress` | Service. Imports `progression`, never `sim` | One result sent 100 times counts once; a crash at any point loses and doubles nothing; an unearned border is refused; all [cases](#cases-that-must-hold) hold on the chosen database, those with "at the same moment" with real connections in parallel | A, D, #525 D |
| **F** | Profile, levels, mastery, achievements, title and border | `client`. The entry is missing without a service | Sheets 1 to 6 at both sizes; keyboard only works | C, E |
| **G** | The two sides of the result | `client` | Sheets 7 to 9; lines add up in every case of the table; "Next match" has the focus at once | C, E |
| **H** | What others see: room, lobby, both teams, card | `client` | Sheets 10 to 12; nothing in the ready check, about the other team before the reveal, or in the fight | C, E; the lobby also #525 I |
| **I** | Measure and tune | Data and one report. No new rule | Every number of the tuning table has a measured one beside it | F, G, H, real players |

### Cases that must hold

| Case | Then |
| --- | --- |
| A victory of A and B is counted, the confirmation is lost, A is deleted, the router sends the result again | B has 150, not 300. Nothing in the database names A |
| The same, but A is deleted before the counting, or before the result arrives | B has 150, at the latest after the next start of the service. Nothing names A |
| The deletion of A, the counting and a second delivery at the same moment | The same |
| Private room, A against B, A is deleted before the counting | B has the 100 of a room with people on both sides |
| 300 experience, two defeats of 100 with two champions: one after the other in both orders, and at the same moment | 500 experience and exactly one Copper Edge |
| The first victory with Quillon: once joined in 2v2 on Quarry Court, once from the start in 3v3 on The Lockworks. Then the contents of the result are thrown away | Every Court, Twos and Threes and Room for One More still know which one it was |
| 3v3 in Quick Play with two people and four bots | Counts as 3v3, although the result has two lines |
| Everybody leaves a Quick Play match, some of them to Ranked | No result, no experience for anybody, no penalty for those who moved |
| A Ranked victory or a Quick Play match, and the connection of one player is gone at the last tick, without an abandonment | `finished` with `connectedAtEnd` false: no experience, no deeds, no match counted. The others get theirs |
| The same, but the player is back one tick before the end | Own time decides (P11) |
| Some move to Ranked, the others play to the end | Those who moved get the part for their time, when the match has ended |

A, B and C can begin now, before accounts exist. The MVP is live when E, F, G and H are merged. It is best to have B and D in before the first account plays, because then nothing that anybody did is lost (P79).

Review focus for D and E: passes, stored data and granting. These are sensitive areas in the sense of AGENTS.md.

## Not in this design

- Building any of it, and new issues for it.
- Changes to combat, kits or balance.
- Accounts, sign-in, database, matchmaking and rating themselves (#523, #524, #525).
- Art for later looks, and the design of the features in section 9.
- Daily tasks, login streaks, expiring rewards.
- Money, premium currencies, battle passes, paid rewards.
