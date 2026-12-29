# Combat Sound Language

Design for #516. It is the sound partner of the [Combat Visual Language](2026-12-28-combat-visual-language.md) (#514). Nothing is built.

**Result for players:** you hear who acts, whether it hurts or helps, how strong it is and how much it concerns you. In a full fight, your own actions and the threats to you stay clear.

**In one line:** the material says who, the movement says harm or help, the loudness says how much it concerns you.

The rules have numbers (S1 to S45), so that later issues can name them. A tick is 1/60 s. Loudness is in LUFS, where 6 less is clearly quieter and 10 less is about half as loud.

## Listen first

| Sample | Shows |
| --- | --- |
| [1 Maul Swing](2026-12-29-combat-sound-language/01-hargrim-maul-swing.m4a) | Repeated basic attacks with variation. The first one misses |
| [2 Ground Slam](2026-12-29-combat-sound-language/02-hargrim-ground-slam.m4a) | Heavy impact, broken stone, rubble |
| [3 Ground Slam EX](2026-12-29-combat-sound-language/03-hargrim-ground-slam-ex.m4a) | The same slam, empowered |
| [4 Lance](2026-12-29-combat-sound-language/04-quillon-lance.m4a) | Buildup, release, flight, hit |
| [5 Lance, interrupted](2026-12-29-combat-sound-language/05-quillon-lance-interrupted.m4a) | A buildup that breaks |
| [6 Soothing Surge](2026-12-29-combat-sound-language/06-lumeth-soothing-surge.m4a) | Healing |
| [7 Vanish Step](2026-12-29-combat-sound-language/07-skerrow-vanish-step.m4a) | Movement and shadow |
| [8 Firecracker](2026-12-29-combat-sound-language/08-brimwick-firecracker.m4a) | Short explosion |
| [9 Supernova](2026-12-29-combat-sound-language/09-ysmeer-supernova.m4a) | An ultimate with fuse, landing and echo |
| [**10 A crowded 3v3**](2026-12-29-combat-sound-language/10-crowded-3v3.m4a) | 23 seconds as Hargrim, all six champions at once |

The [cue sheet](2026-12-29-combat-sound-language/cue-sheet.md) lists every event with its time and mixing decision, and says where the sounds come from and how they may be used.

