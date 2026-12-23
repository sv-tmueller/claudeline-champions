# Realistic champions, offline playtest

Open `/?graphics=realistic` to draw every champion with its realistic look. `?scene=sandbox&champion=wrenna&graphics=realistic` plays one. Without the parameter everything is classic. Online matches are always classic.

Pictures are in `claudeline-alpha-assessment/Realistic-Champions-Review/checkpoints/`, outside Git.

## Known limits

- **Wrenna's feet dip below the floor after a Tumble in a walk.** Up to 10 cm when it ends early (the left toe, 3 ticks after a landing 9 ticks into the dash, walking to her left), 7 cm when Fade Step cuts in at the landing, and 4.8 cm when it plays through, is interrupted there or a shot cuts in. Standing, at most 2.4 cm. The legs blend from the dash to the landing and on into the run. The package lifts her hips to hide it; the client does not. Measured by `profile-wrenna.test.ts`.
