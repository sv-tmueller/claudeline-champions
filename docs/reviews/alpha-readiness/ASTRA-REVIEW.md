**Not ready for wider alpha invitations. Ready for Thomas’s private desktop rehearsal today, with a short path to five uncoached bot playtests on the simple courts.**

# Astra · Alpha readiness · 27 December 2026

Independent assessment of origin/dev at `21a873f6014c8efa4ba9015cf3a97703321630df`, fetched and checked against the remote. Scope is part 5 only. This gives no approval to release to main. Paths below are relative to that revision unless a branch or the assessment directory is named.

## Record for the next Astra session

Thomas had to run Astra’s reviews through Claude Fable 5.2 because Astra reached its usage limit. Fable covered the roster on 25 December and larger arenas, realistic arena design, lighting and alpha readiness on 26 December. Those were substitute reviews. Preserve their authorship. Fable’s alpha evidence describes 4863f8d, with later notes, committed in 90a47b9.

Under the external claudeline-alpha-assessment directory the subsequent independent reports are Realistic-Champions-Review/ASTRA-RE-REVIEW.md and Realistic-Arenas-Review/ASTRA-REVIEW.md. Both recommended keeping the merges. This document supplies the separate alpha assessment. The review debt recorded in docs/milestones/realistic-champions.md:14 and docs/later.md:53 predates those reports. This review does not sign off lighting, friends mode, the menus or future court builds. No changes were made to the backlog.

## What players can actually run

- All nine realistic champions are integrated offline, selectable from the menu. Classic remains the default and online uses Classic. See packages/client/src/realistic/roster.ts:13–24 and menus/champions.ts:151–166 under the same source root.
- The larger 42 × 28 m arenas, countdown and new menus landed in 7293e95 and 6e007c7. The three playable courts are **simple**. The production Wrenna test loaded models/arenas/lockworks.glb. The Realistic switch changes fighters only. There is no Balanced option, textured court selection or new loading panel. See data/arena-order.json:1, packages/client/src/models.ts:6–8 and load-views.ts:16–23. The accepted 30 × 20 m pilots cannot stand in for the new layouts.
- Friends rooms, joining and reconnection exist. The 21 December brief is stale there. See docs/milestones/online-friends.md and docs/online-with-friends.md:3–15. Public hosting and actual two-device acceptance remain separate decisions.
- The first two implementation steps in Fable’s section 5 are built. Their human checks remain open in docs/later.md:47–52. I found no docs/feedback.md or completed five-person gate. A missing record cannot establish who has played privately.

## Shortest route and answers to Fable’s section 8

1. **Test before textured courts.** First have Thomas play the three layouts and the menu path on the Mac using docs/larger-arenas-playtest.md:3–22. Include contested Lockworks pickups, Meridian crossings, the countdown and a busy 3v3. Settle layout changes before recruiting the five. Use the same pinned production build on a trusted network, desktop Chromium, Classic first, normal bots and one common 2v2 setup. Let people start from the bare page. Vary champions on rematch. Try Realistic separately. This isolates comprehension from download speed. Rebuild and accept one court before the other two, integrate them and repeat visibility, loading and hardware checks before claiming a fully realistic alpha.
2. **Keep the original gate for wider bot invitations.** At least four of the same five unfamiliar players must start and rematch with another champion unassisted. Zero crashes or stuck rounds. Ask each to identify themselves, an enemy, shot-blocking cover and what killed them. I propose scoring death comprehension as at least four of five identifying one actual cause without prompting, replaying a case if no death occurred. Record the build, machine, browser, mode, arena, champion, first cast time, first hesitation and desire to replay. Try Mac and Windows, default and far zoom, audio, focus loss and rebinding. Online needs its own two-device join, disconnect, resume, expired seat and replay check. A bot pass cannot certify those.
3. **Findings 1–4 do not all block the five.** Require the function of 2 and small changes for 3 and 4. Defer 1 for a controlled test. Additional gates are a rehearsed delivery path and recovery, a correct round transition and a way to distinguish invisible damage from player confusion. See below.
4. **Both slow-link observations are credible.** My 5 Mbit/s default lost Hargrim as the arena design did. Fable retained him. The three GLBs alone total 12,406,628 bytes, about 19.85 s at ideal throughput against 20 s per profile. Other requests and scheduling can tip the outcome. Different court and menu builds also prevent a direct timing comparison. Use the repeatable risk of silent downgrade for planning. Do not promise a minimum link speed from single runs.
5. **The missing area is real.** I counted 19 of 63 base slots recursively including EX, counting each slot once. Two have fused one-tick areas (Ysmeer M2 and F), leaving 17 with an immediate one. Ondrel Q also leaves a 120-tick circle (data/kits/ondrel.json:83–100). The other 16 have no persistent area to show that hit. This reconciles the counts. It does not imply every other cue is absent. See the live Ground Slam check below.