**What the samples are:** artistic references. A script cuts, slows down and layers 70 real recordings, all free to use (CC0). Only the echo of the court and the three public cues are computed. The [cue sheet](2026-12-29-combat-sound-language/cue-sheet.md#origin-and-permitted-use) lists every source.

**What Thomas chose by listening,** on 29 and 30 December 2026:
- Recordings, not computed tones. A first set made of sine waves and noise sounded "like 1995".
- The largest of three Ground Slams: deep, slow, with long rubble.
- No bells. In an earlier set, every second sound of the 3v3 rang.

**What they are not:** game assets. After the last listening, samples 6, 8, 9 and 10 changed a little, see the [cue sheet](2026-12-29-combat-sound-language/cue-sheet.md#who-has-listened). If a sample and a rule disagree, the rule counts.

## Three decisions

Thomas said yes to all three on 29 December 2026.

| # | Decision | Why it was a question |
| --- | --- | --- |
| D1 | An enemy's windup sound tells **which** ability is coming, in Classic and in Realistic. You can answer what you hear. The 3v3 sample does it | Realistic already shows it, with a movement for each ability. Classic, and so every online match, shows one cast movement for all but the basic attack. There the sound tells more than the picture. This is for sound only: the picture stays as #514 has it |
| D2 | The game may have sound files, see [The rule changes](#the-rule-changes) | Today's rule says no. It changes with the first built sound |
| D3 | Sound may get its own small limit in the allocation test, **if the first champion shows that it needs one**. Until then the current limits count | Starting a recorded sound costs about 16 bytes, and that test has about 100 bytes of room |

## Art direction

**Real materials, played by magic.** Stone breaks like stone and brass rings like brass. The magic is what the material does next: glass that charges, a shadow that whispers, a star that falls from the night sky.

A sound has up to four layers:

| Layer | What it is | Job |
| --- | --- | --- |
| 1. Edge | The first 20 ms | Says when |
| 2. Body | The champion's material | Says who |
| 3. Weight | Everything under 120 Hz | Says how strong |
| 4. Room | The answer of the stone court | Adds size. The first layer to go |

- **S1.** Edge and body are enough to play. Weight and room add force, never information, because small speakers have no weight and a full fight has no room.
- **S2.** A sound starts with its sim event. Nothing sounds before it, and harm is at full strength at once. One exception: a basic swing is one sound from the start of the cast and is loudest at the hit.
- **S3.** Every sound has a real material in it. A pure synthesizer tone is only for the public cues. **Ringing is rare:** bells, bowls and glasses that ring on pile up in a 3v3 until the whole fight sounds like bells. So a basic sound never rings on. Only Durnhal's brass, an EX line, an ultimate and your own stun may.
- **S4.** No champion borrows another one's material. A little stone dust and a few sparks are common to all.

## Harm, help and sides

| | Harms | Helps |
| --- | --- | --- |
| Time to half strength | 2 ms at most | 8 ms or more |
| Tone | Noise, broken, uneven | Clear notes that fit together |
| Movement | Falls | Rises |
| Weight | From regular abilities up | Never |

- **S5.** Harm and help differ in all four rows, so they differ without stereo, without bass and at low volume.
- **S6.** An ability sounds the same from both sides. You learn 63 abilities once, not twice.
- **S7. The side is heard by prominence.** A threat to you is full and bright. An ally is 8 dB quieter and dull above 6 kHz. The colour on the screen says the rest.
- **S8.** An ability that harms and helps, such as Mend Bolt or Dawnbloom, has a neutral flight. The one who is hit makes the difference.

## The nine champions

| Champion | Material | Signature | Harm | Help and shield | Movement |
| --- | --- | --- | --- | --- | --- |
| **Hargrim** | Limestone, heavy iron | A deep blow, then stone that breaks and settles | Ground Slam: iron on stone, a slab cracks | Iron Hide: iron plates close. Rally Cry: one deep blow on iron | Rush: a stone block dragged fast |
| **Quillon** | Glass, ice, crystal | Exact cracks that climb in even steps | Lance: the charge fires in one line | Hush Ward: a glass dome closes | Skip: two clicks, two places |
| **Lumeth** | Breath, warm air, low wooden notes | Soft notes that open upward | Binding Sigil: the same notes, struck hard and stopped by hand | Soothing Surge: three warm steps up in a shimmer of breath, then soft pulses | Glide: a breath with one note |
| **Skerrow** | Thin steel, cloth, whispers | Two beats close together, then nothing | Rend: two cuts, no weight | None | Vanish Step: a whisper leaves, a blade arrives |
| **Ondrel** | Deep water, wet reeds | Slow swell from below | Undertow: a current that pulls. Reed Fence: reeds snap | Reed Screen: reeds weave together | Reed Step: a long step through water |
| **Brimwick** | Fuse, paper, powder | A dry bang, then crackle | Firecracker: a pop and falling sparks | None. Smoke Pot, which slows: a cork and a soft puff | Flare Step: a match is struck, twice |
| **Durnhal** | Brass gate, shield, hammer | A strike that rings on | Warhammer: hammer on brass | Aegis Line: the gate slams shut and hums | Bulwark Charge: the gate rolls on its rail |
| **Wrenna** | Yew bow, string, feathers | Creak, snap, whistle | Longbow: a string and a short whistle. Arrow Storm: many whistles falling | Fade Step: feathers brush past | Tumble: leather and grass |
| **Ysmeer** | The night sky: deep swells, thunder, falling sparks | A swell that falls, then a blow that rolls away like thunder | Supernova: the sky pulls in, then thunder and one great gong | Eclipse: one low swell, damped | Drift: a held note that slides |

- **S9.** The signature must work in 0.3 s without bass. Test: a person hears one basic attack and names the champion.
- **S10.** Hargrim, Durnhal and Ysmeer all have heavy blows. They differ after the blow: stone crumbles and settles, brass rings on one note, thunder rolls away.

## Four levels of strength

| | Basic (M1) | Regular (M2, Space, Q, E, R) | EX | Ultimate (F) |
| --- | --- | --- | --- | --- |
| Feels | Crisp | Distinctive | Empowered | The payoff |
| Hit, loudest 0.4 s | -26 | -20 | -18 | -14 |
| Built from | Edge, a little body | Edge, body, weight | The regular sound and one line on top | Everything, with a second beat |
| Loud part over after | 0.2 s | 0.5 s. Crackle and healing 0.9 s | 0.8 s | 1.3 s |
| Silent after, at most | 0.4 s | 1.2 s. Falling stone and crackle 2.0 s | 2.3 s | 3.0 s |
| Bass over after | 0.2 s | 0.7 s | 0.7 s | 1.2 s |
| Room | Nearly none | Short, 1.4 s | Short, 1.4 s | Long, 2.6 s |

The hit is in LUFS. All times are without the room.

- **S11.** The level comes from the slot and from EX, never from the damage. This is V19 of #514.
- **S12. EX is the same sound plus one line** in the champion's material, high enough for small speakers. For Hargrim it is ringing iron. A player learns this once for all 18.
- **S13. An ultimate has two beats:** the hit, then an echo about 22 ticks later. The echo has no edge and no bass, so nobody takes it for a second hit.
- **S14.** Bass belongs to harm from regular abilities up. It is over before the next hit is likely. Only one bass sound plays at full strength at a time. A new one pushes the old one down within 30 ms.

## When each ability type sounds

| Type | Windup | Release | Travel | Impact | Lingering |
| --- | --- | --- | --- | --- | --- |
| **Swing** (Maul Swing, Rend) | Basic: part of the swing. Others: yes | The swing through the air | - | On each victim you may know of | - |
| **Light shot** (Rod Bolt, Throwing Knife) | Basic: none. Others: short | Short | Silent | Short | - |
| **Heavy shot** (Lance, Soothing Surge) | Yes | Yes | Yes, moves with the shot | Yes | - |
| **Instant circle** (Ground Slam, Firecracker) | Yes | **None.** Release and hit are the same tick | - | From the middle of the circle | - |
| **Lasting circle** (Mire, Arrow Storm) | Yes | None | - | It opens | A quiet loop, one soft step for each pulse |
| **Fused circle** (Falling Star, Supernova) | Yes | None | - | It lands | A rising fuse until the landing |
| **Circle at the end of a shot** (Gravity Well, Comet EX) | Yes | Yes | Yes | The circle only, not the shot as well | As its type |
| **Dash** (Rush, Lunge) | None, it is instant | Push off | One rush, moves with the champion | Only if it ends in a circle or a hit | - |
| **Teleport** (Skip, Vanish Step) | None | Leaves | - | Arrives, 90 ms later | - |
| **Shield** (Iron Hide, Aegis Line) | Only where the ability has one | It closes | - | It takes a hit | Silent while it is up |
| **Healing and support** (Rally Cry, Aegis Veil) | Soft | Soft | As a shot | It opens on the one who is helped | Soft pulses, only on yourself |

- **S15. The attack makes the swing, the victim makes the hit.** So a miss is a swing alone and needs no sound of its own.
- **S16. A circle never tells whether it hit somebody.** It sounds the same with and without a victim. The victims say it themselves, if you may know of them.
- **S17. Loops follow the state, not the events.** A flight, a fuse or a lasting circle sounds as long as your team sees it. It starts in the middle if you see it late.
- **S18. A windup tells which ability comes (D1), but not that it is an EX.** An EX windup sounds like the regular one. The EX line starts with the release. An EX with a shorter windup simply releases earlier.

### Feedback for what happens

| What happens | Sim event | Sound |
| --- | --- | --- |
| Cast interrupted | `castInterrupted` | The windup stops within 1 tick. For a stun, the material breaks, once, for 10 ticks at most. No release, no flight, no hit. Death and the end of the round have their own sounds, so the windup just stops |
| Missed swing | `meleeArc` without a victim | The swing alone |
| Shot hits an obstacle | `projectileExpired`, `obstacle` or `boundary` | A dull knock of the material on stone, no bass, no room, 6 dB under the hit |
| Shot runs out | `projectileExpired`, `lifetime` | Silence. The flight fades |
| You hit somebody | `damage` or `shieldAbsorbed` from you, on a target you see | Basic: the hit itself. Others: one small dry knock, 8 ticks later, once for each cast |
| You are hit | `damage` on you | A short dull blow in the middle, under the hit of the ability |
| A shield takes it | `shieldAbsorbed` | On you: the material of the shield, clearly not flesh. On others: the hit loses its weight |
| A shield breaks | `statusExpired`, `depleted` | On you only: the material of the shield cracks |
| Healing | `heal` | A shot or circle that heals you: the full swell. Healing over time: a soft pulse. On others: quiet |
| Damage over time | `damage` without a hit | On you only: a soft tick, at most one every 30 ticks |
| Movement | `dashStarted`, `teleport` | See the table above. No footsteps, for anybody |
| Stunned | `statusApplied` | On you, 4 ticks after the blow: a ringing in the ears that closes in. Everything else steps back |
| Silenced | `statusApplied` | On you: a lid closes |
| Rooted | `statusApplied` | On you: something grips the floor |
| Slowed | `statusApplied` | On you: a tone that sinks |
| Crowd control on others | `statusApplied` | Only your own, and quiet: the knock from above gets a second note |

- **S19.** Only a stun, a death and the end of the round interrupt a cast in the sim. Silence and knockback do not, so they must not sound like an interruption.

## Shared rules

- **S20. Variation.** A basic swing and a basic hit have 4 versions each. A regular hit has 2, an ultimate 1. Never the same version twice in a row. Versions differ in grain and up to 1 dB, never in length or signature.
- **S21. Fatigue.** From the third time within 150 ticks, a basic sound gets 1 dB quieter each time, down to 3 dB. After 150 ticks of rest it is back. Hits on you and threats never get quieter.
- **S22. Twice at once.** The same sound within 3 ticks plays once. Three victims of one Ground Slam do not make three knocks.
- **S23. Duration.** The table of levels is the limit. The loud part of a basic hit is over long before the same champion can hit again.
- **S24. Silence is a sound.** No drone and no bed under the fight. After an ultimate, nothing fills the gap. What is hidden, over or too far away makes no sound at all.
- **S25. Overlap.** Sounds do not wait for each other. When too much sounds, [the crowd rules](#a-crowded-3v3) decide, never chance.

## Mixing and place

You hear from your champion, not from the camera. Zoom changes nothing. When you are dead, you hear from the middle of the arena, as the camera shows it.

| Counts as | Level | Order |
| --- | --- | --- |
| Public: round, death, orb | Fixed | 1 |
| Threat: an enemy action that concerns you now | 0 | 2 |
| Your body: hits, shield, stun | 0 | 2 |
| Your own actions | 0 | 3 |
| An ally's cast breaks | -8, dull above 6 kHz | 4 |
| Other enemy actions | -4 | 5 |
| Allied actions | -8, dull above 6 kHz | 6 |
| Soft pulses on you | -10 | 7 |

The levels are in dB, on top of the four levels of strength.

- **S26. What is a threat?** Four cases, all from what you may see:
  1. An ability of a seen enemy hits you.
  2. A seen enemy swings within 4 m of you.
  3. A seen enemy within 13 m starts a windup that is not basic.
  4. You stand in a fused circle that you see, or within 1.5 m of it.
- **S27.** A windup counts by distance only, **never by where the enemy aims**. The aim is not shown, so the mix must not betray it. For the same reason a shot in flight is not a threat before it hits.
- **S28. Distance.** Full level up to 3 m, then 0.7 dB less for each metre, silent beyond 26 m. At 13 m that is 7 dB. Your own sounds and threats lose at most 6 dB.
- **S29. Stereo.** Left and right follow the screen, 13 m to the side is the most. It never goes further than 70%, so both ears always hear everything. Above and below on the screen is not heard. The room is not panned as hard as the sound.
- **S30. Making room.** When an ability hits you or a stun lands on you, other enemies, allies and pulses go down by 6 dB within 30 ms. They come back after 0.25 s, or 0.6 s for an ultimate. Your own sounds, threats and public cues never go down.
- **S31. Headphones, speakers, mono.** Every sound that matters has its signature between 300 Hz and 6 kHz. Nothing is told by stereo or bass alone. No sound uses opposite phases left and right.
- **S32. Public cues** stay the same for everyone: round start, round end, death and orb warning. They are never panned and never quieter with distance. A death never tells where, because that place may be in the fog.

## Fog

**Hidden things do not exist for the mixer.** A hidden event is dropped before the mixer counts, so it makes nothing louder, quieter or shorter.

- **S33. Which events count?** The rule of #495: the event is `delivered`, **and** the actor is an ally or your team sees the point it starts from. `delivered` alone is not enough, because it passes the swing of a hidden enemy that hits an ally.
- **S34. Hit by something hidden.** If it hits you, you hear only your own body, in the middle, without champion and direction. If it hits an ally, you hear a neutral hit at the ally.
- **S35. Never read** `targetIds`, `damage.sourceId` or `projectileHit.targetId` for a champion your team does not see. In a match against bots they name hidden enemies. Use only the `damage`, `shieldAbsorbed` and `heal` that are delivered for the victim.
- **S36. Out of sight.** A windup, flight, fuse or loop fades within 3 ticks when your team loses sight. For a shot or a circle that is the game's own sight mark (`projectileMarks`, `areaMarks`), as in V48 of #514. It is always the same fade. It says nothing about whether the cast fired or broke. A hit that already sounded may ring out, at the place where it was.
- **S37. Into sight.** A windup or fuse starts at its real position in time, without an edge. A flight starts with a soft 3 ticks. No sound says "I was here all along".
- **S38. Both ends.** An enemy's teleport sounds only if your team sees both ends, as `delivered` says. One end alone would point to the other.
- **S39.** A sound that is not played for a hidden reason leaves no trace: no ducking, no fatigue, no new version, no lost voice.

In the 3v3 sample, Skerrow swings three times behind a pillar between 10.4 and 12.1 s. Nothing is heard.

## A crowded 3v3

What concerns you stays. What decorates goes. #514 has the same idea for the picture.

A basic sound counts as 1 voice, a regular one as 2, an EX or ultimate as 3. The extra ones are the room and the line or echo.

| Voices now | Name | What changes for new sounds |
| --- | --- | --- |
| 0 to 11 | Calm | Nothing |
| 12 to 19 | Busy | Others lose their room, EX line and echo |
| 20 to 23 | Crowded | Basic sounds of others are not played |
| 24 | Full | The least important sound stops, oldest first, with a fade of 20 ms |

- **S40.** "Others" are allies and enemies that are not a threat. Your own sounds, threats and public cues are never reduced by this table.
- **S41.** The state is chosen when a sound starts. Nothing comes back halfway.
- **S42.** Loops have 8 places of their own: threats first, then the nearest.
- **S43. Clipping.** The last step before the volume is a limiter that keeps peaks under -1 dB. In normal play it should do almost nothing. If it turns down by more than 6 dB, the levels are wrong, not the limiter.

**Where the numbers come from.** In 240 bot matches of 3v3, from two players' ears each, 713 minutes of rounds:

| Voices at once | Median | 95% | 99% | Most |
| --- | --- | --- | --- | --- |
| Without the table | 7 | 26 | 35 | 62 |
| With the table | 6 | 18 | 22 | 24 |

This counts every regular hit with the full 2.0 s, so it is the hardest case. It was calm 77%, busy 20% and crowded 3.4% of the time. Of 489,000 sounds, 2.2% were not played and 1.4% stopped early. 574 of those were your own or a threat, so the full state still needs a look in the game. Players may crowd together more than bots do.

## How it fits #514

| #514 shows | Sound does |
| --- | --- |
| The sign says what, where and whose. It is at full strength on the first frame | Says **when** and **how much it concerns you**. It starts in the same step |
| Harm falls and breaks, help rises and opens | The same movement in pitch and noise |
| Four families: break, burst, cut, swell | Crumble, crackle, slice, bloom |
| Four levels, from slot and EX | The same four levels |
| The sign is gone after 12, 22, 22 and 24 ticks | The loud part is over soon after: 12, 30, 48 and 78 ticks. Sound may ring longer, because it covers nothing |
| EX has one thin inner line | EX has one high line |
| An ultimate has an echo of air | An echo without edge and bass |
| A windup shows no edge, no EX line and no place | It sounds like the regular one. It comes from the champion, never from the target |
| A mark lies on the floor for up to 3 s | Silence. A mark is over, so it makes no sound |
| Ally effects go first when it is full | The same order |

- **S44.** Sound never adds a fact that the game hides. In Classic, D1 is the one exception.
- **S45.** Sound is never the only sign of a danger. A player without sound loses comfort, not information that the screen could give.

## Technical direction

### What exists today

`packages/client/src/audio.ts` has six oscillators that run all the time. `play` opens one for a moment. `routeSounds` reads the sim's events after `routeEvents`.

| Good, keep it | Not enough for this design |
| --- | --- |
| One small door, `Platform.sound`, that a desktop build can replace | One voice for each sound. A second hit cuts the first one off |
| No node and no garbage for each sound | The same hit for all nine champions |
| Starts with the first key or click | No place, no distance, no order, no limiter |
| A failure is one warning, and the game goes on | A Ground Slam that hits makes no hit sound, because circles are not routed |
| Asks `delivered` before a hit sounds | The switch-off does not stop a sound that is already playing |
| Public cues are the same for all | After the first start nobody listens any more. If the browser stops the sound later, it stays off until the page is loaded again |

### The proposed parts

```
sim events + state
      |
   router      which sound, whose, where          (drops hidden things first)
      |
   mixer       level, place, order, voices        (24 one-shots + 8 loops)
      |
   voices      buffer -> level -> place           (levels and places are reused)
      |
   front | back | public  ->  limiter  ->  volume  ->  speakers
```

- **Router** (replaces `routeSounds`). A table built while loading: champion, slot, EX and phase give a sound. It takes a step's events and the state, asks the fog rules, and hands numbers to the mixer.
- **Mixer.** Fixed arrays, no objects. All rules S20 to S43 live here. It knows nothing about Web Audio, so unit tests can feed it a fight and read its decisions.
- **Voices.** 32 places, each with a gain and a stereo panner that exist from the start. To play, one new `AudioBufferSourceNode` is connected to a place. The browser allows each source to start only once, so this one node for each sound cannot be avoided.
- **Room.** The answer of the court is part of the sound file, as its own short layer. A live reverb costs more, and it could not be dropped voice by voice.
- **The public cues** keep their oscillators. They work before any file is loaded, and when loading fails.

### Three sources, one way to play them

| Source | Made | In the game |
| --- | --- | --- |
| Recorded | A microphone or a library, then cut and layered by a script, like the samples here | A file |
| Generated | A script, from nothing | A file too, made before the build |
| Live | Oscillators, as today | Public cues and the fallback |

**Layers:** a sound names up to three buffers that start in the same instant, for example iron hit, stone and room. Recorded and generated layers can be mixed. That gives variety without more files: 4 edges and 2 bodies are 8 hits. The versions of a sound share its long tail, such as rubble.

**File format:** Ogg Opus, one file for each champion, cut into its sounds after loading. It is half the size of M4A here and free to use. Safari plays it since 18.4 on macOS 15.4 and iOS 18.4 ([WebKit](https://webkit.org/blog/16574/webkit-features-in-safari-18-4/)). An older Safari falls back to the live sounds.

### The rule changes

These change with the first built sound, not with this design. Both rules are `[tuned]`, so Thomas's yes (D2) is enough.

| Where | Today | Then |
| --- | --- | --- |
| [rules.md, section 6](../../design/rules.md) | "Sound is generated in code, with no sound files and no music" | "Combat sounds are files, recorded or generated. The public cues are generated in code. No music." The list of what plays follows this document |
| [client.md, Audio](../../architecture/client.md#audio) | "no sound files, so there is no license question" | Every file has a line in a list beside it: what it is, who made it, how, and under which licence. A test fails if a file has no line |
| client.md, Audio | "It creates no node" for each sound | One source node for each sound. Everything else is reused |
| [architecture README](../../architecture/README.md) | First-pass sound in code | The parts above |
| `packages/server/src/page-files.ts` | No audio type | One line for `.ogg`. Without it, `npm run online` sends the files as `application/octet-stream` |

**Allowed licences:** own work, CC0, or a bought licence that permits use in a game that is sold. No licence that needs a credit in the game, no "non-commercial", no voices of real people. **The licence must also allow the file to lie in a public repo,** because anybody can take it from there. Many sound libraries forbid that, even for changed sounds. CC0 allows it.

**Sources:** a sound needs its script in the repo, and for each recording in it the page, the licence and a checksum, as in [`recordings.tsv`](2026-12-29-combat-sound-language/source/recordings.tsv). The raw recordings stay out of this repo: the 70 used here are 122 MB.

### Life of a sound

| Topic | Proposal |
| --- | --- |
| **Preloading** | The shared file loads with the first click. The champions of the match load beside their models. The match never waits for sound: what is not ready plays the live fallback |
| **Reuse** | Each sound is decoded once and shared by all voices. Buffers stay until the match is left. The next match keeps the champions it needs again |
| **Interruption** | The windup remembers its cast. `castInterrupted`, a lost sight or a missing cast in the state ends it within 1 to 3 ticks |
| **Cleanup** | A place is free when its sound ends. At the end of a round, everything but the public cue fades in 0.25 s. When the countdown starts, all is silent. Leaving a match stops all and lets the buffers go |
| **Mute** | The volume goes to 0 within 10 ms, loops stop and new sounds are skipped. Switched on again, loops start from the state |
| **Master volume** | The slider stays as it is. It moves behind the limiter, so the mix is the same at every volume |
| **No audio at all** | As today: one warning, and the game plays silent |
| **Device lost, call comes in** | The browser reports it: the sound becomes `suspended` or `interrupted` ([Web Audio](https://webaudio.github.io/web-audio-api/#dom-audiocontextstate-interrupted)). The game goes on. We try to resume, and again at the next key or click, so those listeners must stay |
| **After a pause** | Loops start from the state. Missed sounds are not played later |

### Offline and online

Both ways end in the same `state.events`, so the router is the same. Offline, the whole state is in the page and our own rules must hold back what is hidden (S33 to S39). Online, the server has already removed it.

Online, some things that a sound needs are missing:

| Missing online | Effect | Safe answer |
| --- | --- | --- |
| The landing of a fused circle. Its `areaTick` arrives only if it hits an ally. The same is true offline | A Supernova would land in silence | Use the state: if your team saw the fuse one tick before its end, it lands. Not if the round ended |
| Where an allied shot ended, if nobody sees that point | No knock on stone | The flight fades. No knock |
| The place of a hidden swing. The server sends 0, 0 | A swing in the middle of the arena | S33 drops it. S34 plays the victim |
| Who was hit, if hidden. The server sends -1 | No victim | No hit sound. Offline must do the same |
| Which ability made a shot or a circle, if its caster is hidden | The champion is known, the ability is not | One neutral shot and one neutral circle for each champion |
| A cast that began out of sight | No `castStarted` | The state shows the cast and its time left. Start there (S37) |
| Your own cast at the moment you press | It arrives with the delay of the network, and 6 ticks of buffer | Accept it at first. Playing it early needs a way to take it back |
| Events after a pause come all at once | A burst of old sounds | Drop everything older than 12 ticks, except public cues |

**First offline only.** #495 also keeps effects off online for now. Online keeps today's six sounds until a separate issue builds the answers above. None of them needs a change to the sim or the protocol. A knock where an allied shot ended and exact ability names would need one. That is not proposed.

## Targets, budgets and facts

**Artistic targets.** Thomas accepted the direction of the samples by listening. Not verified: the signatures of the champions without a sample, all levels and times in the game, and that people understand them.

**Proposed budgets.** Limits for building, measured with the first champion:

| | Budget | Why |
| --- | --- | --- |
| Voices | 24 one-shots and 8 loops | In the bot matches it was crowded only 3.4% of the time. The most loops ever was 9 |
| Memory | 4 MB for a champion, 4 MB shared, 28 MB for a match with six different champions | 20 s of mono sound is 3.8 MB in memory |
| Download | 250 KB for a champion, 2.5 MB for everything | The nine realistic champions are 34 MB today |
| Delay, event to speaker | 60 ms on a wired output, of which at most one frame is ours | Later than that, a hit feels loose. Bluetooth adds more, and we cannot change it |
| Garbage | At most 24 bytes for each sound that starts. None in a frame without a start | See below |
| Work in the audio thread | At most 5% of one core with 32 voices | 24 voices took 0.8% to 3.2% |
| Frame time | At most 0.2 ms more at p95 | The effects of #514 already ask for 1 ms |

**The garbage budget is the tight one.** The allocation test has about 100 bytes of room in 30 frames. By our count that is enough in the middle (6 sounds, 90 bytes) and not enough in a full fight (22 sounds, 360 bytes). So the first champion must be measured with the real test. If it fails, sound gets its own small limit (D3). The other way is to mix in an `AudioWorklet`, which starts sounds without new nodes but is much more work.

**Verified.** On 29 December 2026, on an Apple M5 Pro with macOS 26.6.2, in Playwright's Chromium 153 and in Chrome 159, in a test page outside the repo. It proves nothing about other computers or browsers.

| Checked | Result |
| --- | --- |
| WAV, FLAC, M4A and Ogg Opus | Both browsers decode all four, in 2 to 9 ms each for a 2.2 s stereo sound, the first, computed Ground Slam. The first sound comes at the same moment in all four |
| Size of that sound | WAV 413 KB, FLAC 147, M4A 35, Opus 18. In memory always 825 KB |
| Opus adds 648 samples of silence at the end | Loops need fixed loop points |
| 24 voices, and 48 | Chrome 0.8% and 1.5% of one core. Chromium 3.2% and 6.3% |
| 24 voices and a live reverb | Chrome 1.7%, Chromium 4.5% |
| Garbage for each sound | 16 bytes with reused level and place, 48 with three new nodes, 0 as today. Measured with the browser's own counter, not with the repo's test |
| The browser's compressor as limiter | A mix with peaks of +7.3 dB comes out at -0.9 dB. No sample clips |
| Delay the browser reports | 5 ms inside, 24 ms to the speakers |
| The 3v3 sample | Peak -1.1 dB. In mono it loses 0.6 dB. See the [cue sheet](2026-12-29-combat-sound-language/cue-sheet.md#measured) |
| What the server and the page hold back | Run on the real sim: the landing of a fused circle and a hidden swing. The other rows of that table come from reading the code |

**From documents, not tried:** Ogg Opus in Safari, `suspended` and `interrupted` after a lost device, one start for each source.

**Not checked at all:** Firefox, Windows, Linux, phones, Bluetooth, and whether the Chromium of the CI plays every format.

## The first champion: Hargrim

**Why Hargrim:** no other champion tests so much at once. Repeated basic attacks that can miss, a regular circle with EX, a dash, a shield, help for allies and a heavy ultimate. Bass, fatigue and variation are hardest here. Samples 1 to 3 and the 3v3 already show the target.

**What Hargrim does not test:** healing and a long flight. Quillon or Lumeth should be second.

**What the first issue would build:** router, mixer and voices, the shared sounds for you (hit, shield, stun), the public cues as they are, and all of Hargrim. The other eight keep today's hit sound until their turn. Offline only.

### Is it good?

| Question | Test | Good if |
| --- | --- | --- |
| Does it feel right? | Thomas plays three rounds as Hargrim against bots | Thomas accepts it |
| Does it tire? | Two minutes of Maul Swing on a bot | Thomas does not want to turn it off |
| Is it understood? | Someone who has not read this hears 12 single sounds, without a picture | Names harm or help in 11 of 12, and the level in 9 of 12 |
| Do threats get through? | The same person hears three recorded 3v3 fights without a picture. They press a key when something threatens them | 9 of 10 threats within 0.5 s |
| Does it work everywhere? | The two tests again: headphones, laptop speakers, one speaker in mono | At most one more mistake on each |
| Does it betray anything? | A test plays the same fight twice, once with a hidden enemy acting and once without | The mixer's decisions are identical |
| Does it fit #514? | Thomas looks at Ground Slam with picture and sound together | Both feel like one event |

### Is it fast?

| Question | Test | Good if |
| --- | --- | --- |
| Garbage | The repo's heap tests, sandbox and live | Under 580 and 780 bytes, or the limit from D3 |
| Voices | The mixer runs through 240 bot matches | Never over 24 and 8. No own sound or threat stops early in a calm or busy fight |
| Frame time | 3v3 with sound and muted | At most 0.2 ms more at p95 |
| Loading | A slow connection | The match starts at the same moment as without sound |
| Size | A test over the files | Under 250 KB and 4 MB |
| Failures | No audio, a broken file, the device pulled out, 60 s in the background | No console error, no burst of old sounds, sound comes back with the next key |

If a quality test fails, change the sound first, then the level, then the rule. If a speed test fails, take away rooms first, then loops, then versions.

## Not now

Building any of this, sounds for every ability, music, voices, sounds of the arena or the menus, new settings, sounds online beyond today's, changes to the sim, the balance or the protocol, and changes to #514.
