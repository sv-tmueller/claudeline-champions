# Cue sheet

For the samples of the [Combat Sound Language](../2026-12-29-combat-sound-language.md) (#516).

**These are artistic references, not game assets.** They show the direction. Whether a sound is good enough for the game is decided later, in the game.

## Who has listened

Thomas has, on 29 and 30 December 2026, in several rounds. That is why the samples are made of recordings, why the Ground Slam is this large, and why there are no bells.

After the last round some samples changed a little, and nobody has listened to that yet:
- **6:** a low hum under the healing is gone.
- **8, 9 and 10:** Brimwick's fuse, the start of Supernova and the knock for "you hit somebody" are easier to hear in a full fight.

## Origin and permitted use

- **Origin:** 70 recordings from [BigSoundBank](https://bigsoundbank.com) and [OpenGameArt](https://opengameart.org). [`source/recordings.tsv`](source/recordings.tsv) lists each one with its page, licence and checksum. [`source/foley.py`](source/foley.py) cuts, slows down, filters and layers them. Claude Code wrote the scripts for this issue. Only the echo of the court and the three public cues (round start, orb, death) are computed. No AI audio service was used.
- **Licence of the recordings:** CC0 1.0, all of them, as their pages said on 29 and 30 December 2026. CC0 allows any use, also in a game that is sold and in a public repo. Nobody has to be credited.
- **No voices:** Lumeth's breath is a recording of somebody who blows on their hand. Skerrow's whisper is the cloth of a coat through filters.
- **Permitted use of the samples:** the same as the rest of this repo, see the [README](../../../../README.md#license). The project may use, change and replace them freely.
- **Make them again:** `python3 source/mix.py <folder> <recordings>` on macOS with Python 3 and numpy. The recordings are not in this repo (122 MB), see [`source/recordings.py`](source/recordings.py). The script writes the ten files as WAV and the two tables below as `tables.md`. The M4A files here are those WAV files, encoded with `afconvert -f m4af -d aac -b 192000 -q 127 -s 0`.
- **Format:** M4A (AAC, 192 kbit/s, 48 kHz, stereo). A common format that browsers, QuickTime and VLC play.

## The nine single samples

You are the caster in all of them except 6, where you are healed. Times are in seconds from the start of the file. A tick is 1/60 s.

| File | Length | What you hear, and when |
| --- | --- | --- |
| [01 Maul Swing](01-hargrim-maul-swing.m4a) | 4.8 | Six swings, one every 36 ticks, from 0.20. The first misses: only air. The other five hit 9 ticks after they start, at 0.95, 1.55, 2.15, 2.75 and 3.35. Four versions of the swing and four of the hit take turns, so no two in a row are the same |
| [02 Ground Slam](02-hargrim-ground-slam.m4a) | 3.4 | Windup 0.20. Hit 0.60: iron on stone, the slab breaks, rubble settles for almost 2 s |
| [03 Ground Slam EX](03-hargrim-ground-slam-ex.m4a) | 3.8 | The same windup at 0.20. Hit 0.60: the same slam, with a ringing iron line and a longer fall of rubble |
| [04 Lance](04-quillon-lance.m4a) | 3.4 | Buildup 0.20 over 36 ticks, four cracks of ice, each higher. Release 0.80. Flight over 12 m to the right for 29 ticks. Hit 1.28 |
| [05 Lance, interrupted](05-quillon-lance-interrupted.m4a) | 1.8 | The same buildup at 0.20. A stun cuts it off at 0.53, after 20 of 36 ticks. The glass cracks and sinks. No release, no flight, no hit |
| [06 Soothing Surge](06-lumeth-soothing-surge.m4a) | 4.4 | Lumeth stands 8 m to the left. Windup 0.20, release 0.50, flight to you, heal 1.00, then the first two of six soft pulses at 1.50 and 2.00 |
| [07 Vanish Step](07-skerrow-vanish-step.m4a) | 2.2 | Gone on the left at 0.20, there on the right at 0.29. The sim moves Skerrow in one tick. The second beat comes 90 ms later on purpose, so that you hear a direction |
| [08 Firecracker](08-brimwick-firecracker.m4a) | 3.2 | Fuse 0.20. Bang 0.60, then crackle |
| [09 Supernova](09-ysmeer-supernova.m4a) | 7.6 | Windup 0.20. The fuse starts at 0.60 and rises for 90 ticks, with six deep beats that count it down. Landing 2.10, its echo 0.37 later |

## The crowded 3v3

[10 A crowded 3v3](10-crowded-3v3.m4a), 23.4 s, in stereo. Listen to it with headphones first.

**You are Hargrim.** Quillon and Lumeth are with you, on your left. Skerrow, Brimwick and Ysmeer are against you.

| Time | Listen for |
| --- | --- |
| 0.4 to 5 | The round starts. Your first swing misses. Then basic attacks from all six |
| 3.8 | Brimwick's fuse on the right, and the bang on you at 4.2. Everything else steps back for a moment |
| 5.4 | Quillon starts Lance and is stunned at 5.57. The Lance never comes. The Flash Powder that stuns covers most of the break. Sample 5 has it alone |
| 6.2 to 7.1 | Your Ground Slam. Then Skerrow vanishes to the right |
| 8.4 | Lumeth heals you, warm and rising, with six soft pulses after it |
| 10.4 to 12.1 | Skerrow swings three times behind a pillar. **You hear nothing of it**, because your team does not see it |
| 13.2 to 15.7 | The peak: allies and enemies at the same time. Lance, Supernova's fuse around you, your Ground Slam EX, Firecracker, Supernova, stun |
| 17.4 | The orb warning in the quiet afterwards |
| 20.4 | Skerrow dies |

### How the fight was made

It is a real match of the sim (`packages/sim` at commit 52dcffe) on Quarry Court. A script outside the repo played all six champions by inputs. [`source/fight.json`](source/fight.json) holds its events, with the tick, the place and what your team saw.

Staged by hand, so that all this fits into 22 seconds:
- The six champions were put in their places when the round started, with energy ready.
- Skerrow had more health than the kit gives, so that Skerrow lived until the end.

Everything after that came from the sim: every hit, heal, stun, shield and death, and when it happened.

Where the mix differs from the rules:
- Every sound has four versions. S20 asks for fewer in the game, to save memory.
- One bass sound does not push down the one before it (S14).
- The room is computed for each sound. In the game it would be a layer of the file.
- The sounds are stereo. The memory budget counts mono sounds, which are a little narrower.

### Measured

| | Stereo | Mono |
| --- | --- | --- |
| Loudest 0.4 s | -10.9 LUFS | -11.5 LUFS |
| Whole file | -18.4 LUFS | -18.8 LUFS |

- Highest peak: -1.1 dB, or -0.2 dB after encoding. Nothing clips. The limiter turned the mix down by at most 4.2 dB.
- 147 sounds, and at most 13 voices at once.
- **Ringing:** a ringing note leads the sound in 17% of the time. With the bells of an earlier round it was 30%.
- **Do the important sounds stand out?** For each one, a script compared it with everything else in the same 0.2 s, in the narrow band where it stands out most. It did so for headphones, for small speakers without anything under 300 Hz, and for mono. Basic attacks were not checked.

| Sound | Louder than the rest by |
| --- | --- |
| All other sounds that were checked: windups and hits of bigger abilities, heals, shield, public sounds | About 6 dB or more |
| "You hit somebody" with Ground Slam, and with Ground Slam EX | 10 dB and 6 dB |
| Supernova's windup, and the Firecracker windup at 14.93 | 3 to 6 dB, and 4 dB |
| Your stun, under the Supernova that causes it | 3 dB |
| "Your shield takes it" at 14.27, and at 13.25 | 4 dB, and 0 dB: as loud as the rest, so just audible at best |
| "Your body takes it" | 4 dB or more, but not at 4.22, 4.87, 15.33, 15.63 and 15.97. There the blow that causes it covers it on small speakers, and says the same |

This shows that a sound is there to be heard. It does not show that a person understands it.

### Every sound

- **Counts as:** whose sound it is for the mixer (rules S26 to S30). "Enemy, threat" keeps its full level.
- **Level:** the loudest 0.4 s of the sound without its room, before the limiter and the final 2 dB lift.
- **Pan:** L or R, from 0 (middle) to 70 (the most we use).
- **Time:** the file starts 24 ticks before the round, so time = (tick + 24) / 60.

| Time (s) | Tick | Sim event | Who | Sound | Counts as | Level (LUFS) | Pan | Decision |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0.40 | 0 | `roundStarted` | All | Round start | Everyone | -21 | centre | today's sound, same for everyone, never panned |
| 1.40 | 60 | `castStarted` | Hargrim | Maul Swing, swing | You | -31 | centre | loudest when it lands |
| 2.07 | 100 | `castStarted` | Hargrim | Maul Swing, swing | You | -31 | centre | loudest when it lands |
| 2.22 | 109 | `meleeArc, damage` | Hargrim | Maul Swing, hit | You | -26 | centre |  |
| 2.27 | 112 | `castStarted` | Skerrow | Twin Cut, swing | Enemy, threat | -31 | R 13 | loudest when it lands |
| 2.37 | 118 | `meleeArc, damage` | Skerrow | Twin Cut, hit | Enemy, threat | -26 | R 13 |  |
| 2.37 | 118 | `damage` | Hargrim | Your body takes it | You | -25 | centre |  |
| 2.67 | 136 | `castFired` | Ysmeer | Starbolt, release | Enemy | -39 | R 67 |  |
| 2.77 | 142 | `castStarted` | Hargrim | Maul Swing, swing | You | -32 | centre | loudest when it lands; repeated, so quieter |
| 2.90 | 150 | `castStarted` | Skerrow | Twin Cut, swing | Enemy, threat | -31 | R 13 | loudest when it lands |
| 2.92 | 151 | `meleeArc, damage` | Hargrim | Maul Swing, hit | You | -26 | centre |  |
| 3.00 | 156 | `meleeArc, damage` | Skerrow | Twin Cut, hit | Enemy, threat | -26 | R 13 |  |
| 3.00 | 156 | `damage` | Hargrim | Your body takes it | You | -25 | centre |  |
| 3.05 | 159 | `castFired` | Brimwick | Spark, release | Enemy | -35 | R 37 |  |
| 3.17 | 166 | `castFired` | Quillon | Rod Bolt, release | Ally | -37 | L 14 |  |
| 3.33 | 176 | `castFired` | Lumeth | Mend Bolt, release | Ally | -37 | L 24 |  |
| 3.38 | 179 | `projectileHit` | Brimwick | Spark, hit | Enemy, threat | -26 | R 4 |  |
| 3.38 | 179 | `damage` | Hargrim | Your body takes it | You | -25 | centre |  |
| 3.40 | 180 | `projectileHit` | Quillon | Rod Bolt, hit | Ally | -34 | R 10 |  |
| 3.45 | 183 | `castStarted` | Hargrim | Maul Swing, swing | You | -33 | centre | loudest when it lands; repeated, so quieter |
| 3.53 | 188 | `heal` | Hargrim | Mend Bolt, heals you | You | -25 | centre |  |
| 3.60 | 192 | `meleeArc, damage` | Hargrim | Maul Swing, hit | You | -27 | centre | repeated, so quieter |
| 3.67 | 196 | `castStarted` | Skerrow | Twin Cut, swing | Enemy, threat | -31 | R 13 | loudest when it lands |
| 3.77 | 202 | `meleeArc, damage` | Skerrow | Twin Cut, hit | Enemy, threat | -26 | R 13 |  |
| 3.77 | 202 | `damage` | Hargrim | Your body takes it | You | -25 | centre |  |
| 3.82 | 205 | `castStarted` | Brimwick | Firecracker, windup | Enemy, threat | -24 | R 37 |  |
| 3.92 | 211 | `castFired` | Quillon | Rod Bolt, release | Ally | -37 | L 14 |  |
| 4.15 | 225 | `projectileHit` | Quillon | Rod Bolt, hit | Ally | -34 | R 10 |  |
| 4.17 | 226 | `castStarted` | Hargrim | Maul Swing, swing | You | -33 | centre | loudest when it lands; repeated, so quieter |
| 4.22 | 229 | `areaTick` | Brimwick | Firecracker, hit | Enemy, threat | -20 | centre | pushes the rest down |
| 4.22 | 229 | `damage` | Hargrim | Your body takes it | You | -25 | centre |  |
| 4.32 | 235 | `meleeArc, damage` | Hargrim | Maul Swing, hit | You | -28 | centre | repeated, so quieter |
| 4.43 | 242 | `castFired` | Lumeth | Mend Bolt, release | Ally | -37 | L 24 |  |
| 4.63 | 254 | `heal` | Hargrim | Mend Bolt, heals you | You | -25 | centre |  |
| 4.67 | 256 | `castFired` | Ysmeer | Starbolt, release | Enemy | -39 | R 67 |  |
| 4.77 | 262 | `castStarted` | Skerrow | Twin Cut, swing | Enemy, threat | -31 | R 13 | loudest when it lands |
| 4.87 | 268 | `meleeArc, damage` | Skerrow | Twin Cut, hit | Enemy, threat | -26 | R 13 |  |
| 4.87 | 268 | `damage` | Hargrim | Your body takes it | You | -25 | centre |  |
| 5.22 | 289 | `castFired` | Brimwick | Flash Powder, release | Enemy | -35 | R 37 |  |
| 5.40 | 300 | `castStarted` | Quillon | Lance, windup | Ally | -37 | L 14 | cut off after 10 of 36 ticks |
| 5.57 | 310 | `castInterrupted` | Quillon | Lance, interrupted | Ally | -35 | L 14 | no release, no flight, no hit follows |
| 5.57 | 310 | `projectileHit` | Brimwick | Flash Powder, hit | Enemy | -25 | L 9 |  |
| 6.15 | 345 | `castStarted` | Hargrim | Ground Slam, windup | You | -28 | centre |  |
| 6.55 | 369 | `areaTick` | Hargrim | Ground Slam, hit | You | -20 | R 13 |  |
| 6.55 | 369 | `damage` | Skerrow | You hit somebody | You | -21 | R 13 | only for a target you see; 8 ticks late, so that the slam does not cover it |
| 7.07 | 400 | `teleport` | Skerrow | Vanish Step, leaves | Enemy | -27 | R 13 | both ends were seen |
| 7.07 | 400 | `teleport` | Skerrow | Vanish Step, arrives | Enemy | -29 | R 33 | second beat, 90 ms later |
| 7.90 | 450 | `castStarted` | Lumeth | Soothing Surge, windup | Ally | -37 | L 24 |  |
| 8.20 | 468 | `castFired` | Lumeth | Soothing Surge, release | Ally | -33 | L 24 |  |
| 8.20 | 468 | `projectile seen` | Lumeth | Soothing Surge, in flight | Ally | moves | moves | 14 ticks, moves with the shot |
| 8.43 | 482 | `heal` | Hargrim | Soothing Surge, heals you | You | -22 | centre |  |
| 8.93 | 512 | `heal` | Hargrim | Healing over time, pulse | You | -36 | centre |  |
| 8.98 | 515 | `castStarted` | Brimwick | Firecracker, windup | Enemy, threat | -24 | R 37 |  |
| 9.38 | 539 | `areaTick` | Brimwick | Firecracker, hit | Enemy | -25 | L 11 |  |
| 9.43 | 542 | `heal` | Hargrim | Healing over time, pulse | You | -36 | centre |  |
| 9.83 | 566 | `castFired` | Ysmeer | Starbolt, release | Enemy | -39 | R 67 |  |
| 9.93 | 572 | `heal` | Hargrim | Healing over time, pulse | You | -37 | centre | repeated, so quieter |
| 10.08 | 581 | `castFired` | Lumeth | Mend Bolt, release | Ally | -37 | L 24 |  |
| 10.28 | 593 | `heal` | Hargrim | Mend Bolt, heals you | You | -25 | centre |  |
| 10.33 | 596 | `castFired` | Quillon | Rod Bolt, release | Ally | -37 | L 14 |  |
| 10.43 | 602 | `heal` | Hargrim | Healing over time, pulse | You | -38 | centre | repeated, so quieter |
| 10.72 | 619 | `projectileHit` | Quillon | Rod Bolt, hit | Ally | -37 | R 33 |  |
| 10.93 | 632 | `heal` | Hargrim | Healing over time, pulse | You | -39 | centre | repeated, so quieter |
| 11.07 | 640 | `castFired` | Hargrim | Iron Hide, shield up | You | -23 | centre |  |
| 11.43 | 662 | `heal` | Hargrim | Healing over time, pulse | You | -39 | centre | repeated, so quieter |
| 11.68 | 677 | `castFired` | Brimwick | Spark, release | Enemy | -35 | R 37 |  |
| 12.00 | 696 | `castFired` | Ysmeer | Starbolt, release | Enemy | -39 | R 67 |  |
| 12.02 | 697 | `projectileHit` | Brimwick | Spark, hit | Enemy, threat | -26 | R 4 |  |
| 12.02 | 697 | `shieldAbsorbed` | Hargrim | Your shield takes it | You | -25 | centre |  |
| 13.15 | 765 | `castStarted` | Skerrow | Twin Cut, swing | Enemy, threat | -31 | L 3 | loudest when it lands |
| 13.23 | 770 | `castStarted` | Hargrim | Maul Swing, swing | You | -31 | centre | loudest when it lands |
| 13.25 | 771 | `meleeArc, damage` | Skerrow | Twin Cut, hit | Enemy, threat | -26 | L 3 |  |
| 13.25 | 771 | `shieldAbsorbed` | Hargrim | Your shield takes it | You | -25 | centre |  |
| 13.38 | 779 | `meleeArc, damage` | Hargrim | Maul Swing, hit | You | -26 | centre |  |
| 13.43 | 782 | `castStarted` | Quillon | Lance, windup | Ally | -37 | L 14 |  |
| 13.65 | 795 | `castStarted` | Skerrow | Twin Cut, swing | Enemy, threat | -31 | L 3 | loudest when it lands |
| 13.73 | 800 | `castStarted` | Ysmeer | Supernova, windup | Enemy, threat | -25 | R 67 |  |
| 13.75 | 801 | `meleeArc, damage` | Skerrow | Twin Cut, hit | Enemy, threat | -26 | L 3 |  |
| 13.75 | 801 | `shieldAbsorbed` | Hargrim | Your shield takes it | You | -25 | centre |  |
| 13.83 | 806 | `castStarted` | Hargrim | Maul Swing, swing | You | -31 | centre | loudest when it lands |
| 13.98 | 815 | `meleeArc, damage` | Hargrim | Maul Swing, hit | You | -26 | centre |  |
| 14.03 | 818 | `castFired` | Quillon | Lance, release | Ally | -33 | L 14 |  |
| 14.03 | 818 | `projectile seen` | Quillon | Lance, in flight | Ally | moves | moves | 11 ticks, moves with the shot |
| 14.13 | 824 | `areaSpawned` | Ysmeer | Supernova, fuse | Enemy, threat | -20 | R 4 | you stand inside: a threat |
| 14.17 | 826 | `castStarted` | Skerrow | Twin Cut, swing | Enemy, threat | -31 | L 3 | loudest when it lands |
| 14.17 | 826 | `castFired` | Lumeth | Mend Bolt, release | Ally | -37 | L 24 |  |
| 14.22 | 829 | `projectileHit` | Quillon | Lance, hit | Ally | -28 | L 4 |  |
| 14.27 | 832 | `meleeArc, damage` | Skerrow | Twin Cut, hit | Enemy, threat | -26 | L 3 |  |
| 14.27 | 832 | `shieldAbsorbed` | Hargrim | Your shield takes it | You | -25 | centre |  |
| 14.33 | 836 | `castStarted` | Hargrim | Ground Slam, windup | You | -28 | centre | an EX windup sounds like the regular one |
| 14.37 | 838 | `heal` | Hargrim | Mend Bolt, heals you | You | -25 | centre |  |
| 14.58 | 851 | `castFired` | Ysmeer | Starbolt, release | Enemy | -39 | R 67 |  |
| 14.67 | 856 | `castFired` | Quillon | Rod Bolt, release | Ally | -37 | L 14 |  |
| 14.70 | 858 | `castStarted` | Lumeth | Soothing Surge, windup | Ally | -37 | L 24 |  |
| 14.73 | 860 | `areaTick` | Hargrim | Ground Slam EX, hit | You | -18 | L 4 |  |
| 14.73 | 860 | `damage` | Skerrow | You hit somebody | You | -21 | L 3 | only for a target you see; 8 ticks late, so that the slam does not cover it |
| 14.88 | 869 | `projectileHit` | Quillon | Rod Bolt, hit | Ally | -34 | L 5 |  |
| 14.93 | 872 | `castStarted` | Brimwick | Firecracker, windup | Enemy, threat | -24 | R 37 |  |
| 15.00 | 876 | `castFired` | Lumeth | Soothing Surge, release | Ally | -33 | L 24 |  |
| 15.00 | 876 | `projectile seen` | Lumeth | Soothing Surge, in flight | Ally | moves | moves | 14 ticks, moves with the shot |
| 15.07 | 880 | `castStarted` | Hargrim | Maul Swing, swing | You | -32 | centre | loudest when it lands; repeated, so quieter |
| 15.22 | 889 | `meleeArc, damage` | Hargrim | Maul Swing, hit | You | -27 | centre | repeated, so quieter |
| 15.23 | 890 | `castStarted` | Skerrow | Twin Cut, swing | Enemy, threat | -31 | L 3 | loudest when it lands |
| 15.23 | 890 | `castFired` | Quillon | Rod Bolt, release | Ally | -37 | L 14 |  |
| 15.33 | 896 | `meleeArc, damage` | Skerrow | Twin Cut, hit | Enemy, threat | -26 | L 3 |  |
| 15.33 | 896 | `damage` | Hargrim | Your body takes it | You | -25 | centre |  |
| 15.33 | 896 | `areaTick` | Brimwick | Firecracker, hit | Enemy | -25 | L 11 | busy (12 voices), so without its tail |
| 15.45 | 903 | `projectileHit` | Quillon | Rod Bolt, hit | Ally | -34 | L 5 |  |
| 15.63 | 914 | `areaTick` | Ysmeer | Supernova, hit | Enemy, threat | -14 | R 4 | pushes the rest down |
| 15.63 | 914 | `damage` | Hargrim | Your body takes it | You | -25 | centre |  |
| 15.63 | 914 | `statusApplied` | Hargrim | You are stunned | You | -19 | centre | starts 4 ticks late, after the edge of the blow; pushes the rest down |
| 15.63 | 914 | `castFired` | Brimwick | Spark, release | Enemy | -35 | R 37 |  |
| 15.73 | 920 | `heal` | Hargrim | Healing over time, pulse | You | -36 | centre |  |
| 15.97 | 934 | `projectileHit` | Brimwick | Spark, hit | Enemy, threat | -26 | R 4 |  |
| 15.97 | 934 | `damage` | Hargrim | Your body takes it | You | -25 | centre |  |
| 16.23 | 950 | `heal` | Hargrim | Healing over time, pulse | You | -36 | centre |  |
| 16.73 | 980 | `heal` | Hargrim | Healing over time, pulse | You | -37 | centre | repeated, so quieter |
| 17.23 | 1010 | `heal` | Hargrim | Healing over time, pulse | You | -38 | centre | repeated, so quieter |
| 17.42 | 1021 | `orbSpawn` | All | Orb warning | Everyone | -21 | centre | today's sound, same for everyone, never panned |
| 17.73 | 1040 | `heal` | Hargrim | Healing over time, pulse | You | -39 | centre | repeated, so quieter |
| 18.20 | 1068 | `castFired` | Lumeth | Mend Bolt, release | Ally | -37 | L 24 |  |
| 18.23 | 1070 | `heal` | Hargrim | Healing over time, pulse | You | -39 | centre | repeated, so quieter |
| 18.40 | 1080 | `heal` | Hargrim | Mend Bolt, heals you | You | -25 | centre |  |
| 18.67 | 1096 | `castFired` | Quillon | Rod Bolt, release | Ally | -37 | L 14 |  |
| 18.73 | 1100 | `castStarted` | Skerrow | Twin Cut, swing | Enemy, threat | -31 | L 3 | loudest when it lands |
| 18.83 | 1106 | `meleeArc, damage` | Skerrow | Twin Cut, hit | Enemy, threat | -26 | L 3 |  |
| 18.83 | 1106 | `damage` | Hargrim | Your body takes it | You | -25 | centre |  |
| 18.88 | 1109 | `projectileHit` | Quillon | Rod Bolt, hit | Ally | -34 | L 5 |  |
| 18.93 | 1112 | `castStarted` | Hargrim | Maul Swing, swing | You | -31 | centre | loudest when it lands |
| 19.08 | 1121 | `meleeArc, damage` | Hargrim | Maul Swing, hit | You | -26 | centre |  |
| 19.23 | 1130 | `castStarted` | Skerrow | Twin Cut, swing | Enemy, threat | -31 | L 3 | loudest when it lands |
| 19.33 | 1136 | `meleeArc, damage` | Skerrow | Twin Cut, hit | Enemy, threat | -26 | L 3 |  |
| 19.33 | 1136 | `damage` | Hargrim | Your body takes it | You | -25 | centre |  |
| 19.37 | 1138 | `castFired` | Quillon | Rod Bolt, release | Ally | -37 | L 14 |  |
| 19.58 | 1151 | `projectileHit` | Quillon | Rod Bolt, hit | Ally | -34 | L 5 |  |
| 19.60 | 1152 | `castStarted` | Hargrim | Maul Swing, swing | You | -31 | centre | loudest when it lands |
| 19.75 | 1161 | `meleeArc, damage` | Hargrim | Maul Swing, hit | You | -26 | centre |  |
| 19.90 | 1170 | `castStarted` | Lumeth | Soothing Surge, windup | Ally | -37 | L 24 |  |
| 20.20 | 1188 | `castFired` | Lumeth | Soothing Surge, release | Ally | -33 | L 24 |  |
| 20.20 | 1188 | `projectile seen` | Lumeth | Soothing Surge, in flight | Ally | moves | moves | 14 ticks, moves with the shot |
| 20.27 | 1192 | `castStarted` | Hargrim | Maul Swing, swing | You | -32 | centre | loudest when it lands; repeated, so quieter |
| 20.42 | 1201 | `death` | Skerrow | Death | Everyone | -21 | centre | today's sound, same for everyone, never panned |
| 20.42 | 1201 | `meleeArc, damage` | Hargrim | Maul Swing, hit | You | -27 | centre | repeated, so quieter |
| 20.43 | 1202 | `heal` | Hargrim | Soothing Surge, heals you | You | -22 | centre |  |
| 20.93 | 1232 | `heal` | Hargrim | Healing over time, pulse | You | -36 | centre |  |
| 21.43 | 1262 | `heal` | Hargrim | Healing over time, pulse | You | -36 | centre |  |
| 21.93 | 1292 | `heal` | Hargrim | Healing over time, pulse | You | -37 | centre | repeated, so quieter |

### What you do not hear

These events are in the sim. Your team does not see them, so the mixer never gets them.

| Time (s) | Tick | What happens | Why nobody hears it |
| --- | --- | --- | --- |
| 10.40 | 600 | Skerrow winds up Twin Cut behind the pillar | Team A does not see it (`delivered` is false) |
| 10.50 | 606 | Skerrow swings Twin Cut behind the pillar | Team A does not see it (`delivered` is false) |
| 10.90 | 630 | Skerrow winds up Twin Cut behind the pillar | Team A does not see it (`delivered` is false) |
| 11.00 | 636 | Skerrow swings Twin Cut behind the pillar | Team A does not see it (`delivered` is false) |
| 11.40 | 660 | Skerrow winds up Twin Cut behind the pillar | Team A does not see it (`delivered` is false) |
| 11.50 | 666 | Skerrow swings Twin Cut behind the pillar | Team A does not see it (`delivered` is false) |
| 12.07 | 700 | Skerrow starts Lunge behind the pillar | Team A does not see it (`delivered` is false) |