## Blockers by decision

### Before spending the five first impressions

- **First minute and identity (Fable 3, 4).** packages/client/src/menus/start.ts:19–26, menus/settings.ts:75–76, hud-dom.ts:147 and health-bars.ts:71–90,116. The start path offers settings and ability details, but no concise win condition and movement, mouse aim, cast, Escape and Tab instructions together. The score says “first to 3”. Green marks both self and ally. In a mirror fight the same model can also be hostile. Add a short binding-aware introduction and a persistent self cue distinguishable without colour. Verify at both zoom extremes. Small UI changes, no tutorial campaign required.
- **Delivery and evidence (2, 5).** The start screen above offers no visible revision or feedback route. docs/online-with-friends.md:11–12 assumes a shared network or VPN. Rehearse the build on the actual test device. Give each session a revision-labelled observation sheet and a direct feedback contact. A facilitator can do this immediately without coaching gameplay or building a reporting service. Do not expose the LAN server publicly.
- **Round transition.** packages/client/src/local-start.ts:75–96 and match-scene.ts:424–426. The earlier independent arena review captured an enemy about 38 m from spawn on the first visible “3”. The same revision still blends across round reset. This can teach the wrong starting side. Snap poses and camera at the boundary, test moved fighters, then verify online separately. Small client correction. The online occurrence remains unconfirmed. This need not delay Thomas’s rehearsal.

### Before wider, unattended or release testing

