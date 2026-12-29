# Training: Tutorial and Practice Range

Design for #530. Nothing is built.

**Result for players:** a new player can move, aim, cast, dodge and win a small match after about four minutes. Every later lesson teaches one part of the game by letting the player do it. The Practice Range is the same place without a teacher: any champion, any target, no clock.

**In one line:** one yard, two ways to use it, and chalk on the floor when somebody is teaching you.

The rules have numbers (T1 to T82), so that later issues can name them. A tick is 1/60 s. An **exercise** is one task of a lesson. The **plate** is the coach's panel at the top left. **Chalk** is every mark that training draws on the floor.

## The sheets

| Sheet | Shows |
| --- | --- |
| [1 Layout](2026-12-29-training-academy/01-layout.svg) | The labelled top-down plan with sizes, paths, obstacles, spawns, targets and areas |
| [2 Academy](2026-12-29-training-academy/02-academy.webp) | The whole yard and its five stations |
| [3 Start and welcome](2026-12-29-training-academy/03-start-and-welcome.webp) | The Training entry and the question at the first launch |
| 4 Lesson selection | [1280×720](2026-12-29-training-academy/04-lesson-selection-1280.webp), [1920×1080](2026-12-29-training-academy/04-lesson-selection-1920.webp) |
| 5 Coaching in a fight | [1280×720](2026-12-29-training-academy/05-coaching-1280.webp), [1920×1080 with a hint](2026-12-29-training-academy/05-coaching-1920.webp) |
| [6 The plate, state by state](2026-12-29-training-academy/06-coaching-states.webp) | Task, two hints, the offer, the demonstration, success |
| [7 Four other lessons](2026-12-29-training-academy/07-other-lessons.webp) | Healing, the orb, the fog of war, a team fight |
| [8 Chalk and combat](2026-12-29-training-academy/08-chalk-and-combat.webp) | How guidance differs from danger, in colour and in grey |
| [9 Zoom](2026-12-29-training-academy/09-zoom.webp) | The same exercise at the closest and the farthest zoom |
| [10 Lesson done](2026-12-29-training-academy/10-lesson-done.webp) | The end of a lesson and the ways on |
| 11 Range, controls open | [1280×720](2026-12-29-training-academy/11-range-panel-1280.webp), [1920×1080](2026-12-29-training-academy/11-range-panel-1920.webp) |
| 12 Range, playing | [1280×720](2026-12-29-training-academy/12-range-1280.webp), [1920×1080](2026-12-29-training-academy/12-range-1920.webp) |
| [13 Classic look](2026-12-29-training-academy/13-classic.webp) | Sheet 5 with the Classic champions |

**What the sheets are:** design targets. They were drawn in a throwaway page that is not in the repo. It uses the game's own camera, HUD, menu parts, champions, clips and sim, so sizes, distances and the HUD are right.

**What they are not:** game screenshots. The buildings, props and floors are simple stand-ins and no production art. The numbers in the range's statistics are examples. The sheets are stills: nobody has seen the chalk move or heard a sound.

If a sheet and a rule disagree, the rule counts.

![The academy](2026-12-29-training-academy/02-academy.webp)

## What was checked, and how

