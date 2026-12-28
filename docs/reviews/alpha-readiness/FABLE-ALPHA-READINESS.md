# Alpha readiness check

> **Remark for later: this is not Astra's assessment.**
> Fable (Claude Fable 5.2) did this check on 2026-12-26 in Astra's place, because Astra was at its usage limit.
> Astra proposed the assessment and checks it again later, even if development has gone on by then.
> Section 8 lists where Astra should look first.

- **Checked:** `dev` at `4863f8d`, and again at `c0b21f9` for its state at 09:41 UTC. The code is the merge of the nine champions, `74036a9`: only `docs/` has changed since. Also the four design branches, `docs/later.md`, the alpha brief of 21 December and the table in Astra's handover of 2026-12-23.
- **Changed:** nothing in any repository while checking. Nothing was merged or pushed. The checks ran in my own checkout.
- **Evidence:** `evidence/` next to this file in `/home/claude/github/claudeline-alpha-assessment/Alpha-Readiness/` on the server: `check.log`, `smoke.mjs`, `smoke.json`, `smoke-rerun.json`, `smoke.log` and 22 pictures. The copy of this page in the repository comes without them.
- **Not read:** GitHub issues. `AGENTS.md` keeps them closed to me unless Thomas asks, so every statement about an issue comes from `docs/later.md`.
- **Since then (2026-12-26, 21:15 UTC):** the new menus came into `dev` at 16:59 UTC (merge `6e007c7`), so step 2 of section 5 is built. The larger arenas are not on `dev` yet. Findings 1 and 2 are unchanged at `6e007c7`. Nothing else on this page was checked again.
- **In the repository:** on the same evening Thomas had this page committed to `dev` as `docs/reviews/alpha-readiness/FABLE-ALPHA-READINESS.md` and pushed. That commit is the only change this check made to a repository.

## 1. Verdict

**Not ready, and one of the two integrations is not built.**

- **Roster integration: done.** All nine realistic champions are on `dev` since 2026-12-25. They are not on `main`. They went in on a Fable pre-review, and Astra's review is owed.
- **Environment integration: not built.** There is a design and no code. No textured court is in the repository, and the three courts Astra accepted are out of date, because the arenas grow to 42 × 28 m. Three things must be on `dev` first: the larger arenas, the new menus and the rebuilt courts.
- **Of the eight lines in Astra's table,** two are done, one has been overtaken, four are not built, and the last one is this page (section 3).
- **What works today:** a match against bots, and a match with friends in one network. Both pass the automatic checks (section 2). The repository holds no playtest notes for either.

## 2. What I ran

All on `dev` at `4863f8d`, on this server. Chromium 153 draws in software here, so nothing below says how a graphics card performs.

| Check | Result |
| --- | --- |
| Lint, typecheck | pass |
| Unit tests | 6,118 passed, 23 skipped |
| Asset checks | 13 simple models and 9 realistic packages pass; 227 asset tests run, 3 skipped (no Blender) |
| Browser tests, one full run | 132 of 133. The developers of two other milestones were testing on the machine (load up to 22 on 6 cores) |
| The one failure | `e2e/realistic.spec.ts:48`, the 5 s wait in `cast` that `docs/later.md` already lists. Repeated three times with the machine still busy: 2 of 3 pass. With the 60 s that line proposes: 3 of 3 (tried in my checkout, then undone). The error itself shows the cause: R waits for the 36-tick wind-up of E, and the match ran slower than 7 ticks a second. It is the test, not the game |
| Production build | pass in 0.9 s, with the known warning about one large file (880 kB, 241 kB packed). The folder is 36 MB, 35 MB of it realistic champions |
| The built page, opened as a player would, from a sub-folder | 18 setups, all clean: no console error, no page error, no HTTP error, and no failed request apart from the four downloads the game itself cut off in the last slow-link run. One setup had to be repeated because the screenshot call of the test tool failed |

What the 18 setups were:

