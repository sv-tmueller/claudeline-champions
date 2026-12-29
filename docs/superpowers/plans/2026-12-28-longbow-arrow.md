# Longbow arrow implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, Native mode. `AGENTS.md` and the spec take precedence over skill defaults.

Review base: 58d6d06fc8688bfac28baf7e072e27691109c5ac

**Goal:** Wrenna's Longbow shows its arrow and a full draw when it follows another shot.

**Architecture:** One entry in her profile's `fadeIn`. No change to the shared player.

**Spec:** `docs/superpowers/specs/2026-12-28-longbow-arrow-design.md`

## Done means

As in the spec.

## Not now

As in the spec.

## Review focus

- The arrow is never drawn at a partial size, at 60 and at 144 Hz.
- No other blend of Wrenna and no other champion changes.

### Task 1: The blend

**Files:** `packages/client/src/realistic/profile-wrenna.ts`, `profile-wrenna.test.ts` beside it.

- [ ] Test in `describe('the arrow')`, "is on the string from tick 2 of a Longbow that starts as another shot fires": for every shot in `AWAY` but Longbow, standing and running, at 60 and 144 Hz, play the shot to its first hidden tick, then `play('Longbow')`. In every frame from tick 2 up to, but not at, tick 5.5 (where Longbow lets go) the arrow's scale is 1 and `pinch_R` is within 5 mm of `nock`; from there to before tick 6 the scale is still 1. In every frame the scale is either 1 or under 0.0011.
- [ ] Run it, see it fail because the arrow is hidden: `npx vitest run packages/client/src/realistic/profile-wrenna.test.ts`.
- [ ] `fadeIn` gets `Longbow: 2`, with a comment that says why it departs from the package.
- [ ] All of `packages/client/src/realistic` passes. Commit `fix(client): Wrenna's Longbow shows its arrow after another shot (#492)` and push.

### Task 2: Documents

**Files:** `docs/realistic-champions-playtest.md`, `docs/later.md`, `docs/architecture/client.md`.

- [ ] Playtest page, "Known limits": the entry on hidden weapons no longer says that Longbow shows no arrow; it says when the arrow is back (tick 2) and keeps what still holds for the hammer and for her other clips. The two entries on feet say that Thomas decided on 2026-12-28 to leave them.
- [ ] `later.md`: the lines on Longbow's arrow and on the feet go. The line on `larger-arenas` says that Thomas accepted it on 2026-12-28 instead of that it waits for the playtest, and no longer sends anyone to the playtest page.
- [ ] `client.md`, where the release fades are described: one sentence on Wrenna's 2 ticks, if the text there would otherwise be wrong or incomplete.
- [ ] `npm run lint` and `npm run typecheck` pass. Commit and push.