Before review, every exercise was played by a script against the real sim, the nine current kits and the layout of sheet 1. The original script passed every exercise it ran. In the last fight (9.4) bots played 40 times and won 36. A player who does nothing passes none. The review checked the corrected setups separately. The scripts were throwaway probes and are not in the repo, and the [cross-check](#cross-check-against-kits-and-rules) lists what they measured.

What nobody has checked: whether a person understands the exercises, how long a person needs, and whether it is fun. That needs a playtest (build order, step 8).

## Approaches

The issue decides what training contains. Open was how to build it.

| Question | Chosen | Not chosen, and why |
| --- | --- | --- |
| Where do the lessons live? | A new package `training`, on top of `sim` and `bots`, with no DOM | **Inside `client`:** faster to start, but lessons could only be tested in a browser. **Inside `sim`:** lessons and texts would travel with every match and the server |
| Which place? | One own yard of 42 × 28 m | **An existing court with props:** no art, but no marked distances, no healing area, and shots of three stations would cross. **One small room per lesson:** clearer, but nine places to build, and the Range would need a tenth |
| Which rules? | The normal sim. The Range is free play; a lesson that needs fog, orb or ring uses match flow with a set clock | **A training mode inside `step`:** one more rule path in every match, and a risk for replays and online play |
| How does a demonstration work? | A script plays the exercise with the player's champion, in the player's place | **Video:** goes out of date with every balance change and ignores the player's keys. **A ghost beside the player:** two things to watch in the first minutes |
| How are lessons written? | Data plus a closed list of goal types | **Free code per lesson:** every lesson becomes its own small program. **A pure JSON format:** needs an interpreter for actors and marks that no second author asks for |

## 1. Entry and navigation

### The way in

- **T1.** The start screen gets a fourth button, **Training**, between "Play with friends" and "Settings". "Play against bots" stays the filled button and keeps the focus.
- **T2.** Training opens one screen for both modes: nine lessons in a list, the chosen lesson beside its champion, and the Practice Range at the foot. No tab, no second menu.
- **T3.** Nothing is locked. Every lesson, the Range and every game mode are open from the first second, whatever is done or not done.
- **T4.** The list opens on the first lesson that is not done. When all are done, it opens on the last one played.
- **T5.** A done lesson shows a tick instead of its number. The foot says "4 of 9 lessons done". That is all the progress there is: no points, no stars, no rewards.

### The first launch

- **T6.** On the first launch the start screen asks once: "New here?", with **Start First Steps** (filled, focused) and **Not now**. Escape means "Not now".
- **T7.** Store the first choice as `start` or `skip` and never ask again. Entering training from the menu before answering stores `start` for First Steps or `skip` otherwise. Keep the original answer on later visits.
- **T8.** The question appears only over the plain start screen. An address that names a match, a room, a server or a lesson never shows it.
- **T9.** If the browser cannot store anything, the question does not appear, because it would come back on every visit. Training still works; the ticks then last until the page closes.

A player from before this change sees the question once as well. That is on purpose: they have not seen the lessons either.

### Moving around

| From | Way | To |
| --- | --- | --- |
| Start | Training | Training screen |
| Training screen | Start lesson, Continue, Play again | The lesson |
| Training screen | Enter the range | The Practice Range |
| Training screen | Back, Escape | Start |
| Lesson | Escape | Pause: Resume, Show me, Try again, Start the lesson again, Skip this exercise, Settings, Leave the lesson |
| Lesson | Last exercise passed with all exercises complete | Lesson done |
| Lesson done | Next lesson (filled), Play against bots, Practice Range, Play this lesson again, All lessons | As named |
| Practice Range | The training key | The controls |
| Practice Range | Escape | Pause: Resume, Change training, Reset, Settings, Leave the range |
| Leave the lesson, Leave the range | | Training screen, on the lesson last played |

- **T10.** Leaving never asks "are you sure". Nothing is lost: each passed exercise is stored at once.
- **T11.** **Restart** exists at two sizes: "Try again" restarts the exercise (one key, less than a second), "Start the lesson again" goes to exercise 1.
- **T12.** **Replay:** a done lesson can be played again at any time and starts at exercise 1. Its tick stays.
- **T13.** A half-done lesson says "3 of 6" under its name and its button says **Continue**. It goes on at the first exercise not passed. A quiet button "From the start" stands beside it.
- **T14.** Skipping an exercise moves on without a tick for it. A lesson is done when every exercise is passed, so a skipped one is where "Continue" goes next. At the last exercise, skipping it or finishing with gaps returns to the Training screen with that lesson selected. On replay keep the saved tick (T12) and show Lesson done only for a complete run.

### Addresses

`?training=first-steps` opens a lesson, `?training=range` the Range, `?training` the Training screen. An unknown lesson opens the Training screen. An address that also names a server or a room goes to the room. Otherwise `training` wins over the match keys. `graphics=realistic` is kept.

Lesson names in addresses and in storage: `first-steps`, `close-combat`, `staying-alive`, `energy-and-power`, `control-the-fight`, `keep-them-alive`, `use-the-arena`, `fight-for-control`, `fight-together`.

### What is stored

One entry in the browser, `claudeline-champions.training`, apart from the settings:

```json
{ "version": 1, "welcome": "start", "last": "close-combat",
  "lessons": { "first-steps": { "done": true, "passed": ["walk", "still", "walking", "far", "dodge", "win"] } } }
```

- **T15.** Exercises are stored by name and not by number, so a later change of order loses nothing. `done` is never taken back, even if a lesson later gains an exercise.
- **T16.** Text that cannot be read counts as "nothing stored". A name the game does not know is kept and ignored. A newer `version` is left alone and not overwritten.
- **T17.** The entry never leaves the browser. It is not sent to the server and not shown to other players.

## 2. The training grounds: the Whetstone Yard

An old fighting school above the tree line. In the middle of the yard lies a grindstone nine metres across, set flat into the floor. Generations have sharpened their blades on it; its axle hole is where the energy orb comes up. Every champion of the roster once trained here and left something behind.

![The layout](2026-12-29-training-academy/01-layout.svg)

- **T18.** The Tutorial and the Range use the same yard, the same places and the same distances. What a lesson showed you is where you left it.
- **T19.** The floor is 42 × 28 m, like the competitive courts. So the zoom, the ring, the fog and every learned distance are the same as in a match.
- **T20.** The yard is not a competitive arena. It is never offered for a match, the server does not know it, and the balance runs do not play it.

### The plan

Origin in the centre, x to the east, y to the north, in metres. High obstacles (1.8 m and more) stop shots, walking and sight. Low ones (up to 0.8 m) stop only walking.

| Station | Area | What stands there |
| --- | --- | --- |
| 1 Archery range | x −20.6 to 4.6, y 4.9 to 13.6 | Shooting line at x −17.5. Targets at 5, 10 and 15 m: (−12.5, 7), (−7.5, 7), (−2.5, 7). A mark at 20 m. A walking target on a 12 m lane from (−15, 12.4) to (−3, 12.4). Two low fences, 6 × 0.5 m, at y 4.5 |
| 2 Sparring courtyard | x −20.6 to −7, y −13.6 to 0.8 | Player's place (−17, −6), opponent's place (−12, −6). Two high posts, radius 0.8 m, at (−13, −1.6) and (−13, −10.6). Low fences around |
| 3 Obstacle course | x 7.2 to 20.6, y −13.6 to 1.7 | Four high posts to weave through, (9, 0.6), (11.5, −1.8), (14, 0.6), (16.5, −1.8). Two low walls, 5 × 0.5 m, at (10, −4.6) and (17, −4.6). Two high walls: 6 × 0.8 m at (13.5, −8.4), 0.8 × 4 m at (8, −9.6) |
| 4 Healing station | x 7.3 to 20.6, y 3 to 13.6 | Friends at (16, 11), (12, 9.5) and, on the ember grate, (17, 7.5). A low well, radius 1.2 m, at (14, 4.8). Two high columns at (6.5, 10.5) and (6.5, 6) |
| 5 Central circle | radius 4.5 m around (0, 0) | The orb at (0, 0). The end of the ring, radius 3 m, is cut into the stone |
| Gate | (0, −9.5) | Where everybody starts. Two high gate posts at (±3.8, −11) |
| Keepsakes | At the edges | High: the burnt target (1.9, 8), Skerrow's post (20.6, −11). Low: the rods along the west wall at y 6.7 to 11.3, the stone blocks at the west wall at y −4.4 to −0.8, the practice gate at the south wall at x −12.5 to −8.3, the trough (9, 3.4) |

Paths: the way between the archery fences and the courtyard is 2.8 m wide, the openings in the fences 2 and 2.5 m. No gap is narrower than 1.5 m, as in the arenas; four keepsakes touch the wall and leave no gap at all. Every free spot can be reached. From the gate it takes 1.7 s to the circle, 2.3 s to the courtyard, 2.5 s to the obstacle course, 3.8 s to the healing station and 4.4 s to the shooting line.

The shots of the stations do not meet: archers shoot along the north wall, the courtyard lies behind fences on the other side, and the friends stand behind two columns.

### Moving between stations

- **T21. In a lesson** the player walks. When the next exercise is at another station, chalk arrows lead there and the plate says where ("Walk to the courtyard"). The exercise starts when the player steps on the chalk footprints. The clock of the exercise waits.
- **T22.** Within one station the next exercise places everybody at once, under a 0.3 s dip to dark.
- **T23. In the Range** there are no arrows and no borders. The player walks where they like, and each station does what it does (section 5).

### Look, stories, landmarks

The yard follows the direction of the [realistic arenas](2026-12-24-realistic-arenas.md): worn stone, wood and brass in daylight, calm floors, detail only at the edge.

Each station has its own floor, so a player knows where they are without a sign: **boards** (archery), **raked sand** (courtyard), **grey slabs** (obstacles), **mossy tiles** (healing), the **grindstone** (circle).

Nine small things at the edges tell who trained here. None of them is explained anywhere, and none is bright:

| Who | What they left |
| --- | --- |
| Quillon | Brass rods with green glass beads, one bead more per rod, for measuring distance |
| Hargrim | A row of stone blocks, each chipped a bit more, the last one split clean |
| Lumeth | A line of nine lamps over the healing station |
| Brimwick | A burnt target at the 20 m mark, with a signature |
| Durnhal | A practice gate on a rail, dented on one side only |
| Skerrow | A post with nine cuts, all on the side you do not see |
| Ondrel | A water trough, and wet footprints that lead away from it and stop |
| Wrenna | Arrows high up in the north wall, far above any target |
| Ysmeer | Star marks round the grindstone, one for the hour of the orb |

- **T24.** Lumeth's lamps are the progress: one is lit for each finished lesson. It is decoration; the Training screen says the same in words.
- **T25.** Everything is original (ADR-005). No name, shape or text comes from another game.

### Readable first

- **T26.** Nothing in the yard uses the team colours, chalk white on the floor, or a closed bright ring. The floors stay in the brightness range of the courts' floors.
- **T27.** Everything that stands on the floor is an obstacle in the file too, so nobody walks through it. The lamps and the arrows hang on the wall, the star marks and the grate lie flat. Nothing hides a champion.
- **T28.** Distance numbers are burnt into the boards, dark on wood. They are part of the place and always there; chalk comes and goes.

**Light:** late morning, one sun from the same side as in the courts, soft shadows, no other lamp. Lumeth's lamps glow but light nothing. In the fog exercises the usual dark of the fog lies over it.

**Sound:** quiet. Single sounds of the place, seldom: a rope that taps on wood, wood that settles, a whetstone far away. No music and no steady hum under a lesson. They stop while an exercise with an attack to hear is running.

## 3. The interactive tutorial

### How every lesson works

- **T29.** An exercise is always: **read** one sentence, **do** it, get the tick. The chalk shows where. Whoever wants can watch it first with "Show me".
- **T30.** The player performs every mechanic that a lesson names. Watching or reading never passes an exercise.
- **T31.** When a task has to be done several times, the chalk is there for the first success and gone for the last.
- **T32.** An exercise starts with every ability ready, full health and no energy, unless the table says otherwise. What happened before does not count.
- **T33.** Nobody can lose. If the player dies or the task fails, the exercise starts again after one second. In 1.6 and 9.4 match flow takes precedence. Death lets the round play out, even if only a teammate survives. Retry on a lost match in 1.6 or a lost round in 9.4. There are no lives, and no counter shows failures.
- **T34.** Damage, ranges, cooldowns and timings are the ones of the game. Where an exercise helps out (a cooldown given back, a clock set forward), the table says so. “Scripted cooldown” means the driver clears only the named opponent slot just before each scheduled attempt. A stun or interruption still works.
- **T35.** Movement and all abilities stay usable all the time. An exercise never blocks a key; it only does not count what is not the task.

Lessons are chosen freely. The order in the list is the recommended one. Each lesson stands alone: it names the keys it needs and assumes only First Steps.

### Length

| Lesson | Champion | Exercises | Fastest (script) | Plan |
| --- | --- | --- | --- | --- |
| 1 First Steps | Quillon | 6 | 43 s | 3.5 min |
| 2 Close Combat | Hargrim | 5 | 16 s | 2.8 min |
| 3 Staying Alive | Quillon | 3 | 33 s | 2.2 min |
| 4 Energy and Power | Quillon | 4 | 7 s | 2.0 min |
| 5 Control the Fight | Hargrim | 3 | 8 s | 2.0 min |
| 6 Keep Them Alive | Lumeth | 5 | 8 s | 2.4 min |
| 7 Use the Arena | Quillon | 5 | 11 s | 2.5 min |
| 8 Fight for Control | Quillon | 3 | 48 s | 2.6 min |
| 9 Fight Together | Lumeth | 4 | 44 s | 3.3 min |

The plan counts, per exercise, 12 s to arrive and read, one demonstration, and for each needed success the script's time plus 5 s, times 1.6 for misses. The last fight counts with the longest one measured. It is an estimate. Sheet 4 shows it rounded up. The limits of the issue (3 to 5 minutes for the first lesson, 2 to 4 for the others) are checked in the playtest; if a lesson misses them, the number of successes changes, not the mechanic.

### The lessons

In the tables, a letter such as `E` stands for the key the player has bound. **Passed** is what the player must do. **×2** means twice, with the scene set up again in between. Every exercise can be shown (`Show me`), and the demonstration is the action in "Passed", done once.

Texts are the proposal for the game. Champions are named; nobody is "he" or "she".

#### 1 First Steps: Quillon, archery range and courtyard

| # | Start | The plate says | Passed | A miss | Hint 1, hint 2 |
| --- | --- | --- | --- | --- | --- |
| 1 `walk` | At the gate, nobody else | "Walk to the footprints" `W` `A` `S` `D` | Stand on three marks: before the circle, between the fences, on the shooting line | None | "Follow the arrows on the floor." "Hold `W` to go up the screen." |
| 2 `still` | On the line, target at 5 m | "Hit the target" `M1`, aim with the mouse | 3 hits with Rod Bolt | A bolt that flies past | "The bolt flies to the mouse." "Put the mouse on the target and hold `M1`." |
| 3 `walking` | At (−12, 6.5), target walks its lane | "Hit the target that walks" `M1` | 2 hits | A bolt that flies past | "Bolts need time to arrive." "Aim a little ahead of the target." |
| 4 `far` | On the line, target at 15 m | "Reach the far target" `E` | 1 hit with Lance | A bolt or a Lance that falls short or past | "Your bolt ends before 15 metres." "Lance reaches it. It needs a moment to charge." |
| 5 `dodge` | Courtyard, Quillon opposite at 9 m casts Bind Shot every 2.5 s (scripted cooldown) | "Let the shot pass you" `W` `S` to step aside | 3 shots in a row do not hit | A hit; the count starts again | "Watch the opponent's hands. The shot follows." "The shot follows you until it leaves. Wait for it to leave, then step." |
| 6 `win` | Courtyard, a real match with two in it: 3 s countdown, first to 2 rounds. The opponent walks up and down and tries Bind Shot every 2.5 s (normal cooldown, so every third attempt can fire) | "Win two rounds" | Win the match | A lost match; it starts again | "A round ends when one side is down." "Shoot between the opponent's shots." |

The HUD is taught in passing. A broken chalk frame marks one part of it when it first matters: the slot of `M1` in 2, the target's health bar in 2, the slot of `E` with its cooldown in 4, the player's own health in 5, the round score and the clock in 6. The energy bar waits for lesson 4.

A dodge here is a step. There is no dodge key in this game, and the text never says so. Skip is Quillon's fast way out and also counts.

#### 2 Close Combat: Hargrim, courtyard

| # | Start | The plate says | Passed | A miss | Hint 1, hint 2 |
| --- | --- | --- | --- | --- | --- |
| 1 `reach` | Target 7 m away | "Walk up and hit it" `M1` | 3 hits with Maul Swing | A swing in the air | "The maul reaches three metres." "Walk until the footprints, then swing." |
| 2 `hook` | Quillon 7.5 m away, stands | "Pull Quillon in, then hit" `E` then `M1` | A swing hits within 1.5 s after the hook, ×2 | The hook misses, or the swing is late | "Hook first. Swing when Quillon lands beside you." "Keep the mouse on Quillon all the time." |
| 3 `engage` | Quillon 7 m away, shoots once a second | "Rush in, then slam" `Space` then `M2` | Ground Slam hits after the Rush, ×2 | Rush in the wrong direction, slam in the air | "Rush goes to the mouse." "Rush, take one step, slam." |
| 4 `stick` | Target walks to and fro over 7 m | "Stay close and keep hitting" `M1` | 4 s in reach in total, and 3 hits | None; the time only grows in reach | "Do not run after it. Walk to where it is going." "Stay inside the broken ring that moves with it." |
| 5 `disengage` | Ysmeer 5 m away drops Falling Star on you every 3.5 s (scripted cooldown) | "Hit Ysmeer, then leave the circle" `M1`, then walk | One hit and out before the star lands, ×2 | The star hits | "The circle shows where it will land." "One swing, then walk straight away from Ysmeer." |

#### 3 Staying Alive: Quillon, courtyard

| # | Start | The plate says | Passed | A miss | Hint 1, hint 2 |
| --- | --- | --- | --- | --- | --- |
| 1 `circles` | Ysmeer 7 m away casts Falling Star every 2.5 s (scripted cooldown) | "Leave the circle before it lands" | 3 in a row | A hit; the count starts again | "The circle comes first, the star later." "Any way out is good. Take the shortest." |
| 2 `ward` | Quillon opposite casts Lance every 4 s (scripted cooldown). Hush Ward is ready again before each one | "Let the ward take the Lance" `R` | 2 Lances absorbed in full | Health lost to a Lance | "The ward holds for three seconds." "Press `R` when the opponent starts to charge." |
| 3 `endure` | 100 health. Quillon 9 m away casts Bind Shot, Lance and Snare Orb at ticks 0, 120 and 261 of each 6 s cycle (scripted cooldown for Lance and Snare Orb) | "Stay alive for 20 seconds" | Alive after 20 s | Death | "Keep the ward for the Lance." "Step aside for the small shots, ward the big one, Skip when there is no room." |

Whoever stands still in 3 is dead after 11 s. The order of the three shots never changes, so it can be learned.

#### 4 Energy and Power: Quillon, archery range

The chalk frame marks the energy bar and its two lines from the start.

| # | Start | The plate says | Passed | A miss | Hint 1, hint 2 |
| --- | --- | --- | --- | --- | --- |
| 1 `earn` | No energy, target at 10 m | "Hit until the bar reaches the first line" | 25 energy | None | "Every hit fills the bar." "Bind Shot and Lance give more than a bolt." |
| 2 `ex` | 25 energy, targets at 5 and 10 m in one line | "Lance through both" `Shift` + `E` | One EX Lance hits both, ×2 | A normal Lance, or only one hit | "With `Shift` the Lance goes through." "Stand so that both are in one line." |
| 3 `save` | 80 energy, target at 10 m | "Fill the bar and do not spend it" | 100 energy | An EX ability; the exercise starts again | "Shift spends 25." "Hit without `Shift`." |
| 4 `ultimate` | 100 energy, targets at 5, 10 and 15 m | "Sunspear through all three" `F` | One Sunspear hits three, ×2 | Fewer than three | "It takes a moment to charge." "Line up all three before you press `F`." |

#### 5 Control the Fight: Hargrim, courtyard

| # | Start | The plate says | Passed | A miss | Hint 1, hint 2 |
| --- | --- | --- | --- | --- | --- |
| 1 `interrupt` | Hargrim has 25 energy. Brimwick has 100 energy and starts Grand Finale from 6.5 m away | "Stop the cast" `Shift` + `Space` | EX Rush stuns Brimwick before the cast fires, ×3 | Grand Finale fires | "Only a stun stops a cast. A pull does not." "Rush as soon as Brimwick starts to cast." |
| 2 `chain` | Quillon walks to and fro 7 m away | "Hook, then slam" `E` then `M2` | Ground Slam hits within 1.5 s after the hook, ×3 | The hook misses, or the slam is late | "The hook needs time to arrive. Aim ahead." "Slam at once. Your maul needs a moment." |
| 3 `timing` | 100 energy, two targets close together | "Stun both, then hook one" `F` then `E` | Quarry Break stuns both, and the hook lands while they are stunned, ×2 | Only one stunned, or the stun is over | "Aim between the two." "The stun lasts one second. Hook right after the blow." |

#### 6 Keep Them Alive: Lumeth, healing station

| # | Start | The plate says | Passed | A miss | Hint 1, hint 2 |
| --- | --- | --- | --- | --- | --- |
| 1 `mend` | Hargrim 6 m away with 96 of 160 health, 64 of it light green | "Heal Hargrim" `M1` | 3 heals with Mend Bolt | A bolt that flies past | "The same bolt hurts enemies and heals friends." "Aim at Hargrim, not at the health bar." |
| 2 `band` | Hargrim with 60 health and 40 light green | "Heal Hargrim until no light part is left" `M1` `M2` | The light part is empty | None | "Light green can come back." "Use both. Dark stays dark for this round." |
| 3 `past` | A straw enemy stands halfway between you and wounded Hargrim (6 m away, 96 health, 64 light green) | "Heal past the enemy" `M2` | Soothing Surge restores health to Hargrim, ×2 | A bolt stopped by the enemy | "Your bolt stops at the first one it meets." "Soothing Surge flies past enemies." |
| 4 `self` | 72 of 120 health, 48 light green | "Heal yourself" hold `C`, then `M1`, then `M2` | One self-heal with each | A cast without `C` | "`C` turns your aim on yourself." "Hold `C` until the cast has left. You get 60 percent." |
| 5 `shield` | Hargrim 4 m away. Quillon, 9 m from Hargrim, between the two columns, casts Lance at Hargrim | "Shield Hargrim before the Lance lands" `R` | Aegis Veil takes the whole Lance, ×2 | Hargrim is hit | "Aegis Veil reaches five metres around you." "Press `R` when Quillon starts to charge." |

In 2 Hargrim stops at 100 of 160. This is the moment that teaches recoverable health: a broken chalk tag beside the bar says "Light green can be healed", and at the end "The dark part is gone until the next round".

#### 7 Use the Arena: Quillon, obstacle course

The fog of war is on in the whole lesson.

| # | Start | The plate says | Passed | A miss | Hint 1, hint 2 |
| --- | --- | --- | --- | --- | --- |
| 1 `cover` | In the open east of the high wall; Quillon on its north side casts Bind Shot every 1.5 s (scripted cooldown) | "Let the wall take the shots" | 3 shots in a row end at the wall while the opponent cannot see you | A hit, or in sight again | "High walls stop shots." "Go right behind the wall, not beside it." |
| 2 `over` | Low wall between you and a target | "Shoot over the low wall" `M1` | 2 hits | None | "Low walls stop feet, not shots." "Aim at the target as if the wall were not there." |
| 3 `cross` | The same place | "Get to the other side" `Space` | Skip over the low wall, ×2 | Skip along the wall | "Skip goes to the mouse." "It crosses low walls only." |
| 4 `hide` | South-east corner; a patrol walks behind the high wall | "See the patrol, then get out of sight" | Seen once, then 2 s unseen | In sight again; the time starts again | "What you see can see you." "Go back behind the high wall and wait." |
| 5 `ambush` | Beside the wall; Hargrim patrols on the other side | "Catch the patrol from hiding" `Q` as soon as you see it | Snare Orb hits, ×2 | The orb misses, or you wait too long in sight | "Aim where the patrol will come out." "Charge as soon as Hargrim shows. It takes less than a second." |

#### 8 Fight for Control: Quillon, central circle

| # | Start | The plate says | Passed | A miss | Hint 1, hint 2 |
| --- | --- | --- | --- | --- | --- |
| 1 `orb` | South of the circle, the round clock at 1:15. An idle opponent stands 4 m north of centre | "Take the energy orb" | Take it: 25 energy | None | "The ring in the middle says where. The orb comes three seconds later." "Walk through it." |
| 2 `contest` | You 5.5 m south of the orb, Hargrim 5 m north. Clock at tick 1000. Cue Snare Orb at 1128. Hargrim walks straight in at 1152 | "Hold Hargrim, then take the orb" `Q` | Root Hargrim and take the orb, ×2 | Hargrim takes it | "Hargrim starts closer." "Aim Snare Orb ahead of Hargrim, then walk." |
| 3 `ring` | South, at (0, −8). Idle Hargrim at (0, 2). Sudden death starts after 5 s | "Stay inside the ring" | Alive inside when the ring stops at 3 m | Death outside | "The ring stops in the middle, on the line in the stone." "Damage from the ring cannot be healed." |

In 8.1 and 8.3 the idle opponent keeps the round alive. If a round ends before a goal is met in lessons 7 or 8, retry the exercise. In 8.2 taking the orb without a root also retries.

#### 9 Fight Together: Lumeth, the whole yard

| # | Start | The plate says | Passed | A miss | Hint 1, hint 2 |
| --- | --- | --- | --- | --- | --- |
| 1 `follow` | Hargrim, wounded, walks from the gate across the yard | "Stay in reach and heal on the way" `M1` `M2` | Hargrim arrives, you were never more than 10 m away for longer than 1 s, 2 heals | Too far away; Hargrim waits and the walk starts again | "Your bolts reach about ten metres." "Walk behind Hargrim, not beside." |
| 2 `guard` | Courtyard. Hargrim walks, Quillon casts Lance at Hargrim every 4 s (scripted cooldown). Aegis Veil is ready again before each one | "Shield your friend" `R` | 2 Lances taken by the shield | Hargrim is hit | "Stay within five metres." "Watch Quillon, not Hargrim." |
| 3 `peel` | Courtyard. Your friend Quillon has 50 health; Hargrim runs at them | "Stop the attacker" `Q` | Binding Sigil roots Hargrim before the first swing, ×2 | Quillon is hit | "The attacker is coming for your friend." "Put the sigil in the attacker's way, not under the feet." |
| 4 `encounter` | A real round, two against two: you and Hargrim (a normal bot) against Quillon and Hargrim (easy bots), with orb and ring | "Win the round with Hargrim" | Win the round | A lost round; it starts again | "Stay within ten metres of Hargrim." "Heal first, fight second." |

The guide in 4 is light: the plate shows one line at a time ("Heal Hargrim", "Get out of there", "The orb is coming") and four chalk corners mark the enemy that Hargrim is fighting. The line changes at most every 4 s.

### From the lessons into the game

- **T36.** After First Steps the filled button is "Next lesson: Close Combat", and "Play against bots" stands beside it at the same size. A player who has had enough of lessons is one press away from a match.
- **T37.** "Play against bots" from training opens the champion screen as always, with the champion of the lesson chosen and the enemy bots on Easy. The player can change both.
- **T38.** "Practice Range" from a lesson opens the Range with the champion of the lesson.
- **T39.** After lesson 9 the filled button is "Play against bots". There is no diploma.

## 4. Interactive coaching

### One thing at a time

- **T40.** The plate shows the lesson, the number of the exercise, **one** task, the keys for it, and how often it is done. Never two tasks, never a list.
- **T41.** A task has at most 8 words, a hint at most 90 characters. Texts say what to do, not what was wrong.
- **T42.** Keys are drawn as key caps and come from the player's current bindings. If the player changes a key in the settings, the open plate changes at once. Fixed inputs are `M1`, `M2` and `Shift`. An action without a key says "no key" and names the settings.
- **T43.** While a menu is open, the plate and all chalk rest with the game.

### What it can draw

| Mark | Means | Looks |
| --- | --- | --- |
| Footprints in a broken ring | Stand here | Ring of 1 m, two feet inside |
| Arrows | This way | Up to three open arrowheads |
| Four corners | Your target | Round the feet, open sides |
| Broken lane or disc with strokes | The attack will come here | Two broken edges, slanted strokes between |
| Key cap on the floor | Press this now | Light key, dark edge |
| Tag | One short word beside a thing | Dark label, broken edge |
| Broken frame in the HUD | Look here | Round one part of the HUD |
| Tick | Done | Drawn in one stroke, 0.6 s |

- **T44.** At most one place mark, one target mark and one attack mark at the same time, and at most two tags.
- **T45.** The attack mark is a lesson's help only. It shows before the attack, for the first success, then it goes. The Range and the matches never show it.

### Demonstrations

- **T46.** `Show me` plays the exercise from its start with the player's champion. The plate says "Watch" and shows each key at the moment it is pressed. It takes at most 8 s; the long ones (1.6, 3.3, 8.3, 9.4) show a shortened scene.
- **T47.** Any key ends it, and the player's turn starts from the beginning. A demonstration never counts as a success.

### Success and mistakes

- **T48.** Success answers within one tick of the act: a tick on the floor at the place of the deed, the next circle on the plate fills, and a short knock of wood sounds. When the exercise is done, the plate says "Well done" for one second and two knocks sound, the second higher.
- **T49.** A mistake makes no sound of its own and shows no red. The shot that hit is loud enough.
- **T50.** Hints grow. The first says what to look at, the second when and how, the third offers the demonstration.

| Level | After misses | Or after time without success |
| --- | --- | --- |
| Hint 1 | 2 | 12 s |
| Hint 2 | 4 | 25 s |
| The offer to show it | 6 | 40 s |

- **T51.** A success takes the hint away. The count of misses starts again with each needed success. In 1.6 and 9.4 only lost rounds count as misses, and the times are three times as long.
- **T52.** `Try again` starts the exercise at once and keeps the hint. After a miss that ends the attempt, the exercise restarts by itself.
- **T53.** Nobody gets stuck: "Skip this exercise" is always in the pause menu.

### Guidance is not danger

![Chalk and combat](2026-12-29-training-academy/08-chalk-and-combat.webp)

The [Combat Visual Language](2026-12-28-combat-visual-language.md) gives blue and orange floor lines one meaning: a hit area. Training keeps out of it.

| | Training | Combat |
| --- | --- | --- |
| Colour | Chalk, `#f1e8d4`, with a dark edge, `#1a1d24` | Blue for allies, orange for enemies |
| Line | Always broken, never closed | Always whole |
| Middle | Empty, or thin strokes | Filled with a tint |
| Movement | Still; the arrows step once a second | Fills, pulses, flies |
| Labels | Light on dark, broken edge | None |

- **T54.** The difference is the line, not the colour. It holds in grey, as the lower half of sheet 8 shows.
- **T55.** Chalk lies under every combat sign, champion and health bar. The key cap and the tags stand beside a health bar, never on it.
- **T56.** When a real attack is on the way, its sign and its sound win: the attack mark fades to 40 percent as soon as the real shot or circle appears.
- **T57.** Success is chalk and wood. It never uses green, because green is health.

### Readable at every zoom

- **T58.** Marks lie on the floor and shrink with it. Their lines never get thinner than 2.5 screen pixels at 1280×720. Key caps, tags and the plate keep their size.
- **T59.** At the start of an exercise and at the start zoom, everything it needs is in the picture and not under the plate, the clock or the ability row. So the task lies north of the player or beside them: the ability row hides the floor from 1.4 to 3.8 m south of the player. This was checked at 1280×720 for 26 starting scenes.
- **T60.** Fog takes priority over all coaching. Use the team’s current sight marks for enemy highlights, attack previews and arrows. Remove them immediately on loss of sight. Never point to a hidden patrol or attacker. If a visible target is outside the picture, an arrow of the same chalk stands at the edge of the screen. No exercise needs it at the start zoom; it is for players who zoomed in.
- **T61.** The player keeps the zoom. No lesson changes it, and no lesson moves the camera away from the player.

## 5. Practice Range

### The session

- **T62.** The Range is free play on this computer: no countdown, no round, no score, no ring, no fog of war, no end. It runs until the player leaves.
- **T63.** It starts with normal rules: normal cooldowns, energy and health, the opponent stands, the friends are healthy. The champion is the one from the last lesson or match in this page, else Quillon.
- **T64.** All five stations are alive at once. The player walks up and uses them.

### Who stands where, and what they do

| Station | What it does |
| --- | --- |
| Archery | Three straw targets stand at 5, 10 and 15 m. A fourth walks its lane at walking speed (5.5 m/s) and turns at the ends. They never attack. 120 health each. Below 60 percent, two seconds after the last hit, straw mends to full |
| Courtyard | One opponent, any champion, one of four behaviours. If it dies, it is back at its place after 2 s with full health |
| Obstacles | Nobody. Posts, low and high walls for movement and cover |
| Healing | Three friends: Hargrim, Skerrow and, on the ember grate, Durnhal. They stand, never attack, and nothing the opponent does is aimed at them |
| Circle | A practice orb. It comes up as in a match, with the warning first, and again 20 s after it was taken |

**The opponent**

| Behaviour | What it does |
| --- | --- |
| Stands | Looks at you, does nothing |
| Moves | Walks to and fro over 7 m across your line, turns at the ends |
| Attacks | Stands and casts its abilities at you in the order of its keys, one every 1.5 s, when ready. It aims at where you are, not where you will be. It stops while you are outside the courtyard |
| Full AI | The normal bot, level Normal. It fights you inside the courtyard and goes home when you leave |

- **T65.** Stands, Moves and Attacks have no chance in them. The same moment after a reset always brings the same thing, so a player can practise one answer.
- **T66.** The opponent sees only the player. It never fights the friends or runs to the archery range.

**The player** who dies is back at the gate after 2 s with full health. The statistics go on.

### Friends to heal

Healing needs recoverable health: only the light part of a bar can be healed. So "wounded" means a full light part, not just low health.

| Setting | What the three friends have | What a healer can do |
| --- | --- | --- |
| Healthy | Full health | Practise shields, aim and distance. A heal lands but restores nothing, as in a match |
| Wounded | 60 percent health and a full light part of 40 percent | Heal back to full. 3 s after a friend is full, it is wounded again |
| Taking damage | 4 damage every half second, from the ember grate and embers beside the other two | Keep them up. That is 8 per second; Lumeth can just hold one friend with Mend Bolt and Soothing Surge |

- **T67.** Without help the light part is full after 5.5 s, from then on health is lost for good, and a friend of 120 health is down after 14.5 s. The friend is back after 3 s with full health and it starts again.
- **T68.** Damage from the grate comes from nobody: it gives no energy and counts in no statistic.

### The controls

![The controls of the Range](2026-12-29-training-academy/11-range-panel-1280.webp)

The training key opens the panel on the right. The game rests while it is open, and the HUD stays visible to the left of it.

| Control | Choices | Default |
| --- | --- | --- |
| You | All playable champions | Quillon |
| Cooldowns | Normal, None | Normal |
| Energy | Normal, Unlimited | Normal |
| Health | Normal, Invulnerable | Normal |
| Opponent | All playable champions | Hargrim |
| Behaviour | Stands, Moves, Attacks, Full AI | Stands |
| Friends | Healthy, Wounded, Taking damage | Healthy |
| Reset | Everything back to its place, settings kept | |
| Normal rules | Cooldowns, Energy and Health back to Normal | |
| Leave the range | To the Training screen | |

A choice counts at once, under the panel. The statistics are in their own place at the top left and not in the panel, so they stay visible while playing.

### What the overrides do

- **T69. Cooldowns: None.** Clear cooldowns on all seven slots when enabled and after each step. A fresh press can cast again immediately, subject to normal wind-ups, energy and status rules. For held inputs only, repeat `M1` at its kit rhythm and other slots at most twice a second. Release clears the repeat delay. This prevents a held instant cast firing 60 times per second.
- **T70. Energy: Unlimited.** The bar is full again after every cast. EX and ultimate still take their cost, so the HUD shows them as in a match.
- **T71. Health: Invulnerable.** Hits, slows, stuns and pushes land as always, only the health is full again in the same tick. So the player can learn what a hit does. The strongest single cast takes 55, the weakest champion has 120, so no hit can kill between two ticks.
- **T72.** Overrides are for the player only. The opponent plays by the rules.

### What a change does to the running game

| Change | Abilities, shots, areas | Statuses, cooldowns, energy | Place | Statistics |
| --- | --- | --- | --- | --- |
| Another champion | All gone, of both sides | Fresh | You stay where you stand. If that is inside a wall, the gate | Start again |
| Cooldowns, Energy, Health | Go on | Statuses go on; the new rule counts from the next tick. Back to Normal keeps what you have | Same | Start again |
| Opponent or behaviour | The opponent's are gone, yours go on | Opponent fresh | Opponent at its place | Start again |
| Friends | Go on | Friends fresh | Friends at their places | Start again |
| Reset | All gone | All fresh, orb clock from the start | Everybody at their place, you at the last station's mark | Start again |

- **T73.** Reset takes less than 0.3 s and has its own key, so it works in the middle of a fight without opening anything.

### Statistics

| Line | How it is counted |
| --- | --- |
| Damage | Health you took from straw targets and the opponent. What a shield absorbs and what is more than the target had does not count, as on the scoreboard |
| Per second | Damage of the last 5 s, divided by 5 |
| Best | The highest "Per second" since the start |
| Healing | Health you gave back to friends and yourself. Healing into a full bar counts nothing |
| Hits | "18 of 23, 78%": casts that reached at least one target, of all casts that can. The rule of the scoreboard's hit rate, so a healing shot that reaches a friend is a hit |

- **T74.** Count attempts from the first eligible cast that fires, including misses before the first hit. Start a fresh tally and empty the five-second window on reset or a change. Surviving effects count damage and healing as they land, but their earlier casts contribute neither attempts nor hits to the new tally. Pause all counters and the window while the panel is open.
- **T75.** Every change in the panel and every reset starts them again. So one set of numbers always belongs to one set of rules. There is no extra button to clear them.
- **T76.** If a rule was changed, the readout says "With changed rules" in words.

### Overrides are always visible

- **T77.** Each active override is a badge with a sign and words at the top centre, where a match has the score: "No cooldowns", "Unlimited energy", "Invulnerable". They stay as long as the override does. In the panel the changed line says "changed".

## 6. Interface

### Beside the HUD that is there

| Place | In a match | In a lesson | In the Range |
| --- | --- | --- | --- |
| Top left | Empty | The plate | Statistics |
| Top centre | Score, clock | Score and clock if the exercise has them, else empty | "Practice Range" and the badges |
| Top right | Kill feed | Kill feed in 1.6, lesson 8 and 9.4 | Empty |
| Bottom left | Empty | Empty | The two keys |
| Bottom centre | Abilities, health, energy | The same | The same |
| Right | Empty | Empty | The panel, only when open |

- **T78.** The combat HUD does not move, shrink or change. Training only uses places that are empty in a match. Tab shows the scoreboard only in 1.6 and 9.4, the two real matches.

### Sizes

The plate, the badges and the readout use the unit of the HUD, so they grow with the window. The screens and the panel use the 1280×720 board of the [menus](2026-12-25-new-menus.md).

| | 1280×720 | 1920×1080 |
| --- | --- | --- |
| Plate | 346 px wide | 518 px wide |
| Task | 26 px | 39 px |
| Hint and keys | 19 px | 29 px |
| Smallest text (keys below) | 15 px | 23 px |
| Panel | 298 px wide | 447 px wide |

Chalk is 1.9 to 2.8 times as bright as the floors, which is too little alone. The dark edge makes it readable: 13.8 : 1 between chalk and edge, 4.9 : 1 or more between edge and floor.

### Keys

Two new actions in the settings, each in a group "Training":

| Action | Default | In a lesson | In the Range |
| --- | --- | --- | --- |
| Training help | `T` | Show me | Change training (opens and closes the panel) |
| Try again | `G` | Try again | Reset |

- **T79.** They follow the rule of the preview key: if a stored set already uses `T` or `G` for something else, the new action has no key until the player gives it one, and nobody loses a key. What both keys do is also in the pause menu.
- **T80.** Outside training they do nothing.

### Keyboard, focus and Escape

| Screen | Focus at first | Tab | Arrows | Escape |
| --- | --- | --- | --- | --- |
| New here? | Start First Steps | Two buttons, stays inside | Between the buttons | Not now |
| Training | The chosen lesson | Back, list, lesson button, Range | Through the lessons; the details follow at once | Start |
| Lesson pause | Resume | Buttons | Up and down | Resume |
| Lesson done | Next lesson | All five | Between the buttons | Training screen |
| Range panel | Your champion | Champion, each scale, opponent, buttons, stays inside | Inside a group: the choice counts at once | Closes, the game goes on |
| Range pause | Resume | Buttons | Up and down | Resume |

- **T81.** This is the way the menus work today: one stack, Escape goes to the top screen only, a closed screen gives the focus back. While the player plays, no training element can take the focus.
- The panel is a dialog with a name. A scale and a gallery are radio groups. The plate is a live region that speaks a new task and a new hint once, politely.

### Without colour

- **T82.** Every state has a second sign: done is a tick, not done a number; active is a frame and a needle; changed is the word "changed"; an override has a sign and words; progress is circles and "1 of 3"; every sound has a mark that says the same. Friends and enemies are told apart as in every match.

With "less motion" set in the system, the chalk arrows stand still, the tick is simply there, and the dip to dark is a cut.

## 7. Technical design

### Parts

```mermaid
flowchart LR
  data["data/training/academy.json"] --> training["packages/training: scenes, actors, goals, lessons, range"]
  sim["sim: step, sight, tally, and new: training"] --> training
  bots["bots"] --> training
  training --> start["client: training-start.ts"]
  scene["client: match-scene.ts, HUD, settings"] --> start
  menus["client: menus"] --> start
```

| Part | New or changed | What it does |
| --- | --- | --- |
| `data/training/academy.json` | New | The yard as an arena definition plus the named places, the lanes and the orb point. Not in `data/arenas`, because the matches, the server, the balance run and the arena tests read that folder |
| `packages/sim/src/training.ts` | New | The few things that need the sim's inside, exported as `training`, like today's `debug` export: build a state with any champions, place, park and revive them, set health, light part, energy and clock |
| `packages/training` | New package | Scenes, actors, goals, lessons, range rules, statistics. Imports `sim` and `bots` only |
| `packages/client/src/training-start.ts` | New | Third start beside `local-start.ts` and `online-start.ts`: owns the loop, feeds the match scene, draws chalk and plate |
| `packages/client/src/training/` | New | Chalk, plate, statistics, badges |
| `packages/client/src/menus/` | New `training.ts`, `welcome.ts`, `lesson-done.ts`, `range-panel.ts` | Screens from the existing parts |
| `match-scene.ts` | Changed | `dispose()`, a mask for champions that are not there, and a place for the orb view without match flow |
| `platform.ts` | Changed | `loadTraining` and `saveTraining`, a new storage key |
| `bindings.ts`, `menus/settings.ts` | Changed | The two actions |
| `launch.ts`, `main.ts`, `menus/start.ts` | Changed | The address key, the button, the question |

`step` does not change. No type of the protocol changes. The server is not touched.

### Scenes: one way to set everything up

```ts
interface SceneDef {
  seats: SeatDef[];                       // champion, team, place, health, light part, energy, actor
  flow?: { rounds: number; clock: number; warmup?: boolean; orb?: boolean };
}
interface StepDef {
  id: string;
  scene: SceneDef;
  goal: Goal;                             // closed union, see below
  times: number;
  demo: ActorDef;                         // plays the player's champion
  marks: MarkDef[];
  text: { task: string; hints: [string, string]; done: string };   // {E}, {SPACE}: key caps
}
interface LessonDef { id: LessonId; champion: string; minutes: number; roster: string[]; steps: StepDef[] }
```

- `build(scene)` makes a fresh `GameState`. Start, retry, next exercise, demonstration, reset and a change of the player's champion all go through it, so nothing can be left over.
- Only the Range changes a running state: a change of the opponent or the friends, a respawn and a mending target replace that one champion with a fresh one and take away its shots and areas. This is one function, used by all of them.
- All exercises of a lesson share one roster, because the views are built once from the champions. Who is not needed is **parked**: not alive and not drawn. For match flow supply a spawn for each seat, with the active seats at their exercise starts. The sim revives everyone on entry to warmup and at round start. Re-park unused seats after each reset before sight, goals or drawing, so 1.6 stays one against one.
- **A scene with match flow needs one living champion on each team.** Otherwise the sim ends the round on the first tick. The builder refuses such a scene.
- When the roster changes (another champion in the Range, another lesson), the match scene is disposed and built again in the page, with the loaded models kept.

**Goals** are a closed list, each with a small state and one function `observe(state, events)`: `reach`, `hit`, `outrange`, `dodge`, `absorb`, `stay`, `energy`, `castHits`, `combo`, `interrupt`, `heal`, `bandEmpty`, `unseen`, `crossed`, `orb`, `insideRing`, `survive`, `escort`, `win`. A goal answers `open`, `success` or `miss`. It reads the state and the events of the tick and writes nothing.

**To add a lesson:** one file in `packages/training/src/lessons/`, one line in the list. The tests of every lesson run on it by themselves. To add a mechanic: one goal type with its test.

### One tick

1. The driver asks the actors for their inputs, and the client for the player's.
2. `step(state, inputs)`, unchanged.
3. Range rules: refill, cooldown clearing, mending, respawn, the practice orb.
4. The tally counts the events of the tick.
5. The goal observes. A result is handed to the client, which draws it.

Reading comes after the rules so that what the player sees is what was counted. The actors see the state before the step, like bots do.

### The mechanics that free play does not have

| Mechanic | How an exercise gets it |
| --- | --- |
| Fog of war | Match flow in the round phase; the client's fog works as always. The HUD hides score and clock, since they mean nothing there |
| Energy orb | Match flow with the orb, clock at 900 to 1000 ticks. **The clock must start before 1020**, because the warning is an event of that tick. A scene that starts later has an orb that nobody sees |
| Sudden death | Match flow, clock at 5100 of 5400 ticks |
| Round and match win | Match flow with the countdown, 2 rounds in 1.6 and 1 round in 9.4 |
| Orb in the Range | No match flow. The training package keeps its own clock and pickup by the rules of the game (warning, 3 s, 25 energy) and hands the client the same events, so the view and the sound are the same |

### Scripts and bots

| | Scripted actor | Standard bot |
| --- | --- | --- |
| Used for | Everything that has to happen the same way each time: every exercise except 9.4, the Range's Stands, Moves and Attacks, all demonstrations | 9.4 and the Range's Full AI |
| Gives | Only a `PlayerInput` | Only a `PlayerInput` |
| Chance | None | Its own seeded one |
| Aim | At where the target is now, never ahead, so that a step aside is always an answer | As in a match |

The Full AI bot gets a hand-written `TeamSight` that marks only the player, and only inside the courtyard. When the player leaves, a script walks it home. The arrays of that record must be made as long as the champion list; a fresh one is empty, and the bot then sees nobody and does nothing.

Actors only supply inputs. Before step 2 the driver applies the scripted cooldowns in T34 and restores the player’s shield cooldown before each scheduled Lance in 3.2 and 9.2.

### Determinism and boundaries

- `packages/training` gets the lint rules of `bots`: no `Date`, `performance`, `Math.random`, no DOM, no dynamic `import()`. Same exercise, same inputs, same checksum.
- Lint forbids `server`, `protocol`, `local-start.ts` and `online-start.ts` to import `@claudeline/training` or the sim's `training`. Only `training-start.ts` and the training menus may.
- The client loads `training-start.ts` with a dynamic import, as the debug shot today, so a player who never trains does not download it.
- Overrides are fields of the range session. They are in no address, in no setting, in no message. A match has no way to read them. Leaving the Range throws the session away.
- Progress and overrides are not stored together: overrides are not stored at all.

### Used again, and what must grow

| Used as it is | Must grow |
| --- | --- |
| `step`, `teamSight`, `createMatchTally`, `countStep` | `createMatchScene`: `dispose()`. Today it binds listeners to the window and to the settings and never lets go |
| `createBot` | `PlayerSettings.onChange`: a way to stop listening |
| `createMatchScene`: camera, bars, HUD, fog, sounds | Champion views: a mask for parked champions, and reviving a dead one in free play |
| Menus: screens, buttons, radio groups, medals, figures | The aim preview keeps the champion it was built with; it must be told of a new state |
| Settings and the "no key" rule of the preview key | The HUD: score and clock can be hidden although there is match flow |
| Blender arena export | A second folder for its input |

### Tests

| What | How |
| --- | --- |
| Every exercise can be passed | Headless: the script of the demonstration plays the whole exercise and must pass within 45 s. For 9.4 bots play 40 fights and must win at least half |
| No exercise passes by itself | Headless: a player who does nothing must not pass |
| Dodges and shields are fair | Headless: the latest moment for the right answer is at least 0.5 s after the attack starts |
| Lesson progress | Unit: pass, miss, skip, continue, done, stored text old, broken, newer, no storage |
| Texts | Unit: every key token has an action, every task has at most 8 words, every hint at most 90 characters |
| Retry and reset | Unit: the state after a reset has the checksum of a fresh one |
| Range rules | Unit: each override alone and together, over 60 s; statistics against a counted script |
| Isolation | Unit: checksums of the replay fixtures do not change. Lint: each forbidden import fires in `lint-boundaries.test.ts`. Unit: `offeredArenas`, the server and the balance run do not know the yard |
| The yard | The arena tests for spawns, heights, extent, cover share and gaps (a thing that touches the wall has no gap there), and a connected floor. The rule that cover is at most 8 m away does not apply, on purpose: here it is up to 16.7 m, because an archery range is open |
| Interface | Playwright: first launch both ways, a lesson from start to done with keys only, rebinding while a plate is open, the panel with the keyboard, Escape at every screen. Pictures at 1280×720 and 1920×1080 |
| People | The playtest of step 8 |

## Cross-check against kits and rules

Measured with the kits and rules of commit `d985bfc`. The kits will change with the balance work; then the headless tests say which exercise no longer fits.

| Claim in a lesson | Measured |
| --- | --- |
| Rod Bolt does not reach 15 m, Lance does (1.4) | 0 hits in 10 s; Lance hits after 1.2 s |
| Walking targets need an aim ahead (1.3) | 0.9 s with it, 12.9 s for 2 hits without |
| Bind Shot from 9 m can be stepped out of (1.5) | The step may start up to 0.75 s after the cast starts |
| Too early is also wrong (1.5) | Skip helps only from 0.28 to 0.85 s after the cast starts; earlier, the shot still follows |
| First to 2 can be won, and is not won by waiting (1.6) | 24 s; who does nothing loses a round after 62 s |
| Maul Swing reaches 3 m, Chain Hook about 10 m (2) | 3.00 m and 9.9 m |
| Falling Star at your feet can be left (2.5, 3.1) | Walking may start up to 0.68 s after the cast starts; the circle shows after 0.4 s |
| Hush Ward takes a whole Lance (3.2) | 28 of 28, up to 0.93 s after the cast starts |
| Staying alive needs answers (3.3) | 20 of 100 health left after sidestepping Bind Shot and warding the first Lance. Standing still dies after 11.4 s |
| EX Lance and Sunspear go through (4) | 2 and 3 targets with one cast; Sunspear gives 45 energy back from three hits |
| A stun stops a cast, a pull does not (5.1) | EX Rush stops Grand Finale up to 0.78 s after it starts. Chain Hook lands and Grand Finale still fires |
| There is time to follow a stun (5.3) | The hook lands 29 ticks into a stun of 60 |
| Heals fill only the light part (6.2) | Hargrim stops at 100 of 160 |
| Mend Bolt is stopped by an enemy, Soothing Surge is not (6.3) | Yes, from the same place |
| Self-cast gives 60 percent (6.4) | 6 of 10 and 8.4 of 14 |
| Aegis Veil takes a whole Lance (6.5, 9.2) | 28 of 28, up to 0.92 s after the cast starts from 9 m away |
| Skip crosses low walls, not high ones (7.3) | Yes, and no |
| An ambush is possible (7.5) | Snare Orb lands 0.67 s after the patrol comes into sight |
| The closer rival wins without the root (8.2) | Both walk at 5.5 m/s from tick 1152. Hargrim takes the orb at tick 1200. With Snare Orb cast at 1128, Quillon takes it at tick 1201 |
| The ring can be outwalked (8.3) | No damage; the whole exercise takes 35 s |
| The attacker can be stopped in time (9.3) | Root at tick 93; without it the first swing lands at tick 117 |
| The last fight can be won, but not by watching (9.4) | 40 fights: an easy bot in the player's place wins 36, an idle player none. Half are over after 26 s, the longest after 40 s. Against normal bots the same player wins 4, so the enemies are easy ones |
| The Range is cheap | 9 champions: one minute of play takes 16 ms |

Three things the check changed in the design:

- The exercises first said "press `Space` to dodge". Skip too early does not dodge, so the first lesson teaches the step and leaves Skip as a bonus.
- Four goals could be passed by standing still. They now need three in a row, or being in a certain place.
- With zero cooldowns a held instant ability can fire every tick. T69 limits automatic repeats while keeping immediate recasts on new presses.

## My calls

The issue left these open. Each can be changed without breaking the rest.

1. The name and story of the yard, and the nine keepsakes.
2. One Training screen for both modes instead of two menu entries.
3. Continue a half-done lesson at the first open exercise.
4. `T` and `G` as the two keys.
5. The opponent of the Range stays in the courtyard. It does not hunt the player through the yard.
6. One setting for all three friends, not one each.
7. Every change starts the statistics again.
8. Full AI is the Normal level. There is no choice of level in the Range.
9. The Range has a practice orb. The issue asks for the orb at the central circle, and free play has none.
10. Chalk as the one look of all guidance.

## Dependencies, risks, open details

**Dependencies**

| On | Why | Blocks |
| --- | --- | --- |
| [Combat Visual Language](2026-12-28-combat-visual-language.md) (#514, designed, not built) | Chalk is defined against its signs | Nothing. Today's rings and shots are also whole and coloured |
| Combat Sound Language (#516, draft) | The two knocks and the sounds of the place must fit its rules | Only the sounds |
| Realistic courts (#493, #494) | The look and the material of the yard | Only the final art. The Classic yard comes first |
| Balance work (#356, #496) | Moves numbers that the exercises use | Nothing. The headless tests report it |

**Risks**

| Risk | Answer |
| --- | --- |
| `dispose()` of the match scene touches the frame path that the heap tests watch | Own step in the build order, before anything uses it; run the heap job |
| Lessons break with every balance change | Every exercise has a headless test. Texts name no numbers that a kit can change, except the reach in 2.1, 6.5 and 9.1, and a test compares those with the kits |
| Players read nothing | One short sentence, the key as a picture, the demonstration. The playtest looks for exactly this |
| First Steps gets too long | The time per exercise is measured in the playtest; exercise 4 can go first |
| Training code reaches a real match | Lint rules and the unchanged replay checksums |
| Full AI with a hand-written sight is a use the bots were not made for | Probed: the bot fights only the player and stays within 7 m of its place. A bot test keeps it so |

**Open details for the builders**

- How dark the dip between two exercises is, and whether people want it.
- The exact words of the changing line in 9.4.
- Whether the lamps that light with progress are worth their code in the first version.
- Which bot level is right for Hargrim in 9.4 after the balance work.
- How the opponent's "Attacks" uses abilities that need a friend, such as Aegis Veil. The proposal: it casts them on itself.
- Whether a champion model that is loaded for the first time in the Range needs a loading sign. The largest one decides.

## Build order

Each step can be merged alone and leaves the game whole. The button "Training" appears with step 4.

| Step | What | Needs |
| --- | --- | --- |
| 1 | Sim export `training`, package `training` with scenes, actors, goals, lint and tests; `academy.json` with its tests. Nothing visible | |
| 2 | `dispose()` for the match scene, a stop for settings listeners, the mask for parked champions. Nothing visible | |
| 3 | The Range, first version: the yard from simple blocks, targets, the opponent's Stands and Moves, champion change, reset. By address only | 1, 2 |
| 4 | The Training screen with the Range, the start button, the two keys; the panel with every control, badges, statistics, friends, Attacks, Full AI, practice orb | 3 |
| 5 | The coach: chalk, plate, hints, demonstration, success; lesson 1; progress and the lesson list; the first-launch question | 3; the screen of 4 |
| 6 | Lessons 2, 3, 4 and 5 (courtyard and archery) | 5 |
| 7 | Lessons 6, 7, 8 and 9 (healing, fog, orb, ring, team) | 5; friends and orb from 4 |
| 8 | Playtest with two or three people who do not know the game; adjust times, texts and counts | 5, better 7 |
| 9 | The yard as a real place: models, floors, keepsakes, Classic and Realistic | 3; #493 for Realistic |
| 10 | Sounds of training and of the place | 5; #516 |

Steps 1 and 2 are independent of each other. So are 6 and 7, and so are 9 and 10.

## Not in this design

Training online or with friends, a voice, a story, medals or rewards, lessons for each champion, mastery challenges, frame by frame, recording and playback, an editor for scenes, and any change to arenas, kits, balance or match rules.
