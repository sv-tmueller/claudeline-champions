# Larger arenas, playtest

One session on the Mac covers the larger arenas, the new menus and play with friends.

## Start
In the game's folder, on `dev` after this milestone is in it: `git pull`, `npm ci`, `npm run dev` (Node 22.15 or later). Open http://127.0.0.1:5173, "Play against bots". Or start a match at once, with Hargrim in 2v2 against normal bots:

- Quarry Court: http://127.0.0.1:5173/?arena=quarry
- The Lockworks: http://127.0.0.1:5173/?arena=lockworks
- The Meridian: http://127.0.0.1:5173/?arena=meridian

With a second player: stop that, `npm run online`, and follow [Play with friends](online-with-friends.md). Whoever creates the room picks the arena.

## What is new
- Three arenas of 42 x 28 m instead of 30 x 20 m, in this order, with Quarry Court first. The old three are gone from the menus.
- Every round starts with 3, 2, 1. You can aim, but not move or cast, and you see where the enemies stand.
- At the start your champion is as big on screen as before. A zoom you had saved is converted once, so it looks the same.

## Questions
1. **Way to the first fight.** Play each arena. The bots' first hit comes after about 3 s instead of 2. Does the walk feel long?
2. **Countdown and rounds.** Is 3, 2, 1 too long or too short? Is a round too long, above all on Quarry Court?
3. **The Lockworks, the orb.** When the orb comes up in the open centre, try to take it. The nearest cover is 6.5 m away, and 78% of the floor within 14 m sees the orb. Too exposed? The ready change moves the two walls from x -7 and 7 to -5.5 and 5.5: cover 5.0 m, seen from 68%.
4. **The Meridian, between your spawn and the divider.** Fight there with a ranged champion against you. From 9.9% of the floor it takes over a second to reach cover (4.3% on the old arena). Too open? The ready change adds a pillar of radius 0.8 at x -10.5 and 10.5 on the middle line: 2.0%.
5. **Mouse wheel.** One step moves the camera about 3 m instead of 1.8 m. Too coarse?
6. **While you are dead** you see the whole arena. Can you still follow the fight?
7. **Bots at the start.** Do they sometimes stand at their spawns for some seconds, or walk back there? How long, on which arena?
8. **Cover.** Is there an arena where you never know where to hide, or one where you hide too much?

A yes to question 3 or 4 means one changed layout file and one new simple model from the Mac, not a new plan.

## Also in this session
- Menus: "Try it" at the end of [the last menu plan](superpowers/plans/2026-12-26-menu-proof.md).
- Online: "Try" in [Play with friends](online-with-friends.md).

## What the bots did
| 2 against 2, old arena then new | Quarry Court | The Lockworks | The Meridian |
| --- | ---: | ---: | ---: |
| First hit after | 2.1, 3.3 s | 1.9, 3.0 s | 2.1, 3.0 s |
| Round, on average | 20.8, 26.7 s | 20.8, 24.6 s | 18.8, 20.8 s |
| Longest round | 124, 120 s | 123, 121 s | 122, 117 s |
| Rounds that reach the closing ring | 2.1, 6.6% | 2.9, 4.8% | 1.0, 0.8% |
| Drawn rounds, of about 3,500 | 11, 2 | 11, 13 | 2, 4 |
| Matches won by the west team | 49.7, 50.0% | 50.7, 50.0% | 49.2, 50.2% |

| 3 against 3, new | Quarry Court | The Lockworks | The Meridian |
| --- | ---: | ---: | ---: |
| First hit after | 3.2 s | 3.0 s | 2.9 s |
| Round, on average | 30.8 s | 29.6 s | 25.9 s |
| Longest round | 123 s | 125 s | 120 s |
| Rounds that reach the closing ring | 7.1% | 5.2% | 1.7% |
| Drawn rounds, of about 10,700 | 9 | 14 | 15 |
| Matches won by the west team | 51.7% | 49.4% | 50.8% |

1,008 matches per arena in 2 against 2 (the west share is right to about 3 points) and 3,024 in 3 against 3 (about 2 points). Every match finished, and no side is clearly ahead.

Normal bots with random champions against each other. **The bots play without the countdown** and see only what their team sees. Measured on commit 10dd6cb; the game and the bots have not changed since.

## Not verified
- Nothing here was tried on a Mac or with a second computer. The addresses were opened on a Linux server in a browser without a screen.
- Nobody has played The Lockworks or The Meridian at this size.
- A real graphics card and a slow network.