- **Select, then Start,** with and without `graphics=realistic`.
- **The brief's own smoke test:** Quillon, normal, 3v3 on Arena 2, past tick 253. Two more Classic matches.
- **Each of the nine champions as the pick,** realistic, 3v3, spread over all three arenas: six realistic figures every time, 13.5 to 18.0 MB.
- **A whole match and a rematch:** Hargrim, 2v2, hard bots, no key pressed. "Defeat 2 : 3" after 103 s, then "Play again as" Quillon reached its round.
- **Slow links,** with Chromium's own throttle, one run each: at 10 Mbit/s the round started after 16 s with all six realistic. At 5 Mbit/s the default line-up took 28 s and kept all six. At 5 Mbit/s a Brimwick match took 25 s and came up Classic: four downloads were cut off at the 20 s limit, and nothing told the player.

## 3. Astra's table, line by line

| Area | Astra's handover | Today |
| --- | --- | --- |
| Nine character assets | generated | On `dev`, 35 MB, all nine pass the validator |
| Three environment assets | accepted | **Overtaken.** They fit 30 × 20 m. Thomas chose 42 × 28 m, so all three are rebuilt and accepted again |
| Character integration | in progress | **Built.** On `dev`, not on `main`. Offline only, and only by `graphics=realistic` in the address. Astra's review is owed |
| Environment integration | brief prepared | **Not built.** Design on `design/realistic-arenas`. Its first version is approved, the parts marked "New" are not |
| Graphics quality settings | planned | **Not built.** Classic and Realistic become a choice on the champion screen of the new menus. "Balanced" comes with the realistic arenas |
| Loading and fallback | planned | **Not built.** Today each download has 20 s, and a slow one falls back to Classic without a word (section 2). The design adds that a required file that fails freezes the page, which I did not repeat |
| Full realistic playtest | pending | Pending. It cannot happen before the courts exist. Thomas's look at the nine champions on the Mac is open too |
| Alpha readiness assessment | pending | This page, as a stand-in |

## 4. The alpha brief of 21 December

| The brief said | Today |
| --- | --- |
| A private test against bots can start now | Still true, and now with nine realistic champions. The smoke test above repeats the brief's |
| Five unfamiliar players, with a gate for wider invitations | Not done. `docs/feedback.md` does not exist, so the repository holds no playtest notes |
| Ten deferred items remain | All ten are still in `docs/later.md`. It has grown to 41 lines, 15 of them from online play and 7 from the champions |
| The client still needs lobby, joining and reconnecting | **Out of date.** All three are on `dev` since 2026-12-25. Prediction, smaller snapshots, a Docker image and a deployment are not built. `npm run online` serves the game in one network instead |
| Start with a controls and goal explanation | Not there, and in no plan (finding 3) |
| Clearer ability icons and team cues | Every ability has an icon with its key and name. Teams differ by the colour of the bar only (finding 4) |
| An easy way to send feedback with the build ID | Not there, and in no plan (finding 2) |
| A production smoke test plus fixes | Run by hand today, clean. `npm run check` opens the built page only for the online match |
| Mac Blender pilot, Higgsfield concepts | Overtaken by the realistic champions and courts |

## 5. The way to the alpha

| | Step | State on 2026-12-26 | Waits for | Agent work, from its design |
| --- | --- | --- | --- | --- |
| 1 | `larger-arenas` | being built, plan 1 of 4 | three Blender commands on the Mac, then Thomas's playtest of all three arenas | about 7 h |
| 2 | `new-menus` | being built, plan 1 of 5 | Thomas's look at it on the Mac | judged 13 h, expected 5 to 6 h |
| 3 | Three courts rebuilt for 42 × 28 m | not started | step 1 played by Thomas, the Mac with Blender, and Astra to accept them again | not estimated |
| 4 | `realistic-arenas` | design | steps 1 to 3 on `dev`, Thomas's approval of the "New" parts, Astra's review before `dev` | 7 to 10 h |
| 5 | Full realistic playtest | not possible yet | step 4 | Thomas |

- **Astra is on this way twice,** in steps 3 and 4. While Astra has no usage, both wait, unless Thomas lets Fable stand in again.
- **Not on the way, but waiting:** `lighting-effects` (Astra's check, then Thomas) and `balance-2v2` (Thomas's playtest of the test page).
- **A release to `main`** is a separate decision. `main` is 168 commits behind `dev` and has neither the realistic roster nor online play. Astra's review of the nine champions is owed before it.

