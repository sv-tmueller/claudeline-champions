# Playable Hargrim

Try the realistic Hargrim in an offline 3v3 match with ?hargrim=realistic. Keep the existing look by default. An opt-in client renderer lets us evaluate one textured character without migrating the roster or changing gameplay.

## Done means

- [ ] The switch loads one shared Hargrim asset with independent poses. Missing or invalid assets retain the classic model. Other champions and ordinary matches stay unchanged.
- [ ] Run, strafe, strike, take a hit, die and start the next round. Both hands stay on the weapon during attacks. Moving casts retain leg motion. Team indicators and visibility follow the existing game.
- [ ] M1 strikes at tick 9 and M2 at tick 24. Q, E, Space, R, F and empowered variants follow kit timing. Interruptions cancel pending strikes. No animation drives position, damage or collision.
- [ ] Review both camera distances, walls and eight attack directions. Compare classic and realistic 3v3 frame intervals and downloads under matched conditions. Record visible defects and hardware limits. Pass the repository checks and production build.

## Ordered plans

1. **hargrim-asset** — Validate the final Mac export separately from legacy assets. Require a self-contained textured GLB, clip names and timing manifest. Check size, skin and texture bounds against the reviewed export.
2. **hargrim-view** — Load on demand, clone skeletons, preserve team and fog cues, fall back safely and release resources.
3. **hargrim-motion** — Use a separate preallocated sampler for locomotion, masked actions, interrupts, death and reset. Retain slot and EX identity. Trigger F and EX Space landings on dashEnded.
4. **hargrim-match** — Exercise offline matches, capture visual and performance evidence and document the playtest.

## Not now

Other champions and environment packages follow Hargrim's playtest. Defer default rollout, online support for the new look, general quality settings, collision changes and release to main.
