# Hargrim offline playtest, 22 December 2026

Open `/?hargrim=realistic&teamsize=3` for the opt-in match. At the follow camera distance the cape, maul and crouched body read separately. At north-facing heavy contact (N-M2.png), the cape and back obscure the grip and the world health bar overlaps the forward silhouette. The hammer head is difficult to find. At east-facing contact (E-M2.png), the shaft and head extend clearly beyond the body. At whole-arena zoom the silhouette and health bar are legible, but the fingers and grip are too small to judge.

## Capture

The companion evidence directory is `claudeline-alpha-assessment/Hargrim-Match/`. It holds native 1280×720 PNGs, the Playwright capture script, per-picture canvas hooks in `frames.json`, and raw frame intervals and asset sizes in `benchmark.json`. To repeat, copy `capture.cjs` to an installed repository root, start the dev server with `CLAUDELINE_PORT=5512 npm run dev`, and run `HARGRIM_EVIDENCE=/path/to/output node capture.cjs` with an existing output directory.

- The offline 3v3 test found two independent textured skeletons with one GET for each optional file. Replacing the GLB with invalid bytes led to one classic Hargrim GLB request. The player walked, cast M1 and continued without a console or page error in both cases.
- The eight compass directions use the sandbox to isolate player input. The script projects a ground target two metres from Hargrim, checks the simulated facing to within six degrees, presses the mouse button for one step and captures after the 9-tick M1 or 24-tick M2 windup. Between attacks it advances cooldowns through the existing frame hook. The matched pairs show different maul poses. A single picture per strike cannot establish continuous hand contact.
- The moving-M1 frame catches a swing with D held. Walking into the north wall then stopped the champion at 950 cm. During the north-facing heavy the body remains visible against the wall, but the weapon disappears behind the overlapping geometry from this camera angle. The two camera-distance captures show the character at the boundary, with the top of the health bar against the dark background. This is a front-on wall sample, not a corner or a wall sweep.

## Frame intervals and model bytes

The single Chromium 153.0.8010.12 process used ANGLE Vulkan SwiftShader software rendering on Linux. For both passes the camera was 0.4, the viewport 1280×720, arena01 and seed 1. Both teams fielded Hargrim, Quillon and Lumeth at normal difficulty. The human remained idle. After reaching the round, the script drew 30 warmup frames, then sampled 240 native requestAnimationFrame intervals. It advanced the match one synthetic frame per browser frame so classic and realistic rendered the same part of the fight. The measurements include browser scheduling and software rendering. They cover one encounter on this host and give no hardware GPU or sustained frame-rate estimate.

| Mode | Intervals | Elapsed | Median | p95 | Model and manifest bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Classic | 240 | 11.28 s | 50.0 ms | 50.1 ms | 256,292 |
| Realistic | 240 | 26.28 s | 116.6 ms | 133.4 ms | 4,597,399 |

Both runs read tick 212 just before the first timed render and tick 453 after the last render. The p95 is the nearest-rank 95th percentile.

Asset sizes are uncompressed resource body bytes, including arena and champion models and the optional manifest. The classic Hargrim model is 42,056 bytes. The realistic GLB is 4,358,004 bytes and its manifest adds 25,159 bytes. Both Hargrims share the download.

## Checks

The wrong opt-in value failed the positive two-view assertion. With the correct switch both Chromium cases passed. Typecheck, lint of the new spec and the production build passed. Vite reported its large-chunk advisory for the 837.81 kB client JavaScript bundle.
