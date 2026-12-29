# Realistic champions, offline playtest

Open `/?graphics=realistic` to draw every champion with its realistic look, and pick any of the nine. `?scene=sandbox&champion=wrenna&graphics=realistic` plays one in the developer build. Without the parameter everything is classic. Online matches are always classic.

Pictures and measurements are in `claudeline-alpha-assessment/Realistic-Champions-Review/`, outside Git: a sheet per champion (`sheet-<id>.png`), `nine-comparison.png`, `match-<setup>-<view>.png`, `frames.json`, `measurements/`, and an `exception-*` picture for each exception, the four teleports drawn without a blend among them. The sheets leave projectiles out, which would cover the hands at the release.

## Measurements

`npm run bench:realistic` repeats them ([testing.md](architecture/testing.md)). Run it with `--headed` on a Mac. These are from commit `8b2639f` on a shared 6-core Linux host, headless Chromium 153 rendering in software (SwiftShader): **they say nothing about a graphics card**, and compare the setups only. 3v3 on arena01, 1280x720, 240 frames from tick 360, three runs each.

| | Classic | Default line-up | Four exports, Brimwick | Four exports, Wrenna |
| --- | ---: | ---: | ---: | ---: |
| Cold start to the round | 3.3 s | 6.4 to 7.3 s | 6.3 to 6.7 s | 6.3 to 6.5 s |
| Warm start to the round | 3.3 s | 6.8 to 7.1 s | 6.5 to 6.7 s | 6.0 to 6.5 s |
| Downloaded, cold | 0.5 MB | 12.8 MB | 17.1 MB | 16.5 MB |
| Frame interval, median | 50 to 67 ms | 233 to 250 ms | 200 to 233 ms | 217 to 233 ms |
| Frame interval, p95 | 50 to 67 ms | 267 to 283 ms | 233 to 250 ms | 250 to 267 ms |
| Script per frame, median | 1.2 to 1.3 ms | 1.9 to 2.0 ms | 1.9 to 2.1 ms | 2.1 to 2.2 ms |
| Draw calls, triangles per frame | 49 to 50, 5,258 | 44, 222,110 | 44, 215,163 | 47, 212,839 |
| Geometries, textures | 28 to 29, 14 | 27, 18 | 28, 21 | 28, 21 |
| The same after leaving the page | 28 to 29, 14 | 24, 3 | 24, 3 | 24, 3 |

A warm start downloads about 1 kB: the server answers "not modified". With the frame limit off the intervals are the same within the spread, since software rendering never reaches the display's rate.

## Known limits

- **Wrenna's feet dip below the floor after a Tumble in a walk.** Up to 10 cm when it ends early (the left toe, 3 ticks after a landing 9 ticks into the dash, walking to her left), 7 cm when Fade Step or Longbow cuts in at the landing, and 4.8 cm when it plays through, is interrupted there or another shot cuts in. Standing, at most 2.4 cm. The package lifts her hips to hide it; the client does not. `profile-wrenna.test.ts`; `exception-wrenna-floor-dip.png` shows 7.5 cm of it. Thomas decided on 2026-12-28 to leave it.
- **The feet of all nine dip below the floor for a few ticks,** when the player blends: a walk that turns, a dash that lands early, or walking on after a cast. The clips alone stay within 1 cm. Lowest found on the skin by script: Hargrim 13.0 cm, Durnhal 11.0 cm (Bulwark Charge that lands 12 ticks into the dash; the design says 8), Wrenna 10.1, Quillon 10.0, Skerrow 8.6, Ondrel 7.6, Lumeth and Brimwick 6.2, Ysmeer 3.5. In bot matches at 60 Hz more than 5 cm in at most 0.25% of a champion's frames. Only Wrenna's Tumble has a test. `fable-pre-review/`. Thomas decided on 2026-12-28 to leave it.
- **Ysmeer's Eclipse turns her right hand 89.8 degrees in one tick** cast from standing, against a limit of 88.3; the clip alone turns it 73.3. `exception-ysmeer-eclipse-strip.png` and `-numbers.txt`.
- **A thrown hammer or shot arrow stays hidden through the fade into the next clip,** then is there at full size. A Longbow that starts on the tick another shot fires has the arrow back at tick 2, with a full draw before it fires at tick 6. The fade into Wrenna's other shots takes up to 6 ticks, and in chained casts the arrow can be hidden for 28 ticks. `exception-durnhal-hammer-*.png`.
- **No flying hammer or arrow.** Projectiles keep their look and leave the simulated position; only the launch flash sits on the weapon.
- **Feet skate on turns, weapons pass through walls, cloth clips.** Judge these in motion.
- **A raised health bar can lie over a champion further north,** and slips under the round timer at the top centre of the arena.
- **Quillon's left hand moves up to 22 cm in one tick** after Snare Orb or Hush Ward is cut off.
- **Slow networks:** a match of four exports needs about 7 Mbit/s for the 20-second limit on each download. Below that, champions fall back to classic.
- **Hargrim's Chain Hook has no launch flash.** His package names no launch point (design of 2026-12-22).
- **Memory:** each champion alone allocates 3,050 to 5,430 bytes a probe window, of the 5,524 allowed. Hargrim is the closest to it, 4,944 to 5,424 in eleven runs; single windows of his reached 5,856, and the test takes the second lowest of four. `measurements/allocation.md`.
- **Not verified:** a real graphics card, and browsers other than Chromium.
