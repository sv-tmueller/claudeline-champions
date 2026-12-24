# Arena Size Test

A throwaway build that answers one question: **is the arena too small, or does the round start too abruptly?** Thomas approved this design on 2026-12-24, and asked for a way to review it although it is built on the server.

**Why now:** the three realistic courts are made for 30 × 20 m. If the size changes, they must be rebuilt and reviewed again, so the size should be settled before the `realistic-arenas` milestone starts.

## What I found
- **Only round 1 has a countdown.** From round 2 on, champions are put back at their spawns and the round is already running. That alone can feel like "enemies are in reach within a second".
- **The numbers match the feeling.** Teams start 24 m apart and ranged basic shots reach up to 14 m. If both sides walk at each other, that takes 0.9 s.
- **A bigger arena also moves the camera.** At the default zoom, a 42 × 28 m arena is seen from 25% further away, so champions look smaller. The test has to cancel that out.

## The four versions

| | Size | Countdown before every round | Teams start apart | In reach of a 14 m shot | Walk to a standing target |
| --- | --- | --- | ---: | ---: | ---: |
| 1 | 30 × 20 m, today | no | 24 m | 0.9 s | 3.8 s |
| 2 | 30 × 20 m | yes | 24 m | 0.9 s | 3.8 s |
| 3 | 36 × 24 m | yes | 29 m | 1.4 s | 4.7 s |
| 4 | 42 × 28 m | yes | 34 m | 1.8 s | 5.6 s |

Calculated from the kits and the walking speed of 5.5 m/s. "In reach" assumes both sides walk at each other; the last column is the way into melee range.

Version 2 separates the start from the size. Version 3 is there so that "42 is too big" does not need a second test.

## Approaches
- **Chosen: four versions of Arena 1 behind one start page.** Arena 1 has the most open lanes, so the problem is strongest there.
- **Rejected: all three arenas in every size.** Three times the layouts for the same answer.
- **Rejected: stretching the realistic courts.** The blocks would stretch too, and the looks would sway the judgement.
- **Not tested: shorter ranges or slower champions.** That also buys time, but it changes all nine kits.

## Design
- **Start page:** four buttons, and a choice of champion and of 2v2 or 3v3. It suggests Hargrim and Quillon, one close-range and one ranged.
- **Same look in all four:** plain blocks drawn from the layout and the classic champions. There is no Blender on the server, and version 1 must not win or lose by its looks.
- **Same view in all four:** the start zoom is 0.40, 0.40, 0.30 and 0.24, which is the same camera distance. The wheel works as usual.
- **Countdown:** after today's 3 s pause, champions stand at their spawns for 3 s with a large 3, 2, 1. They can aim, but not move or cast, as before round 1 today.
- **Unchanged:** champions, bots, fog, orb, round time. The sudden death ring starts at 18, 21.6 and 25.2 m and still ends at 3 m after 30 s.
- **Bot comparison:** all 36 pairings in 2v2 on the three sizes with today's rules, 1,008 matches a size. It shows whether more distance hurts Hargrim, Skerrow and Durnhal further. About 6 points either way per champion are noise, and it does not replace the balance report.

## Layouts
Both keep the idea of Arena 1: a centre pillar, a wall in front of each spawn, low blocks to the north. Corner pillars are added, and version 4 also gets two small pillars beside the centre. `±x` means one on each side. The orb stays at (0, 2.5).

| | 36 × 24 m | 42 × 28 m |
| --- | --- | --- |
| Spawns | ±14.5, at y 2, -2, 0 | ±17, at y 2, -2, 0 |
| Centre pillar | (0, 0) r 1.5 | (0, 0) r 1.5 |
| Spawn walls | (±10.5, 0) 1 × 3.5 | (±13, 0) 1 × 4 |
| Low blocks | (±7, 6) 3.5 × 1 | (±8, 7) 4 × 1 |
| South pillars | (±6, -6) r 1.1 | (±7, -7) r 1.2 |
| North and south walls | (0, ±8.5) 4.5 × 1 | (0, ±10) 5 × 1 |
| Corner pillars | (±12.5, ±7.5) r 1 | (±14.5, ±8.5) r 1.2 |
| Pillars beside the centre | none | (±6.5, 2.5) r 0.8 |
| Cover | 5.8% | 5.5% (today 5.6%) |

Checked with the rules in `tools/blender/test_arena_principles.py`: both break only the rule that teams start 20 to 26 m apart, which this test is about.

## Done means
- [ ] All four versions start from the page in Thomas's browser and play a whole match in 2v2 and 3v3.
- [x] Version 1 plays like today's Arena 1, apart from the plain blocks.
- [x] The bot comparison is written up in one table.
- [x] Thomas has picked a version, or none. **He picked version 4 (42 × 28 m with a countdown before every round): "feeling way better".**

## Bot comparison, result
2v2, normal bots, 1,008 matches a size, 224 per champion. Win rates in percent.

| | 30 × 20 m | 36 × 24 m | 42 × 28 m |
| --- | ---: | ---: | ---: |
| Hargrim | 12.5 | 12.1 | 10.3 |
| Skerrow | 19.2 | 18.3 | 17.4 |
| Durnhal | 15.6 | 11.6 | 12.9 |
| Brimwick | 52.7 | 48.7 | 55.8 |
| Ondrel | 52.7 | 50.4 | 52.7 |
| Wrenna | 70.5 | 75.4 | 75.0 |
| Ysmeer | 67.0 | 72.8 | 70.5 |
| Quillon | 73.2 | 71.0 | 70.5 |
| Lumeth | 86.6 | 89.7 | 84.8 |
| First hit after | 2.1 s | 2.6 s | 3.3 s |
| Round length, mean | 20.9 s | 22.3 s | 26.5 s |
| Rounds that reach sudden death | 2.3% | 2.9% | 6.5% |

The three close-range champions lose slightly more in the bigger arenas (15.8, 14.0 and 13.5 on average), but the difference is within the noise. The size neither causes nor fixes the balance problem. The bot matches have no countdown between rounds.

## What the answer leads to
- **Version 2 is enough:** the size stays, the courts stay valid, and the countdown becomes a small plan of its own.
- **Version 3 or 4:** a new milestone for the size of all three arenas. The `realistic-arenas` design changes before it starts, the courts are rebuilt on the Mac, and the balance run waits for the new size.
- **None:** the size stays, and we look at ranges and speed instead.

## How it is built
On a branch `spike/arena-size` from `dev`, in its own worktree. It is never merged, so it gets no plan, review or new tests. Delivered as one self-contained HTML file, `claudeline-alpha-assessment/Arena-Size-Test/Arena-Size-Test.html`, that opens with a double-click. That replaces the zip and `play.py`, because it needs no server. It can also become a private page on claude.ai once Thomas shares the folder with the session. Whatever Thomas picks is built again properly.

## Not now
Online play, realistic graphics, Arena 2 and 3, new sounds, rule changes, balance changes.