## 6. Findings

### In no milestone and not in `docs/later.md`

1. **The bots play three champions only.** Against bots the enemy team is always Hargrim and Quillon, plus Lumeth in 3v3, and the allies come from the same three (`packages/client/src/match-setup.ts:42`). Skerrow, Ondrel, Brimwick, Durnhal, Wrenna and Ysmeer never appear unless the player picks them. The match seed is fixed too (line 14), so the bots start every match from the same random numbers. A player test would show three of nine champions as opponents.
2. **No build number and no way to send feedback.** The page shows no version, and no link or address leads anywhere.
3. **Nothing explains the goal or the basic keys.** The select lists the seven abilities with their numbers and "Shift +" for the EX forms, and the HUD shows "first to 3". W, A, S and D stand only in the keys view of the Escape menu, and nothing on screen names Escape or Tab. The new menus put the keys into Settings on the start screen. They do not explain the goal either.
4. **Nothing marks the player's own champion.** Teams differ by a green or red bar. With Hargrim picked, the enemy fields a Hargrim that looks the same (`evidence/pictures/realistic-hargrim-3v3-arena01.png`).
5. **How testers get the game is undecided.** `npm run online` serves it in Thomas's network today, matches against bots included, though nobody has tried that on the Mac yet. A host on the internet needs a decision, and every design lists deployment under "Not now".
6. **GitHub's checks have not seen online play or the nine champions.** The last run on this code was on 2026-12-23. Since then `dev` got 120 commits in 147 files outside `docs/`. The pull request to `main` will be their first run.

### Known, and they weigh on an alpha

7. **Balance.** In bot matches the 2v2 win rates run from 11% to 86% (balance study of 2026-12-25, on 42 × 28 m). Hargrim is at the bottom, is the champion the select opens on, and is always in the enemy team (finding 1). The fix is designed and waits for Thomas's playtest.
8. **Ground hits that are never drawn.** The lighting design counts 16 of 63 abilities. My own count of the kit data finds a one-tick area in 19 of them, which fits. The gate "players can explain a death" depends on it, and `lighting-effects` is last in the order.
9. **Real hardware.** Nobody has measured nine realistic champions on a graphics card. Safari, Firefox and Windows are untried.
10. **Open for Thomas by eye:** Wrenna's arrow, the feet below the floor, and online play on the Mac with a second computer.

## 7. Decisions for Thomas

1. **What "alpha" means now.** I recommend two steps. First the test with new players, as soon as steps 1 and 2 are on `dev`, with realistic champions on the simple courts. Then the full realistic look. New players are new only once, so they should not meet a size and menus that are about to go. The test asks whether they can start, find their target, explain a death and want a rematch. None of that needs the textured courts, which wait for the Mac, Blender and Astra.
2. **A small milestone before new players come.** I recommend findings 1 to 4 as one design for your approval. Decide with it whether findings 7 and 8 move ahead of the test.
3. **How the five get the game** (finding 5).
4. **Astra.** Should online play get a review before `main`? And if Astra is still out when the courts are rebuilt, who accepts them?

## 8. Where Astra should look first

1. **The two steps in decision 1.** Is it right to test with new players before the textured courts exist?
2. **The gate of your brief** (four of five start and rematch unassisted, no stuck rounds, players can explain a death). Does it still hold with nine champions and online play?
3. **Findings 1 to 4.** Are they needed before new players come, and is anything missing?
4. **The slow-link numbers.** They come from Chromium's throttle on this server, one run each. The realistic arenas design measured differently and lost Hargrim at 5 Mbit/s, where my run just kept Hargrim.
5. **Finding 8.** I read the kit data and the design, and did not look at the abilities in the game.

## 9. What I did not check

- A graphics card, a Mac, Windows, Safari, Firefox, a real network.
- A person playing, alone or with a second computer.
- A whole match in the realistic look. The smoke test plays about 250 ticks of each.
- Where the textures of the realistic champions come from. The brief asks for a record of sources and usage terms before anything is distributed, and I found none in the repository.
- The designs themselves. The Fable pre-reviews did that, and I only read their state.
