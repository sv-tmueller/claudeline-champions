# Fixes from Astra's review

Review base: d41912370b99686e580b19250fedf394b3ce7c19

**Goal:** Fix the two technical findings of Astra's review of the realistic roster, and nothing else.

**Spec:** `docs/superpowers/specs/2026-12-22-realistic-roster.md`. Both findings break it: "A missing or broken asset costs only that champion its realistic look. The match still starts", and the validator exists to stop a package the client cannot play. The review is `ASTRA-REVIEW.md` in the evidence directory `claudeline-alpha-assessment/Realistic-Roster-Review/`.

## Done means

- A realistic file that never answers, or stops in the middle of its body, delays a match by at most 20 s. Its request is aborted, that champion turns classic, the others stay realistic and the round starts.
- The import check rejects a scale track, STEP and CUBICSPLINE, and names the clip and the joint. Both shipped packages still pass, and a track without a named interpolation stays valid.

## Not now

Health bars in a crowd (finding 3, a matter of taste), a limit for the arena and the classic models, a loading display, any change to a model.

## Review focus

- A stalled optional file must never keep a match from starting.
- A limit that ends must leave no open request and no half-loaded champion.

## How it was done

The milestone's five plans were already complete, so this is one correction pass by the lead under the review rules of `AGENTS.md`, on its own branch from the reviewed commit. Each fix has a test that failed before it.

## Outcome

Both findings were right and both are fixed. No model, manifest, game rule or default changed.

| Finding | Fix | Test, red before and green after |
|---|---|---|
| A stalled download keeps a match from starting | 32d7b5f: a champion's two files share one 20 s limit that covers the bodies and aborts open requests (`load.ts`) | `load.test.ts` "gives up on a GLB whose answer / body stalls ...", `realistic.spec.ts` "a Quillon GLB whose answer / body stalls ..." |
| The import check accepts animation the client cannot play | f0f79d6: only translation and rotation with LINEAR keys pass (`validate_realistic.py`) | `test_validate_realistic.py`, cases `scale_track`, `step` and `cubic_spline`. `test_motion` covers a track that names no interpolation |

**Checks** on f0f79d6: every part of `npm run check` and the production build pass, with 5,605 unit tests (23 skipped), 224 asset tests (3 skipped) and 98 Playwright tests without a retry. The parts ran side by side, Playwright alone. Only this file was added afterwards. On the production build, with Quillon's GLB held back, the request closed after 20.1 s and the round started after 25 s in software rendering, both Hargrims realistic.

**Rulings**
- 20 s is the lead's choice. Both current models (8.6 MB) need about 3.5 Mbit/s to arrive in time. The limit runs for all champions at once, so six different realistic champions of this size would need about 10 Mbit/s. A slower line gets classic champions, not an error. Revisit it when more champions arrive.
- The arena and the classic models still load after the realistic ones and have no limit, as before this milestone.
- Constant scale tracks are rejected too, although they would do no harm, because one simple rule is easier to keep.

**Left alone:** finding 3, bars over neighbours in a crowd. Thomas's playtest on the Mac on 2026-12-23 "went very well" and named no problem.

**Not verified:** a really slow line, browsers other than Chromium.