- **Loading and recovery.** packages/client/src/menus/champions.ts:169–174 makes the board inert. load-views.ts:16–23 awaits required files without a deadline. main.ts:193–198,332–340 restores selection on rejection. A missing Quarry file returned me to a retry link with a page error and no visible explanation. Holding the request open left the same Start match board after 21.5 seconds. A facilitator can preflight and reload during the five, recording any stall as a failed gate. Before unattended testing add visible progress, a bounded wait, retry or exit and disclosure of actual quality. A required failure online can leave an idle connected player (docs/later.md:21). Treat seat recovery separately. This is loader and UI work, larger than a copy change.
- **Death readability (8).** data/kits/hargrim.json:21–36, packages/sim/src/step.ts:86–89, packages/client/src/local-start.ts:77–96 and feedback.ts:139. A cast can spawn, apply and expire an area between captures. In a live Classic Quarry 2v2, Ground Slam went on cooldown by tick 232. All 36 sampled frames from ticks 224–315 showed zero area views. This was a cast test, not a confirmed damage or death. Observe first-timers now, tag affected deaths and repeat after a short visible impact cue. Require evidence that players can explain those deaths before widening. No need to wait for the full lighting treatment to study navigation.
- **Release evidence (6, 9, 10).** .github/workflows/ci.yml:3–12 does not trigger on ordinary dev pushes. e2e/realistic.spec.ts:43–45 relies on the default assertion timeout and docs/later.md:25 records a busy-host failure. Correct the fragile wait and require the exact candidate’s check, build and checked PR before main. For wider device claims run the real hardware matrix below. For distribution verify a source and usage record for assets/realistic/* and menu art against alpha-brief.md’s final paragraph. I found font notices but could not establish the whole art record. This is an evidence gap, no finding of improper use.

## Disposition of all ten findings and suggested follow-up

| # | Independent assessment | Decision |
|---|---|---|
| 1 | Confirmed. packages/client/src/match-setup.ts:14,37–45 fixes seed 1 and Hargrim, Quillon, plus Lumeth in 3v3. Six fighters are absent as opponents. | Keep the controlled baseline for five. Before judging variety add reproducible alternate lineups and record seed and teams. Rotating enemies could raise the current maximum of four distinct exports, so retest load and memory. |
| 2 | Confirmed on the player path. No visible build or reporting destination. | Require tracking now. In-game copyable build and feedback link can follow. |
| 3 | Partly improved. Settings are available before play. Goal and core actions remain scattered. | Fix before five. |
| 4 | Confirmed in code and the Wrenna 3v3 capture. Camera follow gives a clue, team bars do not uniquely mark self. | Fix before five. |
| 5 | Partly resolved. LAN delivery exists. Tester access and host availability are unproven. | Rehearse locally. Defer public hosting. |
| 6 | Confirm the coverage risk only. I did not verify GitHub run history or Fable’s last-run date. | Release gate only. main and dev have 4 and 249 unique commits respectively at this check. |
| 7 | Confirm serious imbalance. Assessment directory Balance-Study/REPORT.md:4–9 reports 11–86%. The held-out baseline in design/balance-2v2 at 5fac58f, docs/superpowers/specs/2026-12-25-balance-2v2.md:16–24 shows 12–86%. Neither predicts novice results directly. | Test onboarding now. Compare melee and ranged choices before inferring enjoyment or widening competitive play. The proposed 2v2 changes do not settle 3v3. |
| 8 | Confirm the 16-slot rendering problem with the qualifications above. | Track during five. Prioritize readable hits if death explanations fail. |
| 9 | Confirm an evidence gap. docs/later.md:26–27 and docs/larger-arenas-playtest.md:3–12 leave real-machine performance open. | Rehearse on Mac now. Check busy six-fighter matches, repeated loads and weaker Windows graphics before broader claims. Firefox Shift + right-click is flagged in docs/later.md:18. Scope the first test to Chromium. |
| 10 | Still open by eye. docs/later.md:23–24 and docs/online-with-friends.md:14–15. The prior roster re-review saw 87 missing arrows in 402 releases and foot dips. | Inspect chained shots and interrupted movement on Mac before making Realistic default. Keep optional for now. Review friends mode before main if included. |

## Independent evidence and limits

A disposable checkout at the pinned revision passed npm run build and npm run assets:validate (16 simple models including legacy files and 9 realistic packages). The build warned about bundle size and future Vite configuration loading. I adapted the external evidence/smoke.mjs in the disposable copy to use current court IDs. Production subdirectory, fresh contexts, Chromium 153 on Linux, software rendering, one run per case. Throttled runs used Chromium network emulation with 20 ms latency. Times include startup to the round, not just transfers.

| 3v3 pick and court | Link | Round | Last tick sampled | Realistic fighters |
|---|---|---:|---:|---:|
| Classic Quillon, Lockworks | Local | 3.51 s | 315 | 0/6 as selected |
| Realistic Wrenna, Lockworks | Local | 7.96 s | 315 | 6/6 |
| Realistic Hargrim, Quarry | 10 Mbit/s | 18.94 s | 320 | 6/6 |
| Realistic Hargrim, Quarry | 5 Mbit/s | 27.86 s | 320 | 4/6 |
| Realistic Brimwick, Quarry | 5 Mbit/s | 25.63 s | 318 | 0/6 |

All five advanced. The last two aborted one and four optional GLBs respectively. The harness excludes aborted transfers from completed bytes and counts throttled aborts separately from failures (evidence/smoke.mjs:55–72). A successful startup alone overstates quality. See packages/client/src/realistic/load.ts:33,102–107. For future comparisons repeat cold and warm runs with identical bytes and lineups, recording failures, achieved quality and time to control. I separately used the bare start menu, right-click cast and intercepted required court requests described above.

I did not run the full check suite, GitHub checks, a complete match or rematch, all nine live picks, Meridian gameplay, an online session, the balance campaign, Blender or a physical GPU. I did not test real networks, Safari, Firefox, Windows, Mac, human comprehension or rights documentation outside the supplied material. Earlier reviews and Fable’s tests are attributed separately. No issues were accessed, no game files changed, and nothing was committed, merged, pushed or deployed.
