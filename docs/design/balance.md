# Balance: the bands, the baseline, the tuning passes and the nine-kit report

## 1. Status and sources

The generated block of section 4 was played on the small arenas, now the test arenas
(`data/test-arenas`). The game offers three larger ones, and no report has been played on
them yet (#356; amended 2026-12-26, larger arenas).

Status: the harness and the baseline of batch #105 (issue #109), its first
tuning pass (issue #121), the Hargrim and Quillon pass (issue #124), the six-kit
report of batch 15 (issue #189, section 5.9), the melee presses of batch 16
(issue #186, section 5.10) and the melee stand of batch 17 (issue #213, section
5.11). The first pass moved two numbers, one of Skerrow's and one of Lumeth's
(section 6), and the second moved none: each of its 20 candidates was dropped,
by a pre-check or by its full run (section 6.2). Sections 5 and 6 record the
report after the two numbers of #121, with 3 of 24 cells in band, where the
baseline had 1, which is also the report of #124's head, since no kit changed.
Every cell is in band or accepted with its reason there. The report in section 4
was regenerated after the bots began to dodge (issue #137): 5 of 24 cells in
band (the note of section 4). The six-kit report added Ondrel and Brimwick to
the harness, and section 5.9 reads the block it generated at 3704221 (60 cells,
8 of them in band). The block was regenerated after the bots stopped refusing a
melee press the sim lands (issue #186): 7 of 60 in band, read in section 5.10.
Arena03 (#238) then extended the block of #213 (section 5.11) into the 90-cell
three-arena block: 90 cells and 11 in band. The deadlock reach of
#222 (batch 18) regenerated that six-kit block on its branch (at 094b42e): 90
cells and 12 in band, read in section 5.13. The seven-kit report (issue #244),
on main and without the reach, added Durnhal and turned the energy orb on in
every cell, regenerating the block on the committed head: 126 cells and 15 in
band, read in section 5.12, which reads Durnhal's 36 cells against roster-v3.md
section 1 and lists what the orb moved. The block was regenerated after #187
capped the lead of a one-hit aim-placed area (at 4407c96): still 126 cells and
15 in band, read in the same section. It was regenerated once more on the merge
of #222 with main (at 0246028): still 126 cells and 15 in band, read against the
4407c96 block in section 5.13. The nine-kit report (issue #327, step 4.3 of
roadmap #176) added Wrenna and Ysmeer to the played roster and regenerated the
block at b6978fa: 216 cells and 29 in band, with no kit and no bot changed; it
counts and states figures, and reads no cell against a counter web. The fog of
war report (F6, issue #454) played the nine kits again with the bots reading
their team's sight and a memory of 5 s, as the local game plays them, and
regenerated the block at 299bb4d: 216 cells, 28 in band and 253 matches that hit
the budget. Section 5.14 reads it against the block of b6978fa and against a
full-vision run at the same head (25 in band), which tells the bot changes of
#437 and #438 from the fog. Every report before it, the four-, six-, seven- and
nine-kit blocks, sections 5.1 to 5.13 and 6 and their readings, was played with
full vision. Sections 5.1 to 5.8 and 6 stay the record of the four-kit report at
9a9c653 and of the passes made on it.

Sources:

- Decision 6 of batch #105 sets the band: 40 to 60 percent win rate per
  champion pairing, bot against bot at the normal tier over 100 seeds per
  pairing, on both arenas, in 2v2 and 3v3. A pairing outside the band gets a
  kit change inside the ranges of spec section 10 and
  [rules.md](rules.md) section 4.1, pinned by the roster tests with its fixture
  regenerated in the same change (rebuilt with the search tool when its
  coverage turns red, section 6.3). A pairing left outside is named as
  accepted, with the reason.
- Decision 21 of batch #105 splits the work: #109 builds the harness, the
  baseline and this document; #121 and #124 change numbers (decision 28 gives
  Skerrow and Lumeth to #121 and Hargrim and Quillon to #124). It also fixes the
  fill, the sides, the seeds, and the runner described below.
- Decision 3 of batch #147 put Ondrel and Brimwick in the harness at the
  six-kit report, and decision 3 of batch #193 set how it is played: about 200
  matches a cell, one job a mode on the runner (section 3). The report is #189
  (the tools half is #195), and the question of Brimwick's counter web, which
  #188 filed against [roster-v2.md](roster-v2.md) section 3, is read in section
  5.9.
- Batch #251 takes up Durnhal: #244 adds him to the harness at step 1.3 of
  roadmap #176 and turns the energy orb on in every cell (spec section 6), so
  section 4 was the seven-kit block and section 5.12 reads his 36 cells and the
  orb's effect on the 90 six-kit ones.
- Issue #454 (fog of war F6, batch #453; spec
  [2026-12-07-fog-of-war-design.md](../superpowers/specs/2026-12-07-fog-of-war-design.md)
  section 2 decision 4 and section 12) plays the bots with their team's sight:
  the block of section 4 is its output, section 5.14 reads it and the run times
  of section 7 are measured on it. It also fixes #366, the runner run named in
  section 7.
- Issue #327 plays the nine kits (roadmap step 4.3, which also closes the
  balance check of step 3.4): the block of section 4 is its output, and the run
  times of section 7 are measured on it. It also carries the wording follow-up
  #321 and the measured ultimate rates of #317 (section 3, "Ultimates").
- [roster-v2.md](roster-v2.md) holds the two kits of #148 and their counter web
  (section 1), the intended counters of the six-kit report; its section 6
  forecasts how the bots will bias it.
- [roster-v3.md](roster-v3.md) holds Durnhal (section 1) and his counter web,
  the intent section 5.12 reads against the measured seven-kit cells; his bot
  profile is in [bots.md](../architecture/bots.md).
- [roster-v1.md](roster-v1.md) holds the kits and the intended counters (the
  "Intended counters" lists); its section 6, "Balance notes", reads the
  baseline against them.
- [bots.md](../architecture/bots.md) holds the bots whose play is measured.

## 2. The bands

- A cell is one mode (2v2 or 3v3), one arena and one pairing. The harness
  roster has nine kits since #307, so a full run plays 216 cells (36 pairings a
  mode and arena, three arenas), and the block of section 4 is that run (the 126
  cells and 21 pairings of the seven-kit report, the 90 of the six-kit report
  and the 24 of the four v1 kits on the first two arenas are among them).
- The band is 40 to 60 percent inclusive on X's win rate in the cell. The test
  is on the exact rate (wins times 100 against 40 and 60 times the decided
  matches), not on the rounded figure in the table.
- X is the first kit of the pairing in the order of the kit files of the
  harness roster (`brimwick`, `durnhal`, `hargrim`, `lumeth`, `ondrel`,
  `quillon`, `skerrow`, `wrenna` and `ysmeer`). A rate under 50 means Y is
  ahead.
- A roster counter (an intended counter in roster-v1.md, or in the web of
  roster-v2.md section 1) is read as the favoured side inside the band: the
  favourite at 50 to 60 percent and the other side at 40 to 50. A favourite
  above 60 is too strong, and an underdog above 60 percent is an inverted
  counter.

## 3. The method

- **Pairing.** An unordered pair X v Y of different kits of the harness
  roster, so 36 pairings with nine kits (28 with eight, 21 with seven). The roster is the fixed list
  `HARNESS_KITS` in `tools/balance/inputs.ts`, the listed kits of `data/kits`
  in file order, and a listed kit with no file is an error. A kit file the list
  leaves out is not played; every kit file is listed since Ysmeer (#271, her kit as
  data) joined it at step 4.3 of roadmap #176 (#307), after Wrenna (#270) at step 3.4
  (#281). The block of section 4 was regenerated for both by the nine-kit report
  (#327; #454 played it again with the sight), so it has all 216 cells and
  `npm run balance -- --check` and the manual `balance.yml` compare a run of the
  nine kits with it. Ondrel and Brimwick
  (#148) joined the four v1 kits in the six-kit report (#189; [decision 3 of batch
  #147](https://github.com/sv-tmueller/claudeline-champions/issues/147#issuecomment-6273786667))
  and Durnhal (#204, his kit as data) joined them at step 1.3 of roadmap #176
  (#244), so the seven-kit report had 126 cells and 25 200 matches on three
  arenas (arena03 of #238); with Wrenna and Ysmeer the full run, and the block of
  section 4, are 216 cells and 39 312 matches. The harness plays the
  standard match, so every cell sets the arena's orb point (`data/orbs.json`,
  spec section 6): the block of section 4 has the orb on in every cell, as the
  seven-kit one had, and section 5.12 reads what the orb moved.
  "Pairing" is read as the matchup of two champions, as decision 6
  words it, and not as the duo of roster-v1.md section 5.
- **Fills.** Both teams get the same fill, so the pair is the only difference.
  In 2v2 the teams are [X, Z] v [Y, Z] for each Z outside the pair: seven fills
  with nine kits (six with eight, five with seven, four with six, two with four), pooled in the cell and each
  shown in the Fills column. In 3v3 they are [X, Z, W] v [Y, Z, W] for each
  ordered pair of two kits outside the pair: forty-two fills with nine kits
  (thirty with eight, twenty with seven, twelve with six, two with four), both orders of each two, pooled and each
  shown, because the order sets the spawn slots (see Noise). X takes the first
  spawn slot of its team.
- **Sides.** Odd seeds put X on team A and even seeds on team B, so each side
  gets half of the matches. The table shows X's wins as A and as B.
- **Seeds.** Each cell plays about 200 matches, whatever its fills: the seeds of
  a config are 1 to the largest even number at or under 200 divided by the
  cell's fills, worked out per mode (`seedSchedule` in
  `tools/balance/harness.ts`). With four kits a cell has 2 fills in either mode,
  so it is seeds 1 to 100 for each config: 24 configs, 200 matches in every cell
  and 4800 in all. With six kits it was 50 seeds for each of the 4 fills of a
  2v2 cell (200 matches) and 16 for each of the 12 fills of a 3v3 cell (192
  matches). With seven kits it is 40 seeds for each of the 5 fills of a 2v2
  cell and 10 for each of the 20 fills of a 3v3 cell, 200 matches in every cell:
  with three arenas, 126 cells and 25 200 matches in all (12 600 in each mode).
  With eight kits it was 32 seeds for each of the 6 fills of a 2v2 cell (192
  matches) and 6 for each of the 30 fills of a 3v3 cell (180): 168 cells and
  31 248 matches. With nine kits it is 28 seeds for each of the 7 fills of a 2v2
  cell (196 matches) and 4 for each of the 42 fills of a 3v3 cell (168): 216 cells
  and 39 312 matches (21 168 in 2v2 and 18 144 in 3v3), which the generating
  run of the full-vision block (#327) played in 7511.9 s and the sight run of
  the block of section 4 (#454) in 11 789.5 s, each on a shared Linux host
  (measured, with the load of section 7).
  The count is even so that X plays each side equally often. When the
  two modes get the same count the head of the block says "Seeds 1 to N for each
  config"; when they differ it names each mode's count, and the Seeds / matches
  column states them in any case. Decision 3 of batch #193 set this: it amends
  decision 21 of batch #105 ("seeds 1 to 100") and reads decision 6 of batch #12
  as "about 200 matches a cell", because 100 seeds on every fill is 48 000
  matches at six kits on two arenas (72 000 on three) and 157 500 at seven kits
  on three arenas. The noise below and the keep threshold of decision 32
  stand. The match seed is the seed and the bot of champion id `i` gets
  `seed * 100 + i`, the rule of the client's `bot-driver.ts`. The sim never
  draws from its own random state, so the bot seeds are the only source of
  variation.
- **Tier and rules.** Every bot is at the normal tier. The match is played to
  `DEFAULT_ROUNDS_TO_WIN` (3 rounds) with the kits read from the JSON as they
  are, and `createMatch` validates them. Since the fog of war F6 (#454) the bots
  play with their team's sight and a memory of 5 s, which is how the local game
  plays them since F9 (#423): each tick the harness writes `teamSight` of both
  teams for the state the bots think on and each bot thinks with the record of
  its champion's team (`playSpec` in `tools/balance/harness.ts`, the pattern of
  `updateBotSights` in `packages/client/src/bot-driver.ts`). A bot then reads an
  enemy only while its team sees it, remembers where it last saw one for 300
  ticks and searches when it has none (bots.md, "Fog of war"). The fog applies
  in the `round` phase only (rules.md 1.4), so warm-up and the pauses between
  rounds are played with full sight. `npm run balance -- --vision full` plays
  the bots on the whole state instead, which decides exactly as the harness did
  before the fog; the block of section 4 says "with its team's sight and a
  memory of 5 s" in its text, and a full-vision run does not, so `--check` only
  passes between two runs of the same vision. Every report before the block of
  section 4 was played with full vision: the four-, six-, seven- and nine-kit
  blocks, sections 5.1 to 5.13 and section 6 and their readings.
- **Budget.** A match that has not ended after 60 000 ticks is a budget hit. It
  is left out of the rate, counted in the Budget hits column and listed under
  the table. One match of the baseline and of the report after the tuning hit it
  (Quillon v Skerrow, 3v3 on arena01, with the fill [lumeth, hargrim], seed 6);
  every other match ended before tick 26 000 (the longest took 25 954). That
  one is a bot stall, not a kit effect: from tick 7521 the two surviving
  Hargrims stand still 2.14 m apart (the same on the baseline's kits and the
  final ones) inside the end ring with no button pressed by either (their last
  presses are at ticks 448 and 420), and round 1 never ends. It is issue #123, a
  bots fix; the tuning pass never chases it with kit numbers.
  Under the sight (the block of section 4, #454) 253 matches hit the budget, in
  95 cells, which section 5.14 counts and probes: a stall of another kind than
  #123's.
  Gone since #137 (#123, 2026-10-26): the stall was a Hargrim at rest one ulp
  inside the centre pillar's inflated circle, from which the bots of 9a9c653
  found no plan, and it began at tick 480, not 7521. The tolerance of #137
  reads that as touching, and main's bots end this match at tick 5096 (bots.md,
  Testing).
- **Metrics.** Ticks count from the start of the round. Round mean and round
  longest are over the rounds that did not go to sudden death. Sudden-death
  rounds are shown as a count out of all rounds of the cell. First hit mean is
  the mean over the rounds that had one, where the first hit is the first
  `damage` of a champion to a champion of the other team (the ring does not
  count). A drawn round is one nobody won.
- **The bots.** The cells measure the kits as the bots play them, and the
  bots have limits (bots.md, "Not built yet" and "Never pressed"): the dodge
  is one coin a projectile (0.5 at the normal tier, no dodging at all until
  #137) and there is no local avoidance of champions; the target is the
  nearest enemy, except that a bot keeps its current target unless another
  enemy is more than 1 m nearer (`TARGET_SWITCH_MARGIN` in
  `packages/bots/src/bot.ts`), and that a bot that would retreat targets a
  finisher instead, the nearest enemy in reach with a clear shot whose health
  fraction is at or below its own (bots.md, "Finisher"); no Rally Cry; no EX
  variant of Lumeth's M2 and R; no 8 m leash and no M1 finisher for Lumeth; her
  heals count the instant part only; Skerrow's Lunge away only on an escape
  think (#438; before it none, which is how the reports of sections 5 and 6 were
  played), as the EX Lunge of 8 m with the energy for it (25) since #475, the base
  Lunge of 6 m without. A kit that is balanced for players may not be for these bots, and the
  reverse.
- **Ultimates.** How often the bots play their ultimate (F) was measured for
  #317 on main at `02dc630`, with no code change, and the owner decided on
  2026-11-16 to leave the ultimates as they are (#317). Those figures are
  quoted as recorded there; the run of section 4 does not count casts. The
  sample is arena01 only, every harness config of both modes (36 pairings, 7
  fills in 2v2 and 42 in 3v3), seeds 1 and 2, the orb on, every bot at the
  normal tier: 3528 matches, 504 in 2v2 and 3024 in 3v3. The share of a kit's
  matches with at least one F, 2v2 / 3v3: Lumeth 76% / 91%, Ondrel 9% / 20%,
  Quillon 7% / 12%, Wrenna 7% / 10%, Durnhal 4% / 8.5%, Skerrow 2% / 7%,
  Brimwick 2% / 4%, Hargrim 1% / 3.5% and Ysmeer 0% / 7.6%. Lumeth is far above
  the rest, and Ysmeer's 3v3 rate is mid-pack. The per-kit sample sizes and
  whether a match or a champion place was counted were not recorded with these
  shares, so none is stated here. Ysmeer's 0% in 2v2 is a small
  sample, not "never": a larger sample of #317 (2520 matches a setting, on all
  three arenas) had her cast F in 11 of 672 of her 2v2 matches (1.6%) and 281
  of 2016 of her 3v3 ones (13.9%). This replaces the note of #307 that her
  Supernova is not played in matches: that note rests on the 16 cells of her
  bot test, played without the orb, and 44 matches of the tester (energy at
  most 80), and #317 measured her in the harness's matches, which have it.
- **Noise.** A rate over `n` decided matches has a 95 percent interval of
  about 7 points at n = 200 (every cell, 200 in every seven-kit cell) around 50
  percent, and about 10 at n = 100 (one fill alone, as the four-kit report
  had it). A seven-kit fill has fewer matches, 40 in 2v2 (about 16 points) and
  10 in 3v3 (about 31), so one fill of a seven-kit cell is read with that
  distance. A nine-kit cell has 196 matches in 2v2 (7.0 points) and 168 in 3v3
  (7.6), and a nine-kit fill 28 in 2v2 (about 19) and 4 in 3v3 (about 49), so a
  3v3 fill alone says almost nothing and the cell is the unit that is read.
  A cell within the 7 points (7.6 in 3v3) of 40 or 60 cannot be told from the
  band by one run. Two things were measured once with scratch
  code that is not part of the tool (X's rate over 100 matches, in the
  four-kit report). First, the
  order of the 3v3 fill changes a rate by up to 37 points, because it changes
  the spawn slots. This is why 3v3 pools both orders. Hargrim v Skerrow on
  arena02 gave 11 percent with the fill [lumeth, quillon] and 46 with
  [quillon, lumeth] on seeds 1 to 100 (the report shows both), and 12 and 49
  on seeds 101 to 200. Second, seed sets alone move a one-fill rate by about 10
  points: Lumeth v Quillon on arena02 with [hargrim, skerrow] gave 29 and 18.
- **The tool.** `tools/balance` plays the matches with Node's own type
  stripping and a resolve hook (`register.ts`), with no dependency. The
  harness is `harness.ts`, the CLI is `run.ts`, and `harness.test.ts` pins the
  harness in the unit tests. The run is not part of `npm run check` or CI.

## 4. The report

The block below is generated by `npm run balance`; do not edit it. The head line
names the commit the sources were read at, `299bb4d`. It is the nine-kit report
played with the sight (fog of war F6, #454): every bot reads what its team sees
and remembers an enemy for 5 s, as the local game plays them (section 3, Tier and
rules), with the kits, the cells and the seeds of the report it replaced. It has
216 cells and 39 312 matches (108 cells and 21 168 matches in 2v2, 108 and 18 144
in 3v3), the energy orb on in every cell, 28 cells in band (12 in 2v2 and 16 in
3v3), the summed distance of the 216 cells to the band 5256.1 points (2679.7 in
2v2 and 2576.4 in 3v3) and 253 budget hits (165 in 2v2 and 88 in 3v3, in 95 of
the cells, 207 on arena01 and 46 on arena03; they are left out of the rates and
listed under the table). Per champion over all of its cells: Brimwick 50.9,
Durnhal 15.3, Hargrim 12.9, Lumeth 86.8, Ondrel 55.4, Quillon 73.3, Skerrow 15.4,
Wrenna 67.2 and Ysmeer 72.9. No kit changed for it and its package changed no
bot, but the bots changed since the block it replaced (#437 and #438 in full
vision, and the sight reads, the memory and the search of F5a, F5b and #439):
section 5.14 reads it against that block and against a full-vision run of the
same head, and tunes nothing.

The block this one replaced, the block of #327 at `b6978fa`, played with full
vision and before the bot changes of #437 and #438, is the nine-kit report (#327,
step 4.3 of roadmap #176), the seven-kit one with Wrenna and Ysmeer in the
harness roster: 216 cells and 39 312 matches (108 cells and 21 168 matches in
2v2, 108 and 18 144 in 3v3), the energy orb on in every cell (spec section 6),
#187's cap on the one-hit area lead and #222's reach, 29 cells in band (12 in
2v2 and 17 in 3v3; 16 of the 126 cells of the seven kits and 13 of the 90 cells
with Wrenna or Ysmeer), the summed distance of the 216 cells to the band 4907.7
points (3177.0 in the 126 seven-kit cells, 1730.7 in the 90 others), and no
budget hit. Per champion over all of its cells: Brimwick 51.9, Durnhal 17.7,
Hargrim 13.2, Lumeth 84.4, Ondrel 55.6, Quillon 73.1, Skerrow 17.6, Wrenna 65.9
and Ysmeer 70.5. No kit and no bot changed for it, and these are the counts and
figures of the block: the cells of Wrenna and Ysmeer are not read against the
counter web of roster-v3.md here. In the 90 six-kit cells 12 are in band, at
2223.0 points, against 11 and 2266.5 in the block replaced, and in Durnhal's 36
4 are in band, at 954.0 against 961.0; the two new kits are fills in those
cells, and this report does not say why any of them moved. The block this one replaced, the seven-kit block at `0246028`
(regenerated on the merge of #222 with main, with Durnhal in the harness roster,
the orb, #187's cap and #222's reach; section 5.13 reads it against the block
of #187 and section 5.12 reads that block), read 15 in band (11 of the 90 cells
the six kits share and 4 of Durnhal's 36), 3227.5 points (2266.5 and 961.0) and
Brimwick 60.6, Durnhal 21.5, Hargrim 13.8, Lumeth 88.5, Ondrel 66.6, Quillon
78.1 and Skerrow 20.9. The block that one replaced, the block of #187's cap at
`4407c96` (before the reach of #222), read 15 in band (11 of the 90 and 4 of
Durnhal's 36), 3204.5 points (2254.5 and 950.0) and Brimwick 60.3, Durnhal 21.4,
Hargrim 14.7, Lumeth 89.0, Ondrel 66.1, Quillon 77.3 and Skerrow 21.1. The block
that one replaced, the seven-kit block of #244 (generated at `ac23e84`, before
the cap), read 15 in band (10 of the 90 and 5 of his 36), 3249.5 points (2296.5
and 953.0) and Brimwick 58.9, Durnhal 21.1, Hargrim 14.7, Lumeth 89.2, Ondrel
66.6, Quillon 78.3 and Skerrow 21.3. The block that one replaced (the six-kit
report, #189 with batch 15) had 90 cells and 17 640 matches on three arenas
(arena03 of #238), 11 of them in band (4 of the 36 cells with Ondrel or Brimwick
on the first two arenas, 3 of the 24 four-kit cells there, and 4 of the 30 new
arena03 cells), 2205.9 points (847.2, 644.8 and 713.9) and Brimwick 50.3,
Hargrim 13.6, Lumeth 87.2, Ondrel 62.2, Quillon 71.9 and Skerrow 14.8; the orb,
Durnhal as a fill and the cap moved 78 of its 90 cells, 12 of them by more than
the 7 points of one cell's noise (section 3). The block of #213 (the 60 cells of
the first two arenas) had 7 in band and 1492.0 points (847.2 and 644.8) with
Brimwick 50.6, Hargrim 12.6, Lumeth 89.0, Ondrel 59.2, Quillon 72.0 and Skerrow
16.6; every one of its 60 cells is unchanged in the #238 block, because arena03
adds cells and moves none. The block of #186 (generated at e5c29a4, see 5.10)
had 7 in band, 1552.9 points (882.7 and 670.2) and Brimwick 51.9, Hargrim 11.7,
Lumeth 89.3, Ondrel 60.2, Quillon 73.0 and Skerrow 13.9; the block of #189
(generated at 3704221) had 8 in band, 1561.3 points (883.9 and 677.4) and
Brimwick 52.3, Hargrim 11.4, Lumeth 89.1, Ondrel 60.1, Quillon 73.3 and Skerrow
13.7; what moved is read in sections 5.10, 5.11 and 5.12. The four-kit report
that the six-kit report replaced is the block regenerated after the dodge of
#137, and nothing between it and #189 moved a four-kit cell: #155, #165, #191
and #158 landed after it, and PR #185 and PR #196 each reproduced that block
with `--check` on main (PR #196 after #191, #158 and #162). Its 24 cells moved
because Ondrel and Brimwick are new fills (section 5.9).

What follows, up to the block, is the history of the four-kit report that the
six-kit report replaced. That report was the one after the tuning pass of #121, and of
#124, which changed no kit, regenerated after the dodge of #137 (the note
below), and "the block" in that history is the four-kit block. The baseline,
before any number moved, had 1
cell in band (3v3 on arena01, Lumeth v Quillon, 56.5) and a summed distance of
695.5 points from the band; per champion Hargrim 14.2, Lumeth 77.9, Quillon
86.4 and Skerrow 21.5.

The dodge of #137 (bots.md, Dodge): the bots now sidestep a predicted
projectile, one coin per projectile at the normal tier's 0.5, so the 4800
matches were played again. 22 of the 24 cells moved and 6 of them by more than
the 7 points of one cell's noise (section 3): Lumeth v Quillon in 2v2 on
arena01 (65.5 to 85.5) and arena02 (15.0 to 57.0) and in 3v3 on arena01 (58.5
to 77.0) and arena02 (17.5 to 52.0), and Hargrim v Skerrow in 3v3 on arena01
(63.5 to 50.5) and arena02 (44.5 to 53.0). The cells in band went from 3 to 5:
Hargrim v Skerrow in 2v2 on arena01 (40.0) and in 3v3 on both arenas, and
Lumeth v Quillon in 2v2 and 3v3 on arena02 (57.0 and 52.0); Lumeth v Quillon
in 3v3 on arena01 left it (77.0). The summed distance of the 24 cells to the
band went from 675.5 to 666.5 points. Per champion Hargrim 16.1, Lumeth 89.2,
Quillon 75.6 and Skerrow 19.1. No match hit the budget: the stall of #123 does
not occur in this run, but the rule behind it is unchanged and the issue stays
open. The keep rule of decisions 28 and 32 of batch #105 (a change is kept
when its target cell moves toward the band, no in-band cell leaves it and the
summed distance falls by at least 7.0 points) governs kit candidates and does
not apply to a bot change, which is measured whole, as the dash hold of #98
was (decision 3 of batch #134). Sections 5 and 6 stay the record of the report
at 9a9c653 and are for the second tuning pass (batch 12) to read again. The
four stalls of 6.2 that turned the no-stall clause red for four candidates are
gone with the tolerance of #137 and pinned (#129, bots.md, Testing); their four
rows are annotated in 6.2, and the four-kit block was as generated.

Note (2026-10-26, #123): the premise above that the rule behind the stall of
#123 is unchanged was wrong. The stall is the same state as those four, a
champion one ulp inside an inflated obstacle, so it is gone with the tolerance
of #137 as well and pinned (#123, bots.md, Testing). No bots rule was missing
and the four-kit block was as generated: no source it reads changed.

<!-- balance:report -->
Generated by `npm run balance` from the sources at `299bb4d`.

Seeds 1 to 28 for each 2v2 config and 1 to 4 for each 3v3 config, every bot at the normal tier with its team's sight and a memory of 5 s. X's rate
is the share of the decided matches X won, in percent; the band is 40 to 60
inclusive, on the exact rate.
Cells in band: 28 of 216.

### Cells

| Mode | Arena | X v Y | Fills (X's rate) | Seeds / matches | X rate % | X wins as A | X wins as B | Verdict | Round mean | Round longest | Sudden-death rounds | First hit mean | Drawn rounds | Budget hits |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2v2 | arena01 | brimwick v durnhal | hargrim 78.6, lumeth 81.5, ondrel 100.0, quillon 100.0, skerrow 89.3, wrenna 96.3, ysmeer 100.0 | 28 / 196 | 92.3 | 86/97 | 93/97 | outside | 1061 | 3316 | 33 of 675 | 124 | 0 | 2 |
| 2v2 | arena01 | brimwick v hargrim | durnhal 100.0, lumeth 46.4, ondrel 100.0, quillon 100.0, skerrow 82.1, wrenna 100.0, ysmeer 100.0 | 28 / 196 | 89.7 | 85/97 | 89/97 | outside | 1025 | 2401 | 35 of 674 | 124 | 1 | 2 |
| 2v2 | arena01 | brimwick v lumeth | durnhal 0.0, hargrim 0.0, ondrel 7.4, quillon 3.6, skerrow 3.6, wrenna 14.8, ysmeer 26.9 | 28 / 196 | 7.9 | 7/95 | 8/95 | outside | 1256 | 3715 | 19 of 671 | 133 | 1 | 6 |
| 2v2 | arena01 | brimwick v ondrel | durnhal 75.0, hargrim 74.1, lumeth 3.6, quillon 32.1, skerrow 55.6, wrenna 75.0, ysmeer 74.1 | 28 / 196 | 55.0 | 52/94 | 52/95 | in band | 1077 | 3817 | 66 of 736 | 123 | 2 | 7 |
| 2v2 | arena01 | brimwick v quillon | durnhal 12.0, hargrim 11.1, lumeth 7.4, ondrel 42.9, skerrow 21.4, wrenna 7.7, ysmeer 21.4 | 28 / 196 | 18.0 | 15/94 | 19/95 | outside | 1011 | 3663 | 35 of 736 | 134 | 1 | 7 |
| 2v2 | arena01 | brimwick v skerrow | durnhal 100.0, hargrim 100.0, lumeth 71.4, ondrel 100.0, quillon 100.0, wrenna 100.0, ysmeer 96.4 | 28 / 196 | 95.4 | 90/96 | 95/98 | outside | 949 | 2225 | 18 of 668 | 121 | 2 | 2 |
| 2v2 | arena01 | brimwick v wrenna | durnhal 0.0, hargrim 7.1, lumeth 96.3, ondrel 0.0, quillon 32.1, skerrow 3.6, ysmeer 0.0 | 28 / 196 | 19.5 | 19/97 | 19/98 | outside | 1269 | 3363 | 64 of 726 | 133 | 0 | 1 |
| 2v2 | arena01 | brimwick v ysmeer | durnhal 40.7, hargrim 25.9, lumeth 42.9, ondrel 10.7, quillon 3.6, skerrow 35.7, wrenna 36.0 | 28 / 196 | 27.7 | 29/95 | 24/96 | outside | 1094 | 5190 | 50 of 774 | 122 | 1 | 5 |
| 2v2 | arena01 | durnhal v hargrim | brimwick 60.0, lumeth 100.0, ondrel 76.9, quillon 32.1, skerrow 42.9, wrenna 54.2, ysmeer 53.6 | 28 / 196 | 59.7 | 51/94 | 60/92 | in band | 1445 | 5356 | 113 of 728 | 133 | 4 | 10 |
| 2v2 | arena01 | durnhal v lumeth | brimwick 0.0, hargrim 0.0, ondrel 0.0, quillon 0.0, skerrow 0.0, wrenna 0.0, ysmeer 0.0 | 28 / 196 | 0.0 | 0/98 | 0/96 | outside | 1049 | 2218 | 8 of 600 | 124 | 0 | 2 |
| 2v2 | arena01 | durnhal v ondrel | brimwick 0.0, hargrim 10.7, lumeth 0.0, quillon 0.0, skerrow 0.0, wrenna 7.4, ysmeer 0.0 | 28 / 196 | 2.6 | 1/96 | 4/98 | outside | 1109 | 4580 | 25 of 642 | 122 | 0 | 2 |
| 2v2 | arena01 | durnhal v quillon | brimwick 0.0, hargrim 0.0, lumeth 0.0, ondrel 0.0, skerrow 0.0, wrenna 0.0, ysmeer 0.0 | 28 / 196 | 0.0 | 0/97 | 0/98 | outside | 934 | 2451 | 4 of 608 | 130 | 1 | 1 |
| 2v2 | arena01 | durnhal v skerrow | brimwick 51.9, hargrim 3.6, lumeth 25.9, ondrel 35.7, quillon 57.1, wrenna 52.0, ysmeer 34.6 | 28 / 196 | 37.0 | 30/94 | 40/95 | outside | 1198 | 4602 | 77 of 793 | 121 | 9 | 7 |
| 2v2 | arena01 | durnhal v wrenna | brimwick 0.0, hargrim 0.0, lumeth 46.4, ondrel 0.0, quillon 0.0, skerrow 3.7, ysmeer 0.0 | 28 / 196 | 7.3 | 4/98 | 10/95 | outside | 1200 | 4260 | 32 of 663 | 128 | 0 | 3 |
| 2v2 | arena01 | durnhal v ysmeer | brimwick 0.0, hargrim 0.0, lumeth 7.4, ondrel 0.0, quillon 0.0, skerrow 3.7, wrenna 0.0 | 28 / 196 | 1.5 | 1/97 | 2/97 | outside | 1072 | 4969 | 19 of 644 | 132 | 0 | 2 |
| 2v2 | arena01 | hargrim v lumeth | brimwick 0.0, durnhal 0.0, ondrel 0.0, quillon 0.0, skerrow 0.0, wrenna 0.0, ysmeer 0.0 | 28 / 196 | 0.0 | 0/98 | 0/97 | outside | 995 | 2390 | 15 of 614 | 123 | 1 | 1 |
| 2v2 | arena01 | hargrim v ondrel | brimwick 3.7, durnhal 0.0, lumeth 3.6, quillon 0.0, skerrow 0.0, wrenna 0.0, ysmeer 0.0 | 28 / 196 | 1.0 | 0/97 | 2/97 | outside | 1027 | 2991 | 31 of 649 | 120 | 0 | 2 |
| 2v2 | arena01 | hargrim v quillon | brimwick 0.0, durnhal 0.0, lumeth 7.1, ondrel 0.0, skerrow 0.0, wrenna 0.0, ysmeer 0.0 | 28 / 196 | 1.0 | 1/98 | 1/96 | outside | 904 | 2212 | 2 of 616 | 129 | 1 | 2 |
| 2v2 | arena01 | hargrim v skerrow | brimwick 57.1, durnhal 0.0, lumeth 0.0, ondrel 14.3, quillon 35.7, wrenna 37.5, ysmeer 57.7 | 28 / 196 | 28.4 | 24/94 | 30/96 | outside | 1130 | 3212 | 59 of 764 | 119 | 14 | 6 |
| 2v2 | arena01 | hargrim v wrenna | brimwick 0.0, durnhal 7.1, lumeth 81.5, ondrel 0.0, quillon 0.0, skerrow 7.4, ysmeer 0.0 | 28 / 196 | 13.4 | 14/97 | 12/97 | outside | 1166 | 3099 | 33 of 685 | 127 | 0 | 2 |
| 2v2 | arena01 | hargrim v ysmeer | brimwick 0.0, durnhal 0.0, lumeth 29.6, ondrel 0.0, quillon 0.0, skerrow 0.0, wrenna 3.7 | 28 / 196 | 4.6 | 6/98 | 3/96 | outside | 1045 | 3256 | 20 of 650 | 132 | 1 | 2 |
| 2v2 | arena01 | lumeth v ondrel | brimwick 71.4, durnhal 100.0, hargrim 100.0, quillon 71.4, skerrow 100.0, wrenna 65.4, ysmeer 67.9 | 28 / 196 | 81.7 | 76/93 | 76/93 | outside | 1233 | 2612 | 40 of 715 | 126 | 1 | 10 |
| 2v2 | arena01 | lumeth v quillon | brimwick 53.6, durnhal 70.8, hargrim 87.5, ondrel 66.7, skerrow 92.9, wrenna 51.9, ysmeer 32.1 | 28 / 196 | 64.5 | 60/94 | 60/92 | outside | 1190 | 2377 | 29 of 739 | 132 | 0 | 10 |
| 2v2 | arena01 | lumeth v skerrow | brimwick 100.0, durnhal 100.0, hargrim 100.0, ondrel 100.0, quillon 100.0, wrenna 100.0, ysmeer 100.0 | 28 / 196 | 100.0 | 94/94 | 98/98 | outside | 933 | 2314 | 11 of 628 | 125 | 1 | 4 |
| 2v2 | arena01 | lumeth v wrenna | brimwick 92.9, durnhal 100.0, hargrim 100.0, ondrel 60.7, quillon 89.3, skerrow 100.0, ysmeer 71.4 | 28 / 196 | 87.8 | 87/98 | 85/98 | outside | 1456 | 3436 | 42 of 691 | 137 | 0 | 0 |
| 2v2 | arena01 | lumeth v ysmeer | brimwick 51.9, durnhal 100.0, hargrim 100.0, ondrel 44.4, quillon 57.1, skerrow 100.0, wrenna 29.6 | 28 / 196 | 68.8 | 67/96 | 63/93 | outside | 1281 | 3224 | 48 of 720 | 134 | 0 | 7 |
| 2v2 | arena01 | ondrel v quillon | brimwick 14.3, durnhal 14.3, hargrim 10.7, lumeth 69.2, skerrow 17.9, wrenna 22.2, ysmeer 10.7 | 28 / 196 | 22.3 | 24/96 | 19/97 | outside | 1042 | 4992 | 32 of 740 | 133 | 1 | 3 |
| 2v2 | arena01 | ondrel v skerrow | brimwick 100.0, durnhal 100.0, hargrim 100.0, lumeth 100.0, quillon 100.0, wrenna 92.6, ysmeer 100.0 | 28 / 196 | 99.0 | 96/97 | 95/96 | outside | 964 | 3890 | 20 of 645 | 121 | 0 | 3 |
| 2v2 | arena01 | ondrel v wrenna | brimwick 0.0, durnhal 3.6, hargrim 7.7, lumeth 96.4, quillon 35.7, skerrow 14.8, ysmeer 0.0 | 28 / 196 | 22.8 | 21/97 | 23/96 | outside | 1232 | 3561 | 48 of 712 | 132 | 0 | 3 |
| 2v2 | arena01 | ondrel v ysmeer | brimwick 14.3, durnhal 7.4, hargrim 3.6, lumeth 88.9, quillon 0.0, skerrow 28.6, wrenna 14.8 | 28 / 196 | 22.3 | 25/96 | 18/97 | outside | 1077 | 2923 | 53 of 727 | 127 | 3 | 3 |
| 2v2 | arena01 | quillon v skerrow | brimwick 100.0, durnhal 100.0, hargrim 100.0, lumeth 92.6, ondrel 100.0, wrenna 100.0, ysmeer 100.0 | 28 / 196 | 99.0 | 95/97 | 97/97 | outside | 873 | 2429 | 7 of 632 | 133 | 0 | 2 |
| 2v2 | arena01 | quillon v wrenna | brimwick 7.1, durnhal 71.4, hargrim 88.9, lumeth 100.0, ondrel 28.6, skerrow 78.6, ysmeer 17.9 | 28 / 196 | 55.7 | 49/96 | 59/98 | in band | 1220 | 3239 | 54 of 755 | 133 | 1 | 2 |
| 2v2 | arena01 | quillon v ysmeer | brimwick 18.5, durnhal 65.4, hargrim 87.5, lumeth 70.4, ondrel 17.9, skerrow 78.6, wrenna 51.9 | 28 / 196 | 55.1 | 56/94 | 47/93 | in band | 1083 | 5302 | 48 of 760 | 134 | 1 | 9 |
| 2v2 | arena01 | skerrow v wrenna | brimwick 0.0, durnhal 0.0, hargrim 11.1, lumeth 71.4, ondrel 0.0, quillon 0.0, ysmeer 0.0 | 28 / 196 | 11.9 | 10/98 | 13/96 | outside | 1034 | 2400 | 19 of 669 | 130 | 0 | 2 |
| 2v2 | arena01 | skerrow v ysmeer | brimwick 0.0, durnhal 0.0, hargrim 0.0, lumeth 32.1, ondrel 0.0, quillon 0.0, wrenna 7.4 | 28 / 196 | 5.7 | 5/98 | 6/96 | outside | 974 | 2280 | 18 of 669 | 130 | 0 | 2 |
| 2v2 | arena01 | wrenna v ysmeer | brimwick 71.4, durnhal 75.0, hargrim 76.0, lumeth 22.2, ondrel 85.7, quillon 29.6, skerrow 78.6 | 28 / 196 | 62.8 | 58/95 | 62/96 | outside | 1310 | 3307 | 70 of 766 | 129 | 1 | 5 |
| 2v2 | arena02 | brimwick v durnhal | hargrim 100.0, lumeth 92.9, ondrel 100.0, quillon 100.0, skerrow 100.0, wrenna 89.3, ysmeer 96.4 | 28 / 196 | 96.9 | 97/98 | 93/98 | outside | 1056 | 3327 | 24 of 648 | 113 | 1 | 0 |
| 2v2 | arena02 | brimwick v hargrim | durnhal 100.0, lumeth 100.0, ondrel 100.0, quillon 100.0, skerrow 100.0, wrenna 96.4, ysmeer 96.4 | 28 / 196 | 99.0 | 98/98 | 96/98 | outside | 994 | 2672 | 17 of 635 | 113 | 0 | 0 |
| 2v2 | arena02 | brimwick v lumeth | durnhal 0.0, hargrim 0.0, ondrel 0.0, quillon 0.0, skerrow 0.0, wrenna 0.0, ysmeer 0.0 | 28 / 196 | 0.0 | 0/98 | 0/98 | outside | 1208 | 3042 | 23 of 638 | 117 | 0 | 0 |
| 2v2 | arena02 | brimwick v ondrel | durnhal 67.9, hargrim 60.7, lumeth 10.7, quillon 32.1, skerrow 67.9, wrenna 50.0, ysmeer 82.1 | 28 / 196 | 53.1 | 62/98 | 42/98 | in band | 1181 | 5359 | 76 of 786 | 114 | 5 | 0 |
| 2v2 | arena02 | brimwick v quillon | durnhal 0.0, hargrim 0.0, lumeth 67.9, ondrel 0.0, skerrow 7.1, wrenna 14.3, ysmeer 39.3 | 28 / 196 | 18.4 | 19/98 | 17/98 | outside | 1017 | 5335 | 30 of 729 | 118 | 1 | 0 |
| 2v2 | arena02 | brimwick v skerrow | durnhal 100.0, hargrim 100.0, lumeth 96.4, ondrel 100.0, quillon 100.0, wrenna 92.9, ysmeer 89.3 | 28 / 196 | 96.9 | 95/98 | 95/98 | outside | 938 | 2664 | 24 of 660 | 113 | 0 | 0 |
| 2v2 | arena02 | brimwick v wrenna | durnhal 32.1, hargrim 50.0, lumeth 100.0, ondrel 7.1, quillon 7.1, skerrow 32.1, ysmeer 10.7 | 28 / 196 | 34.2 | 33/98 | 34/98 | outside | 1112 | 2565 | 126 of 747 | 119 | 0 | 0 |
| 2v2 | arena02 | brimwick v ysmeer | durnhal 7.1, hargrim 0.0, lumeth 0.0, ondrel 7.1, quillon 7.1, skerrow 7.1, wrenna 3.6 | 28 / 196 | 4.6 | 5/98 | 4/98 | outside | 1145 | 5063 | 64 of 715 | 115 | 0 | 0 |
| 2v2 | arena02 | durnhal v hargrim | brimwick 28.6, lumeth 92.9, ondrel 50.0, quillon 46.4, skerrow 21.4, wrenna 50.0, ysmeer 57.1 | 28 / 196 | 49.5 | 46/98 | 51/98 | in band | 1348 | 5118 | 81 of 816 | 134 | 10 | 0 |
| 2v2 | arena02 | durnhal v lumeth | brimwick 0.0, hargrim 0.0, ondrel 0.0, quillon 0.0, skerrow 0.0, wrenna 0.0, ysmeer 0.0 | 28 / 196 | 0.0 | 0/98 | 0/98 | outside | 999 | 1981 | 13 of 600 | 113 | 0 | 0 |
| 2v2 | arena02 | durnhal v ondrel | brimwick 0.0, hargrim 0.0, lumeth 3.6, quillon 0.0, skerrow 3.6, wrenna 3.6, ysmeer 0.0 | 28 / 196 | 1.5 | 3/98 | 0/98 | outside | 1176 | 5004 | 35 of 641 | 116 | 0 | 0 |
| 2v2 | arena02 | durnhal v quillon | brimwick 0.0, hargrim 0.0, lumeth 0.0, ondrel 0.0, skerrow 0.0, wrenna 0.0, ysmeer 0.0 | 28 / 196 | 0.0 | 0/98 | 0/98 | outside | 878 | 2218 | 12 of 609 | 115 | 0 | 0 |
| 2v2 | arena02 | durnhal v skerrow | brimwick 39.3, hargrim 25.0, lumeth 0.0, ondrel 53.6, quillon 46.4, wrenna 35.7, ysmeer 50.0 | 28 / 196 | 35.7 | 28/98 | 42/98 | outside | 1159 | 4438 | 81 of 799 | 116 | 7 | 0 |
| 2v2 | arena02 | durnhal v wrenna | brimwick 0.0, hargrim 3.6, lumeth 21.4, ondrel 0.0, quillon 0.0, skerrow 0.0, ysmeer 0.0 | 28 / 196 | 3.6 | 6/98 | 1/98 | outside | 1125 | 4404 | 28 of 644 | 115 | 0 | 0 |
| 2v2 | arena02 | durnhal v ysmeer | brimwick 0.0, hargrim 0.0, lumeth 10.7, ondrel 0.0, quillon 0.0, skerrow 0.0, wrenna 0.0 | 28 / 196 | 1.5 | 1/98 | 2/98 | outside | 1016 | 4271 | 22 of 644 | 133 | 1 | 0 |
| 2v2 | arena02 | hargrim v lumeth | brimwick 0.0, durnhal 0.0, ondrel 0.0, quillon 0.0, skerrow 0.0, wrenna 0.0, ysmeer 0.0 | 28 / 196 | 0.0 | 0/98 | 0/98 | outside | 942 | 2121 | 18 of 604 | 112 | 0 | 0 |
| 2v2 | arena02 | hargrim v ondrel | brimwick 0.0, durnhal 0.0, lumeth 3.6, quillon 0.0, skerrow 0.0, wrenna 0.0, ysmeer 0.0 | 28 / 196 | 0.5 | 0/98 | 1/98 | outside | 1110 | 5082 | 30 of 642 | 116 | 0 | 0 |
| 2v2 | arena02 | hargrim v quillon | brimwick 0.0, durnhal 0.0, lumeth 0.0, ondrel 0.0, skerrow 0.0, wrenna 0.0, ysmeer 0.0 | 28 / 196 | 0.0 | 0/98 | 0/98 | outside | 865 | 2454 | 8 of 611 | 115 | 0 | 0 |
| 2v2 | arena02 | hargrim v skerrow | brimwick 60.7, durnhal 0.0, lumeth 3.6, ondrel 42.9, quillon 46.4, wrenna 50.0, ysmeer 32.1 | 28 / 196 | 33.7 | 31/98 | 35/98 | outside | 1142 | 3282 | 48 of 774 | 116 | 9 | 0 |
| 2v2 | arena02 | hargrim v wrenna | brimwick 3.6, durnhal 0.0, lumeth 39.3, ondrel 0.0, quillon 0.0, skerrow 3.6, ysmeer 0.0 | 28 / 196 | 6.6 | 6/98 | 7/98 | outside | 1018 | 3057 | 28 of 661 | 114 | 0 | 0 |
| 2v2 | arena02 | hargrim v ysmeer | brimwick 0.0, durnhal 21.4, lumeth 7.1, ondrel 0.0, quillon 0.0, skerrow 0.0, wrenna 0.0 | 28 / 196 | 4.1 | 5/98 | 3/98 | outside | 985 | 3022 | 33 of 662 | 132 | 1 | 0 |
| 2v2 | arena02 | lumeth v ondrel | brimwick 96.4, durnhal 96.4, hargrim 100.0, quillon 92.9, skerrow 96.4, wrenna 89.3, ysmeer 100.0 | 28 / 196 | 95.9 | 93/98 | 95/98 | outside | 1213 | 2697 | 21 of 716 | 116 | 2 | 0 |
| 2v2 | arena02 | lumeth v quillon | brimwick 50.0, durnhal 57.1, hargrim 42.9, ondrel 46.4, skerrow 67.9, wrenna 53.6, ysmeer 92.9 | 28 / 196 | 58.7 | 54/98 | 61/98 | in band | 1114 | 2906 | 38 of 811 | 120 | 1 | 0 |
| 2v2 | arena02 | lumeth v skerrow | brimwick 100.0, durnhal 100.0, hargrim 100.0, ondrel 100.0, quillon 100.0, wrenna 100.0, ysmeer 89.3 | 28 / 196 | 98.5 | 97/98 | 96/98 | outside | 952 | 2443 | 10 of 614 | 113 | 4 | 0 |
| 2v2 | arena02 | lumeth v wrenna | brimwick 28.6, durnhal 96.4, hargrim 92.9, ondrel 50.0, quillon 46.4, skerrow 96.4, ysmeer 71.4 | 28 / 196 | 68.9 | 67/98 | 68/98 | outside | 1266 | 2637 | 92 of 734 | 124 | 1 | 0 |
| 2v2 | arena02 | lumeth v ysmeer | brimwick 92.9, durnhal 92.9, hargrim 100.0, ondrel 100.0, quillon 92.9, skerrow 92.9, wrenna 92.9 | 28 / 196 | 94.9 | 89/98 | 97/98 | outside | 1248 | 3719 | 33 of 664 | 123 | 1 | 0 |
| 2v2 | arena02 | ondrel v quillon | brimwick 35.7, durnhal 7.1, hargrim 7.1, lumeth 100.0, skerrow 21.4, wrenna 7.1, ysmeer 64.3 | 28 / 196 | 34.7 | 35/98 | 33/98 | outside | 981 | 5334 | 36 of 722 | 118 | 1 | 0 |
| 2v2 | arena02 | ondrel v skerrow | brimwick 100.0, durnhal 42.9, hargrim 96.4, lumeth 85.7, quillon 100.0, wrenna 85.7, ysmeer 100.0 | 28 / 196 | 87.2 | 85/98 | 86/98 | outside | 1016 | 3922 | 45 of 698 | 116 | 0 | 0 |
| 2v2 | arena02 | ondrel v wrenna | brimwick 0.0, durnhal 10.7, hargrim 46.4, lumeth 100.0, quillon 7.1, skerrow 32.1, ysmeer 3.6 | 28 / 196 | 28.6 | 27/98 | 29/98 | outside | 1162 | 2905 | 123 of 722 | 116 | 0 | 0 |
| 2v2 | arena02 | ondrel v ysmeer | brimwick 0.0, durnhal 3.6, hargrim 7.1, lumeth 64.3, quillon 28.6, skerrow 3.6, wrenna 25.0 | 28 / 196 | 18.9 | 28/98 | 9/98 | outside | 1147 | 5335 | 48 of 731 | 121 | 1 | 0 |
| 2v2 | arena02 | quillon v skerrow | brimwick 100.0, durnhal 100.0, hargrim 100.0, lumeth 92.9, ondrel 100.0, wrenna 100.0, ysmeer 100.0 | 28 / 196 | 99.0 | 97/98 | 97/98 | outside | 827 | 2003 | 9 of 617 | 115 | 1 | 0 |
| 2v2 | arena02 | quillon v wrenna | brimwick 50.0, durnhal 82.1, hargrim 89.3, lumeth 53.6, ondrel 75.0, skerrow 75.0, ysmeer 25.0 | 28 / 196 | 64.3 | 64/98 | 62/98 | outside | 1270 | 4994 | 61 of 774 | 120 | 1 | 0 |
| 2v2 | arena02 | quillon v ysmeer | brimwick 57.1, durnhal 82.1, hargrim 85.7, lumeth 0.0, ondrel 85.7, skerrow 75.0, wrenna 39.3 | 28 / 196 | 60.7 | 56/98 | 63/98 | outside | 953 | 3501 | 44 of 768 | 121 | 2 | 0 |
| 2v2 | arena02 | skerrow v wrenna | brimwick 0.0, durnhal 0.0, hargrim 0.0, lumeth 39.3, ondrel 0.0, quillon 0.0, ysmeer 3.6 | 28 / 196 | 6.1 | 4/98 | 8/98 | outside | 980 | 2801 | 40 of 666 | 114 | 0 | 0 |
| 2v2 | arena02 | skerrow v ysmeer | brimwick 0.0, durnhal 0.0, hargrim 0.0, lumeth 7.1, ondrel 0.0, quillon 0.0, wrenna 0.0 | 28 / 196 | 1.0 | 1/98 | 1/98 | outside | 896 | 2711 | 16 of 629 | 127 | 0 | 0 |
| 2v2 | arena02 | wrenna v ysmeer | brimwick 85.7, durnhal 21.4, hargrim 32.1, lumeth 0.0, ondrel 85.7, quillon 42.9, skerrow 50.0 | 28 / 196 | 45.4 | 53/98 | 36/98 | in band | 1146 | 3387 | 172 of 771 | 121 | 0 | 0 |
| 2v2 | arena03 | brimwick v durnhal | hargrim 100.0, lumeth 96.4, ondrel 100.0, quillon 100.0, skerrow 100.0, wrenna 88.9, ysmeer 100.0 | 28 / 196 | 97.9 | 97/98 | 94/97 | outside | 1043 | 4432 | 8 of 620 | 150 | 0 | 1 |
| 2v2 | arena03 | brimwick v hargrim | durnhal 100.0, lumeth 85.7, ondrel 100.0, quillon 100.0, skerrow 100.0, wrenna 100.0, ysmeer 100.0 | 28 / 196 | 98.0 | 96/98 | 96/98 | outside | 1002 | 2343 | 4 of 632 | 150 | 1 | 0 |
| 2v2 | arena03 | brimwick v lumeth | durnhal 0.0, hargrim 0.0, ondrel 7.1, quillon 10.7, skerrow 0.0, wrenna 28.6, ysmeer 60.7 | 28 / 196 | 15.3 | 17/98 | 13/98 | outside | 1258 | 3006 | 5 of 687 | 158 | 0 | 0 |
| 2v2 | arena03 | brimwick v ondrel | durnhal 78.6, hargrim 78.6, lumeth 0.0, quillon 57.1, skerrow 39.3, wrenna 78.6, ysmeer 100.0 | 28 / 196 | 61.7 | 64/98 | 57/98 | outside | 1044 | 3134 | 7 of 757 | 161 | 0 | 0 |
| 2v2 | arena03 | brimwick v quillon | durnhal 0.0, hargrim 7.1, lumeth 0.0, ondrel 53.6, skerrow 7.1, wrenna 53.6, ysmeer 46.4 | 28 / 196 | 24.0 | 23/98 | 24/98 | outside | 1010 | 2864 | 12 of 747 | 130 | 1 | 0 |
| 2v2 | arena03 | brimwick v skerrow | durnhal 100.0, hargrim 100.0, lumeth 96.4, ondrel 100.0, quillon 100.0, wrenna 100.0, ysmeer 100.0 | 28 / 196 | 99.5 | 98/98 | 96/97 | outside | 931 | 2589 | 2 of 633 | 129 | 1 | 1 |
| 2v2 | arena03 | brimwick v wrenna | durnhal 3.8, hargrim 3.6, lumeth 82.1, ondrel 0.0, quillon 3.6, skerrow 25.0, ysmeer 0.0 | 28 / 196 | 17.0 | 18/98 | 15/96 | outside | 1164 | 2726 | 53 of 711 | 125 | 0 | 2 |
| 2v2 | arena03 | brimwick v ysmeer | durnhal 17.9, hargrim 35.7, lumeth 25.0, ondrel 3.6, quillon 3.6, skerrow 14.3, wrenna 0.0 | 28 / 196 | 14.3 | 14/98 | 14/98 | outside | 1075 | 2833 | 12 of 774 | 141 | 0 | 0 |
| 2v2 | arena03 | durnhal v hargrim | brimwick 53.6, lumeth 100.0, ondrel 92.9, quillon 32.1, skerrow 53.6, wrenna 50.0, ysmeer 57.1 | 28 / 196 | 62.8 | 61/98 | 62/98 | outside | 1363 | 5225 | 9 of 759 | 136 | 2 | 0 |
| 2v2 | arena03 | durnhal v lumeth | brimwick 0.0, hargrim 0.0, ondrel 0.0, quillon 0.0, skerrow 0.0, wrenna 0.0, ysmeer 0.0 | 28 / 196 | 0.0 | 0/97 | 0/98 | outside | 914 | 2131 | 1 of 593 | 138 | 0 | 1 |
| 2v2 | arena03 | durnhal v ondrel | brimwick 0.0, hargrim 0.0, lumeth 0.0, quillon 0.0, skerrow 0.0, wrenna 0.0, ysmeer 0.0 | 28 / 196 | 0.0 | 0/97 | 0/98 | outside | 1188 | 5392 | 15 of 624 | 142 | 0 | 1 |
| 2v2 | arena03 | durnhal v quillon | brimwick 0.0, hargrim 0.0, lumeth 0.0, ondrel 0.0, skerrow 0.0, wrenna 0.0, ysmeer 0.0 | 28 / 196 | 0.0 | 0/98 | 0/97 | outside | 880 | 2566 | 1 of 598 | 131 | 0 | 1 |
| 2v2 | arena03 | durnhal v skerrow | brimwick 57.1, hargrim 75.0, lumeth 42.9, ondrel 53.6, quillon 50.0, wrenna 51.9, ysmeer 64.3 | 28 / 196 | 56.4 | 61/98 | 49/97 | in band | 1163 | 3856 | 20 of 805 | 121 | 8 | 1 |
| 2v2 | arena03 | durnhal v wrenna | brimwick 0.0, hargrim 0.0, lumeth 25.9, ondrel 0.0, quillon 0.0, skerrow 3.8, ysmeer 0.0 | 28 / 196 | 4.2 | 5/96 | 3/96 | outside | 1075 | 4755 | 18 of 640 | 127 | 0 | 4 |
| 2v2 | arena03 | durnhal v ysmeer | brimwick 0.0, hargrim 0.0, lumeth 0.0, ondrel 0.0, quillon 0.0, skerrow 0.0, wrenna 0.0 | 28 / 196 | 0.0 | 0/98 | 0/97 | outside | 1006 | 3869 | 8 of 617 | 135 | 0 | 1 |
| 2v2 | arena03 | hargrim v lumeth | brimwick 0.0, durnhal 0.0, ondrel 0.0, quillon 0.0, skerrow 0.0, wrenna 0.0, ysmeer 0.0 | 28 / 196 | 0.0 | 0/98 | 0/98 | outside | 960 | 2555 | 4 of 634 | 137 | 0 | 0 |
| 2v2 | arena03 | hargrim v ondrel | brimwick 0.0, durnhal 0.0, lumeth 25.0, quillon 7.1, skerrow 0.0, wrenna 14.3, ysmeer 0.0 | 28 / 196 | 6.6 | 11/98 | 2/98 | outside | 1088 | 4894 | 5 of 661 | 144 | 0 | 0 |
| 2v2 | arena03 | hargrim v quillon | brimwick 0.0, durnhal 0.0, lumeth 7.1, ondrel 0.0, skerrow 0.0, wrenna 0.0, ysmeer 0.0 | 28 / 196 | 1.0 | 2/98 | 0/98 | outside | 848 | 2431 | 3 of 609 | 130 | 0 | 0 |
| 2v2 | arena03 | hargrim v skerrow | brimwick 78.6, durnhal 0.0, lumeth 3.6, ondrel 57.1, quillon 89.3, wrenna 28.6, ysmeer 64.3 | 28 / 196 | 45.9 | 39/98 | 51/98 | in band | 1115 | 2977 | 12 of 744 | 121 | 2 | 0 |
| 2v2 | arena03 | hargrim v wrenna | brimwick 0.0, durnhal 0.0, lumeth 55.6, ondrel 0.0, quillon 0.0, skerrow 0.0, ysmeer 0.0 | 28 / 196 | 7.8 | 8/98 | 7/95 | outside | 998 | 2998 | 16 of 629 | 126 | 0 | 3 |
| 2v2 | arena03 | hargrim v ysmeer | brimwick 0.0, durnhal 0.0, lumeth 21.4, ondrel 0.0, quillon 0.0, skerrow 3.6, wrenna 3.6 | 28 / 196 | 4.1 | 8/98 | 0/98 | outside | 1010 | 3131 | 12 of 644 | 139 | 0 | 0 |
| 2v2 | arena03 | lumeth v ondrel | brimwick 39.3, durnhal 100.0, hargrim 100.0, quillon 35.7, skerrow 100.0, wrenna 57.1, ysmeer 39.3 | 28 / 196 | 67.3 | 66/98 | 66/98 | outside | 1210 | 2481 | 6 of 743 | 155 | 0 | 0 |
| 2v2 | arena03 | lumeth v quillon | brimwick 82.1, durnhal 78.6, hargrim 64.3, ondrel 92.9, skerrow 89.3, wrenna 57.1, ysmeer 60.7 | 28 / 196 | 75.0 | 70/98 | 77/98 | outside | 1273 | 2959 | 5 of 778 | 131 | 1 | 0 |
| 2v2 | arena03 | lumeth v skerrow | brimwick 100.0, durnhal 100.0, hargrim 100.0, ondrel 100.0, quillon 100.0, wrenna 100.0, ysmeer 100.0 | 28 / 196 | 100.0 | 98/98 | 97/97 | outside | 910 | 2694 | 1 of 593 | 121 | 0 | 1 |
| 2v2 | arena03 | lumeth v wrenna | brimwick 71.4, durnhal 100.0, hargrim 100.0, ondrel 60.7, quillon 92.9, skerrow 100.0, ysmeer 32.1 | 28 / 196 | 79.5 | 80/97 | 75/98 | outside | 1377 | 3177 | 38 of 724 | 128 | 0 | 1 |
| 2v2 | arena03 | lumeth v ysmeer | brimwick 50.0, durnhal 92.9, hargrim 100.0, ondrel 64.3, quillon 60.7, skerrow 100.0, wrenna 7.7 | 28 / 196 | 68.6 | 65/98 | 68/96 | outside | 1310 | 3013 | 13 of 735 | 138 | 1 | 2 |
| 2v2 | arena03 | ondrel v quillon | brimwick 21.4, durnhal 0.0, hargrim 3.6, lumeth 92.9, skerrow 14.3, wrenna 21.4, ysmeer 7.1 | 28 / 196 | 23.0 | 21/98 | 24/98 | outside | 1005 | 4837 | 13 of 760 | 128 | 1 | 0 |
| 2v2 | arena03 | ondrel v skerrow | brimwick 100.0, durnhal 100.0, hargrim 100.0, lumeth 92.9, quillon 100.0, wrenna 92.9, ysmeer 100.0 | 28 / 196 | 98.0 | 97/98 | 95/98 | outside | 1029 | 3179 | 2 of 630 | 126 | 1 | 0 |
| 2v2 | arena03 | ondrel v wrenna | brimwick 0.0, durnhal 3.6, hargrim 17.9, lumeth 100.0, quillon 21.4, skerrow 46.4, ysmeer 0.0 | 28 / 196 | 27.0 | 28/98 | 25/98 | outside | 1113 | 2357 | 49 of 685 | 125 | 1 | 0 |
| 2v2 | arena03 | ondrel v ysmeer | brimwick 3.6, durnhal 0.0, hargrim 7.1, lumeth 57.1, quillon 7.1, skerrow 10.7, wrenna 3.7 | 28 / 196 | 12.8 | 14/98 | 11/97 | outside | 1069 | 5152 | 5 of 724 | 135 | 1 | 1 |
| 2v2 | arena03 | quillon v skerrow | brimwick 100.0, durnhal 100.0, hargrim 100.0, lumeth 100.0, ondrel 100.0, wrenna 100.0, ysmeer 100.0 | 28 / 196 | 100.0 | 98/98 | 98/98 | outside | 817 | 2012 | 0 of 603 | 123 | 0 | 0 |
| 2v2 | arena03 | quillon v wrenna | brimwick 7.1, durnhal 66.7, hargrim 89.3, lumeth 100.0, ondrel 17.9, skerrow 64.3, ysmeer 14.3 | 28 / 196 | 51.3 | 49/98 | 51/97 | in band | 1150 | 2852 | 7 of 760 | 125 | 0 | 1 |
| 2v2 | arena03 | quillon v ysmeer | brimwick 28.6, durnhal 82.1, hargrim 75.0, lumeth 60.7, ondrel 10.7, skerrow 60.7, wrenna 10.7 | 28 / 196 | 46.9 | 43/98 | 49/98 | in band | 1055 | 4920 | 9 of 768 | 130 | 0 | 0 |
| 2v2 | arena03 | skerrow v wrenna | brimwick 0.0, durnhal 3.6, hargrim 0.0, lumeth 25.0, ondrel 0.0, quillon 0.0, ysmeer 0.0 | 28 / 196 | 4.1 | 1/98 | 7/97 | outside | 966 | 2444 | 16 of 652 | 121 | 0 | 1 |
| 2v2 | arena03 | skerrow v ysmeer | brimwick 0.0, durnhal 0.0, hargrim 0.0, lumeth 3.7, ondrel 0.0, quillon 0.0, wrenna 0.0 | 28 / 196 | 0.5 | 0/97 | 1/97 | outside | 884 | 2833 | 3 of 621 | 128 | 0 | 2 |
| 2v2 | arena03 | wrenna v ysmeer | brimwick 100.0, durnhal 88.9, hargrim 82.1, lumeth 25.0, ondrel 89.3, quillon 82.1, skerrow 82.1 | 28 / 196 | 78.5 | 74/97 | 79/98 | outside | 1235 | 2622 | 72 of 745 | 132 | 0 | 1 |
| 3v3 | arena01 | brimwick v durnhal | hargrim+lumeth 50.0, hargrim+ondrel 100.0, hargrim+quillon 100.0, hargrim+skerrow 100.0, hargrim+wrenna 100.0, hargrim+ysmeer 100.0, lumeth+hargrim 100.0, lumeth+ondrel 75.0, lumeth+quillon 75.0, lumeth+skerrow 100.0, lumeth+wrenna 75.0, lumeth+ysmeer 50.0, ondrel+hargrim 100.0, ondrel+lumeth 100.0, ondrel+quillon 100.0, ondrel+skerrow 100.0, ondrel+wrenna 100.0, ondrel+ysmeer 100.0, quillon+hargrim 100.0, quillon+lumeth 100.0, quillon+ondrel 100.0, quillon+skerrow 100.0, quillon+wrenna 100.0, quillon+ysmeer 100.0, skerrow+hargrim 100.0, skerrow+lumeth 75.0, skerrow+ondrel 100.0, skerrow+quillon 100.0, skerrow+wrenna 100.0, skerrow+ysmeer 100.0, wrenna+hargrim 100.0, wrenna+lumeth 100.0, wrenna+ondrel 100.0, wrenna+quillon 100.0, wrenna+skerrow 100.0, wrenna+ysmeer 75.0, ysmeer+hargrim 100.0, ysmeer+lumeth 100.0, ysmeer+ondrel 100.0, ysmeer+quillon 100.0, ysmeer+skerrow 100.0, ysmeer+wrenna 100.0 | 4 / 168 | 94.6 | 78/84 | 81/84 | outside | 1272 | 4279 | 27 of 586 | 125 | 0 | 0 |
| 3v3 | arena01 | brimwick v hargrim | durnhal+lumeth 100.0, durnhal+ondrel 100.0, durnhal+quillon 100.0, durnhal+skerrow 100.0, durnhal+wrenna 75.0, durnhal+ysmeer 75.0, lumeth+durnhal 100.0, lumeth+ondrel 100.0, lumeth+quillon 75.0, lumeth+skerrow 100.0, lumeth+wrenna 75.0, lumeth+ysmeer 50.0, ondrel+durnhal 100.0, ondrel+lumeth 75.0, ondrel+quillon 100.0, ondrel+skerrow 100.0, ondrel+wrenna 75.0, ondrel+ysmeer 100.0, quillon+durnhal 100.0, quillon+lumeth 75.0, quillon+ondrel 100.0, quillon+skerrow 100.0, quillon+wrenna 100.0, quillon+ysmeer 100.0, skerrow+durnhal 100.0, skerrow+lumeth 75.0, skerrow+ondrel 100.0, skerrow+quillon 100.0, skerrow+wrenna 75.0, skerrow+ysmeer 100.0, wrenna+durnhal 100.0, wrenna+lumeth 100.0, wrenna+ondrel 75.0, wrenna+quillon 100.0, wrenna+skerrow 100.0, wrenna+ysmeer 50.0, ysmeer+durnhal 100.0, ysmeer+lumeth 100.0, ysmeer+ondrel 100.0, ysmeer+quillon 100.0, ysmeer+skerrow 100.0, ysmeer+wrenna 100.0 | 4 / 168 | 91.7 | 75/84 | 79/84 | outside | 1270 | 3595 | 24 of 568 | 124 | 0 | 0 |
| 3v3 | arena01 | brimwick v lumeth | durnhal+hargrim 0.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+skerrow 0.0, durnhal+wrenna 0.0, durnhal+ysmeer 0.0, hargrim+durnhal 0.0, hargrim+ondrel 0.0, hargrim+quillon 25.0, hargrim+skerrow 0.0, hargrim+wrenna 25.0, hargrim+ysmeer 0.0, ondrel+durnhal 0.0, ondrel+hargrim 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, ondrel+ysmeer 0.0, quillon+durnhal 0.0, quillon+hargrim 0.0, quillon+ondrel 25.0, quillon+skerrow 0.0, quillon+wrenna 50.0, quillon+ysmeer 0.0, skerrow+durnhal 0.0, skerrow+hargrim 0.0, skerrow+ondrel 0.0, skerrow+quillon 25.0, skerrow+wrenna 0.0, skerrow+ysmeer 25.0, wrenna+durnhal 0.0, wrenna+hargrim 0.0, wrenna+ondrel 0.0, wrenna+quillon 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 50.0, ysmeer+durnhal 25.0, ysmeer+hargrim 0.0, ysmeer+ondrel 25.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0, ysmeer+wrenna 25.0 | 4 / 168 | 7.2 | 7/82 | 5/84 | outside | 1421 | 3125 | 26 of 618 | 129 | 1 | 2 |
| 3v3 | arena01 | brimwick v ondrel | durnhal+hargrim 75.0, durnhal+lumeth 50.0, durnhal+quillon 25.0, durnhal+skerrow 75.0, durnhal+wrenna 50.0, durnhal+ysmeer 50.0, hargrim+durnhal 75.0, hargrim+lumeth 25.0, hargrim+quillon 25.0, hargrim+skerrow 0.0, hargrim+wrenna 100.0, hargrim+ysmeer 0.0, lumeth+durnhal 50.0, lumeth+hargrim 50.0, lumeth+quillon 50.0, lumeth+skerrow 0.0, lumeth+wrenna 25.0, lumeth+ysmeer 0.0, quillon+durnhal 25.0, quillon+hargrim 50.0, quillon+lumeth 50.0, quillon+skerrow 0.0, quillon+wrenna 50.0, quillon+ysmeer 75.0, skerrow+durnhal 25.0, skerrow+hargrim 75.0, skerrow+lumeth 25.0, skerrow+quillon 25.0, skerrow+wrenna 25.0, skerrow+ysmeer 25.0, wrenna+durnhal 33.3, wrenna+hargrim 100.0, wrenna+lumeth 0.0, wrenna+quillon 75.0, wrenna+skerrow 50.0, wrenna+ysmeer 25.0, ysmeer+durnhal 25.0, ysmeer+hargrim 100.0, ysmeer+lumeth 0.0, ysmeer+quillon 75.0, ysmeer+skerrow 25.0, ysmeer+wrenna 33.3 | 4 / 168 | 40.2 | 39/84 | 27/80 | in band | 1344 | 4212 | 68 of 664 | 125 | 2 | 4 |
| 3v3 | arena01 | brimwick v quillon | durnhal+hargrim 0.0, durnhal+lumeth 0.0, durnhal+ondrel 25.0, durnhal+skerrow 25.0, durnhal+wrenna 0.0, durnhal+ysmeer 50.0, hargrim+durnhal 25.0, hargrim+lumeth 100.0, hargrim+ondrel 0.0, hargrim+skerrow 33.3, hargrim+wrenna 25.0, hargrim+ysmeer 33.3, lumeth+durnhal 25.0, lumeth+hargrim 0.0, lumeth+ondrel 100.0, lumeth+skerrow 25.0, lumeth+wrenna 25.0, lumeth+ysmeer 0.0, ondrel+durnhal 0.0, ondrel+hargrim 0.0, ondrel+lumeth 25.0, ondrel+skerrow 50.0, ondrel+wrenna 25.0, ondrel+ysmeer 0.0, skerrow+durnhal 33.3, skerrow+hargrim 33.3, skerrow+lumeth 25.0, skerrow+ondrel 25.0, skerrow+wrenna 0.0, skerrow+ysmeer 25.0, wrenna+durnhal 50.0, wrenna+hargrim 0.0, wrenna+lumeth 0.0, wrenna+ondrel 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 25.0, ysmeer+durnhal 25.0, ysmeer+hargrim 25.0, ysmeer+lumeth 0.0, ysmeer+ondrel 0.0, ysmeer+skerrow 50.0, ysmeer+wrenna 0.0 | 4 / 168 | 21.0 | 21/81 | 13/81 | outside | 1392 | 5370 | 40 of 637 | 136 | 1 | 6 |
| 3v3 | arena01 | brimwick v skerrow | durnhal+hargrim 100.0, durnhal+lumeth 100.0, durnhal+ondrel 100.0, durnhal+quillon 100.0, durnhal+wrenna 100.0, durnhal+ysmeer 100.0, hargrim+durnhal 100.0, hargrim+lumeth 100.0, hargrim+ondrel 100.0, hargrim+quillon 100.0, hargrim+wrenna 75.0, hargrim+ysmeer 100.0, lumeth+durnhal 100.0, lumeth+hargrim 100.0, lumeth+ondrel 100.0, lumeth+quillon 100.0, lumeth+wrenna 100.0, lumeth+ysmeer 100.0, ondrel+durnhal 100.0, ondrel+hargrim 100.0, ondrel+lumeth 100.0, ondrel+quillon 100.0, ondrel+wrenna 75.0, ondrel+ysmeer 100.0, quillon+durnhal 100.0, quillon+hargrim 100.0, quillon+lumeth 100.0, quillon+ondrel 100.0, quillon+wrenna 100.0, quillon+ysmeer 100.0, wrenna+durnhal 100.0, wrenna+hargrim 100.0, wrenna+lumeth 100.0, wrenna+ondrel 75.0, wrenna+quillon 100.0, wrenna+ysmeer 100.0, ysmeer+durnhal 100.0, ysmeer+hargrim 100.0, ysmeer+lumeth 100.0, ysmeer+ondrel 100.0, ysmeer+quillon 100.0, ysmeer+wrenna 75.0 | 4 / 168 | 97.6 | 80/83 | 83/84 | outside | 1255 | 5000 | 28 of 589 | 125 | 1 | 1 |
| 3v3 | arena01 | brimwick v wrenna | durnhal+hargrim 0.0, durnhal+lumeth 75.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+skerrow 0.0, durnhal+ysmeer 0.0, hargrim+durnhal 0.0, hargrim+lumeth 100.0, hargrim+ondrel 0.0, hargrim+quillon 25.0, hargrim+skerrow 33.3, hargrim+ysmeer 25.0, lumeth+durnhal 100.0, lumeth+hargrim 75.0, lumeth+ondrel 25.0, lumeth+quillon 75.0, lumeth+skerrow 100.0, lumeth+ysmeer 75.0, ondrel+durnhal 0.0, ondrel+hargrim 0.0, ondrel+lumeth 100.0, ondrel+quillon 50.0, ondrel+skerrow 0.0, ondrel+ysmeer 0.0, quillon+durnhal 25.0, quillon+hargrim 50.0, quillon+lumeth 25.0, quillon+ondrel 0.0, quillon+skerrow 25.0, quillon+ysmeer 0.0, skerrow+durnhal 0.0, skerrow+hargrim 0.0, skerrow+lumeth 100.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+ysmeer 25.0, ysmeer+durnhal 25.0, ysmeer+hargrim 25.0, ysmeer+lumeth 50.0, ysmeer+ondrel 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0 | 4 / 168 | 28.7 | 21/83 | 27/84 | outside | 1494 | 4480 | 56 of 623 | 133 | 0 | 1 |
| 3v3 | arena01 | brimwick v ysmeer | durnhal+hargrim 0.0, durnhal+lumeth 0.0, durnhal+ondrel 25.0, durnhal+quillon 0.0, durnhal+skerrow 25.0, durnhal+wrenna 25.0, hargrim+durnhal 25.0, hargrim+lumeth 50.0, hargrim+ondrel 0.0, hargrim+quillon 25.0, hargrim+skerrow 0.0, hargrim+wrenna 0.0, lumeth+durnhal 50.0, lumeth+hargrim 25.0, lumeth+ondrel 0.0, lumeth+quillon 25.0, lumeth+skerrow 25.0, lumeth+wrenna 0.0, ondrel+durnhal 0.0, ondrel+hargrim 25.0, ondrel+lumeth 0.0, ondrel+quillon 25.0, ondrel+skerrow 0.0, ondrel+wrenna 25.0, quillon+durnhal 25.0, quillon+hargrim 0.0, quillon+lumeth 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, skerrow+durnhal 25.0, skerrow+hargrim 25.0, skerrow+lumeth 0.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+wrenna 25.0, wrenna+durnhal 25.0, wrenna+hargrim 25.0, wrenna+lumeth 0.0, wrenna+ondrel 25.0, wrenna+quillon 0.0, wrenna+skerrow 25.0 | 4 / 168 | 13.9 | 7/84 | 16/81 | outside | 1384 | 4802 | 51 of 635 | 125 | 1 | 3 |
| 3v3 | arena01 | durnhal v hargrim | brimwick+lumeth 100.0, brimwick+ondrel 50.0, brimwick+quillon 0.0, brimwick+skerrow 25.0, brimwick+wrenna 75.0, brimwick+ysmeer 100.0, lumeth+brimwick 75.0, lumeth+ondrel 50.0, lumeth+quillon 100.0, lumeth+skerrow 75.0, lumeth+wrenna 100.0, lumeth+ysmeer 75.0, ondrel+brimwick 75.0, ondrel+lumeth 50.0, ondrel+quillon 50.0, ondrel+skerrow 25.0, ondrel+wrenna 25.0, ondrel+ysmeer 33.3, quillon+brimwick 33.3, quillon+lumeth 100.0, quillon+ondrel 75.0, quillon+skerrow 50.0, quillon+wrenna 25.0, quillon+ysmeer 50.0, skerrow+brimwick 50.0, skerrow+lumeth 75.0, skerrow+ondrel 75.0, skerrow+quillon 50.0, skerrow+wrenna 75.0, skerrow+ysmeer 25.0, wrenna+brimwick 100.0, wrenna+lumeth 100.0, wrenna+ondrel 25.0, wrenna+quillon 100.0, wrenna+skerrow 25.0, wrenna+ysmeer 50.0, ysmeer+brimwick 75.0, ysmeer+lumeth 100.0, ysmeer+ondrel 75.0, ysmeer+quillon 50.0, ysmeer+skerrow 50.0, ysmeer+wrenna 75.0 | 4 / 168 | 61.8 | 53/83 | 49/82 | outside | 1624 | 5376 | 85 of 658 | 131 | 1 | 3 |
| 3v3 | arena01 | durnhal v lumeth | brimwick+hargrim 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, brimwick+ysmeer 0.0, hargrim+brimwick 0.0, hargrim+ondrel 0.0, hargrim+quillon 0.0, hargrim+skerrow 0.0, hargrim+wrenna 0.0, hargrim+ysmeer 0.0, ondrel+brimwick 0.0, ondrel+hargrim 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, ondrel+ysmeer 0.0, quillon+brimwick 0.0, quillon+hargrim 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+hargrim 0.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+brimwick 0.0, wrenna+hargrim 0.0, wrenna+ondrel 0.0, wrenna+quillon 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+hargrim 0.0, ysmeer+ondrel 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0, ysmeer+wrenna 0.0 | 4 / 168 | 0.0 | 0/83 | 0/83 | outside | 1172 | 2519 | 6 of 513 | 127 | 0 | 2 |
| 3v3 | arena01 | durnhal v ondrel | brimwick+hargrim 0.0, brimwick+lumeth 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, brimwick+ysmeer 0.0, hargrim+brimwick 0.0, hargrim+lumeth 0.0, hargrim+quillon 0.0, hargrim+skerrow 0.0, hargrim+wrenna 0.0, hargrim+ysmeer 0.0, lumeth+brimwick 0.0, lumeth+hargrim 0.0, lumeth+quillon 0.0, lumeth+skerrow 0.0, lumeth+wrenna 0.0, lumeth+ysmeer 0.0, quillon+brimwick 0.0, quillon+hargrim 0.0, quillon+lumeth 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+hargrim 0.0, skerrow+lumeth 0.0, skerrow+quillon 0.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+brimwick 0.0, wrenna+hargrim 0.0, wrenna+lumeth 0.0, wrenna+quillon 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+hargrim 0.0, ysmeer+lumeth 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0, ysmeer+wrenna 0.0 | 4 / 168 | 0.0 | 0/84 | 0/83 | outside | 1311 | 5056 | 27 of 559 | 126 | 0 | 1 |
| 3v3 | arena01 | durnhal v quillon | brimwick+hargrim 0.0, brimwick+lumeth 0.0, brimwick+ondrel 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, brimwick+ysmeer 0.0, hargrim+brimwick 0.0, hargrim+lumeth 0.0, hargrim+ondrel 0.0, hargrim+skerrow 0.0, hargrim+wrenna 0.0, hargrim+ysmeer 0.0, lumeth+brimwick 25.0, lumeth+hargrim 0.0, lumeth+ondrel 0.0, lumeth+skerrow 25.0, lumeth+wrenna 0.0, lumeth+ysmeer 0.0, ondrel+brimwick 0.0, ondrel+hargrim 0.0, ondrel+lumeth 25.0, ondrel+skerrow 0.0, ondrel+wrenna 25.0, ondrel+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+hargrim 0.0, skerrow+lumeth 0.0, skerrow+ondrel 0.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+brimwick 0.0, wrenna+hargrim 0.0, wrenna+lumeth 0.0, wrenna+ondrel 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 0.0, ysmeer+brimwick 25.0, ysmeer+hargrim 0.0, ysmeer+lumeth 0.0, ysmeer+ondrel 0.0, ysmeer+skerrow 0.0, ysmeer+wrenna 0.0 | 4 / 168 | 3.0 | 4/84 | 1/83 | outside | 1224 | 4783 | 14 of 548 | 130 | 0 | 1 |
| 3v3 | arena01 | durnhal v skerrow | brimwick+hargrim 75.0, brimwick+lumeth 75.0, brimwick+ondrel 100.0, brimwick+quillon 100.0, brimwick+wrenna 100.0, brimwick+ysmeer 50.0, hargrim+brimwick 50.0, hargrim+lumeth 100.0, hargrim+ondrel 75.0, hargrim+quillon 50.0, hargrim+wrenna 33.3, hargrim+ysmeer 66.7, lumeth+brimwick 50.0, lumeth+hargrim 0.0, lumeth+ondrel 75.0, lumeth+quillon 50.0, lumeth+wrenna 25.0, lumeth+ysmeer 75.0, ondrel+brimwick 50.0, ondrel+hargrim 25.0, ondrel+lumeth 100.0, ondrel+quillon 75.0, ondrel+wrenna 25.0, ondrel+ysmeer 50.0, quillon+brimwick 75.0, quillon+hargrim 25.0, quillon+lumeth 100.0, quillon+ondrel 50.0, quillon+wrenna 75.0, quillon+ysmeer 50.0, wrenna+brimwick 25.0, wrenna+hargrim 50.0, wrenna+lumeth 100.0, wrenna+ondrel 25.0, wrenna+quillon 25.0, wrenna+ysmeer 100.0, ysmeer+brimwick 50.0, ysmeer+hargrim 75.0, ysmeer+lumeth 100.0, ysmeer+ondrel 75.0, ysmeer+quillon 100.0, ysmeer+wrenna 75.0 | 4 / 168 | 63.3 | 53/83 | 52/83 | outside | 1543 | 4914 | 80 of 691 | 126 | 1 | 2 |
| 3v3 | arena01 | durnhal v wrenna | brimwick+hargrim 0.0, brimwick+lumeth 25.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+ysmeer 0.0, hargrim+brimwick 0.0, hargrim+lumeth 50.0, hargrim+ondrel 0.0, hargrim+quillon 0.0, hargrim+skerrow 0.0, hargrim+ysmeer 0.0, lumeth+brimwick 50.0, lumeth+hargrim 25.0, lumeth+ondrel 100.0, lumeth+quillon 25.0, lumeth+skerrow 25.0, lumeth+ysmeer 0.0, ondrel+brimwick 0.0, ondrel+hargrim 0.0, ondrel+lumeth 25.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+ysmeer 0.0, quillon+brimwick 0.0, quillon+hargrim 0.0, quillon+lumeth 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+hargrim 0.0, skerrow+lumeth 0.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+hargrim 0.0, ysmeer+lumeth 25.0, ysmeer+ondrel 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0 | 4 / 168 | 8.3 | 6/84 | 8/84 | outside | 1373 | 4387 | 22 of 597 | 129 | 1 | 0 |
| 3v3 | arena01 | durnhal v ysmeer | brimwick+hargrim 0.0, brimwick+lumeth 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, hargrim+brimwick 0.0, hargrim+lumeth 0.0, hargrim+ondrel 0.0, hargrim+quillon 0.0, hargrim+skerrow 0.0, hargrim+wrenna 0.0, lumeth+brimwick 0.0, lumeth+hargrim 0.0, lumeth+ondrel 25.0, lumeth+quillon 0.0, lumeth+skerrow 0.0, lumeth+wrenna 0.0, ondrel+brimwick 25.0, ondrel+hargrim 0.0, ondrel+lumeth 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, quillon+brimwick 0.0, quillon+hargrim 0.0, quillon+lumeth 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, skerrow+brimwick 0.0, skerrow+hargrim 0.0, skerrow+lumeth 0.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+wrenna 0.0, wrenna+brimwick 0.0, wrenna+hargrim 0.0, wrenna+lumeth 0.0, wrenna+ondrel 0.0, wrenna+quillon 0.0, wrenna+skerrow 0.0 | 4 / 168 | 1.2 | 1/84 | 1/84 | outside | 1256 | 4631 | 25 of 553 | 133 | 0 | 0 |
| 3v3 | arena01 | hargrim v lumeth | brimwick+durnhal 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, brimwick+ysmeer 0.0, durnhal+brimwick 0.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+skerrow 0.0, durnhal+wrenna 0.0, durnhal+ysmeer 0.0, ondrel+brimwick 0.0, ondrel+durnhal 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, ondrel+ysmeer 0.0, quillon+brimwick 0.0, quillon+durnhal 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+durnhal 0.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+brimwick 0.0, wrenna+durnhal 0.0, wrenna+ondrel 0.0, wrenna+quillon 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+durnhal 0.0, ysmeer+ondrel 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0, ysmeer+wrenna 0.0 | 4 / 168 | 0.0 | 0/84 | 0/84 | outside | 1174 | 2703 | 13 of 522 | 126 | 0 | 0 |
| 3v3 | arena01 | hargrim v ondrel | brimwick+durnhal 0.0, brimwick+lumeth 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, brimwick+ysmeer 0.0, durnhal+brimwick 0.0, durnhal+lumeth 0.0, durnhal+quillon 0.0, durnhal+skerrow 0.0, durnhal+wrenna 0.0, durnhal+ysmeer 0.0, lumeth+brimwick 25.0, lumeth+durnhal 0.0, lumeth+quillon 25.0, lumeth+skerrow 0.0, lumeth+wrenna 0.0, lumeth+ysmeer 0.0, quillon+brimwick 25.0, quillon+durnhal 0.0, quillon+lumeth 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+durnhal 0.0, skerrow+lumeth 25.0, skerrow+quillon 0.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+brimwick 25.0, wrenna+durnhal 0.0, wrenna+lumeth 0.0, wrenna+quillon 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+durnhal 0.0, ysmeer+lumeth 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0, ysmeer+wrenna 0.0 | 4 / 168 | 3.0 | 1/84 | 4/84 | outside | 1309 | 4995 | 35 of 566 | 125 | 0 | 0 |
| 3v3 | arena01 | hargrim v quillon | brimwick+durnhal 0.0, brimwick+lumeth 0.0, brimwick+ondrel 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, brimwick+ysmeer 0.0, durnhal+brimwick 0.0, durnhal+lumeth 0.0, durnhal+ondrel 0.0, durnhal+skerrow 0.0, durnhal+wrenna 0.0, durnhal+ysmeer 0.0, lumeth+brimwick 25.0, lumeth+durnhal 0.0, lumeth+ondrel 25.0, lumeth+skerrow 0.0, lumeth+wrenna 0.0, lumeth+ysmeer 0.0, ondrel+brimwick 0.0, ondrel+durnhal 0.0, ondrel+lumeth 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, ondrel+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+durnhal 0.0, skerrow+lumeth 0.0, skerrow+ondrel 0.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+brimwick 0.0, wrenna+durnhal 0.0, wrenna+lumeth 0.0, wrenna+ondrel 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+durnhal 0.0, ysmeer+lumeth 0.0, ysmeer+ondrel 0.0, ysmeer+skerrow 0.0, ysmeer+wrenna 0.0 | 4 / 168 | 1.2 | 1/83 | 1/83 | outside | 1200 | 3703 | 16 of 549 | 130 | 0 | 2 |
| 3v3 | arena01 | hargrim v skerrow | brimwick+durnhal 25.0, brimwick+lumeth 25.0, brimwick+ondrel 25.0, brimwick+quillon 75.0, brimwick+wrenna 75.0, brimwick+ysmeer 25.0, durnhal+brimwick 25.0, durnhal+lumeth 25.0, durnhal+ondrel 50.0, durnhal+quillon 75.0, durnhal+wrenna 100.0, durnhal+ysmeer 50.0, lumeth+brimwick 25.0, lumeth+durnhal 0.0, lumeth+ondrel 75.0, lumeth+quillon 50.0, lumeth+wrenna 0.0, lumeth+ysmeer 75.0, ondrel+brimwick 100.0, ondrel+durnhal 25.0, ondrel+lumeth 75.0, ondrel+quillon 0.0, ondrel+wrenna 50.0, ondrel+ysmeer 75.0, quillon+brimwick 25.0, quillon+durnhal 25.0, quillon+lumeth 75.0, quillon+ondrel 50.0, quillon+wrenna 75.0, quillon+ysmeer 100.0, wrenna+brimwick 50.0, wrenna+durnhal 25.0, wrenna+lumeth 75.0, wrenna+ondrel 50.0, wrenna+quillon 25.0, wrenna+ysmeer 100.0, ysmeer+brimwick 75.0, ysmeer+durnhal 0.0, ysmeer+lumeth 100.0, ysmeer+ondrel 100.0, ysmeer+quillon 75.0, ysmeer+wrenna 50.0 | 4 / 168 | 52.7 | 41/83 | 46/82 | in band | 1515 | 4084 | 79 of 682 | 125 | 1 | 3 |
| 3v3 | arena01 | hargrim v wrenna | brimwick+durnhal 0.0, brimwick+lumeth 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+ysmeer 0.0, durnhal+brimwick 0.0, durnhal+lumeth 0.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+skerrow 0.0, durnhal+ysmeer 0.0, lumeth+brimwick 0.0, lumeth+durnhal 25.0, lumeth+ondrel 50.0, lumeth+quillon 75.0, lumeth+skerrow 25.0, lumeth+ysmeer 75.0, ondrel+brimwick 0.0, ondrel+durnhal 0.0, ondrel+lumeth 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+ysmeer 0.0, quillon+brimwick 0.0, quillon+durnhal 0.0, quillon+lumeth 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+durnhal 0.0, skerrow+lumeth 75.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+durnhal 0.0, ysmeer+lumeth 25.0, ysmeer+ondrel 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0 | 4 / 168 | 8.3 | 8/84 | 6/84 | outside | 1297 | 4329 | 21 of 582 | 129 | 0 | 0 |
| 3v3 | arena01 | hargrim v ysmeer | brimwick+durnhal 0.0, brimwick+lumeth 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, durnhal+brimwick 0.0, durnhal+lumeth 0.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+skerrow 0.0, durnhal+wrenna 0.0, lumeth+brimwick 0.0, lumeth+durnhal 0.0, lumeth+ondrel 0.0, lumeth+quillon 0.0, lumeth+skerrow 0.0, lumeth+wrenna 25.0, ondrel+brimwick 0.0, ondrel+durnhal 0.0, ondrel+lumeth 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, quillon+brimwick 0.0, quillon+durnhal 0.0, quillon+lumeth 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, skerrow+brimwick 0.0, skerrow+durnhal 0.0, skerrow+lumeth 25.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+wrenna 0.0, wrenna+brimwick 0.0, wrenna+durnhal 0.0, wrenna+lumeth 0.0, wrenna+ondrel 0.0, wrenna+quillon 0.0, wrenna+skerrow 0.0 | 4 / 168 | 1.2 | 2/84 | 0/83 | outside | 1208 | 3341 | 14 of 537 | 133 | 0 | 1 |
| 3v3 | arena01 | lumeth v ondrel | brimwick+durnhal 75.0, brimwick+hargrim 100.0, brimwick+quillon 100.0, brimwick+skerrow 100.0, brimwick+wrenna 50.0, brimwick+ysmeer 75.0, durnhal+brimwick 50.0, durnhal+hargrim 75.0, durnhal+quillon 100.0, durnhal+skerrow 100.0, durnhal+wrenna 100.0, durnhal+ysmeer 50.0, hargrim+brimwick 100.0, hargrim+durnhal 100.0, hargrim+quillon 75.0, hargrim+skerrow 100.0, hargrim+wrenna 75.0, hargrim+ysmeer 25.0, quillon+brimwick 100.0, quillon+durnhal 100.0, quillon+hargrim 75.0, quillon+skerrow 100.0, quillon+wrenna 75.0, quillon+ysmeer 100.0, skerrow+brimwick 100.0, skerrow+durnhal 100.0, skerrow+hargrim 100.0, skerrow+quillon 100.0, skerrow+wrenna 75.0, skerrow+ysmeer 25.0, wrenna+brimwick 50.0, wrenna+durnhal 75.0, wrenna+hargrim 100.0, wrenna+quillon 50.0, wrenna+skerrow 75.0, wrenna+ysmeer 25.0, ysmeer+brimwick 75.0, ysmeer+durnhal 100.0, ysmeer+hargrim 100.0, ysmeer+quillon 75.0, ysmeer+skerrow 100.0, ysmeer+wrenna 100.0 | 4 / 168 | 81.5 | 67/84 | 70/84 | outside | 1391 | 3231 | 40 of 662 | 128 | 1 | 0 |
| 3v3 | arena01 | lumeth v quillon | brimwick+durnhal 50.0, brimwick+hargrim 75.0, brimwick+ondrel 75.0, brimwick+skerrow 66.7, brimwick+wrenna 75.0, brimwick+ysmeer 50.0, durnhal+brimwick 66.7, durnhal+hargrim 100.0, durnhal+ondrel 75.0, durnhal+skerrow 75.0, durnhal+wrenna 25.0, durnhal+ysmeer 50.0, hargrim+brimwick 100.0, hargrim+durnhal 100.0, hargrim+ondrel 100.0, hargrim+skerrow 100.0, hargrim+wrenna 100.0, hargrim+ysmeer 100.0, ondrel+brimwick 50.0, ondrel+durnhal 100.0, ondrel+hargrim 100.0, ondrel+skerrow 66.7, ondrel+wrenna 33.3, ondrel+ysmeer 50.0, skerrow+brimwick 75.0, skerrow+durnhal 100.0, skerrow+hargrim 100.0, skerrow+ondrel 100.0, skerrow+wrenna 75.0, skerrow+ysmeer 66.7, wrenna+brimwick 50.0, wrenna+durnhal 50.0, wrenna+hargrim 50.0, wrenna+ondrel 75.0, wrenna+skerrow 50.0, wrenna+ysmeer 50.0, ysmeer+brimwick 0.0, ysmeer+durnhal 50.0, ysmeer+hargrim 75.0, ysmeer+ondrel 25.0, ysmeer+skerrow 50.0, ysmeer+wrenna 50.0 | 4 / 168 | 68.8 | 56/79 | 54/81 | outside | 1417 | 3861 | 37 of 645 | 135 | 1 | 8 |
| 3v3 | arena01 | lumeth v skerrow | brimwick+durnhal 100.0, brimwick+hargrim 100.0, brimwick+ondrel 100.0, brimwick+quillon 100.0, brimwick+wrenna 100.0, brimwick+ysmeer 100.0, durnhal+brimwick 100.0, durnhal+hargrim 100.0, durnhal+ondrel 100.0, durnhal+quillon 100.0, durnhal+wrenna 100.0, durnhal+ysmeer 100.0, hargrim+brimwick 100.0, hargrim+durnhal 100.0, hargrim+ondrel 100.0, hargrim+quillon 100.0, hargrim+wrenna 100.0, hargrim+ysmeer 100.0, ondrel+brimwick 100.0, ondrel+durnhal 100.0, ondrel+hargrim 100.0, ondrel+quillon 100.0, ondrel+wrenna 100.0, ondrel+ysmeer 100.0, quillon+brimwick 100.0, quillon+durnhal 100.0, quillon+hargrim 100.0, quillon+ondrel 100.0, quillon+wrenna 100.0, quillon+ysmeer 100.0, wrenna+brimwick 100.0, wrenna+durnhal 100.0, wrenna+hargrim 100.0, wrenna+ondrel 100.0, wrenna+quillon 100.0, wrenna+ysmeer 100.0, ysmeer+brimwick 100.0, ysmeer+durnhal 100.0, ysmeer+hargrim 100.0, ysmeer+ondrel 100.0, ysmeer+quillon 100.0, ysmeer+wrenna 100.0 | 4 / 168 | 100.0 | 84/84 | 84/84 | outside | 1197 | 2666 | 10 of 518 | 127 | 0 | 0 |
| 3v3 | arena01 | lumeth v wrenna | brimwick+durnhal 100.0, brimwick+hargrim 100.0, brimwick+ondrel 100.0, brimwick+quillon 100.0, brimwick+skerrow 100.0, brimwick+ysmeer 25.0, durnhal+brimwick 100.0, durnhal+hargrim 100.0, durnhal+ondrel 100.0, durnhal+quillon 100.0, durnhal+skerrow 100.0, durnhal+ysmeer 75.0, hargrim+brimwick 100.0, hargrim+durnhal 100.0, hargrim+ondrel 100.0, hargrim+quillon 100.0, hargrim+skerrow 100.0, hargrim+ysmeer 100.0, ondrel+brimwick 100.0, ondrel+durnhal 100.0, ondrel+hargrim 100.0, ondrel+quillon 100.0, ondrel+skerrow 75.0, ondrel+ysmeer 75.0, quillon+brimwick 100.0, quillon+durnhal 100.0, quillon+hargrim 100.0, quillon+ondrel 75.0, quillon+skerrow 100.0, quillon+ysmeer 100.0, skerrow+brimwick 100.0, skerrow+durnhal 100.0, skerrow+hargrim 100.0, skerrow+ondrel 100.0, skerrow+quillon 100.0, skerrow+ysmeer 100.0, ysmeer+brimwick 100.0, ysmeer+durnhal 100.0, ysmeer+hargrim 75.0, ysmeer+ondrel 50.0, ysmeer+quillon 75.0, ysmeer+skerrow 100.0 | 4 / 168 | 93.4 | 79/84 | 77/83 | outside | 1577 | 4455 | 39 of 592 | 133 | 0 | 1 |
| 3v3 | arena01 | lumeth v ysmeer | brimwick+durnhal 50.0, brimwick+hargrim 100.0, brimwick+ondrel 33.3, brimwick+quillon 50.0, brimwick+skerrow 50.0, brimwick+wrenna 75.0, durnhal+brimwick 75.0, durnhal+hargrim 100.0, durnhal+ondrel 50.0, durnhal+quillon 25.0, durnhal+skerrow 100.0, durnhal+wrenna 75.0, hargrim+brimwick 75.0, hargrim+durnhal 100.0, hargrim+ondrel 100.0, hargrim+quillon 25.0, hargrim+skerrow 100.0, hargrim+wrenna 100.0, ondrel+brimwick 50.0, ondrel+durnhal 100.0, ondrel+hargrim 100.0, ondrel+quillon 50.0, ondrel+skerrow 100.0, ondrel+wrenna 75.0, quillon+brimwick 25.0, quillon+durnhal 50.0, quillon+hargrim 75.0, quillon+ondrel 75.0, quillon+skerrow 75.0, quillon+wrenna 25.0, skerrow+brimwick 75.0, skerrow+durnhal 100.0, skerrow+hargrim 100.0, skerrow+ondrel 75.0, skerrow+quillon 50.0, skerrow+wrenna 75.0, wrenna+brimwick 50.0, wrenna+durnhal 75.0, wrenna+hargrim 100.0, wrenna+ondrel 75.0, wrenna+quillon 0.0, wrenna+skerrow 100.0 | 4 / 168 | 70.5 | 59/83 | 58/83 | outside | 1454 | 4260 | 38 of 655 | 132 | 1 | 2 |
| 3v3 | arena01 | ondrel v quillon | brimwick+durnhal 0.0, brimwick+hargrim 0.0, brimwick+lumeth 0.0, brimwick+skerrow 25.0, brimwick+wrenna 0.0, brimwick+ysmeer 0.0, durnhal+brimwick 25.0, durnhal+hargrim 0.0, durnhal+lumeth 100.0, durnhal+skerrow 50.0, durnhal+wrenna 0.0, durnhal+ysmeer 50.0, hargrim+brimwick 25.0, hargrim+durnhal 50.0, hargrim+lumeth 50.0, hargrim+skerrow 50.0, hargrim+wrenna 0.0, hargrim+ysmeer 75.0, lumeth+brimwick 100.0, lumeth+durnhal 100.0, lumeth+hargrim 75.0, lumeth+skerrow 75.0, lumeth+wrenna 25.0, lumeth+ysmeer 50.0, skerrow+brimwick 0.0, skerrow+durnhal 25.0, skerrow+hargrim 25.0, skerrow+lumeth 100.0, skerrow+wrenna 25.0, skerrow+ysmeer 33.3, wrenna+brimwick 33.3, wrenna+durnhal 0.0, wrenna+hargrim 0.0, wrenna+lumeth 75.0, wrenna+skerrow 25.0, wrenna+ysmeer 25.0, ysmeer+brimwick 0.0, ysmeer+durnhal 25.0, ysmeer+hargrim 0.0, ysmeer+lumeth 100.0, ysmeer+skerrow 50.0, ysmeer+wrenna 25.0 | 4 / 168 | 35.2 | 35/82 | 23/83 | outside | 1363 | 5231 | 35 of 644 | 135 | 2 | 3 |
| 3v3 | arena01 | ondrel v skerrow | brimwick+durnhal 100.0, brimwick+hargrim 100.0, brimwick+lumeth 100.0, brimwick+quillon 100.0, brimwick+wrenna 100.0, brimwick+ysmeer 75.0, durnhal+brimwick 100.0, durnhal+hargrim 100.0, durnhal+lumeth 100.0, durnhal+quillon 100.0, durnhal+wrenna 100.0, durnhal+ysmeer 100.0, hargrim+brimwick 100.0, hargrim+durnhal 100.0, hargrim+lumeth 100.0, hargrim+quillon 100.0, hargrim+wrenna 100.0, hargrim+ysmeer 100.0, lumeth+brimwick 100.0, lumeth+durnhal 100.0, lumeth+hargrim 100.0, lumeth+quillon 75.0, lumeth+wrenna 100.0, lumeth+ysmeer 100.0, quillon+brimwick 100.0, quillon+durnhal 100.0, quillon+hargrim 100.0, quillon+lumeth 100.0, quillon+wrenna 100.0, quillon+ysmeer 100.0, wrenna+brimwick 100.0, wrenna+durnhal 100.0, wrenna+hargrim 75.0, wrenna+lumeth 100.0, wrenna+quillon 100.0, wrenna+ysmeer 100.0, ysmeer+brimwick 75.0, ysmeer+durnhal 100.0, ysmeer+hargrim 100.0, ysmeer+lumeth 75.0, ysmeer+quillon 100.0, ysmeer+wrenna 100.0 | 4 / 168 | 97.0 | 80/83 | 82/84 | outside | 1311 | 5248 | 30 of 575 | 126 | 1 | 1 |
| 3v3 | arena01 | ondrel v wrenna | brimwick+durnhal 0.0, brimwick+hargrim 0.0, brimwick+lumeth 100.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+ysmeer 0.0, durnhal+brimwick 0.0, durnhal+hargrim 50.0, durnhal+lumeth 100.0, durnhal+quillon 25.0, durnhal+skerrow 0.0, durnhal+ysmeer 25.0, hargrim+brimwick 0.0, hargrim+durnhal 0.0, hargrim+lumeth 75.0, hargrim+quillon 50.0, hargrim+skerrow 25.0, hargrim+ysmeer 25.0, lumeth+brimwick 100.0, lumeth+durnhal 25.0, lumeth+hargrim 25.0, lumeth+quillon 100.0, lumeth+skerrow 75.0, lumeth+ysmeer 75.0, quillon+brimwick 25.0, quillon+durnhal 50.0, quillon+hargrim 25.0, quillon+lumeth 50.0, quillon+skerrow 25.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+durnhal 0.0, skerrow+hargrim 0.0, skerrow+lumeth 75.0, skerrow+quillon 0.0, skerrow+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+durnhal 0.0, ysmeer+hargrim 0.0, ysmeer+lumeth 75.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0 | 4 / 168 | 28.1 | 24/83 | 23/84 | outside | 1481 | 4993 | 51 of 640 | 131 | 0 | 1 |
| 3v3 | arena01 | ondrel v ysmeer | brimwick+durnhal 0.0, brimwick+hargrim 33.3, brimwick+lumeth 75.0, brimwick+quillon 25.0, brimwick+skerrow 75.0, brimwick+wrenna 0.0, durnhal+brimwick 0.0, durnhal+hargrim 0.0, durnhal+lumeth 25.0, durnhal+quillon 0.0, durnhal+skerrow 33.3, durnhal+wrenna 33.3, hargrim+brimwick 0.0, hargrim+durnhal 0.0, hargrim+lumeth 25.0, hargrim+quillon 25.0, hargrim+skerrow 50.0, hargrim+wrenna 25.0, lumeth+brimwick 0.0, lumeth+durnhal 50.0, lumeth+hargrim 50.0, lumeth+quillon 50.0, lumeth+skerrow 0.0, lumeth+wrenna 50.0, quillon+brimwick 0.0, quillon+durnhal 25.0, quillon+hargrim 25.0, quillon+lumeth 25.0, quillon+skerrow 25.0, quillon+wrenna 25.0, skerrow+brimwick 0.0, skerrow+durnhal 0.0, skerrow+hargrim 0.0, skerrow+lumeth 50.0, skerrow+quillon 50.0, skerrow+wrenna 75.0, wrenna+brimwick 75.0, wrenna+durnhal 25.0, wrenna+hargrim 50.0, wrenna+lumeth 100.0, wrenna+quillon 25.0, wrenna+skerrow 0.0 | 4 / 168 | 28.7 | 21/82 | 26/82 | outside | 1345 | 4500 | 53 of 659 | 130 | 0 | 4 |
| 3v3 | arena01 | quillon v skerrow | brimwick+durnhal 100.0, brimwick+hargrim 100.0, brimwick+lumeth 100.0, brimwick+ondrel 100.0, brimwick+wrenna 100.0, brimwick+ysmeer 100.0, durnhal+brimwick 100.0, durnhal+hargrim 100.0, durnhal+lumeth 100.0, durnhal+ondrel 100.0, durnhal+wrenna 100.0, durnhal+ysmeer 100.0, hargrim+brimwick 100.0, hargrim+durnhal 100.0, hargrim+lumeth 100.0, hargrim+ondrel 100.0, hargrim+wrenna 100.0, hargrim+ysmeer 100.0, lumeth+brimwick 100.0, lumeth+durnhal 100.0, lumeth+hargrim 100.0, lumeth+ondrel 75.0, lumeth+wrenna 100.0, lumeth+ysmeer 100.0, ondrel+brimwick 100.0, ondrel+durnhal 100.0, ondrel+hargrim 100.0, ondrel+lumeth 100.0, ondrel+wrenna 100.0, ondrel+ysmeer 100.0, wrenna+brimwick 100.0, wrenna+durnhal 100.0, wrenna+hargrim 100.0, wrenna+lumeth 100.0, wrenna+ondrel 100.0, wrenna+ysmeer 100.0, ysmeer+brimwick 100.0, ysmeer+durnhal 100.0, ysmeer+hargrim 100.0, ysmeer+lumeth 100.0, ysmeer+ondrel 100.0, ysmeer+wrenna 100.0 | 4 / 168 | 99.4 | 82/83 | 83/83 | outside | 1160 | 3045 | 6 of 544 | 132 | 0 | 2 |
| 3v3 | arena01 | quillon v wrenna | brimwick+durnhal 50.0, brimwick+hargrim 50.0, brimwick+lumeth 75.0, brimwick+ondrel 25.0, brimwick+skerrow 25.0, brimwick+ysmeer 0.0, durnhal+brimwick 75.0, durnhal+hargrim 100.0, durnhal+lumeth 100.0, durnhal+ondrel 100.0, durnhal+skerrow 100.0, durnhal+ysmeer 50.0, hargrim+brimwick 50.0, hargrim+durnhal 100.0, hargrim+lumeth 100.0, hargrim+ondrel 25.0, hargrim+skerrow 75.0, hargrim+ysmeer 50.0, lumeth+brimwick 75.0, lumeth+durnhal 100.0, lumeth+hargrim 100.0, lumeth+ondrel 75.0, lumeth+skerrow 75.0, lumeth+ysmeer 100.0, ondrel+brimwick 0.0, ondrel+durnhal 0.0, ondrel+hargrim 0.0, ondrel+lumeth 50.0, ondrel+skerrow 33.3, ondrel+ysmeer 25.0, skerrow+brimwick 50.0, skerrow+durnhal 100.0, skerrow+hargrim 100.0, skerrow+lumeth 100.0, skerrow+ondrel 75.0, skerrow+ysmeer 75.0, ysmeer+brimwick 0.0, ysmeer+durnhal 50.0, ysmeer+hargrim 75.0, ysmeer+lumeth 100.0, ysmeer+ondrel 0.0, ysmeer+skerrow 75.0 | 4 / 168 | 62.4 | 52/83 | 51/82 | outside | 1519 | 4334 | 57 of 652 | 136 | 1 | 3 |
| 3v3 | arena01 | quillon v ysmeer | brimwick+durnhal 0.0, brimwick+hargrim 25.0, brimwick+lumeth 50.0, brimwick+ondrel 25.0, brimwick+skerrow 25.0, brimwick+wrenna 33.3, durnhal+brimwick 50.0, durnhal+hargrim 100.0, durnhal+lumeth 0.0, durnhal+ondrel 75.0, durnhal+skerrow 100.0, durnhal+wrenna 100.0, hargrim+brimwick 50.0, hargrim+durnhal 50.0, hargrim+lumeth 25.0, hargrim+ondrel 50.0, hargrim+skerrow 50.0, hargrim+wrenna 100.0, lumeth+brimwick 50.0, lumeth+durnhal 50.0, lumeth+hargrim 75.0, lumeth+ondrel 0.0, lumeth+skerrow 25.0, lumeth+wrenna 50.0, ondrel+brimwick 25.0, ondrel+durnhal 0.0, ondrel+hargrim 25.0, ondrel+lumeth 25.0, ondrel+skerrow 50.0, ondrel+wrenna 50.0, skerrow+brimwick 75.0, skerrow+durnhal 50.0, skerrow+hargrim 75.0, skerrow+lumeth 25.0, skerrow+ondrel 25.0, skerrow+wrenna 75.0, wrenna+brimwick 0.0, wrenna+durnhal 75.0, wrenna+hargrim 100.0, wrenna+lumeth 75.0, wrenna+ondrel 25.0, wrenna+skerrow 50.0 | 4 / 168 | 47.3 | 40/82 | 38/83 | in band | 1371 | 4133 | 48 of 666 | 134 | 1 | 3 |
| 3v3 | arena01 | skerrow v wrenna | brimwick+durnhal 0.0, brimwick+hargrim 0.0, brimwick+lumeth 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+ysmeer 0.0, durnhal+brimwick 0.0, durnhal+hargrim 0.0, durnhal+lumeth 0.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+ysmeer 0.0, hargrim+brimwick 0.0, hargrim+durnhal 0.0, hargrim+lumeth 25.0, hargrim+ondrel 0.0, hargrim+quillon 0.0, hargrim+ysmeer 0.0, lumeth+brimwick 25.0, lumeth+durnhal 0.0, lumeth+hargrim 0.0, lumeth+ondrel 50.0, lumeth+quillon 25.0, lumeth+ysmeer 50.0, ondrel+brimwick 0.0, ondrel+durnhal 0.0, ondrel+hargrim 0.0, ondrel+lumeth 33.3, ondrel+quillon 33.3, ondrel+ysmeer 0.0, quillon+brimwick 0.0, quillon+durnhal 0.0, quillon+hargrim 0.0, quillon+lumeth 50.0, quillon+ondrel 0.0, quillon+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+durnhal 0.0, ysmeer+hargrim 0.0, ysmeer+lumeth 25.0, ysmeer+ondrel 0.0, ysmeer+quillon 0.0 | 4 / 168 | 7.2 | 8/83 | 4/83 | outside | 1274 | 4773 | 12 of 559 | 129 | 0 | 2 |
| 3v3 | arena01 | skerrow v ysmeer | brimwick+durnhal 0.0, brimwick+hargrim 0.0, brimwick+lumeth 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+wrenna 0.0, durnhal+brimwick 0.0, durnhal+hargrim 0.0, durnhal+lumeth 0.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+wrenna 0.0, hargrim+brimwick 0.0, hargrim+durnhal 0.0, hargrim+lumeth 25.0, hargrim+ondrel 0.0, hargrim+quillon 0.0, hargrim+wrenna 33.3, lumeth+brimwick 0.0, lumeth+durnhal 0.0, lumeth+hargrim 0.0, lumeth+ondrel 0.0, lumeth+quillon 0.0, lumeth+wrenna 25.0, ondrel+brimwick 0.0, ondrel+durnhal 0.0, ondrel+hargrim 0.0, ondrel+lumeth 0.0, ondrel+quillon 0.0, ondrel+wrenna 0.0, quillon+brimwick 0.0, quillon+durnhal 0.0, quillon+hargrim 0.0, quillon+lumeth 0.0, quillon+ondrel 0.0, quillon+wrenna 0.0, wrenna+brimwick 0.0, wrenna+durnhal 0.0, wrenna+hargrim 0.0, wrenna+lumeth 0.0, wrenna+ondrel 0.0, wrenna+quillon 0.0 | 4 / 168 | 1.8 | 1/82 | 2/83 | outside | 1203 | 3443 | 16 of 544 | 132 | 0 | 3 |
| 3v3 | arena01 | wrenna v ysmeer | brimwick+durnhal 100.0, brimwick+hargrim 75.0, brimwick+lumeth 50.0, brimwick+ondrel 50.0, brimwick+quillon 75.0, brimwick+skerrow 100.0, durnhal+brimwick 75.0, durnhal+hargrim 100.0, durnhal+lumeth 0.0, durnhal+ondrel 75.0, durnhal+quillon 66.7, durnhal+skerrow 100.0, hargrim+brimwick 75.0, hargrim+durnhal 25.0, hargrim+lumeth 0.0, hargrim+ondrel 100.0, hargrim+quillon 25.0, hargrim+skerrow 75.0, lumeth+brimwick 50.0, lumeth+durnhal 0.0, lumeth+hargrim 50.0, lumeth+ondrel 0.0, lumeth+quillon 25.0, lumeth+skerrow 50.0, ondrel+brimwick 25.0, ondrel+durnhal 75.0, ondrel+hargrim 66.7, ondrel+lumeth 0.0, ondrel+quillon 25.0, ondrel+skerrow 100.0, quillon+brimwick 0.0, quillon+durnhal 25.0, quillon+hargrim 50.0, quillon+lumeth 0.0, quillon+ondrel 25.0, quillon+skerrow 50.0, skerrow+brimwick 100.0, skerrow+durnhal 75.0, skerrow+hargrim 100.0, skerrow+lumeth 0.0, skerrow+ondrel 100.0, skerrow+quillon 75.0 | 4 / 168 | 52.7 | 47/83 | 40/82 | in band | 1481 | 4731 | 73 of 654 | 132 | 0 | 3 |
| 3v3 | arena02 | brimwick v durnhal | hargrim+lumeth 100.0, hargrim+ondrel 100.0, hargrim+quillon 100.0, hargrim+skerrow 100.0, hargrim+wrenna 100.0, hargrim+ysmeer 100.0, lumeth+hargrim 75.0, lumeth+ondrel 100.0, lumeth+quillon 100.0, lumeth+skerrow 25.0, lumeth+wrenna 100.0, lumeth+ysmeer 100.0, ondrel+hargrim 100.0, ondrel+lumeth 100.0, ondrel+quillon 100.0, ondrel+skerrow 100.0, ondrel+wrenna 100.0, ondrel+ysmeer 100.0, quillon+hargrim 100.0, quillon+lumeth 100.0, quillon+ondrel 100.0, quillon+skerrow 100.0, quillon+wrenna 100.0, quillon+ysmeer 75.0, skerrow+hargrim 100.0, skerrow+lumeth 100.0, skerrow+ondrel 100.0, skerrow+quillon 100.0, skerrow+wrenna 100.0, skerrow+ysmeer 100.0, wrenna+hargrim 100.0, wrenna+lumeth 100.0, wrenna+ondrel 100.0, wrenna+quillon 100.0, wrenna+skerrow 100.0, wrenna+ysmeer 100.0, ysmeer+hargrim 100.0, ysmeer+lumeth 100.0, ysmeer+ondrel 100.0, ysmeer+quillon 75.0, ysmeer+skerrow 100.0, ysmeer+wrenna 100.0 | 4 / 168 | 96.4 | 80/84 | 82/84 | outside | 1321 | 3600 | 37 of 589 | 113 | 0 | 0 |
| 3v3 | arena02 | brimwick v hargrim | durnhal+lumeth 100.0, durnhal+ondrel 100.0, durnhal+quillon 100.0, durnhal+skerrow 100.0, durnhal+wrenna 100.0, durnhal+ysmeer 100.0, lumeth+durnhal 100.0, lumeth+ondrel 100.0, lumeth+quillon 100.0, lumeth+skerrow 100.0, lumeth+wrenna 100.0, lumeth+ysmeer 100.0, ondrel+durnhal 100.0, ondrel+lumeth 100.0, ondrel+quillon 100.0, ondrel+skerrow 100.0, ondrel+wrenna 100.0, ondrel+ysmeer 100.0, quillon+durnhal 100.0, quillon+lumeth 100.0, quillon+ondrel 100.0, quillon+skerrow 100.0, quillon+wrenna 100.0, quillon+ysmeer 100.0, skerrow+durnhal 100.0, skerrow+lumeth 100.0, skerrow+ondrel 100.0, skerrow+quillon 100.0, skerrow+wrenna 100.0, skerrow+ysmeer 75.0, wrenna+durnhal 100.0, wrenna+lumeth 100.0, wrenna+ondrel 100.0, wrenna+quillon 100.0, wrenna+skerrow 100.0, wrenna+ysmeer 100.0, ysmeer+durnhal 100.0, ysmeer+lumeth 100.0, ysmeer+ondrel 100.0, ysmeer+quillon 75.0, ysmeer+skerrow 100.0, ysmeer+wrenna 100.0 | 4 / 168 | 98.8 | 84/84 | 82/84 | outside | 1260 | 3605 | 20 of 556 | 113 | 1 | 0 |
| 3v3 | arena02 | brimwick v lumeth | durnhal+hargrim 0.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+skerrow 0.0, durnhal+wrenna 0.0, durnhal+ysmeer 25.0, hargrim+durnhal 0.0, hargrim+ondrel 0.0, hargrim+quillon 25.0, hargrim+skerrow 0.0, hargrim+wrenna 0.0, hargrim+ysmeer 0.0, ondrel+durnhal 0.0, ondrel+hargrim 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, ondrel+ysmeer 0.0, quillon+durnhal 0.0, quillon+hargrim 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+wrenna 25.0, quillon+ysmeer 25.0, skerrow+durnhal 0.0, skerrow+hargrim 0.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+durnhal 0.0, wrenna+hargrim 0.0, wrenna+ondrel 25.0, wrenna+quillon 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 0.0, ysmeer+durnhal 0.0, ysmeer+hargrim 0.0, ysmeer+ondrel 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0, ysmeer+wrenna 0.0 | 4 / 168 | 3.0 | 4/84 | 1/84 | outside | 1332 | 2437 | 35 of 586 | 117 | 0 | 0 |
| 3v3 | arena02 | brimwick v ondrel | durnhal+hargrim 50.0, durnhal+lumeth 50.0, durnhal+quillon 0.0, durnhal+skerrow 100.0, durnhal+wrenna 50.0, durnhal+ysmeer 50.0, hargrim+durnhal 75.0, hargrim+lumeth 25.0, hargrim+quillon 50.0, hargrim+skerrow 75.0, hargrim+wrenna 50.0, hargrim+ysmeer 75.0, lumeth+durnhal 25.0, lumeth+hargrim 25.0, lumeth+quillon 25.0, lumeth+skerrow 25.0, lumeth+wrenna 50.0, lumeth+ysmeer 25.0, quillon+durnhal 75.0, quillon+hargrim 50.0, quillon+lumeth 50.0, quillon+skerrow 0.0, quillon+wrenna 25.0, quillon+ysmeer 0.0, skerrow+durnhal 50.0, skerrow+hargrim 50.0, skerrow+lumeth 50.0, skerrow+quillon 25.0, skerrow+wrenna 25.0, skerrow+ysmeer 50.0, wrenna+durnhal 50.0, wrenna+hargrim 25.0, wrenna+lumeth 50.0, wrenna+quillon 50.0, wrenna+skerrow 75.0, wrenna+ysmeer 0.0, ysmeer+durnhal 75.0, ysmeer+hargrim 100.0, ysmeer+lumeth 0.0, ysmeer+quillon 25.0, ysmeer+skerrow 50.0, ysmeer+wrenna 0.0 | 4 / 168 | 42.3 | 44/84 | 27/84 | in band | 1404 | 4335 | 55 of 684 | 114 | 1 | 0 |
| 3v3 | arena02 | brimwick v quillon | durnhal+hargrim 0.0, durnhal+lumeth 0.0, durnhal+ondrel 0.0, durnhal+skerrow 25.0, durnhal+wrenna 0.0, durnhal+ysmeer 50.0, hargrim+durnhal 0.0, hargrim+lumeth 0.0, hargrim+ondrel 0.0, hargrim+skerrow 0.0, hargrim+wrenna 50.0, hargrim+ysmeer 50.0, lumeth+durnhal 25.0, lumeth+hargrim 25.0, lumeth+ondrel 25.0, lumeth+skerrow 50.0, lumeth+wrenna 75.0, lumeth+ysmeer 100.0, ondrel+durnhal 0.0, ondrel+hargrim 0.0, ondrel+lumeth 50.0, ondrel+skerrow 25.0, ondrel+wrenna 25.0, ondrel+ysmeer 25.0, skerrow+durnhal 0.0, skerrow+hargrim 0.0, skerrow+lumeth 50.0, skerrow+ondrel 25.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+durnhal 0.0, wrenna+hargrim 25.0, wrenna+lumeth 75.0, wrenna+ondrel 25.0, wrenna+skerrow 0.0, wrenna+ysmeer 50.0, ysmeer+durnhal 0.0, ysmeer+hargrim 25.0, ysmeer+lumeth 100.0, ysmeer+ondrel 25.0, ysmeer+skerrow 25.0, ysmeer+wrenna 50.0 | 4 / 168 | 25.6 | 26/84 | 17/84 | outside | 1335 | 4774 | 36 of 659 | 119 | 1 | 0 |
| 3v3 | arena02 | brimwick v skerrow | durnhal+hargrim 100.0, durnhal+lumeth 100.0, durnhal+ondrel 75.0, durnhal+quillon 100.0, durnhal+wrenna 100.0, durnhal+ysmeer 100.0, hargrim+durnhal 100.0, hargrim+lumeth 100.0, hargrim+ondrel 100.0, hargrim+quillon 100.0, hargrim+wrenna 100.0, hargrim+ysmeer 100.0, lumeth+durnhal 100.0, lumeth+hargrim 100.0, lumeth+ondrel 100.0, lumeth+quillon 100.0, lumeth+wrenna 100.0, lumeth+ysmeer 100.0, ondrel+durnhal 100.0, ondrel+hargrim 100.0, ondrel+lumeth 100.0, ondrel+quillon 25.0, ondrel+wrenna 50.0, ondrel+ysmeer 50.0, quillon+durnhal 100.0, quillon+hargrim 75.0, quillon+lumeth 100.0, quillon+ondrel 75.0, quillon+wrenna 100.0, quillon+ysmeer 100.0, wrenna+durnhal 100.0, wrenna+hargrim 100.0, wrenna+lumeth 100.0, wrenna+ondrel 75.0, wrenna+quillon 100.0, wrenna+ysmeer 100.0, ysmeer+durnhal 100.0, ysmeer+hargrim 100.0, ysmeer+lumeth 75.0, ysmeer+ondrel 75.0, ysmeer+quillon 50.0, ysmeer+wrenna 100.0 | 4 / 168 | 91.1 | 74/84 | 79/84 | outside | 1292 | 3903 | 59 of 605 | 113 | 2 | 0 |
| 3v3 | arena02 | brimwick v wrenna | durnhal+hargrim 50.0, durnhal+lumeth 75.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+skerrow 25.0, durnhal+ysmeer 25.0, hargrim+durnhal 75.0, hargrim+lumeth 75.0, hargrim+ondrel 0.0, hargrim+quillon 25.0, hargrim+skerrow 50.0, hargrim+ysmeer 75.0, lumeth+durnhal 100.0, lumeth+hargrim 75.0, lumeth+ondrel 75.0, lumeth+quillon 100.0, lumeth+skerrow 100.0, lumeth+ysmeer 100.0, ondrel+durnhal 0.0, ondrel+hargrim 25.0, ondrel+lumeth 75.0, ondrel+quillon 25.0, ondrel+skerrow 0.0, ondrel+ysmeer 0.0, quillon+durnhal 0.0, quillon+hargrim 0.0, quillon+lumeth 50.0, quillon+ondrel 0.0, quillon+skerrow 25.0, quillon+ysmeer 0.0, skerrow+durnhal 75.0, skerrow+hargrim 50.0, skerrow+lumeth 100.0, skerrow+ondrel 0.0, skerrow+quillon 25.0, skerrow+ysmeer 75.0, ysmeer+durnhal 0.0, ysmeer+hargrim 50.0, ysmeer+lumeth 50.0, ysmeer+ondrel 0.0, ysmeer+quillon 25.0, ysmeer+skerrow 50.0 | 4 / 168 | 41.1 | 40/84 | 29/84 | in band | 1381 | 4635 | 98 of 661 | 119 | 0 | 0 |
| 3v3 | arena02 | brimwick v ysmeer | durnhal+hargrim 0.0, durnhal+lumeth 0.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+skerrow 25.0, durnhal+wrenna 0.0, hargrim+durnhal 0.0, hargrim+lumeth 0.0, hargrim+ondrel 0.0, hargrim+quillon 0.0, hargrim+skerrow 0.0, hargrim+wrenna 25.0, lumeth+durnhal 0.0, lumeth+hargrim 0.0, lumeth+ondrel 0.0, lumeth+quillon 0.0, lumeth+skerrow 0.0, lumeth+wrenna 0.0, ondrel+durnhal 0.0, ondrel+hargrim 0.0, ondrel+lumeth 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, quillon+durnhal 25.0, quillon+hargrim 0.0, quillon+lumeth 0.0, quillon+ondrel 25.0, quillon+skerrow 0.0, quillon+wrenna 25.0, skerrow+durnhal 0.0, skerrow+hargrim 0.0, skerrow+lumeth 0.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+wrenna 0.0, wrenna+durnhal 0.0, wrenna+hargrim 25.0, wrenna+lumeth 0.0, wrenna+ondrel 0.0, wrenna+quillon 50.0, wrenna+skerrow 0.0 | 4 / 168 | 4.8 | 2/84 | 6/84 | outside | 1285 | 4342 | 41 of 583 | 115 | 0 | 0 |
| 3v3 | arena02 | durnhal v hargrim | brimwick+lumeth 50.0, brimwick+ondrel 100.0, brimwick+quillon 0.0, brimwick+skerrow 25.0, brimwick+wrenna 25.0, brimwick+ysmeer 100.0, lumeth+brimwick 100.0, lumeth+ondrel 75.0, lumeth+quillon 25.0, lumeth+skerrow 100.0, lumeth+wrenna 100.0, lumeth+ysmeer 75.0, ondrel+brimwick 50.0, ondrel+lumeth 75.0, ondrel+quillon 75.0, ondrel+skerrow 25.0, ondrel+wrenna 0.0, ondrel+ysmeer 50.0, quillon+brimwick 0.0, quillon+lumeth 100.0, quillon+ondrel 25.0, quillon+skerrow 50.0, quillon+wrenna 25.0, quillon+ysmeer 75.0, skerrow+brimwick 0.0, skerrow+lumeth 75.0, skerrow+ondrel 75.0, skerrow+quillon 25.0, skerrow+wrenna 75.0, skerrow+ysmeer 50.0, wrenna+brimwick 50.0, wrenna+lumeth 50.0, wrenna+ondrel 50.0, wrenna+quillon 100.0, wrenna+skerrow 25.0, wrenna+ysmeer 75.0, ysmeer+brimwick 25.0, ysmeer+lumeth 100.0, ysmeer+ondrel 100.0, ysmeer+quillon 75.0, ysmeer+skerrow 25.0, ysmeer+wrenna 50.0 | 4 / 168 | 56.0 | 44/84 | 50/84 | in band | 1582 | 4733 | 70 of 696 | 133 | 2 | 0 |
| 3v3 | arena02 | durnhal v lumeth | brimwick+hargrim 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, brimwick+ysmeer 0.0, hargrim+brimwick 0.0, hargrim+ondrel 0.0, hargrim+quillon 0.0, hargrim+skerrow 50.0, hargrim+wrenna 0.0, hargrim+ysmeer 0.0, ondrel+brimwick 0.0, ondrel+hargrim 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, ondrel+ysmeer 0.0, quillon+brimwick 0.0, quillon+hargrim 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+hargrim 0.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+brimwick 0.0, wrenna+hargrim 0.0, wrenna+ondrel 0.0, wrenna+quillon 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+hargrim 0.0, ysmeer+ondrel 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0, ysmeer+wrenna 25.0 | 4 / 168 | 1.8 | 2/84 | 1/84 | outside | 1232 | 2580 | 15 of 535 | 112 | 0 | 0 |
| 3v3 | arena02 | durnhal v ondrel | brimwick+hargrim 0.0, brimwick+lumeth 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, brimwick+ysmeer 0.0, hargrim+brimwick 0.0, hargrim+lumeth 25.0, hargrim+quillon 0.0, hargrim+skerrow 50.0, hargrim+wrenna 25.0, hargrim+ysmeer 0.0, lumeth+brimwick 0.0, lumeth+hargrim 0.0, lumeth+quillon 0.0, lumeth+skerrow 25.0, lumeth+wrenna 0.0, lumeth+ysmeer 0.0, quillon+brimwick 0.0, quillon+hargrim 0.0, quillon+lumeth 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+hargrim 0.0, skerrow+lumeth 0.0, skerrow+quillon 0.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+brimwick 0.0, wrenna+hargrim 0.0, wrenna+lumeth 0.0, wrenna+quillon 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+hargrim 0.0, ysmeer+lumeth 0.0, ysmeer+quillon 25.0, ysmeer+skerrow 0.0, ysmeer+wrenna 25.0 | 4 / 168 | 4.2 | 3/84 | 4/84 | outside | 1365 | 4964 | 29 of 576 | 116 | 0 | 0 |
| 3v3 | arena02 | durnhal v quillon | brimwick+hargrim 0.0, brimwick+lumeth 0.0, brimwick+ondrel 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, brimwick+ysmeer 0.0, hargrim+brimwick 0.0, hargrim+lumeth 0.0, hargrim+ondrel 0.0, hargrim+skerrow 0.0, hargrim+wrenna 0.0, hargrim+ysmeer 0.0, lumeth+brimwick 0.0, lumeth+hargrim 0.0, lumeth+ondrel 0.0, lumeth+skerrow 0.0, lumeth+wrenna 0.0, lumeth+ysmeer 0.0, ondrel+brimwick 0.0, ondrel+hargrim 0.0, ondrel+lumeth 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, ondrel+ysmeer 25.0, skerrow+brimwick 0.0, skerrow+hargrim 0.0, skerrow+lumeth 0.0, skerrow+ondrel 0.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+brimwick 0.0, wrenna+hargrim 0.0, wrenna+lumeth 0.0, wrenna+ondrel 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+hargrim 0.0, ysmeer+lumeth 0.0, ysmeer+ondrel 0.0, ysmeer+skerrow 0.0, ysmeer+wrenna 0.0 | 4 / 168 | 0.6 | 0/84 | 1/84 | outside | 1158 | 3262 | 17 of 553 | 117 | 1 | 0 |
| 3v3 | arena02 | durnhal v skerrow | brimwick+hargrim 25.0, brimwick+lumeth 25.0, brimwick+ondrel 100.0, brimwick+quillon 50.0, brimwick+wrenna 50.0, brimwick+ysmeer 25.0, hargrim+brimwick 50.0, hargrim+lumeth 100.0, hargrim+ondrel 75.0, hargrim+quillon 50.0, hargrim+wrenna 0.0, hargrim+ysmeer 0.0, lumeth+brimwick 50.0, lumeth+hargrim 50.0, lumeth+ondrel 25.0, lumeth+quillon 25.0, lumeth+wrenna 75.0, lumeth+ysmeer 75.0, ondrel+brimwick 50.0, ondrel+hargrim 100.0, ondrel+lumeth 50.0, ondrel+quillon 50.0, ondrel+wrenna 0.0, ondrel+ysmeer 50.0, quillon+brimwick 75.0, quillon+hargrim 50.0, quillon+lumeth 25.0, quillon+ondrel 75.0, quillon+wrenna 100.0, quillon+ysmeer 75.0, wrenna+brimwick 25.0, wrenna+hargrim 50.0, wrenna+lumeth 50.0, wrenna+ondrel 50.0, wrenna+quillon 25.0, wrenna+ysmeer 50.0, ysmeer+brimwick 50.0, ysmeer+hargrim 50.0, ysmeer+lumeth 75.0, ysmeer+ondrel 25.0, ysmeer+quillon 50.0, ysmeer+wrenna 25.0 | 4 / 168 | 49.4 | 41/84 | 42/84 | in band | 1518 | 5294 | 71 of 676 | 116 | 2 | 0 |
| 3v3 | arena02 | durnhal v wrenna | brimwick+hargrim 0.0, brimwick+lumeth 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+ysmeer 0.0, hargrim+brimwick 0.0, hargrim+lumeth 25.0, hargrim+ondrel 0.0, hargrim+quillon 0.0, hargrim+skerrow 25.0, hargrim+ysmeer 0.0, lumeth+brimwick 25.0, lumeth+hargrim 50.0, lumeth+ondrel 50.0, lumeth+quillon 25.0, lumeth+skerrow 75.0, lumeth+ysmeer 0.0, ondrel+brimwick 0.0, ondrel+hargrim 0.0, ondrel+lumeth 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+ysmeer 0.0, quillon+brimwick 0.0, quillon+hargrim 0.0, quillon+lumeth 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+hargrim 25.0, skerrow+lumeth 50.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+hargrim 0.0, ysmeer+lumeth 0.0, ysmeer+ondrel 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 50.0 | 4 / 168 | 9.5 | 9/84 | 7/84 | outside | 1315 | 5230 | 47 of 594 | 114 | 0 | 0 |
| 3v3 | arena02 | durnhal v ysmeer | brimwick+hargrim 0.0, brimwick+lumeth 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, hargrim+brimwick 0.0, hargrim+lumeth 25.0, hargrim+ondrel 0.0, hargrim+quillon 0.0, hargrim+skerrow 0.0, hargrim+wrenna 0.0, lumeth+brimwick 0.0, lumeth+hargrim 0.0, lumeth+ondrel 0.0, lumeth+quillon 0.0, lumeth+skerrow 0.0, lumeth+wrenna 0.0, ondrel+brimwick 0.0, ondrel+hargrim 0.0, ondrel+lumeth 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, quillon+brimwick 0.0, quillon+hargrim 0.0, quillon+lumeth 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, skerrow+brimwick 0.0, skerrow+hargrim 0.0, skerrow+lumeth 0.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+wrenna 0.0, wrenna+brimwick 0.0, wrenna+hargrim 0.0, wrenna+lumeth 0.0, wrenna+ondrel 0.0, wrenna+quillon 0.0, wrenna+skerrow 0.0 | 4 / 168 | 0.6 | 1/84 | 0/84 | outside | 1267 | 4354 | 9 of 536 | 132 | 0 | 0 |
| 3v3 | arena02 | hargrim v lumeth | brimwick+durnhal 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+wrenna 25.0, brimwick+ysmeer 0.0, durnhal+brimwick 0.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+skerrow 0.0, durnhal+wrenna 0.0, durnhal+ysmeer 0.0, ondrel+brimwick 0.0, ondrel+durnhal 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, ondrel+ysmeer 0.0, quillon+brimwick 0.0, quillon+durnhal 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+durnhal 0.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+brimwick 0.0, wrenna+durnhal 0.0, wrenna+ondrel 0.0, wrenna+quillon 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+durnhal 0.0, ysmeer+ondrel 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0, ysmeer+wrenna 0.0 | 4 / 168 | 0.6 | 1/84 | 0/84 | outside | 1256 | 2537 | 13 of 540 | 112 | 1 | 0 |
| 3v3 | arena02 | hargrim v ondrel | brimwick+durnhal 0.0, brimwick+lumeth 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, brimwick+ysmeer 0.0, durnhal+brimwick 0.0, durnhal+lumeth 0.0, durnhal+quillon 0.0, durnhal+skerrow 50.0, durnhal+wrenna 25.0, durnhal+ysmeer 0.0, lumeth+brimwick 0.0, lumeth+durnhal 0.0, lumeth+quillon 0.0, lumeth+skerrow 50.0, lumeth+wrenna 0.0, lumeth+ysmeer 25.0, quillon+brimwick 0.0, quillon+durnhal 0.0, quillon+lumeth 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+durnhal 25.0, skerrow+lumeth 0.0, skerrow+quillon 0.0, skerrow+wrenna 25.0, skerrow+ysmeer 0.0, wrenna+brimwick 25.0, wrenna+durnhal 0.0, wrenna+lumeth 0.0, wrenna+quillon 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+durnhal 0.0, ysmeer+lumeth 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 25.0, ysmeer+wrenna 25.0 | 4 / 168 | 6.5 | 6/84 | 5/84 | outside | 1340 | 4481 | 43 of 588 | 116 | 0 | 0 |
| 3v3 | arena02 | hargrim v quillon | brimwick+durnhal 0.0, brimwick+lumeth 25.0, brimwick+ondrel 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, brimwick+ysmeer 0.0, durnhal+brimwick 0.0, durnhal+lumeth 0.0, durnhal+ondrel 0.0, durnhal+skerrow 0.0, durnhal+wrenna 0.0, durnhal+ysmeer 0.0, lumeth+brimwick 0.0, lumeth+durnhal 0.0, lumeth+ondrel 25.0, lumeth+skerrow 0.0, lumeth+wrenna 0.0, lumeth+ysmeer 0.0, ondrel+brimwick 0.0, ondrel+durnhal 0.0, ondrel+lumeth 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, ondrel+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+durnhal 0.0, skerrow+lumeth 0.0, skerrow+ondrel 0.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+brimwick 0.0, wrenna+durnhal 0.0, wrenna+lumeth 0.0, wrenna+ondrel 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+durnhal 0.0, ysmeer+lumeth 0.0, ysmeer+ondrel 0.0, ysmeer+skerrow 0.0, ysmeer+wrenna 0.0 | 4 / 168 | 1.2 | 1/84 | 1/84 | outside | 1145 | 3391 | 18 of 541 | 117 | 0 | 0 |
| 3v3 | arena02 | hargrim v skerrow | brimwick+durnhal 50.0, brimwick+lumeth 100.0, brimwick+ondrel 75.0, brimwick+quillon 50.0, brimwick+wrenna 25.0, brimwick+ysmeer 50.0, durnhal+brimwick 25.0, durnhal+lumeth 75.0, durnhal+ondrel 25.0, durnhal+quillon 0.0, durnhal+wrenna 25.0, durnhal+ysmeer 0.0, lumeth+brimwick 100.0, lumeth+durnhal 0.0, lumeth+ondrel 75.0, lumeth+quillon 100.0, lumeth+wrenna 75.0, lumeth+ysmeer 100.0, ondrel+brimwick 50.0, ondrel+durnhal 25.0, ondrel+lumeth 75.0, ondrel+quillon 75.0, ondrel+wrenna 75.0, ondrel+ysmeer 25.0, quillon+brimwick 75.0, quillon+durnhal 50.0, quillon+lumeth 50.0, quillon+ondrel 75.0, quillon+wrenna 50.0, quillon+ysmeer 50.0, wrenna+brimwick 50.0, wrenna+durnhal 75.0, wrenna+lumeth 25.0, wrenna+ondrel 0.0, wrenna+quillon 25.0, wrenna+ysmeer 25.0, ysmeer+brimwick 50.0, ysmeer+durnhal 50.0, ysmeer+lumeth 25.0, ysmeer+ondrel 25.0, ysmeer+quillon 75.0, ysmeer+wrenna 50.0 | 4 / 168 | 50.0 | 46/84 | 38/84 | in band | 1546 | 4786 | 84 of 687 | 116 | 3 | 0 |
| 3v3 | arena02 | hargrim v wrenna | brimwick+durnhal 0.0, brimwick+lumeth 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+ysmeer 0.0, durnhal+brimwick 0.0, durnhal+lumeth 0.0, durnhal+ondrel 25.0, durnhal+quillon 0.0, durnhal+skerrow 25.0, durnhal+ysmeer 0.0, lumeth+brimwick 0.0, lumeth+durnhal 0.0, lumeth+ondrel 0.0, lumeth+quillon 75.0, lumeth+skerrow 25.0, lumeth+ysmeer 0.0, ondrel+brimwick 0.0, ondrel+durnhal 0.0, ondrel+lumeth 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+ysmeer 0.0, quillon+brimwick 0.0, quillon+durnhal 0.0, quillon+lumeth 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+durnhal 0.0, skerrow+lumeth 0.0, skerrow+ondrel 25.0, skerrow+quillon 0.0, skerrow+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+durnhal 0.0, ysmeer+lumeth 75.0, ysmeer+ondrel 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0 | 4 / 168 | 6.0 | 7/84 | 3/84 | outside | 1270 | 4114 | 52 of 592 | 114 | 1 | 0 |
| 3v3 | arena02 | hargrim v ysmeer | brimwick+durnhal 0.0, brimwick+lumeth 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, durnhal+brimwick 0.0, durnhal+lumeth 0.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+skerrow 0.0, durnhal+wrenna 0.0, lumeth+brimwick 0.0, lumeth+durnhal 0.0, lumeth+ondrel 0.0, lumeth+quillon 0.0, lumeth+skerrow 0.0, lumeth+wrenna 0.0, ondrel+brimwick 0.0, ondrel+durnhal 0.0, ondrel+lumeth 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, quillon+brimwick 0.0, quillon+durnhal 0.0, quillon+lumeth 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, skerrow+brimwick 0.0, skerrow+durnhal 0.0, skerrow+lumeth 0.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+wrenna 0.0, wrenna+brimwick 0.0, wrenna+durnhal 0.0, wrenna+lumeth 0.0, wrenna+ondrel 0.0, wrenna+quillon 0.0, wrenna+skerrow 0.0 | 4 / 168 | 0.0 | 0/84 | 0/84 | outside | 1215 | 3533 | 34 of 575 | 132 | 0 | 0 |
| 3v3 | arena02 | lumeth v ondrel | brimwick+durnhal 100.0, brimwick+hargrim 100.0, brimwick+quillon 50.0, brimwick+skerrow 100.0, brimwick+wrenna 100.0, brimwick+ysmeer 75.0, durnhal+brimwick 100.0, durnhal+hargrim 75.0, durnhal+quillon 50.0, durnhal+skerrow 100.0, durnhal+wrenna 100.0, durnhal+ysmeer 100.0, hargrim+brimwick 100.0, hargrim+durnhal 100.0, hargrim+quillon 100.0, hargrim+skerrow 100.0, hargrim+wrenna 100.0, hargrim+ysmeer 100.0, quillon+brimwick 100.0, quillon+durnhal 100.0, quillon+hargrim 100.0, quillon+skerrow 100.0, quillon+wrenna 100.0, quillon+ysmeer 75.0, skerrow+brimwick 75.0, skerrow+durnhal 100.0, skerrow+hargrim 100.0, skerrow+quillon 100.0, skerrow+wrenna 100.0, skerrow+ysmeer 50.0, wrenna+brimwick 75.0, wrenna+durnhal 100.0, wrenna+hargrim 100.0, wrenna+quillon 75.0, wrenna+skerrow 100.0, wrenna+ysmeer 50.0, ysmeer+brimwick 100.0, ysmeer+durnhal 100.0, ysmeer+hargrim 75.0, ysmeer+quillon 50.0, ysmeer+skerrow 100.0, ysmeer+wrenna 50.0 | 4 / 168 | 88.7 | 73/84 | 76/84 | outside | 1351 | 2923 | 49 of 647 | 116 | 1 | 0 |
| 3v3 | arena02 | lumeth v quillon | brimwick+durnhal 50.0, brimwick+hargrim 50.0, brimwick+ondrel 50.0, brimwick+skerrow 25.0, brimwick+wrenna 50.0, brimwick+ysmeer 75.0, durnhal+brimwick 50.0, durnhal+hargrim 50.0, durnhal+ondrel 100.0, durnhal+skerrow 25.0, durnhal+wrenna 75.0, durnhal+ysmeer 75.0, hargrim+brimwick 25.0, hargrim+durnhal 75.0, hargrim+ondrel 75.0, hargrim+skerrow 75.0, hargrim+wrenna 25.0, hargrim+ysmeer 25.0, ondrel+brimwick 50.0, ondrel+durnhal 75.0, ondrel+hargrim 50.0, ondrel+skerrow 100.0, ondrel+wrenna 100.0, ondrel+ysmeer 100.0, skerrow+brimwick 25.0, skerrow+durnhal 50.0, skerrow+hargrim 50.0, skerrow+ondrel 50.0, skerrow+wrenna 25.0, skerrow+ysmeer 25.0, wrenna+brimwick 100.0, wrenna+durnhal 75.0, wrenna+hargrim 75.0, wrenna+ondrel 50.0, wrenna+skerrow 0.0, wrenna+ysmeer 100.0, ysmeer+brimwick 75.0, ysmeer+durnhal 25.0, ysmeer+hargrim 50.0, ysmeer+ondrel 100.0, ysmeer+skerrow 100.0, ysmeer+wrenna 100.0 | 4 / 168 | 60.1 | 59/84 | 42/84 | outside | 1304 | 2776 | 46 of 697 | 119 | 1 | 0 |
| 3v3 | arena02 | lumeth v skerrow | brimwick+durnhal 100.0, brimwick+hargrim 100.0, brimwick+ondrel 100.0, brimwick+quillon 100.0, brimwick+wrenna 100.0, brimwick+ysmeer 100.0, durnhal+brimwick 100.0, durnhal+hargrim 100.0, durnhal+ondrel 100.0, durnhal+quillon 100.0, durnhal+wrenna 100.0, durnhal+ysmeer 100.0, hargrim+brimwick 100.0, hargrim+durnhal 100.0, hargrim+ondrel 100.0, hargrim+quillon 100.0, hargrim+wrenna 100.0, hargrim+ysmeer 100.0, ondrel+brimwick 100.0, ondrel+durnhal 100.0, ondrel+hargrim 100.0, ondrel+quillon 100.0, ondrel+wrenna 100.0, ondrel+ysmeer 75.0, quillon+brimwick 100.0, quillon+durnhal 100.0, quillon+hargrim 100.0, quillon+ondrel 100.0, quillon+wrenna 100.0, quillon+ysmeer 100.0, wrenna+brimwick 100.0, wrenna+durnhal 100.0, wrenna+hargrim 100.0, wrenna+ondrel 100.0, wrenna+quillon 100.0, wrenna+ysmeer 100.0, ysmeer+brimwick 100.0, ysmeer+durnhal 100.0, ysmeer+hargrim 100.0, ysmeer+ondrel 100.0, ysmeer+quillon 100.0, ysmeer+wrenna 75.0 | 4 / 168 | 98.8 | 83/84 | 83/84 | outside | 1233 | 2542 | 16 of 541 | 112 | 0 | 0 |
| 3v3 | arena02 | lumeth v wrenna | brimwick+durnhal 50.0, brimwick+hargrim 75.0, brimwick+ondrel 25.0, brimwick+quillon 100.0, brimwick+skerrow 75.0, brimwick+ysmeer 100.0, durnhal+brimwick 75.0, durnhal+hargrim 100.0, durnhal+ondrel 75.0, durnhal+quillon 100.0, durnhal+skerrow 100.0, durnhal+ysmeer 75.0, hargrim+brimwick 100.0, hargrim+durnhal 100.0, hargrim+ondrel 75.0, hargrim+quillon 75.0, hargrim+skerrow 100.0, hargrim+ysmeer 100.0, ondrel+brimwick 0.0, ondrel+durnhal 50.0, ondrel+hargrim 50.0, ondrel+quillon 50.0, ondrel+skerrow 50.0, ondrel+ysmeer 75.0, quillon+brimwick 50.0, quillon+durnhal 25.0, quillon+hargrim 75.0, quillon+ondrel 25.0, quillon+skerrow 50.0, quillon+ysmeer 100.0, skerrow+brimwick 25.0, skerrow+durnhal 75.0, skerrow+hargrim 100.0, skerrow+ondrel 75.0, skerrow+quillon 50.0, skerrow+ysmeer 75.0, ysmeer+brimwick 100.0, ysmeer+durnhal 100.0, ysmeer+hargrim 100.0, ysmeer+ondrel 25.0, ysmeer+quillon 75.0, ysmeer+skerrow 50.0 | 4 / 168 | 70.2 | 59/84 | 59/84 | outside | 1406 | 3537 | 97 of 677 | 122 | 0 | 0 |
| 3v3 | arena02 | lumeth v ysmeer | brimwick+durnhal 50.0, brimwick+hargrim 75.0, brimwick+ondrel 50.0, brimwick+quillon 75.0, brimwick+skerrow 75.0, brimwick+wrenna 75.0, durnhal+brimwick 75.0, durnhal+hargrim 75.0, durnhal+ondrel 100.0, durnhal+quillon 75.0, durnhal+skerrow 75.0, durnhal+wrenna 75.0, hargrim+brimwick 100.0, hargrim+durnhal 100.0, hargrim+ondrel 75.0, hargrim+quillon 75.0, hargrim+skerrow 100.0, hargrim+wrenna 50.0, ondrel+brimwick 75.0, ondrel+durnhal 50.0, ondrel+hargrim 50.0, ondrel+quillon 75.0, ondrel+skerrow 100.0, ondrel+wrenna 75.0, quillon+brimwick 50.0, quillon+durnhal 100.0, quillon+hargrim 75.0, quillon+ondrel 75.0, quillon+skerrow 75.0, quillon+wrenna 100.0, skerrow+brimwick 25.0, skerrow+durnhal 75.0, skerrow+hargrim 100.0, skerrow+ondrel 50.0, skerrow+quillon 75.0, skerrow+wrenna 100.0, wrenna+brimwick 75.0, wrenna+durnhal 50.0, wrenna+hargrim 100.0, wrenna+ondrel 75.0, wrenna+quillon 75.0, wrenna+skerrow 100.0 | 4 / 168 | 75.6 | 65/84 | 62/84 | outside | 1361 | 2881 | 35 of 686 | 123 | 0 | 0 |
| 3v3 | arena02 | ondrel v quillon | brimwick+durnhal 50.0, brimwick+hargrim 50.0, brimwick+lumeth 0.0, brimwick+skerrow 50.0, brimwick+wrenna 25.0, brimwick+ysmeer 100.0, durnhal+brimwick 25.0, durnhal+hargrim 25.0, durnhal+lumeth 100.0, durnhal+skerrow 50.0, durnhal+wrenna 25.0, durnhal+ysmeer 25.0, hargrim+brimwick 0.0, hargrim+durnhal 0.0, hargrim+lumeth 100.0, hargrim+skerrow 0.0, hargrim+wrenna 25.0, hargrim+ysmeer 25.0, lumeth+brimwick 75.0, lumeth+durnhal 100.0, lumeth+hargrim 100.0, lumeth+skerrow 75.0, lumeth+wrenna 100.0, lumeth+ysmeer 100.0, skerrow+brimwick 25.0, skerrow+durnhal 25.0, skerrow+hargrim 25.0, skerrow+lumeth 75.0, skerrow+wrenna 0.0, skerrow+ysmeer 50.0, wrenna+brimwick 0.0, wrenna+durnhal 25.0, wrenna+hargrim 0.0, wrenna+lumeth 50.0, wrenna+skerrow 0.0, wrenna+ysmeer 75.0, ysmeer+brimwick 50.0, ysmeer+durnhal 25.0, ysmeer+hargrim 25.0, ysmeer+lumeth 75.0, ysmeer+skerrow 50.0, ysmeer+wrenna 100.0 | 4 / 168 | 45.2 | 40/84 | 36/84 | in band | 1314 | 4309 | 55 of 686 | 118 | 3 | 0 |
| 3v3 | arena02 | ondrel v skerrow | brimwick+durnhal 50.0, brimwick+hargrim 100.0, brimwick+lumeth 100.0, brimwick+quillon 75.0, brimwick+wrenna 100.0, brimwick+ysmeer 100.0, durnhal+brimwick 50.0, durnhal+hargrim 25.0, durnhal+lumeth 100.0, durnhal+quillon 100.0, durnhal+wrenna 75.0, durnhal+ysmeer 75.0, hargrim+brimwick 75.0, hargrim+durnhal 25.0, hargrim+lumeth 100.0, hargrim+quillon 75.0, hargrim+wrenna 50.0, hargrim+ysmeer 75.0, lumeth+brimwick 100.0, lumeth+durnhal 100.0, lumeth+hargrim 100.0, lumeth+quillon 100.0, lumeth+wrenna 100.0, lumeth+ysmeer 100.0, quillon+brimwick 100.0, quillon+durnhal 75.0, quillon+hargrim 100.0, quillon+lumeth 100.0, quillon+wrenna 75.0, quillon+ysmeer 100.0, wrenna+brimwick 100.0, wrenna+durnhal 100.0, wrenna+hargrim 75.0, wrenna+lumeth 100.0, wrenna+quillon 75.0, wrenna+ysmeer 100.0, ysmeer+brimwick 75.0, ysmeer+durnhal 100.0, ysmeer+hargrim 100.0, ysmeer+lumeth 100.0, ysmeer+quillon 75.0, ysmeer+wrenna 100.0 | 4 / 168 | 85.7 | 73/84 | 71/84 | outside | 1302 | 3905 | 62 of 621 | 116 | 2 | 0 |
| 3v3 | arena02 | ondrel v wrenna | brimwick+durnhal 0.0, brimwick+hargrim 25.0, brimwick+lumeth 75.0, brimwick+quillon 25.0, brimwick+skerrow 25.0, brimwick+ysmeer 25.0, durnhal+brimwick 25.0, durnhal+hargrim 25.0, durnhal+lumeth 100.0, durnhal+quillon 25.0, durnhal+skerrow 75.0, durnhal+ysmeer 50.0, hargrim+brimwick 75.0, hargrim+durnhal 50.0, hargrim+lumeth 75.0, hargrim+quillon 25.0, hargrim+skerrow 100.0, hargrim+ysmeer 75.0, lumeth+brimwick 100.0, lumeth+durnhal 100.0, lumeth+hargrim 75.0, lumeth+quillon 100.0, lumeth+skerrow 100.0, lumeth+ysmeer 100.0, quillon+brimwick 25.0, quillon+durnhal 50.0, quillon+hargrim 50.0, quillon+lumeth 75.0, quillon+skerrow 0.0, quillon+ysmeer 25.0, skerrow+brimwick 25.0, skerrow+durnhal 25.0, skerrow+hargrim 75.0, skerrow+lumeth 75.0, skerrow+quillon 0.0, skerrow+ysmeer 25.0, ysmeer+brimwick 25.0, ysmeer+durnhal 50.0, ysmeer+hargrim 0.0, ysmeer+lumeth 100.0, ysmeer+quillon 75.0, ysmeer+skerrow 75.0 | 4 / 168 | 53.0 | 48/84 | 41/84 | in band | 1376 | 5327 | 111 of 648 | 116 | 0 | 0 |
| 3v3 | arena02 | ondrel v ysmeer | brimwick+durnhal 0.0, brimwick+hargrim 0.0, brimwick+lumeth 25.0, brimwick+quillon 75.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, durnhal+brimwick 25.0, durnhal+hargrim 25.0, durnhal+lumeth 50.0, durnhal+quillon 50.0, durnhal+skerrow 0.0, durnhal+wrenna 0.0, hargrim+brimwick 0.0, hargrim+durnhal 0.0, hargrim+lumeth 50.0, hargrim+quillon 50.0, hargrim+skerrow 0.0, hargrim+wrenna 50.0, lumeth+brimwick 0.0, lumeth+durnhal 50.0, lumeth+hargrim 25.0, lumeth+quillon 25.0, lumeth+skerrow 0.0, lumeth+wrenna 25.0, quillon+brimwick 75.0, quillon+durnhal 25.0, quillon+hargrim 25.0, quillon+lumeth 0.0, quillon+skerrow 50.0, quillon+wrenna 25.0, skerrow+brimwick 0.0, skerrow+durnhal 25.0, skerrow+hargrim 0.0, skerrow+lumeth 0.0, skerrow+quillon 75.0, skerrow+wrenna 25.0, wrenna+brimwick 0.0, wrenna+durnhal 25.0, wrenna+hargrim 25.0, wrenna+lumeth 0.0, wrenna+quillon 75.0, wrenna+skerrow 50.0 | 4 / 168 | 24.4 | 19/84 | 22/84 | outside | 1395 | 5392 | 66 of 690 | 121 | 0 | 0 |
| 3v3 | arena02 | quillon v skerrow | brimwick+durnhal 100.0, brimwick+hargrim 100.0, brimwick+lumeth 75.0, brimwick+ondrel 100.0, brimwick+wrenna 100.0, brimwick+ysmeer 100.0, durnhal+brimwick 100.0, durnhal+hargrim 100.0, durnhal+lumeth 100.0, durnhal+ondrel 100.0, durnhal+wrenna 100.0, durnhal+ysmeer 100.0, hargrim+brimwick 100.0, hargrim+durnhal 100.0, hargrim+lumeth 100.0, hargrim+ondrel 100.0, hargrim+wrenna 100.0, hargrim+ysmeer 100.0, lumeth+brimwick 100.0, lumeth+durnhal 100.0, lumeth+hargrim 100.0, lumeth+ondrel 100.0, lumeth+wrenna 100.0, lumeth+ysmeer 100.0, ondrel+brimwick 100.0, ondrel+durnhal 100.0, ondrel+hargrim 100.0, ondrel+lumeth 100.0, ondrel+wrenna 100.0, ondrel+ysmeer 100.0, wrenna+brimwick 100.0, wrenna+durnhal 100.0, wrenna+hargrim 100.0, wrenna+lumeth 100.0, wrenna+ondrel 100.0, wrenna+ysmeer 100.0, ysmeer+brimwick 100.0, ysmeer+durnhal 100.0, ysmeer+hargrim 100.0, ysmeer+lumeth 100.0, ysmeer+ondrel 100.0, ysmeer+wrenna 100.0 | 4 / 168 | 99.4 | 83/84 | 84/84 | outside | 1133 | 3331 | 15 of 551 | 115 | 0 | 0 |
| 3v3 | arena02 | quillon v wrenna | brimwick+durnhal 100.0, brimwick+hargrim 50.0, brimwick+lumeth 25.0, brimwick+ondrel 75.0, brimwick+skerrow 75.0, brimwick+ysmeer 50.0, durnhal+brimwick 75.0, durnhal+hargrim 100.0, durnhal+lumeth 100.0, durnhal+ondrel 25.0, durnhal+skerrow 75.0, durnhal+ysmeer 50.0, hargrim+brimwick 75.0, hargrim+durnhal 75.0, hargrim+lumeth 75.0, hargrim+ondrel 100.0, hargrim+skerrow 75.0, hargrim+ysmeer 50.0, lumeth+brimwick 75.0, lumeth+durnhal 100.0, lumeth+hargrim 100.0, lumeth+ondrel 50.0, lumeth+skerrow 100.0, lumeth+ysmeer 0.0, ondrel+brimwick 25.0, ondrel+durnhal 50.0, ondrel+hargrim 50.0, ondrel+lumeth 75.0, ondrel+skerrow 25.0, ondrel+ysmeer 50.0, skerrow+brimwick 50.0, skerrow+durnhal 100.0, skerrow+hargrim 75.0, skerrow+lumeth 100.0, skerrow+ondrel 75.0, skerrow+ysmeer 50.0, ysmeer+brimwick 50.0, ysmeer+durnhal 25.0, ysmeer+hargrim 75.0, ysmeer+lumeth 50.0, ysmeer+ondrel 50.0, ysmeer+skerrow 25.0 | 4 / 168 | 63.7 | 54/84 | 53/84 | outside | 1460 | 4278 | 80 of 683 | 120 | 1 | 0 |
| 3v3 | arena02 | quillon v ysmeer | brimwick+durnhal 50.0, brimwick+hargrim 50.0, brimwick+lumeth 25.0, brimwick+ondrel 100.0, brimwick+skerrow 50.0, brimwick+wrenna 25.0, durnhal+brimwick 75.0, durnhal+hargrim 100.0, durnhal+lumeth 25.0, durnhal+ondrel 25.0, durnhal+skerrow 100.0, durnhal+wrenna 25.0, hargrim+brimwick 50.0, hargrim+durnhal 100.0, hargrim+lumeth 75.0, hargrim+ondrel 25.0, hargrim+skerrow 100.0, hargrim+wrenna 25.0, lumeth+brimwick 0.0, lumeth+durnhal 0.0, lumeth+hargrim 0.0, lumeth+ondrel 0.0, lumeth+skerrow 25.0, lumeth+wrenna 0.0, ondrel+brimwick 50.0, ondrel+durnhal 75.0, ondrel+hargrim 50.0, ondrel+lumeth 0.0, ondrel+skerrow 75.0, ondrel+wrenna 75.0, skerrow+brimwick 25.0, skerrow+durnhal 100.0, skerrow+hargrim 100.0, skerrow+lumeth 50.0, skerrow+ondrel 50.0, skerrow+wrenna 100.0, wrenna+brimwick 50.0, wrenna+durnhal 50.0, wrenna+hargrim 75.0, wrenna+lumeth 0.0, wrenna+ondrel 50.0, wrenna+skerrow 75.0 | 4 / 168 | 50.0 | 47/84 | 37/84 | in band | 1284 | 4158 | 53 of 661 | 120 | 0 | 0 |
| 3v3 | arena02 | skerrow v wrenna | brimwick+durnhal 0.0, brimwick+hargrim 0.0, brimwick+lumeth 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+ysmeer 0.0, durnhal+brimwick 0.0, durnhal+hargrim 0.0, durnhal+lumeth 0.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+ysmeer 0.0, hargrim+brimwick 0.0, hargrim+durnhal 0.0, hargrim+lumeth 0.0, hargrim+ondrel 0.0, hargrim+quillon 0.0, hargrim+ysmeer 0.0, lumeth+brimwick 25.0, lumeth+durnhal 0.0, lumeth+hargrim 0.0, lumeth+ondrel 0.0, lumeth+quillon 0.0, lumeth+ysmeer 25.0, ondrel+brimwick 0.0, ondrel+durnhal 0.0, ondrel+hargrim 0.0, ondrel+lumeth 0.0, ondrel+quillon 0.0, ondrel+ysmeer 0.0, quillon+brimwick 0.0, quillon+durnhal 0.0, quillon+hargrim 0.0, quillon+lumeth 0.0, quillon+ondrel 0.0, quillon+ysmeer 25.0, ysmeer+brimwick 0.0, ysmeer+durnhal 0.0, ysmeer+hargrim 25.0, ysmeer+lumeth 25.0, ysmeer+ondrel 0.0, ysmeer+quillon 0.0 | 4 / 168 | 3.0 | 2/84 | 3/84 | outside | 1235 | 4642 | 47 of 572 | 114 | 0 | 0 |
| 3v3 | arena02 | skerrow v ysmeer | brimwick+durnhal 0.0, brimwick+hargrim 0.0, brimwick+lumeth 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+wrenna 0.0, durnhal+brimwick 0.0, durnhal+hargrim 0.0, durnhal+lumeth 0.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+wrenna 0.0, hargrim+brimwick 0.0, hargrim+durnhal 0.0, hargrim+lumeth 0.0, hargrim+ondrel 0.0, hargrim+quillon 0.0, hargrim+wrenna 0.0, lumeth+brimwick 0.0, lumeth+durnhal 0.0, lumeth+hargrim 0.0, lumeth+ondrel 0.0, lumeth+quillon 0.0, lumeth+wrenna 0.0, ondrel+brimwick 0.0, ondrel+durnhal 0.0, ondrel+hargrim 0.0, ondrel+lumeth 0.0, ondrel+quillon 0.0, ondrel+wrenna 0.0, quillon+brimwick 0.0, quillon+durnhal 0.0, quillon+hargrim 0.0, quillon+lumeth 0.0, quillon+ondrel 0.0, quillon+wrenna 0.0, wrenna+brimwick 0.0, wrenna+durnhal 0.0, wrenna+hargrim 0.0, wrenna+lumeth 0.0, wrenna+ondrel 0.0, wrenna+quillon 0.0 | 4 / 168 | 0.0 | 0/84 | 0/84 | outside | 1146 | 5261 | 19 of 532 | 126 | 1 | 0 |
| 3v3 | arena02 | wrenna v ysmeer | brimwick+durnhal 50.0, brimwick+hargrim 75.0, brimwick+lumeth 0.0, brimwick+ondrel 50.0, brimwick+quillon 25.0, brimwick+skerrow 50.0, durnhal+brimwick 75.0, durnhal+hargrim 0.0, durnhal+lumeth 0.0, durnhal+ondrel 50.0, durnhal+quillon 0.0, durnhal+skerrow 0.0, hargrim+brimwick 0.0, hargrim+durnhal 50.0, hargrim+lumeth 0.0, hargrim+ondrel 75.0, hargrim+quillon 0.0, hargrim+skerrow 25.0, lumeth+brimwick 0.0, lumeth+durnhal 0.0, lumeth+hargrim 0.0, lumeth+ondrel 0.0, lumeth+quillon 0.0, lumeth+skerrow 0.0, ondrel+brimwick 50.0, ondrel+durnhal 0.0, ondrel+hargrim 50.0, ondrel+lumeth 0.0, ondrel+quillon 0.0, ondrel+skerrow 75.0, quillon+brimwick 25.0, quillon+durnhal 50.0, quillon+hargrim 25.0, quillon+lumeth 0.0, quillon+ondrel 25.0, quillon+skerrow 25.0, skerrow+brimwick 75.0, skerrow+durnhal 50.0, skerrow+hargrim 100.0, skerrow+lumeth 0.0, skerrow+ondrel 50.0, skerrow+quillon 75.0 | 4 / 168 | 28.6 | 31/84 | 17/84 | outside | 1355 | 3628 | 119 of 627 | 122 | 0 | 0 |
| 3v3 | arena03 | brimwick v durnhal | hargrim+lumeth 100.0, hargrim+ondrel 100.0, hargrim+quillon 100.0, hargrim+skerrow 100.0, hargrim+wrenna 100.0, hargrim+ysmeer 100.0, lumeth+hargrim 100.0, lumeth+ondrel 100.0, lumeth+quillon 100.0, lumeth+skerrow 100.0, lumeth+wrenna 100.0, lumeth+ysmeer 75.0, ondrel+hargrim 100.0, ondrel+lumeth 75.0, ondrel+quillon 100.0, ondrel+skerrow 100.0, ondrel+wrenna 100.0, ondrel+ysmeer 100.0, quillon+hargrim 100.0, quillon+lumeth 100.0, quillon+ondrel 100.0, quillon+skerrow 100.0, quillon+wrenna 100.0, quillon+ysmeer 100.0, skerrow+hargrim 100.0, skerrow+lumeth 100.0, skerrow+ondrel 100.0, skerrow+quillon 100.0, skerrow+wrenna 100.0, skerrow+ysmeer 100.0, wrenna+hargrim 100.0, wrenna+lumeth 100.0, wrenna+ondrel 100.0, wrenna+quillon 100.0, wrenna+skerrow 75.0, wrenna+ysmeer 100.0, ysmeer+hargrim 100.0, ysmeer+lumeth 100.0, ysmeer+ondrel 100.0, ysmeer+quillon 100.0, ysmeer+skerrow 100.0, ysmeer+wrenna 100.0 | 4 / 168 | 98.2 | 81/84 | 84/84 | outside | 1289 | 3983 | 6 of 547 | 147 | 0 | 0 |
| 3v3 | arena03 | brimwick v hargrim | durnhal+lumeth 100.0, durnhal+ondrel 100.0, durnhal+quillon 100.0, durnhal+skerrow 100.0, durnhal+wrenna 100.0, durnhal+ysmeer 100.0, lumeth+durnhal 100.0, lumeth+ondrel 75.0, lumeth+quillon 100.0, lumeth+skerrow 100.0, lumeth+wrenna 100.0, lumeth+ysmeer 100.0, ondrel+durnhal 100.0, ondrel+lumeth 100.0, ondrel+quillon 100.0, ondrel+skerrow 100.0, ondrel+wrenna 100.0, ondrel+ysmeer 100.0, quillon+durnhal 100.0, quillon+lumeth 100.0, quillon+ondrel 100.0, quillon+skerrow 100.0, quillon+wrenna 100.0, quillon+ysmeer 100.0, skerrow+durnhal 100.0, skerrow+lumeth 100.0, skerrow+ondrel 100.0, skerrow+quillon 100.0, skerrow+wrenna 75.0, skerrow+ysmeer 100.0, wrenna+durnhal 100.0, wrenna+lumeth 100.0, wrenna+ondrel 75.0, wrenna+quillon 100.0, wrenna+skerrow 100.0, wrenna+ysmeer 100.0, ysmeer+durnhal 100.0, ysmeer+lumeth 100.0, ysmeer+ondrel 100.0, ysmeer+quillon 100.0, ysmeer+skerrow 100.0, ysmeer+wrenna 100.0 | 4 / 168 | 98.2 | 82/84 | 83/84 | outside | 1246 | 4366 | 11 of 556 | 147 | 0 | 0 |
| 3v3 | arena03 | brimwick v lumeth | durnhal+hargrim 0.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+skerrow 0.0, durnhal+wrenna 25.0, durnhal+ysmeer 0.0, hargrim+durnhal 0.0, hargrim+ondrel 0.0, hargrim+quillon 25.0, hargrim+skerrow 0.0, hargrim+wrenna 0.0, hargrim+ysmeer 0.0, ondrel+durnhal 0.0, ondrel+hargrim 0.0, ondrel+quillon 25.0, ondrel+skerrow 0.0, ondrel+wrenna 25.0, ondrel+ysmeer 25.0, quillon+durnhal 0.0, quillon+hargrim 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, quillon+ysmeer 50.0, skerrow+durnhal 25.0, skerrow+hargrim 0.0, skerrow+ondrel 0.0, skerrow+quillon 25.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+durnhal 50.0, wrenna+hargrim 25.0, wrenna+ondrel 0.0, wrenna+quillon 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 25.0, ysmeer+durnhal 0.0, ysmeer+hargrim 25.0, ysmeer+ondrel 25.0, ysmeer+quillon 66.7, ysmeer+skerrow 0.0, ysmeer+wrenna 75.0 | 4 / 168 | 12.0 | 11/84 | 9/82 | outside | 1427 | 2686 | 9 of 625 | 154 | 2 | 2 |
| 3v3 | arena03 | brimwick v ondrel | durnhal+hargrim 100.0, durnhal+lumeth 25.0, durnhal+quillon 50.0, durnhal+skerrow 50.0, durnhal+wrenna 25.0, durnhal+ysmeer 0.0, hargrim+durnhal 75.0, hargrim+lumeth 75.0, hargrim+quillon 25.0, hargrim+skerrow 25.0, hargrim+wrenna 0.0, hargrim+ysmeer 25.0, lumeth+durnhal 0.0, lumeth+hargrim 75.0, lumeth+quillon 0.0, lumeth+skerrow 25.0, lumeth+wrenna 0.0, lumeth+ysmeer 50.0, quillon+durnhal 25.0, quillon+hargrim 0.0, quillon+lumeth 0.0, quillon+skerrow 50.0, quillon+wrenna 75.0, quillon+ysmeer 50.0, skerrow+durnhal 75.0, skerrow+hargrim 75.0, skerrow+lumeth 25.0, skerrow+quillon 25.0, skerrow+wrenna 50.0, skerrow+ysmeer 25.0, wrenna+durnhal 50.0, wrenna+hargrim 25.0, wrenna+lumeth 0.0, wrenna+quillon 50.0, wrenna+skerrow 75.0, wrenna+ysmeer 75.0, ysmeer+durnhal 25.0, ysmeer+hargrim 50.0, ysmeer+lumeth 0.0, ysmeer+quillon 75.0, ysmeer+skerrow 50.0, ysmeer+wrenna 50.0 | 4 / 168 | 38.7 | 35/84 | 30/84 | outside | 1405 | 5400 | 24 of 682 | 159 | 2 | 0 |
| 3v3 | arena03 | brimwick v quillon | durnhal+hargrim 0.0, durnhal+lumeth 0.0, durnhal+ondrel 0.0, durnhal+skerrow 0.0, durnhal+wrenna 0.0, durnhal+ysmeer 25.0, hargrim+durnhal 0.0, hargrim+lumeth 0.0, hargrim+ondrel 0.0, hargrim+skerrow 0.0, hargrim+wrenna 0.0, hargrim+ysmeer 50.0, lumeth+durnhal 0.0, lumeth+hargrim 25.0, lumeth+ondrel 50.0, lumeth+skerrow 50.0, lumeth+wrenna 0.0, lumeth+ysmeer 0.0, ondrel+durnhal 50.0, ondrel+hargrim 25.0, ondrel+lumeth 50.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, ondrel+ysmeer 75.0, skerrow+durnhal 0.0, skerrow+hargrim 0.0, skerrow+lumeth 50.0, skerrow+ondrel 0.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+durnhal 0.0, wrenna+hargrim 0.0, wrenna+lumeth 25.0, wrenna+ondrel 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 75.0, ysmeer+durnhal 0.0, ysmeer+hargrim 25.0, ysmeer+lumeth 25.0, ysmeer+ondrel 50.0, ysmeer+skerrow 50.0, ysmeer+wrenna 50.0 | 4 / 168 | 18.0 | 18/83 | 12/84 | outside | 1352 | 4809 | 15 of 661 | 128 | 0 | 1 |
| 3v3 | arena03 | brimwick v skerrow | durnhal+hargrim 100.0, durnhal+lumeth 100.0, durnhal+ondrel 100.0, durnhal+quillon 100.0, durnhal+wrenna 100.0, durnhal+ysmeer 100.0, hargrim+durnhal 100.0, hargrim+lumeth 100.0, hargrim+ondrel 100.0, hargrim+quillon 100.0, hargrim+wrenna 100.0, hargrim+ysmeer 100.0, lumeth+durnhal 100.0, lumeth+hargrim 100.0, lumeth+ondrel 100.0, lumeth+quillon 100.0, lumeth+wrenna 100.0, lumeth+ysmeer 100.0, ondrel+durnhal 100.0, ondrel+hargrim 100.0, ondrel+lumeth 75.0, ondrel+quillon 100.0, ondrel+wrenna 100.0, ondrel+ysmeer 100.0, quillon+durnhal 100.0, quillon+hargrim 100.0, quillon+lumeth 100.0, quillon+ondrel 75.0, quillon+wrenna 75.0, quillon+ysmeer 100.0, wrenna+durnhal 100.0, wrenna+hargrim 75.0, wrenna+lumeth 100.0, wrenna+ondrel 100.0, wrenna+quillon 100.0, wrenna+ysmeer 100.0, ysmeer+durnhal 100.0, ysmeer+hargrim 100.0, ysmeer+lumeth 100.0, ysmeer+ondrel 100.0, ysmeer+quillon 100.0, ysmeer+wrenna 100.0 | 4 / 168 | 97.6 | 82/84 | 81/83 | outside | 1280 | 4838 | 7 of 553 | 125 | 0 | 1 |
| 3v3 | arena03 | brimwick v wrenna | durnhal+hargrim 25.0, durnhal+lumeth 100.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+skerrow 0.0, durnhal+ysmeer 0.0, hargrim+durnhal 25.0, hargrim+lumeth 100.0, hargrim+ondrel 25.0, hargrim+quillon 0.0, hargrim+skerrow 75.0, hargrim+ysmeer 25.0, lumeth+durnhal 100.0, lumeth+hargrim 100.0, lumeth+ondrel 50.0, lumeth+quillon 50.0, lumeth+skerrow 75.0, lumeth+ysmeer 0.0, ondrel+durnhal 0.0, ondrel+hargrim 0.0, ondrel+lumeth 75.0, ondrel+quillon 25.0, ondrel+skerrow 25.0, ondrel+ysmeer 50.0, quillon+durnhal 0.0, quillon+hargrim 0.0, quillon+lumeth 50.0, quillon+ondrel 25.0, quillon+skerrow 0.0, quillon+ysmeer 25.0, skerrow+durnhal 25.0, skerrow+hargrim 0.0, skerrow+lumeth 100.0, skerrow+ondrel 0.0, skerrow+quillon 25.0, skerrow+ysmeer 0.0, ysmeer+durnhal 25.0, ysmeer+hargrim 0.0, ysmeer+lumeth 0.0, ysmeer+ondrel 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0 | 4 / 168 | 28.6 | 24/84 | 24/84 | outside | 1436 | 4654 | 44 of 642 | 121 | 0 | 0 |
| 3v3 | arena03 | brimwick v ysmeer | durnhal+hargrim 50.0, durnhal+lumeth 25.0, durnhal+ondrel 0.0, durnhal+quillon 25.0, durnhal+skerrow 25.0, durnhal+wrenna 0.0, hargrim+durnhal 0.0, hargrim+lumeth 50.0, hargrim+ondrel 25.0, hargrim+quillon 0.0, hargrim+skerrow 25.0, hargrim+wrenna 0.0, lumeth+durnhal 25.0, lumeth+hargrim 50.0, lumeth+ondrel 0.0, lumeth+quillon 0.0, lumeth+skerrow 0.0, lumeth+wrenna 0.0, ondrel+durnhal 0.0, ondrel+hargrim 0.0, ondrel+lumeth 25.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, quillon+durnhal 0.0, quillon+hargrim 50.0, quillon+lumeth 0.0, quillon+ondrel 0.0, quillon+skerrow 25.0, quillon+wrenna 0.0, skerrow+durnhal 25.0, skerrow+hargrim 33.3, skerrow+lumeth 25.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+wrenna 25.0, wrenna+durnhal 25.0, wrenna+hargrim 0.0, wrenna+lumeth 0.0, wrenna+ondrel 0.0, wrenna+quillon 0.0, wrenna+skerrow 0.0 | 4 / 168 | 12.6 | 14/84 | 7/83 | outside | 1374 | 5212 | 16 of 629 | 131 | 2 | 1 |
| 3v3 | arena03 | durnhal v hargrim | brimwick+lumeth 100.0, brimwick+ondrel 50.0, brimwick+quillon 0.0, brimwick+skerrow 25.0, brimwick+wrenna 75.0, brimwick+ysmeer 100.0, lumeth+brimwick 100.0, lumeth+ondrel 50.0, lumeth+quillon 100.0, lumeth+skerrow 75.0, lumeth+wrenna 100.0, lumeth+ysmeer 100.0, ondrel+brimwick 100.0, ondrel+lumeth 75.0, ondrel+quillon 50.0, ondrel+skerrow 50.0, ondrel+wrenna 25.0, ondrel+ysmeer 75.0, quillon+brimwick 75.0, quillon+lumeth 75.0, quillon+ondrel 0.0, quillon+skerrow 25.0, quillon+wrenna 75.0, quillon+ysmeer 50.0, skerrow+brimwick 50.0, skerrow+lumeth 75.0, skerrow+ondrel 25.0, skerrow+quillon 0.0, skerrow+wrenna 25.0, skerrow+ysmeer 75.0, wrenna+brimwick 75.0, wrenna+lumeth 100.0, wrenna+ondrel 75.0, wrenna+quillon 75.0, wrenna+skerrow 25.0, wrenna+ysmeer 50.0, ysmeer+brimwick 100.0, ysmeer+lumeth 100.0, ysmeer+ondrel 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 50.0, ysmeer+wrenna 50.0 | 4 / 168 | 59.5 | 50/84 | 50/84 | in band | 1553 | 5357 | 31 of 665 | 135 | 4 | 0 |
| 3v3 | arena03 | durnhal v lumeth | brimwick+hargrim 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, brimwick+ysmeer 0.0, hargrim+brimwick 0.0, hargrim+ondrel 0.0, hargrim+quillon 0.0, hargrim+skerrow 0.0, hargrim+wrenna 0.0, hargrim+ysmeer 0.0, ondrel+brimwick 0.0, ondrel+hargrim 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, ondrel+ysmeer 0.0, quillon+brimwick 0.0, quillon+hargrim 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+hargrim 0.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+brimwick 25.0, wrenna+hargrim 0.0, wrenna+ondrel 0.0, wrenna+quillon 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+hargrim 0.0, ysmeer+ondrel 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0, ysmeer+wrenna 0.0 | 4 / 168 | 0.6 | 1/84 | 0/84 | outside | 1133 | 2979 | 4 of 514 | 137 | 0 | 0 |
| 3v3 | arena03 | durnhal v ondrel | brimwick+hargrim 0.0, brimwick+lumeth 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, brimwick+ysmeer 0.0, hargrim+brimwick 0.0, hargrim+lumeth 0.0, hargrim+quillon 0.0, hargrim+skerrow 0.0, hargrim+wrenna 25.0, hargrim+ysmeer 0.0, lumeth+brimwick 0.0, lumeth+hargrim 0.0, lumeth+quillon 0.0, lumeth+skerrow 0.0, lumeth+wrenna 0.0, lumeth+ysmeer 0.0, quillon+brimwick 0.0, quillon+hargrim 0.0, quillon+lumeth 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+hargrim 0.0, skerrow+lumeth 25.0, skerrow+quillon 0.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+brimwick 0.0, wrenna+hargrim 0.0, wrenna+lumeth 0.0, wrenna+quillon 0.0, wrenna+skerrow 25.0, wrenna+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+hargrim 0.0, ysmeer+lumeth 25.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0, ysmeer+wrenna 0.0 | 4 / 168 | 2.4 | 3/84 | 1/84 | outside | 1342 | 4783 | 12 of 559 | 139 | 0 | 0 |
| 3v3 | arena03 | durnhal v quillon | brimwick+hargrim 0.0, brimwick+lumeth 75.0, brimwick+ondrel 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, brimwick+ysmeer 0.0, hargrim+brimwick 0.0, hargrim+lumeth 0.0, hargrim+ondrel 0.0, hargrim+skerrow 0.0, hargrim+wrenna 0.0, hargrim+ysmeer 0.0, lumeth+brimwick 0.0, lumeth+hargrim 0.0, lumeth+ondrel 25.0, lumeth+skerrow 0.0, lumeth+wrenna 0.0, lumeth+ysmeer 0.0, ondrel+brimwick 0.0, ondrel+hargrim 0.0, ondrel+lumeth 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, ondrel+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+hargrim 0.0, skerrow+lumeth 0.0, skerrow+ondrel 0.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+brimwick 0.0, wrenna+hargrim 0.0, wrenna+lumeth 0.0, wrenna+ondrel 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+hargrim 0.0, ysmeer+lumeth 0.0, ysmeer+ondrel 0.0, ysmeer+skerrow 0.0, ysmeer+wrenna 0.0 | 4 / 168 | 2.4 | 3/84 | 1/84 | outside | 1171 | 4940 | 2 of 528 | 126 | 0 | 0 |
| 3v3 | arena03 | durnhal v skerrow | brimwick+hargrim 75.0, brimwick+lumeth 75.0, brimwick+ondrel 100.0, brimwick+quillon 75.0, brimwick+wrenna 100.0, brimwick+ysmeer 50.0, hargrim+brimwick 75.0, hargrim+lumeth 100.0, hargrim+ondrel 50.0, hargrim+quillon 25.0, hargrim+wrenna 75.0, hargrim+ysmeer 50.0, lumeth+brimwick 100.0, lumeth+hargrim 50.0, lumeth+ondrel 100.0, lumeth+quillon 100.0, lumeth+wrenna 100.0, lumeth+ysmeer 75.0, ondrel+brimwick 75.0, ondrel+hargrim 25.0, ondrel+lumeth 50.0, ondrel+quillon 75.0, ondrel+wrenna 50.0, ondrel+ysmeer 50.0, quillon+brimwick 50.0, quillon+hargrim 50.0, quillon+lumeth 100.0, quillon+ondrel 25.0, quillon+wrenna 66.7, quillon+ysmeer 25.0, wrenna+brimwick 75.0, wrenna+hargrim 25.0, wrenna+lumeth 50.0, wrenna+ondrel 100.0, wrenna+quillon 50.0, wrenna+ysmeer 50.0, ysmeer+brimwick 75.0, ysmeer+hargrim 75.0, ysmeer+lumeth 100.0, ysmeer+ondrel 100.0, ysmeer+quillon 100.0, ysmeer+wrenna 50.0 | 4 / 168 | 68.3 | 59/83 | 55/84 | outside | 1536 | 5252 | 25 of 675 | 119 | 2 | 1 |
| 3v3 | arena03 | durnhal v wrenna | brimwick+hargrim 0.0, brimwick+lumeth 25.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+ysmeer 0.0, hargrim+brimwick 0.0, hargrim+lumeth 0.0, hargrim+ondrel 0.0, hargrim+quillon 0.0, hargrim+skerrow 25.0, hargrim+ysmeer 0.0, lumeth+brimwick 0.0, lumeth+hargrim 0.0, lumeth+ondrel 0.0, lumeth+quillon 25.0, lumeth+skerrow 0.0, lumeth+ysmeer 0.0, ondrel+brimwick 0.0, ondrel+hargrim 0.0, ondrel+lumeth 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+ysmeer 0.0, quillon+brimwick 0.0, quillon+hargrim 0.0, quillon+lumeth 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+hargrim 0.0, skerrow+lumeth 25.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+hargrim 0.0, ysmeer+lumeth 25.0, ysmeer+ondrel 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0 | 4 / 168 | 3.0 | 2/84 | 3/81 | outside | 1255 | 4505 | 13 of 547 | 121 | 0 | 3 |
| 3v3 | arena03 | durnhal v ysmeer | brimwick+hargrim 0.0, brimwick+lumeth 25.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, hargrim+brimwick 0.0, hargrim+lumeth 0.0, hargrim+ondrel 0.0, hargrim+quillon 0.0, hargrim+skerrow 0.0, hargrim+wrenna 0.0, lumeth+brimwick 0.0, lumeth+hargrim 0.0, lumeth+ondrel 0.0, lumeth+quillon 0.0, lumeth+skerrow 0.0, lumeth+wrenna 0.0, ondrel+brimwick 0.0, ondrel+hargrim 0.0, ondrel+lumeth 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, quillon+brimwick 0.0, quillon+hargrim 0.0, quillon+lumeth 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, skerrow+brimwick 0.0, skerrow+hargrim 0.0, skerrow+lumeth 0.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+wrenna 0.0, wrenna+brimwick 0.0, wrenna+hargrim 0.0, wrenna+lumeth 0.0, wrenna+ondrel 0.0, wrenna+quillon 0.0, wrenna+skerrow 0.0 | 4 / 168 | 0.6 | 0/83 | 1/84 | outside | 1141 | 4263 | 2 of 517 | 123 | 0 | 1 |
| 3v3 | arena03 | hargrim v lumeth | brimwick+durnhal 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, brimwick+ysmeer 0.0, durnhal+brimwick 0.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+skerrow 0.0, durnhal+wrenna 0.0, durnhal+ysmeer 0.0, ondrel+brimwick 0.0, ondrel+durnhal 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, ondrel+ysmeer 0.0, quillon+brimwick 0.0, quillon+durnhal 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+durnhal 0.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+brimwick 0.0, wrenna+durnhal 0.0, wrenna+ondrel 0.0, wrenna+quillon 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+durnhal 0.0, ysmeer+ondrel 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0, ysmeer+wrenna 0.0 | 4 / 168 | 0.0 | 0/84 | 0/84 | outside | 1154 | 2972 | 3 of 527 | 137 | 0 | 0 |
| 3v3 | arena03 | hargrim v ondrel | brimwick+durnhal 0.0, brimwick+lumeth 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, brimwick+ysmeer 0.0, durnhal+brimwick 0.0, durnhal+lumeth 0.0, durnhal+quillon 0.0, durnhal+skerrow 0.0, durnhal+wrenna 25.0, durnhal+ysmeer 0.0, lumeth+brimwick 0.0, lumeth+durnhal 0.0, lumeth+quillon 0.0, lumeth+skerrow 25.0, lumeth+wrenna 0.0, lumeth+ysmeer 0.0, quillon+brimwick 0.0, quillon+durnhal 0.0, quillon+lumeth 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+durnhal 0.0, skerrow+lumeth 0.0, skerrow+quillon 0.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+brimwick 0.0, wrenna+durnhal 0.0, wrenna+lumeth 0.0, wrenna+quillon 0.0, wrenna+skerrow 25.0, wrenna+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+durnhal 0.0, ysmeer+lumeth 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0, ysmeer+wrenna 0.0 | 4 / 168 | 1.8 | 2/84 | 1/84 | outside | 1294 | 4486 | 13 of 557 | 143 | 0 | 0 |
| 3v3 | arena03 | hargrim v quillon | brimwick+durnhal 0.0, brimwick+lumeth 25.0, brimwick+ondrel 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, brimwick+ysmeer 0.0, durnhal+brimwick 0.0, durnhal+lumeth 0.0, durnhal+ondrel 0.0, durnhal+skerrow 25.0, durnhal+wrenna 0.0, durnhal+ysmeer 0.0, lumeth+brimwick 25.0, lumeth+durnhal 0.0, lumeth+ondrel 0.0, lumeth+skerrow 0.0, lumeth+wrenna 0.0, lumeth+ysmeer 0.0, ondrel+brimwick 0.0, ondrel+durnhal 0.0, ondrel+lumeth 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, ondrel+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+durnhal 0.0, skerrow+lumeth 0.0, skerrow+ondrel 0.0, skerrow+wrenna 0.0, skerrow+ysmeer 0.0, wrenna+brimwick 0.0, wrenna+durnhal 0.0, wrenna+lumeth 0.0, wrenna+ondrel 0.0, wrenna+skerrow 0.0, wrenna+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+durnhal 0.0, ysmeer+lumeth 0.0, ysmeer+ondrel 0.0, ysmeer+skerrow 0.0, ysmeer+wrenna 0.0 | 4 / 168 | 1.8 | 3/84 | 0/84 | outside | 1124 | 3525 | 7 of 540 | 125 | 0 | 0 |
| 3v3 | arena03 | hargrim v skerrow | brimwick+durnhal 25.0, brimwick+lumeth 50.0, brimwick+ondrel 75.0, brimwick+quillon 75.0, brimwick+wrenna 75.0, brimwick+ysmeer 75.0, durnhal+brimwick 25.0, durnhal+lumeth 0.0, durnhal+ondrel 0.0, durnhal+quillon 50.0, durnhal+wrenna 50.0, durnhal+ysmeer 50.0, lumeth+brimwick 50.0, lumeth+durnhal 0.0, lumeth+ondrel 75.0, lumeth+quillon 100.0, lumeth+wrenna 25.0, lumeth+ysmeer 50.0, ondrel+brimwick 75.0, ondrel+durnhal 50.0, ondrel+lumeth 25.0, ondrel+quillon 75.0, ondrel+wrenna 50.0, ondrel+ysmeer 50.0, quillon+brimwick 75.0, quillon+durnhal 25.0, quillon+lumeth 25.0, quillon+ondrel 25.0, quillon+wrenna 25.0, quillon+ysmeer 100.0, wrenna+brimwick 100.0, wrenna+durnhal 75.0, wrenna+lumeth 75.0, wrenna+ondrel 25.0, wrenna+quillon 50.0, wrenna+ysmeer 25.0, ysmeer+brimwick 50.0, ysmeer+durnhal 25.0, ysmeer+lumeth 75.0, ysmeer+ondrel 75.0, ysmeer+quillon 100.0, ysmeer+wrenna 50.0 | 4 / 168 | 51.8 | 45/84 | 42/84 | in band | 1528 | 5260 | 34 of 676 | 119 | 2 | 0 |
| 3v3 | arena03 | hargrim v wrenna | brimwick+durnhal 0.0, brimwick+lumeth 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+ysmeer 0.0, durnhal+brimwick 0.0, durnhal+lumeth 0.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+skerrow 0.0, durnhal+ysmeer 0.0, lumeth+brimwick 25.0, lumeth+durnhal 0.0, lumeth+ondrel 25.0, lumeth+quillon 33.3, lumeth+skerrow 0.0, lumeth+ysmeer 0.0, ondrel+brimwick 0.0, ondrel+durnhal 0.0, ondrel+lumeth 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+ysmeer 0.0, quillon+brimwick 0.0, quillon+durnhal 0.0, quillon+lumeth 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+durnhal 25.0, skerrow+lumeth 0.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+durnhal 0.0, ysmeer+lumeth 25.0, ysmeer+ondrel 0.0, ysmeer+quillon 0.0, ysmeer+skerrow 0.0 | 4 / 168 | 3.0 | 4/84 | 1/83 | outside | 1204 | 4405 | 10 of 545 | 121 | 0 | 1 |
| 3v3 | arena03 | hargrim v ysmeer | brimwick+durnhal 0.0, brimwick+lumeth 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+wrenna 0.0, durnhal+brimwick 0.0, durnhal+lumeth 0.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+skerrow 0.0, durnhal+wrenna 0.0, lumeth+brimwick 0.0, lumeth+durnhal 0.0, lumeth+ondrel 0.0, lumeth+quillon 0.0, lumeth+skerrow 0.0, lumeth+wrenna 0.0, ondrel+brimwick 0.0, ondrel+durnhal 0.0, ondrel+lumeth 0.0, ondrel+quillon 0.0, ondrel+skerrow 0.0, ondrel+wrenna 0.0, quillon+brimwick 0.0, quillon+durnhal 0.0, quillon+lumeth 0.0, quillon+ondrel 0.0, quillon+skerrow 0.0, quillon+wrenna 0.0, skerrow+brimwick 0.0, skerrow+durnhal 0.0, skerrow+lumeth 0.0, skerrow+ondrel 0.0, skerrow+quillon 0.0, skerrow+wrenna 0.0, wrenna+brimwick 0.0, wrenna+durnhal 0.0, wrenna+lumeth 0.0, wrenna+ondrel 0.0, wrenna+quillon 0.0, wrenna+skerrow 0.0 | 4 / 168 | 0.0 | 0/84 | 0/83 | outside | 1129 | 3133 | 9 of 520 | 125 | 0 | 1 |
| 3v3 | arena03 | lumeth v ondrel | brimwick+durnhal 100.0, brimwick+hargrim 100.0, brimwick+quillon 50.0, brimwick+skerrow 75.0, brimwick+wrenna 75.0, brimwick+ysmeer 25.0, durnhal+brimwick 100.0, durnhal+hargrim 100.0, durnhal+quillon 100.0, durnhal+skerrow 100.0, durnhal+wrenna 75.0, durnhal+ysmeer 100.0, hargrim+brimwick 100.0, hargrim+durnhal 100.0, hargrim+quillon 100.0, hargrim+skerrow 100.0, hargrim+wrenna 100.0, hargrim+ysmeer 100.0, quillon+brimwick 75.0, quillon+durnhal 100.0, quillon+hargrim 100.0, quillon+skerrow 100.0, quillon+wrenna 50.0, quillon+ysmeer 75.0, skerrow+brimwick 100.0, skerrow+durnhal 100.0, skerrow+hargrim 75.0, skerrow+quillon 75.0, skerrow+wrenna 75.0, skerrow+ysmeer 100.0, wrenna+brimwick 25.0, wrenna+durnhal 100.0, wrenna+hargrim 100.0, wrenna+quillon 50.0, wrenna+skerrow 100.0, wrenna+ysmeer 50.0, ysmeer+brimwick 25.0, ysmeer+durnhal 100.0, ysmeer+hargrim 75.0, ysmeer+quillon 50.0, ysmeer+skerrow 75.0, ysmeer+wrenna 50.0 | 4 / 168 | 81.5 | 64/84 | 73/84 | outside | 1412 | 2943 | 11 of 628 | 152 | 1 | 0 |
| 3v3 | arena03 | lumeth v quillon | brimwick+durnhal 75.0, brimwick+hargrim 75.0, brimwick+ondrel 50.0, brimwick+skerrow 25.0, brimwick+wrenna 75.0, brimwick+ysmeer 25.0, durnhal+brimwick 75.0, durnhal+hargrim 75.0, durnhal+ondrel 100.0, durnhal+skerrow 75.0, durnhal+wrenna 50.0, durnhal+ysmeer 100.0, hargrim+brimwick 100.0, hargrim+durnhal 100.0, hargrim+ondrel 75.0, hargrim+skerrow 100.0, hargrim+wrenna 25.0, hargrim+ysmeer 75.0, ondrel+brimwick 75.0, ondrel+durnhal 75.0, ondrel+hargrim 75.0, ondrel+skerrow 75.0, ondrel+wrenna 100.0, ondrel+ysmeer 75.0, skerrow+brimwick 50.0, skerrow+durnhal 75.0, skerrow+hargrim 100.0, skerrow+ondrel 75.0, skerrow+wrenna 100.0, skerrow+ysmeer 50.0, wrenna+brimwick 50.0, wrenna+durnhal 50.0, wrenna+hargrim 50.0, wrenna+ondrel 100.0, wrenna+skerrow 50.0, wrenna+ysmeer 50.0, ysmeer+brimwick 75.0, ysmeer+durnhal 50.0, ysmeer+hargrim 50.0, ysmeer+ondrel 50.0, ysmeer+skerrow 75.0, ysmeer+wrenna 75.0 | 4 / 168 | 69.6 | 60/84 | 57/84 | outside | 1400 | 2751 | 12 of 671 | 130 | 0 | 0 |
| 3v3 | arena03 | lumeth v skerrow | brimwick+durnhal 100.0, brimwick+hargrim 100.0, brimwick+ondrel 100.0, brimwick+quillon 100.0, brimwick+wrenna 100.0, brimwick+ysmeer 100.0, durnhal+brimwick 100.0, durnhal+hargrim 100.0, durnhal+ondrel 100.0, durnhal+quillon 100.0, durnhal+wrenna 100.0, durnhal+ysmeer 100.0, hargrim+brimwick 100.0, hargrim+durnhal 100.0, hargrim+ondrel 100.0, hargrim+quillon 100.0, hargrim+wrenna 100.0, hargrim+ysmeer 100.0, ondrel+brimwick 100.0, ondrel+durnhal 100.0, ondrel+hargrim 100.0, ondrel+quillon 100.0, ondrel+wrenna 100.0, ondrel+ysmeer 100.0, quillon+brimwick 100.0, quillon+durnhal 100.0, quillon+hargrim 100.0, quillon+ondrel 100.0, quillon+wrenna 100.0, quillon+ysmeer 100.0, wrenna+brimwick 100.0, wrenna+durnhal 100.0, wrenna+hargrim 100.0, wrenna+ondrel 100.0, wrenna+quillon 100.0, wrenna+ysmeer 100.0, ysmeer+brimwick 100.0, ysmeer+durnhal 100.0, ysmeer+hargrim 100.0, ysmeer+ondrel 100.0, ysmeer+quillon 100.0, ysmeer+wrenna 100.0 | 4 / 168 | 100.0 | 84/84 | 84/84 | outside | 1187 | 3101 | 1 of 511 | 117 | 0 | 0 |
| 3v3 | arena03 | lumeth v wrenna | brimwick+durnhal 100.0, brimwick+hargrim 100.0, brimwick+ondrel 75.0, brimwick+quillon 50.0, brimwick+skerrow 100.0, brimwick+ysmeer 25.0, durnhal+brimwick 100.0, durnhal+hargrim 100.0, durnhal+ondrel 100.0, durnhal+quillon 50.0, durnhal+skerrow 100.0, durnhal+ysmeer 75.0, hargrim+brimwick 75.0, hargrim+durnhal 100.0, hargrim+ondrel 100.0, hargrim+quillon 25.0, hargrim+skerrow 100.0, hargrim+ysmeer 100.0, ondrel+brimwick 100.0, ondrel+durnhal 100.0, ondrel+hargrim 75.0, ondrel+quillon 100.0, ondrel+skerrow 100.0, ondrel+ysmeer 0.0, quillon+brimwick 75.0, quillon+durnhal 75.0, quillon+hargrim 75.0, quillon+ondrel 100.0, quillon+skerrow 100.0, quillon+ysmeer 50.0, skerrow+brimwick 50.0, skerrow+durnhal 100.0, skerrow+hargrim 100.0, skerrow+ondrel 100.0, skerrow+quillon 50.0, skerrow+ysmeer 100.0, ysmeer+brimwick 25.0, ysmeer+durnhal 100.0, ysmeer+hargrim 100.0, ysmeer+ondrel 33.3, ysmeer+quillon 0.0, ysmeer+skerrow 75.0 | 4 / 168 | 77.8 | 61/83 | 69/84 | outside | 1509 | 3880 | 60 of 619 | 122 | 0 | 1 |
| 3v3 | arena03 | lumeth v ysmeer | brimwick+durnhal 50.0, brimwick+hargrim 75.0, brimwick+ondrel 75.0, brimwick+quillon 50.0, brimwick+skerrow 75.0, brimwick+wrenna 0.0, durnhal+brimwick 50.0, durnhal+hargrim 100.0, durnhal+ondrel 75.0, durnhal+quillon 75.0, durnhal+skerrow 100.0, durnhal+wrenna 25.0, hargrim+brimwick 50.0, hargrim+durnhal 100.0, hargrim+ondrel 75.0, hargrim+quillon 50.0, hargrim+skerrow 100.0, hargrim+wrenna 100.0, ondrel+brimwick 75.0, ondrel+durnhal 75.0, ondrel+hargrim 75.0, ondrel+quillon 50.0, ondrel+skerrow 100.0, ondrel+wrenna 75.0, quillon+brimwick 25.0, quillon+durnhal 25.0, quillon+hargrim 75.0, quillon+ondrel 100.0, quillon+skerrow 100.0, quillon+wrenna 50.0, skerrow+brimwick 75.0, skerrow+durnhal 100.0, skerrow+hargrim 100.0, skerrow+ondrel 100.0, skerrow+quillon 50.0, skerrow+wrenna 75.0, wrenna+brimwick 50.0, wrenna+durnhal 50.0, wrenna+hargrim 50.0, wrenna+ondrel 50.0, wrenna+quillon 25.0, wrenna+skerrow 50.0 | 4 / 168 | 67.3 | 55/84 | 58/84 | outside | 1502 | 2944 | 10 of 670 | 127 | 1 | 0 |
| 3v3 | arena03 | ondrel v quillon | brimwick+durnhal 50.0, brimwick+hargrim 50.0, brimwick+lumeth 100.0, brimwick+skerrow 0.0, brimwick+wrenna 50.0, brimwick+ysmeer 50.0, durnhal+brimwick 50.0, durnhal+hargrim 0.0, durnhal+lumeth 75.0, durnhal+skerrow 50.0, durnhal+wrenna 75.0, durnhal+ysmeer 0.0, hargrim+brimwick 50.0, hargrim+durnhal 0.0, hargrim+lumeth 100.0, hargrim+skerrow 0.0, hargrim+wrenna 50.0, hargrim+ysmeer 0.0, lumeth+brimwick 75.0, lumeth+durnhal 50.0, lumeth+hargrim 0.0, lumeth+skerrow 75.0, lumeth+wrenna 100.0, lumeth+ysmeer 50.0, skerrow+brimwick 0.0, skerrow+durnhal 25.0, skerrow+hargrim 0.0, skerrow+lumeth 100.0, skerrow+wrenna 0.0, skerrow+ysmeer 25.0, wrenna+brimwick 25.0, wrenna+durnhal 25.0, wrenna+hargrim 0.0, wrenna+lumeth 100.0, wrenna+skerrow 0.0, wrenna+ysmeer 0.0, ysmeer+brimwick 50.0, ysmeer+durnhal 0.0, ysmeer+hargrim 25.0, ysmeer+lumeth 25.0, ysmeer+skerrow 25.0, ysmeer+wrenna 25.0 | 4 / 168 | 37.1 | 32/83 | 30/84 | outside | 1321 | 4955 | 28 of 668 | 128 | 2 | 1 |
| 3v3 | arena03 | ondrel v skerrow | brimwick+durnhal 100.0, brimwick+hargrim 100.0, brimwick+lumeth 100.0, brimwick+quillon 100.0, brimwick+wrenna 100.0, brimwick+ysmeer 100.0, durnhal+brimwick 100.0, durnhal+hargrim 100.0, durnhal+lumeth 100.0, durnhal+quillon 100.0, durnhal+wrenna 100.0, durnhal+ysmeer 100.0, hargrim+brimwick 100.0, hargrim+durnhal 100.0, hargrim+lumeth 100.0, hargrim+quillon 100.0, hargrim+wrenna 100.0, hargrim+ysmeer 100.0, lumeth+brimwick 100.0, lumeth+durnhal 100.0, lumeth+hargrim 100.0, lumeth+quillon 100.0, lumeth+wrenna 100.0, lumeth+ysmeer 100.0, quillon+brimwick 100.0, quillon+durnhal 100.0, quillon+hargrim 100.0, quillon+lumeth 100.0, quillon+wrenna 100.0, quillon+ysmeer 100.0, wrenna+brimwick 100.0, wrenna+durnhal 100.0, wrenna+hargrim 100.0, wrenna+lumeth 100.0, wrenna+quillon 100.0, wrenna+ysmeer 100.0, ysmeer+brimwick 100.0, ysmeer+durnhal 100.0, ysmeer+hargrim 100.0, ysmeer+lumeth 100.0, ysmeer+quillon 100.0, ysmeer+wrenna 100.0 | 4 / 168 | 100.0 | 84/84 | 84/84 | outside | 1302 | 4762 | 13 of 538 | 122 | 0 | 0 |
| 3v3 | arena03 | ondrel v wrenna | brimwick+durnhal 0.0, brimwick+hargrim 0.0, brimwick+lumeth 75.0, brimwick+quillon 25.0, brimwick+skerrow 25.0, brimwick+ysmeer 0.0, durnhal+brimwick 0.0, durnhal+hargrim 0.0, durnhal+lumeth 100.0, durnhal+quillon 25.0, durnhal+skerrow 0.0, durnhal+ysmeer 25.0, hargrim+brimwick 0.0, hargrim+durnhal 25.0, hargrim+lumeth 100.0, hargrim+quillon 0.0, hargrim+skerrow 0.0, hargrim+ysmeer 0.0, lumeth+brimwick 100.0, lumeth+durnhal 100.0, lumeth+hargrim 100.0, lumeth+quillon 100.0, lumeth+skerrow 75.0, lumeth+ysmeer 25.0, quillon+brimwick 0.0, quillon+durnhal 50.0, quillon+hargrim 25.0, quillon+lumeth 100.0, quillon+skerrow 0.0, quillon+ysmeer 0.0, skerrow+brimwick 0.0, skerrow+durnhal 100.0, skerrow+hargrim 25.0, skerrow+lumeth 100.0, skerrow+quillon 25.0, skerrow+ysmeer 25.0, ysmeer+brimwick 0.0, ysmeer+durnhal 25.0, ysmeer+hargrim 0.0, ysmeer+lumeth 100.0, ysmeer+quillon 0.0, ysmeer+skerrow 25.0 | 4 / 168 | 35.7 | 30/84 | 30/84 | outside | 1423 | 4610 | 46 of 638 | 120 | 0 | 0 |
| 3v3 | arena03 | ondrel v ysmeer | brimwick+durnhal 0.0, brimwick+hargrim 0.0, brimwick+lumeth 25.0, brimwick+quillon 0.0, brimwick+skerrow 0.0, brimwick+wrenna 25.0, durnhal+brimwick 25.0, durnhal+hargrim 0.0, durnhal+lumeth 25.0, durnhal+quillon 50.0, durnhal+skerrow 0.0, durnhal+wrenna 25.0, hargrim+brimwick 0.0, hargrim+durnhal 0.0, hargrim+lumeth 50.0, hargrim+quillon 25.0, hargrim+skerrow 0.0, hargrim+wrenna 0.0, lumeth+brimwick 75.0, lumeth+durnhal 0.0, lumeth+hargrim 25.0, lumeth+quillon 0.0, lumeth+skerrow 25.0, lumeth+wrenna 75.0, quillon+brimwick 25.0, quillon+durnhal 0.0, quillon+hargrim 0.0, quillon+lumeth 50.0, quillon+skerrow 0.0, quillon+wrenna 0.0, skerrow+brimwick 0.0, skerrow+durnhal 0.0, skerrow+hargrim 0.0, skerrow+lumeth 75.0, skerrow+quillon 0.0, skerrow+wrenna 25.0, wrenna+brimwick 75.0, wrenna+durnhal 0.0, wrenna+hargrim 25.0, wrenna+lumeth 50.0, wrenna+quillon 0.0, wrenna+skerrow 0.0 | 4 / 168 | 18.6 | 13/84 | 18/83 | outside | 1377 | 4872 | 14 of 639 | 126 | 0 | 1 |
| 3v3 | arena03 | quillon v skerrow | brimwick+durnhal 100.0, brimwick+hargrim 100.0, brimwick+lumeth 100.0, brimwick+ondrel 100.0, brimwick+wrenna 100.0, brimwick+ysmeer 100.0, durnhal+brimwick 100.0, durnhal+hargrim 100.0, durnhal+lumeth 100.0, durnhal+ondrel 100.0, durnhal+wrenna 100.0, durnhal+ysmeer 100.0, hargrim+brimwick 100.0, hargrim+durnhal 100.0, hargrim+lumeth 100.0, hargrim+ondrel 100.0, hargrim+wrenna 100.0, hargrim+ysmeer 100.0, lumeth+brimwick 75.0, lumeth+durnhal 100.0, lumeth+hargrim 100.0, lumeth+ondrel 75.0, lumeth+wrenna 100.0, lumeth+ysmeer 100.0, ondrel+brimwick 100.0, ondrel+durnhal 100.0, ondrel+hargrim 100.0, ondrel+lumeth 100.0, ondrel+wrenna 100.0, ondrel+ysmeer 100.0, wrenna+brimwick 100.0, wrenna+durnhal 100.0, wrenna+hargrim 100.0, wrenna+lumeth 100.0, wrenna+ondrel 100.0, wrenna+ysmeer 100.0, ysmeer+brimwick 100.0, ysmeer+durnhal 100.0, ysmeer+hargrim 100.0, ysmeer+lumeth 100.0, ysmeer+ondrel 100.0, ysmeer+wrenna 100.0 | 4 / 168 | 98.8 | 83/84 | 83/84 | outside | 1195 | 5225 | 4 of 542 | 123 | 0 | 0 |
| 3v3 | arena03 | quillon v wrenna | brimwick+durnhal 25.0, brimwick+hargrim 25.0, brimwick+lumeth 75.0, brimwick+ondrel 25.0, brimwick+skerrow 25.0, brimwick+ysmeer 0.0, durnhal+brimwick 50.0, durnhal+hargrim 75.0, durnhal+lumeth 75.0, durnhal+ondrel 75.0, durnhal+skerrow 66.7, durnhal+ysmeer 0.0, hargrim+brimwick 25.0, hargrim+durnhal 75.0, hargrim+lumeth 100.0, hargrim+ondrel 75.0, hargrim+skerrow 100.0, hargrim+ysmeer 0.0, lumeth+brimwick 25.0, lumeth+durnhal 100.0, lumeth+hargrim 100.0, lumeth+ondrel 25.0, lumeth+skerrow 100.0, lumeth+ysmeer 25.0, ondrel+brimwick 25.0, ondrel+durnhal 75.0, ondrel+hargrim 0.0, ondrel+lumeth 75.0, ondrel+skerrow 50.0, ondrel+ysmeer 0.0, skerrow+brimwick 50.0, skerrow+durnhal 75.0, skerrow+hargrim 100.0, skerrow+lumeth 75.0, skerrow+ondrel 75.0, skerrow+ysmeer 75.0, ysmeer+brimwick 0.0, ysmeer+durnhal 50.0, ysmeer+hargrim 50.0, ysmeer+lumeth 50.0, ysmeer+ondrel 0.0, ysmeer+skerrow 75.0 | 4 / 168 | 51.2 | 45/83 | 40/83 | in band | 1427 | 5376 | 25 of 688 | 123 | 1 | 2 |
| 3v3 | arena03 | quillon v ysmeer | brimwick+durnhal 0.0, brimwick+hargrim 50.0, brimwick+lumeth 25.0, brimwick+ondrel 25.0, brimwick+skerrow 25.0, brimwick+wrenna 25.0, durnhal+brimwick 0.0, durnhal+hargrim 75.0, durnhal+lumeth 50.0, durnhal+ondrel 0.0, durnhal+skerrow 0.0, durnhal+wrenna 75.0, hargrim+brimwick 25.0, hargrim+durnhal 100.0, hargrim+lumeth 50.0, hargrim+ondrel 75.0, hargrim+skerrow 75.0, hargrim+wrenna 66.7, lumeth+brimwick 0.0, lumeth+durnhal 50.0, lumeth+hargrim 25.0, lumeth+ondrel 25.0, lumeth+skerrow 50.0, lumeth+wrenna 50.0, ondrel+brimwick 0.0, ondrel+durnhal 50.0, ondrel+hargrim 0.0, ondrel+lumeth 0.0, ondrel+skerrow 25.0, ondrel+wrenna 25.0, skerrow+brimwick 25.0, skerrow+durnhal 50.0, skerrow+hargrim 100.0, skerrow+lumeth 0.0, skerrow+ondrel 0.0, skerrow+wrenna 0.0, wrenna+brimwick 25.0, wrenna+durnhal 25.0, wrenna+hargrim 25.0, wrenna+lumeth 75.0, wrenna+ondrel 50.0, wrenna+skerrow 50.0 | 4 / 168 | 34.9 | 26/83 | 32/83 | outside | 1365 | 5043 | 19 of 684 | 127 | 2 | 2 |
| 3v3 | arena03 | skerrow v wrenna | brimwick+durnhal 0.0, brimwick+hargrim 0.0, brimwick+lumeth 25.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+ysmeer 0.0, durnhal+brimwick 0.0, durnhal+hargrim 25.0, durnhal+lumeth 0.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+ysmeer 0.0, hargrim+brimwick 0.0, hargrim+durnhal 0.0, hargrim+lumeth 0.0, hargrim+ondrel 0.0, hargrim+quillon 0.0, hargrim+ysmeer 0.0, lumeth+brimwick 0.0, lumeth+durnhal 0.0, lumeth+hargrim 0.0, lumeth+ondrel 0.0, lumeth+quillon 0.0, lumeth+ysmeer 0.0, ondrel+brimwick 0.0, ondrel+durnhal 0.0, ondrel+hargrim 0.0, ondrel+lumeth 0.0, ondrel+quillon 0.0, ondrel+ysmeer 0.0, quillon+brimwick 0.0, quillon+durnhal 0.0, quillon+hargrim 0.0, quillon+lumeth 0.0, quillon+ondrel 0.0, quillon+ysmeer 0.0, ysmeer+brimwick 0.0, ysmeer+durnhal 0.0, ysmeer+hargrim 0.0, ysmeer+lumeth 0.0, ysmeer+ondrel 0.0, ysmeer+quillon 0.0 | 4 / 168 | 1.2 | 0/84 | 2/84 | outside | 1238 | 5204 | 13 of 547 | 117 | 0 | 0 |
| 3v3 | arena03 | skerrow v ysmeer | brimwick+durnhal 0.0, brimwick+hargrim 0.0, brimwick+lumeth 0.0, brimwick+ondrel 0.0, brimwick+quillon 0.0, brimwick+wrenna 0.0, durnhal+brimwick 0.0, durnhal+hargrim 0.0, durnhal+lumeth 0.0, durnhal+ondrel 0.0, durnhal+quillon 0.0, durnhal+wrenna 0.0, hargrim+brimwick 0.0, hargrim+durnhal 0.0, hargrim+lumeth 0.0, hargrim+ondrel 0.0, hargrim+quillon 0.0, hargrim+wrenna 0.0, lumeth+brimwick 0.0, lumeth+durnhal 0.0, lumeth+hargrim 0.0, lumeth+ondrel 0.0, lumeth+quillon 0.0, lumeth+wrenna 0.0, ondrel+brimwick 0.0, ondrel+durnhal 0.0, ondrel+hargrim 0.0, ondrel+lumeth 0.0, ondrel+quillon 0.0, ondrel+wrenna 0.0, quillon+brimwick 0.0, quillon+durnhal 0.0, quillon+hargrim 0.0, quillon+lumeth 0.0, quillon+ondrel 0.0, quillon+wrenna 0.0, wrenna+brimwick 0.0, wrenna+durnhal 0.0, wrenna+hargrim 0.0, wrenna+lumeth 0.0, wrenna+ondrel 0.0, wrenna+quillon 0.0 | 4 / 168 | 0.0 | 0/84 | 0/84 | outside | 1149 | 3373 | 5 of 521 | 117 | 0 | 0 |
| 3v3 | arena03 | wrenna v ysmeer | brimwick+durnhal 50.0, brimwick+hargrim 75.0, brimwick+lumeth 0.0, brimwick+ondrel 100.0, brimwick+quillon 75.0, brimwick+skerrow 100.0, durnhal+brimwick 50.0, durnhal+hargrim 100.0, durnhal+lumeth 0.0, durnhal+ondrel 75.0, durnhal+quillon 75.0, durnhal+skerrow 100.0, hargrim+brimwick 75.0, hargrim+durnhal 75.0, hargrim+lumeth 25.0, hargrim+ondrel 75.0, hargrim+quillon 75.0, hargrim+skerrow 75.0, lumeth+brimwick 50.0, lumeth+durnhal 0.0, lumeth+hargrim 25.0, lumeth+ondrel 0.0, lumeth+quillon 50.0, lumeth+skerrow 0.0, ondrel+brimwick 100.0, ondrel+durnhal 50.0, ondrel+hargrim 100.0, ondrel+lumeth 0.0, ondrel+quillon 75.0, ondrel+skerrow 75.0, quillon+brimwick 50.0, quillon+durnhal 25.0, quillon+hargrim 50.0, quillon+lumeth 25.0, quillon+ondrel 50.0, quillon+skerrow 75.0, skerrow+brimwick 100.0, skerrow+durnhal 75.0, skerrow+hargrim 100.0, skerrow+lumeth 25.0, skerrow+ondrel 50.0, skerrow+quillon 66.7 | 4 / 168 | 57.5 | 47/84 | 49/83 | in band | 1491 | 4454 | 55 of 664 | 131 | 1 | 1 |

### Budget hits

Matches that did not end in 60000 ticks, left out of the rates:

- brimwick v durnhal, 2v2, arena01, with lumeth: seed 13
- brimwick v durnhal, 2v2, arena01, with wrenna: seed 20
- brimwick v hargrim, 2v2, arena01, with wrenna: seed 9
- brimwick v hargrim, 2v2, arena01, with wrenna: seed 18
- brimwick v lumeth, 2v2, arena01, with durnhal: seed 4
- brimwick v lumeth, 2v2, arena01, with durnhal: seed 27
- brimwick v lumeth, 2v2, arena01, with ondrel: seed 8
- brimwick v lumeth, 2v2, arena01, with wrenna: seed 11
- brimwick v lumeth, 2v2, arena01, with ysmeer: seed 1
- brimwick v lumeth, 2v2, arena01, with ysmeer: seed 12
- brimwick v ondrel, 2v2, arena01, with hargrim: seed 20
- brimwick v ondrel, 2v2, arena01, with skerrow: seed 26
- brimwick v ondrel, 2v2, arena01, with wrenna: seed 3
- brimwick v ondrel, 2v2, arena01, with wrenna: seed 5
- brimwick v ondrel, 2v2, arena01, with wrenna: seed 16
- brimwick v ondrel, 2v2, arena01, with wrenna: seed 17
- brimwick v ondrel, 2v2, arena01, with ysmeer: seed 27
- brimwick v quillon, 2v2, arena01, with durnhal: seed 15
- brimwick v quillon, 2v2, arena01, with durnhal: seed 17
- brimwick v quillon, 2v2, arena01, with durnhal: seed 28
- brimwick v quillon, 2v2, arena01, with hargrim: seed 2
- brimwick v quillon, 2v2, arena01, with lumeth: seed 1
- brimwick v quillon, 2v2, arena01, with wrenna: seed 12
- brimwick v quillon, 2v2, arena01, with wrenna: seed 15
- brimwick v skerrow, 2v2, arena01, with durnhal: seed 5
- brimwick v skerrow, 2v2, arena01, with wrenna: seed 15
- brimwick v wrenna, 2v2, arena01, with lumeth: seed 27
- brimwick v ysmeer, 2v2, arena01, with durnhal: seed 9
- brimwick v ysmeer, 2v2, arena01, with hargrim: seed 8
- brimwick v ysmeer, 2v2, arena01, with wrenna: seed 2
- brimwick v ysmeer, 2v2, arena01, with wrenna: seed 3
- brimwick v ysmeer, 2v2, arena01, with wrenna: seed 23
- durnhal v hargrim, 2v2, arena01, with brimwick: seed 10
- durnhal v hargrim, 2v2, arena01, with brimwick: seed 24
- durnhal v hargrim, 2v2, arena01, with brimwick: seed 26
- durnhal v hargrim, 2v2, arena01, with lumeth: seed 13
- durnhal v hargrim, 2v2, arena01, with ondrel: seed 17
- durnhal v hargrim, 2v2, arena01, with ondrel: seed 27
- durnhal v hargrim, 2v2, arena01, with wrenna: seed 4
- durnhal v hargrim, 2v2, arena01, with wrenna: seed 10
- durnhal v hargrim, 2v2, arena01, with wrenna: seed 15
- durnhal v hargrim, 2v2, arena01, with wrenna: seed 20
- durnhal v lumeth, 2v2, arena01, with wrenna: seed 4
- durnhal v lumeth, 2v2, arena01, with wrenna: seed 14
- durnhal v ondrel, 2v2, arena01, with wrenna: seed 11
- durnhal v ondrel, 2v2, arena01, with ysmeer: seed 5
- durnhal v quillon, 2v2, arena01, with wrenna: seed 27
- durnhal v skerrow, 2v2, arena01, with brimwick: seed 21
- durnhal v skerrow, 2v2, arena01, with lumeth: seed 10
- durnhal v skerrow, 2v2, arena01, with wrenna: seed 4
- durnhal v skerrow, 2v2, arena01, with wrenna: seed 11
- durnhal v skerrow, 2v2, arena01, with wrenna: seed 14
- durnhal v skerrow, 2v2, arena01, with ysmeer: seed 21
- durnhal v skerrow, 2v2, arena01, with ysmeer: seed 27
- durnhal v wrenna, 2v2, arena01, with hargrim: seed 24
- durnhal v wrenna, 2v2, arena01, with skerrow: seed 10
- durnhal v wrenna, 2v2, arena01, with ysmeer: seed 14
- durnhal v ysmeer, 2v2, arena01, with lumeth: seed 22
- durnhal v ysmeer, 2v2, arena01, with skerrow: seed 3
- hargrim v lumeth, 2v2, arena01, with wrenna: seed 26
- hargrim v ondrel, 2v2, arena01, with brimwick: seed 20
- hargrim v ondrel, 2v2, arena01, with wrenna: seed 19
- hargrim v quillon, 2v2, arena01, with wrenna: seed 26
- hargrim v quillon, 2v2, arena01, with ysmeer: seed 16
- hargrim v skerrow, 2v2, arena01, with wrenna: seed 5
- hargrim v skerrow, 2v2, arena01, with wrenna: seed 7
- hargrim v skerrow, 2v2, arena01, with wrenna: seed 21
- hargrim v skerrow, 2v2, arena01, with wrenna: seed 22
- hargrim v skerrow, 2v2, arena01, with ysmeer: seed 3
- hargrim v skerrow, 2v2, arena01, with ysmeer: seed 8
- hargrim v wrenna, 2v2, arena01, with lumeth: seed 2
- hargrim v wrenna, 2v2, arena01, with skerrow: seed 17
- hargrim v ysmeer, 2v2, arena01, with lumeth: seed 18
- hargrim v ysmeer, 2v2, arena01, with wrenna: seed 20
- lumeth v ondrel, 2v2, arena01, with durnhal: seed 13
- lumeth v ondrel, 2v2, arena01, with hargrim: seed 6
- lumeth v ondrel, 2v2, arena01, with hargrim: seed 10
- lumeth v ondrel, 2v2, arena01, with hargrim: seed 11
- lumeth v ondrel, 2v2, arena01, with hargrim: seed 13
- lumeth v ondrel, 2v2, arena01, with hargrim: seed 14
- lumeth v ondrel, 2v2, arena01, with hargrim: seed 15
- lumeth v ondrel, 2v2, arena01, with skerrow: seed 2
- lumeth v ondrel, 2v2, arena01, with wrenna: seed 7
- lumeth v ondrel, 2v2, arena01, with wrenna: seed 20
- lumeth v quillon, 2v2, arena01, with durnhal: seed 8
- lumeth v quillon, 2v2, arena01, with durnhal: seed 14
- lumeth v quillon, 2v2, arena01, with durnhal: seed 19
- lumeth v quillon, 2v2, arena01, with durnhal: seed 27
- lumeth v quillon, 2v2, arena01, with hargrim: seed 3
- lumeth v quillon, 2v2, arena01, with hargrim: seed 12
- lumeth v quillon, 2v2, arena01, with hargrim: seed 24
- lumeth v quillon, 2v2, arena01, with hargrim: seed 26
- lumeth v quillon, 2v2, arena01, with ondrel: seed 11
- lumeth v quillon, 2v2, arena01, with wrenna: seed 6
- lumeth v skerrow, 2v2, arena01, with brimwick: seed 25
- lumeth v skerrow, 2v2, arena01, with ondrel: seed 19
- lumeth v skerrow, 2v2, arena01, with wrenna: seed 9
- lumeth v skerrow, 2v2, arena01, with ysmeer: seed 1
- lumeth v ysmeer, 2v2, arena01, with brimwick: seed 24
- lumeth v ysmeer, 2v2, arena01, with durnhal: seed 1
- lumeth v ysmeer, 2v2, arena01, with durnhal: seed 18
- lumeth v ysmeer, 2v2, arena01, with hargrim: seed 6
- lumeth v ysmeer, 2v2, arena01, with hargrim: seed 16
- lumeth v ysmeer, 2v2, arena01, with ondrel: seed 8
- lumeth v ysmeer, 2v2, arena01, with wrenna: seed 1
- ondrel v quillon, 2v2, arena01, with lumeth: seed 17
- ondrel v quillon, 2v2, arena01, with lumeth: seed 27
- ondrel v quillon, 2v2, arena01, with wrenna: seed 14
- ondrel v skerrow, 2v2, arena01, with lumeth: seed 5
- ondrel v skerrow, 2v2, arena01, with wrenna: seed 14
- ondrel v skerrow, 2v2, arena01, with ysmeer: seed 22
- ondrel v wrenna, 2v2, arena01, with hargrim: seed 12
- ondrel v wrenna, 2v2, arena01, with hargrim: seed 14
- ondrel v wrenna, 2v2, arena01, with skerrow: seed 11
- ondrel v ysmeer, 2v2, arena01, with durnhal: seed 25
- ondrel v ysmeer, 2v2, arena01, with lumeth: seed 18
- ondrel v ysmeer, 2v2, arena01, with wrenna: seed 23
- quillon v skerrow, 2v2, arena01, with brimwick: seed 19
- quillon v skerrow, 2v2, arena01, with lumeth: seed 10
- quillon v wrenna, 2v2, arena01, with hargrim: seed 19
- quillon v wrenna, 2v2, arena01, with lumeth: seed 3
- quillon v ysmeer, 2v2, arena01, with brimwick: seed 11
- quillon v ysmeer, 2v2, arena01, with durnhal: seed 2
- quillon v ysmeer, 2v2, arena01, with durnhal: seed 14
- quillon v ysmeer, 2v2, arena01, with hargrim: seed 2
- quillon v ysmeer, 2v2, arena01, with hargrim: seed 9
- quillon v ysmeer, 2v2, arena01, with hargrim: seed 13
- quillon v ysmeer, 2v2, arena01, with hargrim: seed 27
- quillon v ysmeer, 2v2, arena01, with lumeth: seed 14
- quillon v ysmeer, 2v2, arena01, with wrenna: seed 14
- skerrow v wrenna, 2v2, arena01, with brimwick: seed 12
- skerrow v wrenna, 2v2, arena01, with hargrim: seed 20
- skerrow v ysmeer, 2v2, arena01, with durnhal: seed 24
- skerrow v ysmeer, 2v2, arena01, with wrenna: seed 10
- wrenna v ysmeer, 2v2, arena01, with hargrim: seed 14
- wrenna v ysmeer, 2v2, arena01, with hargrim: seed 18
- wrenna v ysmeer, 2v2, arena01, with hargrim: seed 21
- wrenna v ysmeer, 2v2, arena01, with lumeth: seed 3
- wrenna v ysmeer, 2v2, arena01, with quillon: seed 27
- brimwick v durnhal, 2v2, arena03, with wrenna: seed 24
- brimwick v skerrow, 2v2, arena03, with wrenna: seed 16
- brimwick v wrenna, 2v2, arena03, with durnhal: seed 20
- brimwick v wrenna, 2v2, arena03, with durnhal: seed 28
- durnhal v lumeth, 2v2, arena03, with wrenna: seed 11
- durnhal v ondrel, 2v2, arena03, with wrenna: seed 11
- durnhal v quillon, 2v2, arena03, with wrenna: seed 24
- durnhal v skerrow, 2v2, arena03, with wrenna: seed 28
- durnhal v wrenna, 2v2, arena03, with lumeth: seed 28
- durnhal v wrenna, 2v2, arena03, with skerrow: seed 3
- durnhal v wrenna, 2v2, arena03, with skerrow: seed 21
- durnhal v wrenna, 2v2, arena03, with ysmeer: seed 28
- durnhal v ysmeer, 2v2, arena03, with wrenna: seed 26
- hargrim v wrenna, 2v2, arena03, with lumeth: seed 26
- hargrim v wrenna, 2v2, arena03, with skerrow: seed 14
- hargrim v wrenna, 2v2, arena03, with ysmeer: seed 26
- lumeth v skerrow, 2v2, arena03, with wrenna: seed 24
- lumeth v wrenna, 2v2, arena03, with hargrim: seed 23
- lumeth v ysmeer, 2v2, arena03, with wrenna: seed 14
- lumeth v ysmeer, 2v2, arena03, with wrenna: seed 16
- ondrel v ysmeer, 2v2, arena03, with wrenna: seed 22
- quillon v wrenna, 2v2, arena03, with durnhal: seed 14
- skerrow v wrenna, 2v2, arena03, with ysmeer: seed 20
- skerrow v ysmeer, 2v2, arena03, with lumeth: seed 25
- skerrow v ysmeer, 2v2, arena03, with wrenna: seed 22
- wrenna v ysmeer, 2v2, arena03, with durnhal: seed 15
- brimwick v lumeth, 3v3, arena01, with durnhal+quillon: seed 1
- brimwick v lumeth, 3v3, arena01, with hargrim+ondrel: seed 1
- brimwick v ondrel, 3v3, arena01, with wrenna+durnhal: seed 4
- brimwick v ondrel, 3v3, arena01, with wrenna+hargrim: seed 2
- brimwick v ondrel, 3v3, arena01, with wrenna+hargrim: seed 4
- brimwick v ondrel, 3v3, arena01, with ysmeer+wrenna: seed 2
- brimwick v quillon, 3v3, arena01, with hargrim+skerrow: seed 3
- brimwick v quillon, 3v3, arena01, with hargrim+ysmeer: seed 1
- brimwick v quillon, 3v3, arena01, with lumeth+ondrel: seed 1
- brimwick v quillon, 3v3, arena01, with skerrow+durnhal: seed 2
- brimwick v quillon, 3v3, arena01, with skerrow+hargrim: seed 4
- brimwick v quillon, 3v3, arena01, with wrenna+ondrel: seed 2
- brimwick v skerrow, 3v3, arena01, with ondrel+lumeth: seed 3
- brimwick v wrenna, 3v3, arena01, with hargrim+skerrow: seed 3
- brimwick v ysmeer, 3v3, arena01, with durnhal+quillon: seed 2
- brimwick v ysmeer, 3v3, arena01, with lumeth+ondrel: seed 2
- brimwick v ysmeer, 3v3, arena01, with quillon+hargrim: seed 4
- durnhal v hargrim, 3v3, arena01, with ondrel+ysmeer: seed 4
- durnhal v hargrim, 3v3, arena01, with quillon+brimwick: seed 4
- durnhal v hargrim, 3v3, arena01, with wrenna+quillon: seed 3
- durnhal v lumeth, 3v3, arena01, with ondrel+brimwick: seed 3
- durnhal v lumeth, 3v3, arena01, with ysmeer+wrenna: seed 2
- durnhal v ondrel, 3v3, arena01, with lumeth+brimwick: seed 2
- durnhal v quillon, 3v3, arena01, with ondrel+ysmeer: seed 4
- durnhal v skerrow, 3v3, arena01, with hargrim+wrenna: seed 4
- durnhal v skerrow, 3v3, arena01, with hargrim+ysmeer: seed 1
- hargrim v quillon, 3v3, arena01, with brimwick+wrenna: seed 1
- hargrim v quillon, 3v3, arena01, with ysmeer+ondrel: seed 2
- hargrim v skerrow, 3v3, arena01, with durnhal+ysmeer: seed 2
- hargrim v skerrow, 3v3, arena01, with durnhal+ysmeer: seed 4
- hargrim v skerrow, 3v3, arena01, with ysmeer+durnhal: seed 1
- hargrim v ysmeer, 3v3, arena01, with lumeth+quillon: seed 4
- lumeth v quillon, 3v3, arena01, with brimwick+skerrow: seed 4
- lumeth v quillon, 3v3, arena01, with durnhal+brimwick: seed 1
- lumeth v quillon, 3v3, arena01, with ondrel+durnhal: seed 4
- lumeth v quillon, 3v3, arena01, with ondrel+skerrow: seed 4
- lumeth v quillon, 3v3, arena01, with ondrel+wrenna: seed 3
- lumeth v quillon, 3v3, arena01, with skerrow+durnhal: seed 1
- lumeth v quillon, 3v3, arena01, with skerrow+ysmeer: seed 1
- lumeth v quillon, 3v3, arena01, with ysmeer+brimwick: seed 1
- lumeth v wrenna, 3v3, arena01, with durnhal+quillon: seed 2
- lumeth v ysmeer, 3v3, arena01, with brimwick+ondrel: seed 4
- lumeth v ysmeer, 3v3, arena01, with hargrim+ondrel: seed 3
- ondrel v quillon, 3v3, arena01, with skerrow+ysmeer: seed 1
- ondrel v quillon, 3v3, arena01, with wrenna+brimwick: seed 1
- ondrel v quillon, 3v3, arena01, with ysmeer+lumeth: seed 2
- ondrel v skerrow, 3v3, arena01, with hargrim+quillon: seed 3
- ondrel v wrenna, 3v3, arena01, with durnhal+lumeth: seed 1
- ondrel v ysmeer, 3v3, arena01, with brimwick+hargrim: seed 2
- ondrel v ysmeer, 3v3, arena01, with durnhal+skerrow: seed 3
- ondrel v ysmeer, 3v3, arena01, with durnhal+wrenna: seed 1
- ondrel v ysmeer, 3v3, arena01, with hargrim+durnhal: seed 4
- quillon v skerrow, 3v3, arena01, with durnhal+wrenna: seed 1
- quillon v skerrow, 3v3, arena01, with lumeth+wrenna: seed 4
- quillon v wrenna, 3v3, arena01, with ondrel+brimwick: seed 2
- quillon v wrenna, 3v3, arena01, with ondrel+hargrim: seed 2
- quillon v wrenna, 3v3, arena01, with ondrel+skerrow: seed 1
- quillon v ysmeer, 3v3, arena01, with brimwick+wrenna: seed 3
- quillon v ysmeer, 3v3, arena01, with durnhal+wrenna: seed 4
- quillon v ysmeer, 3v3, arena01, with wrenna+brimwick: seed 3
- skerrow v wrenna, 3v3, arena01, with ondrel+lumeth: seed 1
- skerrow v wrenna, 3v3, arena01, with ondrel+quillon: seed 2
- skerrow v ysmeer, 3v3, arena01, with durnhal+hargrim: seed 4
- skerrow v ysmeer, 3v3, arena01, with hargrim+wrenna: seed 1
- skerrow v ysmeer, 3v3, arena01, with lumeth+quillon: seed 1
- wrenna v ysmeer, 3v3, arena01, with durnhal+quillon: seed 2
- wrenna v ysmeer, 3v3, arena01, with ondrel+hargrim: seed 2
- wrenna v ysmeer, 3v3, arena01, with skerrow+brimwick: seed 3
- brimwick v lumeth, 3v3, arena03, with wrenna+skerrow: seed 4
- brimwick v lumeth, 3v3, arena03, with ysmeer+quillon: seed 2
- brimwick v quillon, 3v3, arena03, with wrenna+ondrel: seed 3
- brimwick v skerrow, 3v3, arena03, with durnhal+wrenna: seed 2
- brimwick v ysmeer, 3v3, arena03, with skerrow+hargrim: seed 4
- durnhal v skerrow, 3v3, arena03, with quillon+wrenna: seed 1
- durnhal v wrenna, 3v3, arena03, with brimwick+skerrow: seed 2
- durnhal v wrenna, 3v3, arena03, with ysmeer+hargrim: seed 4
- durnhal v wrenna, 3v3, arena03, with ysmeer+ondrel: seed 4
- durnhal v ysmeer, 3v3, arena03, with hargrim+wrenna: seed 3
- hargrim v wrenna, 3v3, arena03, with lumeth+quillon: seed 4
- hargrim v ysmeer, 3v3, arena03, with skerrow+wrenna: seed 4
- lumeth v wrenna, 3v3, arena03, with ysmeer+ondrel: seed 1
- ondrel v quillon, 3v3, arena03, with skerrow+wrenna: seed 1
- ondrel v ysmeer, 3v3, arena03, with lumeth+durnhal: seed 2
- quillon v wrenna, 3v3, arena03, with durnhal+skerrow: seed 2
- quillon v wrenna, 3v3, arena03, with hargrim+skerrow: seed 1
- quillon v ysmeer, 3v3, arena03, with hargrim+wrenna: seed 2
- quillon v ysmeer, 3v3, arena03, with skerrow+wrenna: seed 3
- wrenna v ysmeer, 3v3, arena03, with skerrow+quillon: seed 2

### Champions

Win rate in percent over the cells the champion is in, as X or as Y.

| Champion | 2v2 arena01 | 2v2 arena02 | 2v2 arena03 | 3v3 arena01 | 3v3 arena02 | 3v3 arena03 | All |
| --- | --- | --- | --- | --- | --- | --- | --- |
| brimwick | 50.9 | 50.4 | 53.5 | 49.7 | 50.4 | 50.6 | 50.9 |
| durnhal | 14.2 | 11.9 | 15.7 | 17.8 | 15.7 | 17.3 | 15.3 |
| hargrim | 12.2 | 12.1 | 13.1 | 14.0 | 13.7 | 12.6 | 12.9 |
| lumeth | 87.0 | 89.6 | 84.4 | 88.5 | 86.0 | 85.5 | 86.8 |
| ondrel | 53.5 | 52.3 | 53.1 | 58.1 | 58.3 | 58.4 | 55.4 |
| quillon | 75.8 | 76.5 | 71.9 | 72.7 | 72.5 | 69.6 | 73.3 |
| skerrow | 19.6 | 19.5 | 13.1 | 12.3 | 16.1 | 10.6 | 15.4 |
| wrenna | 68.0 | 66.6 | 73.4 | 64.6 | 60.3 | 69.6 | 67.2 |
| ysmeer | 69.2 | 71.1 | 71.8 | 72.9 | 77.0 | 76.1 | 72.9 |
<!-- /balance:report -->

## 5. The cells after the tuning passes

Sections 5.1 to 5.8 read the four-kit report at 9a9c653; 5.9 reads the six-kit
block of #189 (generated at 3704221), 5.10 the block of #186, and 5.11 the
block of #213, which #238 then extended with arena03 into the 90-cell
three-arena block; 5.12 reads the seven-kit block (Durnhal in the harness
roster, the energy orb on, #244; regenerated again for #187's capped one-hit
area lead, at 4407c96); 5.13 reads what the deadlock reach of #222 (batch 18)
did to the 90-cell three-arena block of 5.11 (at 094b42e) and to the seven-kit
block (the block of section 4 before the nine-kit report, at 0246028); 5.14 reads
the block of section 4, the nine-kit block played with the sight (fog of war F6,
#454), against the full-vision nine-kit block of b6978fa and a full-vision run of
its own head. Sections 5.1 to 5.13 and 6, and every reading in them, were played
with full vision and are not read again.

After the tuning passes of #121 and #124 three cells are in the band and 21 are
outside. Each is in band or accepted with its reason, with its reading. The
rates are X's, from the report at 9a9c653. A reading names the limits of the
bots (bots.md, "Not built yet" and "Never pressed") that may account for a cell;
none of their shares was measured, so none is stated as the cause. "Within the
noise" means within the 7 points of section 3 from the band at n = 200, so one
run cannot tell the cell from the band. "No number moved it" means that every
candidate aimed at the cell, or at its pairing, was dropped by the rule of
section 6 (a red pre-check, or a full run that did not meet the rule), so the
kits stay as they are and the limits of the bots may account.

The passes could move the numbers of all four champions and kept two (section
6). #121 tried Skerrow's and Lumeth's. #124 tried Hargrim's and Quillon's, ten
candidates each, and kept none: 13 of the 20 failed a pre-check (9 the fixture
coverage, one of them also the pinned 3v3 ultimate run, and 4 the no-stall
clause of lumeth.test.ts), and the 7 that got a full run did not meet the rule.
The searches behind the readings are in section 6.

### 5.1 Each cell

| Mode | Arena | X v Y | X rate | Disposition | Reading |
|------|-------|-------|--------|-------------|---------|
| 2v2 | arena01 | hargrim v lumeth | 0.5 | accepted, no number moved it | Inverted: Lumeth wins. 5.2. |
| 2v2 | arena01 | hargrim v quillon | 0.0 | accepted, no number moved it | Too strong a counter. 5.3. |
| 2v2 | arena01 | hargrim v skerrow | 41.0 | in band | Moved in by Rend's damage; Skerrow is still ahead (the counter is inverted inside the band). 5.6. |
| 2v2 | arena01 | lumeth v quillon | 65.5 | accepted, within the noise | The right way, 5.5 over. 5.7. |
| 2v2 | arena01 | lumeth v skerrow | 99.0 | accepted, no number moved it | Inverted. 5.4. |
| 2v2 | arena01 | quillon v skerrow | 100.0 | accepted, no number moved it | Inverted: Quillon wins. 5.5. |
| 2v2 | arena02 | hargrim v lumeth | 2.0 | accepted, no number moved it | Inverted: Lumeth wins. 5.2. |
| 2v2 | arena02 | hargrim v quillon | 0.0 | accepted, no number moved it | Too strong a counter. 5.3. |
| 2v2 | arena02 | hargrim v skerrow | 34.0 | accepted, within the noise | Skerrow is still ahead, 6.0 under the band. 5.6. |
| 2v2 | arena02 | lumeth v quillon | 15.0 | accepted, no number moved it | Inverted: Quillon wins. 5.7. |
| 2v2 | arena02 | lumeth v skerrow | 99.0 | accepted, no number moved it | Inverted. 5.4. |
| 2v2 | arena02 | quillon v skerrow | 99.5 | accepted, no number moved it | Inverted: Quillon wins. 5.5. |
| 3v3 | arena01 | hargrim v lumeth | 0.0 | accepted, no number moved it | Inverted: Lumeth wins. 5.2. |
| 3v3 | arena01 | hargrim v quillon | 3.5 | accepted, no number moved it | Too strong a counter. 5.3. |
| 3v3 | arena01 | hargrim v skerrow | 63.5 | accepted, within the noise | The right way, 3.5 over: the one cell where Hargrim is ahead. 5.6. |
| 3v3 | arena01 | lumeth v quillon | 58.5 | in band | Lumeth ahead as intended (50.0 and 67.0 by fill order). 5.7. |
| 3v3 | arena01 | lumeth v skerrow | 100.0 | accepted, no number moved it | Inverted. 5.4. |
| 3v3 | arena01 | quillon v skerrow | 96.0 | accepted, no number moved it | Inverted: Quillon wins. 5.5. One match hit the budget (5.8). |
| 3v3 | arena02 | hargrim v lumeth | 1.0 | accepted, no number moved it | Inverted: Lumeth wins. 5.2. |
| 3v3 | arena02 | hargrim v quillon | 6.5 | accepted, no number moved it | Too strong a counter. 5.3. |
| 3v3 | arena02 | hargrim v skerrow | 44.5 | in band | Moved in by Rend's damage; Skerrow is still ahead (26.0 and 63.0 by fill order). 5.6. |
| 3v3 | arena02 | lumeth v quillon | 17.5 | accepted, no number moved it | Inverted: Quillon wins. 5.7. |
| 3v3 | arena02 | lumeth v skerrow | 98.0 | accepted, no number moved it | Inverted. 5.4. |
| 3v3 | arena02 | quillon v skerrow | 95.0 | accepted, no number moved it | Inverted: Quillon wins. 5.5. |

The three cells in band sit 1.0, 1.5 and 4.5 points from an edge, so a rerun
on other seeds may move any of them out, as the 3v3 fill order and the seed
set did in section 3.

### 5.2 Hargrim v Lumeth (four cells, accepted)

Hargrim wins 0 to 2 percent in all four cells. The counter is Chain Hook,
which pulls Lumeth 4 m closer and slows her. In a replayed 2v2 match on
arena01 (Hargrim and Quillon against Lumeth and Quillon, seed 1, round 1)
Lumeth did 138 of the 160 damage Hargrim took, mostly with Mend Bolt from
range, and Hargrim cast the hook once. Limits that may account: the target is
the nearest enemy (or the current one within 1 m of it), so the hook may go at
another champion than Lumeth; nobody dodged in the report of 9a9c653 (the bots
dodge since #137), so her bolts may land; Rally Cry is never pressed.

In 40-seed screens only Mend Bolt's cooldown (36 to 50 and to 70 ticks) and
its damage on an enemy (10 to 8) moved the cell by more than a few points
(2v2 arena02 to 15, 28 and 10 percent). The cooldown took the Lumeth v Quillon
cells down by 20 to 60 points and failed the fixture coverage at 70 ticks, and
the damage change did not pass the rule (section 6). The Hargrim numbers that
could close the gap were #124's, and none passed (section 6.2). The hook's
cooldown, 540 to 360 ticks (aimed at 2v2 arena01), turned the no-stall clause
of lumeth.test.ts red by 3 ticks (a bot stalled 123 ticks against the 120
allowed, in the 3v3 on arena02; gone since #137, see 6.2). The hook's slow
duration, 60 to 120 ticks (aimed at 2v2 arena02), and the hook's speed, 20 to
25 m/s, failed the Hargrim fixture coverage. Maul Swing's damage, 12 to 16
(aimed at 3v3 arena01), left a Quillon stalled for 6003 ticks in the 2v2 of
lumeth.test.ts on arena02 (gone since #137, see 6.2). The one that got a full
run, the hook's damage, 14 to 20 (run H2, aimed at 3v3 arena02), left the
target at 1.0 and the sum at 675.5, with 14 cells moved by at most 3.5 points.
So no Hargrim number moved the cells within the rule, and the limits above may
account.

### 5.3 Hargrim v Quillon (four cells, accepted)

Quillon wins 93.5 to 100 percent: the favourite is far above 60, and the
right way round. Neither champion of the pairing is Skerrow or Lumeth, so #121
could not touch the cell; a Skerrow or Lumeth in the fill only moves it a few
points (the cell sat between 0 and 9.5 percent in the full runs of section 6).
#124 could, and its full runs did not move the cells where they were aimed
(section 6.2). Iron Hide's absorb, 40 to 60 (H1), took 2v2 arena02 from 0.0 to
1.0, and its cooldown, 720 to 540 (H5), left 2v2 arena01 at 0.0. Chain Hook's
windup, 18 to 12 ticks (H3), took 3v3 arena01 from 3.5 to 2.5, and Ground
Slam's slow, 30 to 40 percent (H4), took 3v3 arena02 from 6.5 to 4.5. Quillon's
Hush Ward absorb, 30 to 20 (Q1), left 2v2 arena01 at 0.0. Each raised the
summed distance, by 9.5 to 27.0 points, and three of the five took cells out of
the band. Rush's cooldown, 420 to 300 ticks (aimed at 2v2 arena01), failed the
Hargrim fixture coverage, and Bind Shot's slow (40 to 30 percent, and 90 to 60
ticks) and Snare Orb's cooldown (720 to 960 ticks), the other candidates aimed
at these cells, failed the Quillon fixture coverage. Limits that may account:
nobody dodged in the report of 9a9c653, so Hargrim may walk into bolts, and
Rally Cry, his haste, is never pressed.

### 5.4 Lumeth v Skerrow (four cells, accepted)

Lumeth wins 98 to 100 percent against Skerrow, where the roster has Skerrow
ahead. No Skerrow or Lumeth number moved the cells within the rule, and the
limits of the bots may account for them. The nearest any number came was
Rend's cooldown, 420 to 240 ticks: Lumeth v Skerrow on arena02 in 2v2 fell from
98.5 to 75.5, but three cells left the band, among them two of the Hargrim v
Skerrow cells it had just entered (and the Skerrow fixture lost its coverage).
That is a trade-off between kit numbers, so a bots limit is not the whole
reading. Eight Skerrow runs and nine Lumeth runs gave no other move of more
than 10 points in the eight Lumeth v Skerrow and Quillon v Skerrow cells
(section 6).

Limits that may account: Skerrow's Lunge opener waits at 6 to 8 m for its
opening and she has no Lunge away; Lumeth's Lantern Burst is pressed as an
escape when an acted enemy is within 3 m, which may push a diving Skerrow 2 m
back each time it is ready; the bot presses Quiet Dart only at a target with an
escape ready; nobody dodged in the report of 9a9c653.

### 5.5 Quillon v Skerrow (four cells, accepted)

Quillon wins 95 to 100 percent against Skerrow, where the roster has Skerrow
ahead. #121 moved Skerrow's numbers only and none moved the cells within the
rule. #124 tried Quillon's (section 6.2) and none did either. Two got a full
run: Hush Ward's absorb, 30 to 20 (Q1), and Lance's damage, 28 to 22 (Q2, aimed
at 3v3 arena02, 95.0 to 95.5); neither moved a Quillon v Skerrow cell by 5
points. Eight failed before a full run: six on the fixture coverage (Skip's
cooldown, Bind Shot's slow and its duration, Snare Orb's cooldown, Rod Bolt's
cooldown and Lance's windup; the committed Quillon fixture is attempt 23 of its
search, and the search is not in the repository (at the time; #128 added the
tool)) and two on the no-stall clause of lumeth.test.ts (Rod Bolt's reach and
its damage; gone since #137, see 6.2). Limits that may account:
the target is the nearest enemy (or the current one within 1 m of it), so in a
replayed Quillon and Hargrim against Skerrow and Hargrim match (2v2, arena01,
seed 1, round 1) Skerrow hit the other Hargrim while Quillon's bolts hit her
Hargrim nine times (eight Rod Bolts, six of them for the full 11 damage and two
absorbed by Iron Hide, and one Snare Orb) and Skerrow three times; Skerrow's
Lunge opener waits at 6 to 8 m and she has no Lunge away; the bot presses Quiet
Dart only at a target with an escape ready; nobody dodged in the report of
9a9c653.

### 5.6 Hargrim v Skerrow (two in band, two accepted within the noise)

The roster has Hargrim ahead. By the reading of section 2 he is ahead only in
3v3 on arena01 (63.5, 3.5 over); in the other three cells (41.0, 34.0 and 44.5)
he is under 50 percent, so Skerrow is still ahead, in two of them inside the
band. The two cells in band came from Rend's damage, 20 to 14. 2v2 on arena02
sits 6 points under the band and 3v3 on arena01 3.5 over: both inside the
noise, on opposite sides of the band (Throwing Knife's cooldown, 180 to 300
ticks, took 2v2 on arena02 into the band and raised the summed distance, and it
fails the Skerrow fixture coverage). Limits that may account: Iron Hide is an
escape slot for the bot, so it is not pressed against an opener as the roster
has it; Skerrow waits at 6 to 8 m and has no Lunge away; nobody dodged in the
report of 9a9c653. The 3v3 cells pool two fill orders that differ widely
(26.0 and 63.0 on arena02).
#124's runs moved these cells too, on the way to other targets. Iron Hide's
absorb, 40 to 60 (run H1), took the two cells in band to 53.5 and 59.5, Hargrim
ahead as the roster has it, but took 3v3 arena01 from 63.5 to 70.0 and raised
the sum by 15.5; Ground Slam's slow, 30 to 40 percent (H4), took 2v2 arena01
out of the band (41.0 to 35.5). Both are in section 6.2.

### 5.7 Lumeth v Quillon (one in band, one within the noise, two accepted)

Arena01 is the right way round (65.5 in 2v2, 5.5 over and inside the noise; 58.5
in 3v3, in band) and arena02 inverted (15.0 and 17.5), so the two arenas differ
by about 50 points and the layout counts as much as the kits. A Lumeth number
that moved arena02 up moved arena01 up with it: Mend Bolt's heal 10 to 14 took
the two arena02 cells to 34 on the screen and the arena01 cells to 92 and 79.
The kept change, Binding Sigil's radius, moved the arena02 cells by 1.5 and 2.0
points. #124 tried the Quillon numbers aimed at arena02: Rod Bolt's reach, 13.93
to 12.1 m (aimed at 2v2), which the bot kites to, and its cooldown, 30 to 36
ticks (aimed at 3v3). Neither got a full run: the reach turned the no-stall
clause of lumeth.test.ts red (a bot stalled 3392 ticks in engage in the 3v3 on
arena01; gone since #137, see 6.2), and the cooldown failed the fixture coverage
and the pinned 3v3 ultimate run. The Quillon numbers that did get a full run
moved both arenas.
Hush Ward's absorb (Q1) took 3v3 arena01 from 58.5 to 61.5, out of the band, and
the arena02 cells from 15.0 to 13.0 (2v2) and from 17.5 to 18.0 (3v3). Lance's
damage (Q2) took 3v3 arena01 to 65.0 and 2v2 arena01 from 65.5 to 71.0, and the
arena02 cells from 15.0 to 15.5 (2v2) and from 17.5 to 21.5 (3v3), a move of
4.0 toward the band that is inside the noise and left the cell 18.5 under it.
The two arena02 cells are accepted: no number moved them within the rule, and
the layout and the limits of the bots may account. Limits that may account: her
heals and shields are pressed only at an ally that needs them and count the
instant heal only, the EX variants of Soothing Surge and Aegis Veil are never
pressed, and she has no 8 m leash.

### 5.8 The budget hit

One match of the 4800 did not end: quillon v skerrow, 3v3, arena01, with
[lumeth, hargrim], seed 6. Replayed through `playMatch` on the final kits (the
same on #124's head, which changed no kit) it is the stall of issue #123: from
tick 7521 the two surviving Hargrims stand 2.14 m apart. Counted over all six
champions, no button was pressed after tick 7465 (the last press was a
Quillon's); counted over the two Hargrims, their last presses are at ticks 448
and 420. No cast follows, so round 1 never ends.
It is a bot stall and not a kit effect, and no kit number was chased for it.
The longest match that did end took 25 954 ticks.

One dropped run of #124 had more: Chain Hook's windup, 18 to 12 ticks (run H3),
gave 8 budget hits in the same cell (seeds 34, 42, 72, 80, 82, 88, 90 and 98).
Each replayed to tick 20 000 is the same stall, counted over the two Hargrims:
both are alive in round 1, 1.0 to 2.1 m apart, and their last presses fall at
ticks 406 to 838 (the Lumeth on Skerrow's side presses until 7888 to 8080, so
counted over all six champions the last press is later than in seed 6). The
candidate was dropped by the rule, so the report has the one hit.

Gone since #137 (#123, 2026-10-26). All nine stalls, seed 6 and the eight H3
seeds, are one state, found on the bots of 9a9c653 (the same sim and kits as
main's): a Hargrim rests one ulp inside the inflated circle of the centre
pillar, 1.9999999999999998 m from its centre in seed 6 and 1.9999999999999996 m
in seed 98, and the bots found no free cell from it, so neither Hargrim planned
a walk and both stood. The stand began at tick 480 in seed 6, not 7521, and the
end ring played no part in it. The tolerance of #137 reads that position as
touching, and touching.test.ts pins the states of seeds 6 and 98, red without
it. The architect's scratch scripts (the #123 sub-plan, not in the repository)
give the rest: main's bots take over each of the nine states at tick 20 000,
move on their first acting think and end round 1 within 321 to 843 ticks, and
the whole H3 cell on main (seeds 1 to 100, both fills, 200 matches) has no
budget hit. Seed 6 ends at tick 5096 on main's bots and the shipped kits; it
also ends with the tolerance removed (at 5769), so the full match is no pin of
the tolerance. No row of the report above moves (no source it reads changed),
so it is not regenerated.

### 5.9 The six-kit report (batch 15, #189 and #188)

The block read here plays six kits: 60 cells, 11 760 matches, each cell about
200 (section 3). The old rates below are those of the four-kit block after the
dodge of #137 (section 4), which no later change moved. Ondrel and Brimwick
(#148, with the bot profiles of #165) are in the harness for the first time. Of
the 60 cells 8 are in band: 5 of the 36 cells that have a new kit (table below)
and 3 of the 24 four-kit cells (5 in the four-kit report). No match hit the
budget. The summed distance of the 60 cells to the band is 1561.3 points, 883.9
of them in the 36 new cells. X is the first kit in file order (`brimwick`,
`hargrim`, `lumeth`, `ondrel`, `quillon`, `skerrow`), so Brimwick is X in her
five pairings and Ondrel's rate is 100 minus X's in her pairings with Brimwick,
Hargrim and Lumeth.

**The 36 new cells.** Their standing against the band and the noise (the 7
points of section 3; 192 matches in a 3v3 cell put its interval at about 7.1):
5 are in band, none is outside within the 7 points, 2 sit 7.2 from the band (at
the edge of the noise) and 29 are further out, 11.5 to 40.0 points. Each is one
run, never repeated on other seeds.

| Mode | Arena | X v Y | X rate | Standing |
|------|-------|-------|--------|----------|
| 2v2 | arena01 | brimwick v hargrim | 88.5 | outside, 28.5 from the band |
| 2v2 | arena01 | brimwick v lumeth | 6.5 | outside, 33.5 from the band |
| 2v2 | arena01 | brimwick v ondrel | 49.0 | in band |
| 2v2 | arena01 | brimwick v quillon | 17.0 | outside, 23.0 from the band |
| 2v2 | arena01 | brimwick v skerrow | 93.5 | outside, 33.5 from the band |
| 2v2 | arena01 | hargrim v ondrel | 0.5 | outside, 39.5 from the band |
| 2v2 | arena01 | lumeth v ondrel | 79.0 | outside, 19.0 from the band |
| 2v2 | arena01 | ondrel v quillon | 21.5 | outside, 18.5 from the band |
| 2v2 | arena01 | ondrel v skerrow | 100.0 | outside, 40.0 from the band |
| 2v2 | arena02 | brimwick v hargrim | 99.0 | outside, 39.0 from the band |
| 2v2 | arena02 | brimwick v lumeth | 10.0 | outside, 30.0 from the band |
| 2v2 | arena02 | brimwick v ondrel | 56.0 | in band |
| 2v2 | arena02 | brimwick v quillon | 13.0 | outside, 27.0 from the band |
| 2v2 | arena02 | brimwick v skerrow | 94.5 | outside, 34.5 from the band |
| 2v2 | arena02 | hargrim v ondrel | 0.5 | outside, 39.5 from the band |
| 2v2 | arena02 | lumeth v ondrel | 83.0 | outside, 23.0 from the band |
| 2v2 | arena02 | ondrel v quillon | 28.5 | outside, 11.5 from the band |
| 2v2 | arena02 | ondrel v skerrow | 95.0 | outside, 35.0 from the band |
| 3v3 | arena01 | brimwick v hargrim | 96.4 | outside, 36.4 from the band |
| 3v3 | arena01 | brimwick v lumeth | 6.8 | outside, 33.2 from the band |
| 3v3 | arena01 | brimwick v ondrel | 32.8 | outside, 7.2 from the band (the edge of the noise) |
| 3v3 | arena01 | brimwick v quillon | 23.4 | outside, 16.6 from the band |
| 3v3 | arena01 | brimwick v skerrow | 96.4 | outside, 36.4 from the band |
| 3v3 | arena01 | hargrim v ondrel | 2.6 | outside, 37.4 from the band |
| 3v3 | arena01 | lumeth v ondrel | 84.4 | outside, 24.4 from the band |
| 3v3 | arena01 | ondrel v quillon | 44.8 | in band |
| 3v3 | arena01 | ondrel v skerrow | 98.4 | outside, 38.4 from the band |
| 3v3 | arena02 | brimwick v hargrim | 88.5 | outside, 28.5 from the band |
| 3v3 | arena02 | brimwick v lumeth | 13.0 | outside, 27.0 from the band |
| 3v3 | arena02 | brimwick v ondrel | 40.6 | in band |
| 3v3 | arena02 | brimwick v quillon | 32.8 | outside, 7.2 from the band (the edge of the noise) |
| 3v3 | arena02 | brimwick v skerrow | 88.5 | outside, 28.5 from the band |
| 3v3 | arena02 | hargrim v ondrel | 5.2 | outside, 34.8 from the band |
| 3v3 | arena02 | lumeth v ondrel | 85.4 | outside, 25.4 from the band |
| 3v3 | arena02 | ondrel v quillon | 45.8 | in band |
| 3v3 | arena02 | ondrel v skerrow | 87.5 | outside, 27.5 from the band |

**The 24 four-kit cells, old rate against new.** The kits and the rules did not
change, so the movement is the effect of the added fills: a cell now pools four
2v2 fills or twelve 3v3 fills instead of two, and the fills with Brimwick or
Ondrel are new, and the seeds are fewer. Decision 3 of batch #193 asks that the
old fills be read at their own sample size. The old report played seeds 1 to
100 on each of its two fills; the new one plays seeds 1 to 50 (2v2) or 1 to 16
(3v3) on the same fills, a subset of the same seeds, so a fill is read at 50
matches (about 14 points of interval) or 16 (about 24). A scratch check, not
part of the tool, played Hargrim v Skerrow on arena01 in 2v2 with the fill
Quillon: seeds 1 to 100 give 62.0, the old report's figure, and seeds 1 to 50
give 74.0, the new one's, so the sim reproduces the old fills and the
difference is the seeds alone. The table splits each move into the old fills on
the new seeds (their mean, against the old rate: the seed subset) and the
fills with Ondrel or Brimwick (the pooled new rate against that mean):

| Mode | Arena | X v Y | Old rate | Old fills, new seeds | New rate | Seed subset | Added fills |
|------|-------|-------|----------|----------------------|----------|-------------|-------------|
| 2v2 | arena01 | hargrim v lumeth | 0.0 | 0.0 | 0.0 | +0.0 | +0.0 |
| 2v2 | arena01 | hargrim v quillon | 1.0 | 0.0 | 0.0 | -1.0 | +0.0 |
| 2v2 | arena01 | hargrim v skerrow | 40.0 | 46.0 | 52.5 | +6.0 | +6.5 |
| 2v2 | arena01 | lumeth v quillon | 85.5 | 91.0 | 70.0 | +5.5 | -21.0 |
| 2v2 | arena01 | lumeth v skerrow | 99.5 | 99.0 | 99.5 | -0.5 | +0.5 |
| 2v2 | arena01 | quillon v skerrow | 98.0 | 99.0 | 99.5 | +1.0 | +0.5 |
| 2v2 | arena02 | hargrim v lumeth | 0.5 | 1.0 | 1.0 | +0.5 | +0.0 |
| 2v2 | arena02 | hargrim v quillon | 0.5 | 0.0 | 0.0 | -0.5 | +0.0 |
| 2v2 | arena02 | hargrim v skerrow | 33.5 | 29.0 | 32.5 | -4.5 | +3.5 |
| 2v2 | arena02 | lumeth v quillon | 57.0 | 59.0 | 68.0 | +2.0 | +9.0 |
| 2v2 | arena02 | lumeth v skerrow | 99.5 | 100.0 | 100.0 | +0.5 | +0.0 |
| 2v2 | arena02 | quillon v skerrow | 100.0 | 100.0 | 100.0 | +0.0 | +0.0 |
| 3v3 | arena01 | hargrim v lumeth | 0.0 | 0.0 | 0.0 | +0.0 | +0.0 |
| 3v3 | arena01 | hargrim v quillon | 5.0 | 6.2 | 3.1 | +1.2 | -3.1 |
| 3v3 | arena01 | hargrim v skerrow | 50.5 | 43.8 | 53.1 | -6.8 | +9.4 |
| 3v3 | arena01 | lumeth v quillon | 77.0 | 75.0 | 78.1 | -2.0 | +3.0 |
| 3v3 | arena01 | lumeth v skerrow | 100.0 | 100.0 | 99.5 | +0.0 | -0.5 |
| 3v3 | arena01 | quillon v skerrow | 98.0 | 100.0 | 97.4 | +2.0 | -2.6 |
| 3v3 | arena02 | hargrim v lumeth | 0.0 | 0.0 | 1.0 | +0.0 | +1.0 |
| 3v3 | arena02 | hargrim v quillon | 9.5 | 9.4 | 6.8 | -0.1 | -2.6 |
| 3v3 | arena02 | hargrim v skerrow | 53.0 | 43.8 | 42.7 | -9.2 | -1.1 |
| 3v3 | arena02 | lumeth v quillon | 52.0 | 50.0 | 74.5 | -2.0 | +24.5 |
| 3v3 | arena02 | lumeth v skerrow | 100.0 | 100.0 | 100.0 | +0.0 | +0.0 |
| 3v3 | arena02 | quillon v skerrow | 99.0 | 100.0 | 95.3 | +1.0 | -4.7 |

The old fills moved by at most 12.0 points in 2v2 (Quillon as the fill of
Hargrim v Skerrow on arena01, 62.0 to 74.0, and 9.0 on arena02, 53.0 to 44.0)
and by 10.7 in 3v3 (the fill [lumeth, quillon] of Hargrim v Skerrow on arena02,
42.0 to 31.3), inside the intervals above: that movement is the smaller sample
and no kit effect is claimed from it. Five cells moved by more than 7 points of
the pooled rate. In three of them the added fills moved it: Lumeth v Quillon in
2v2 on arena01 (85.5 to 70.0, the fills with a new kit average 49.0 against 91.0
for the old ones), in 2v2 on arena02 (57.0 to 68.0, 9.0 of the move) and in 3v3
on arena02 (52.0 to 74.5, 24.5 of the move, the fills with a new kit average
79.4 against 50.0). In Hargrim v Skerrow in 2v2 on arena01 (40.0 to 52.5) the
seed subset and the added fills each account for about 6 points (+6.0 and +6.5).
The first is the mean of two old fills of 50 matches each, 100 matches and about
10 points of interval, so neither is over its noise. In Hargrim v Skerrow in 3v3
on arena02 (53.0 to 42.7) the move is the seed subset (-9.2 on 16 seeds of the
old 100, at about 17 points of interval for two fills of 16) and the added fills
moved it by -1.1. The cells in band went from 5 to 3: Lumeth v Quillon on
arena02, in 2v2 and in 3v3, left it for Lumeth ahead beyond 60 (68.0 and 74.5),
and the three that stay are Hargrim v Skerrow in 2v2 on arena01 and in 3v3 on
both arenas. The summed distance of the 24 cells went from 666.5 to 677.4. The
16 cells at 0 to 10 or 90 to 100 percent stayed there. Two cells changed side of
50, both Hargrim v Skerrow (2v2 on arena01, 40.0 to 52.5, where Hargrim is now
ahead as roster-v1 has it, and 3v3 on arena02, 53.0 to 42.7); sections 5.2 to
5.7 stay the record of the four-kit report.

**The two kits against roster-v2 section 1.** The web of that section, with the
measured rate of each kit in its four cells (2v2 arena01, 2v2 arena02, 3v3
arena01 and 3v3 arena02), and how many of the four are in band:

| Kit | Against | Intended | Rate of the kit | In band |
|-----|---------|----------|-----------------|---------|
| brimwick | hargrim | loses | 88.5 / 99.0 / 96.4 / 88.5 | 0 |
| brimwick | skerrow | loses | 93.5 / 94.5 / 96.4 / 88.5 | 0 |
| brimwick | quillon | beats | 17.0 / 13.0 / 23.4 / 32.8 | 0 |
| brimwick | lumeth | beats | 6.5 / 10.0 / 6.8 / 13.0 | 0 |
| brimwick | ondrel | loses | 49.0 / 56.0 / 32.8 / 40.6 | 3 |
| ondrel | hargrim | beats | 99.5 / 99.5 / 97.4 / 94.8 | 0 |
| ondrel | skerrow | beats | 100.0 / 95.0 / 98.4 / 87.5 | 0 |
| ondrel | quillon | loses | 21.5 / 28.5 / 44.8 / 45.8 | 2 |
| ondrel | lumeth | loses | 21.0 / 17.0 / 15.6 / 14.6 | 0 |
| ondrel | brimwick | beats | 51.0 / 44.0 / 67.2 / 59.4 | 3 |

Ondrel is on the intended side of 50 in all 20 of her cells but one (2v2 on
arena02 against Brimwick, 44.0, in band): she beats Hargrim and Skerrow by 87.5
to 100.0 and loses to Lumeth (14.6 to 21.0 as her own rate) and to Quillon (21.5
and 28.5 in 2v2; 44.8 and 45.8 in 3v3, in band). So her web holds, and
strongly against the two lowest of the six over all their cells (Hargrim 11.4
and Skerrow 13.7). Her 60.1 over all her cells is third of the six, after Lumeth
(89.1) and Quillon (73.3).

Brimwick's 20 cells are the inverse of roster-v2 section 3 on four pairings of
five, 16 cells in all, as #188 filed from the 720 matches of #165: she beats
Hargrim (88.5 to 99.0) and Skerrow (88.5 to 96.4), where the web has both beat
her, and loses to Quillon (13.0 to 32.8) and Lumeth (6.5 to 13.0), where the
web has her beat both. None of the 16 is in band: the nearest is 7.2 from it, at
the edge of the noise, and the other 15 are 16.6 or more from it, so the
inversion holds in both modes and on both arenas. Against Ondrel, where the web
has her lose, she is on the right side in three of four cells (49.0, 32.8 and
40.6, against 56.0), and three of the four are in band. The 720 matches of
#165 (bots.md, Testing) read the same four pairings the same way, so the two
measurements agree and the harness adds the arenas, the modes and the fills.
Her 52.3 over all her cells is fourth of six.

What the inversion is made of. The measured order of the six over all their
cells is Lumeth (89.1), Quillon (73.3), Ondrel (60.1), Brimwick (52.3), Skerrow
(13.7) and Hargrim (11.4). The web has Brimwick beat the top two and lose to the
bottom two, the reverse of that order, and the four v1 kits stood in the same
order in the four-kit block after the dodge of #137 (Lumeth 89.2, Quillon 75.6,
Skerrow 19.1, Hargrim 16.1), where three of the six roster-v1 counters measure
inverted in every cell. So the inversion
of Brimwick's web is the same finding as the inversion of the v1 web, and not
a finding about her alone: Hargrim and Skerrow, the divers her web counts as her
counters, are the two kits with the lowest rate over all their cells. The limits
of the bots that roster-v2 section 6 forecast, as this report bears on them: the
forecast that Ondrel "will probably measure strong" holds in part (third of six,
and 87.5 to 100.0 against the two lowest), and the report cannot say how much of
that is the bots, which steer around no area; the forecast that a placed area's
lead may miss a bot did not show as Brimwick measuring high, since she is mid
table and the Firecracker is not the number to look at first; her projectiles
face the dodge of #137, which the forecast was written before. No share of any
cell is stated as a cause of it, and none of the shares of her losses to Lumeth
(heals through her damage) or Quillon (a range of 9 to 13 m against her 7 to
10) was measured.

**The decision on #188.** Accepted as measured (batch #193,
[decision 7](https://github.com/sv-tmueller/claudeline-champions/issues/193#issuecomment-6437420482),
as corrected by
[its correction](https://github.com/sv-tmueller/claudeline-champions/issues/193#issuecomment-6438331837)).
No tuning package is filed. The reason: Hargrim and Skerrow are the two lowest
kits over all 60 cells (11.4 and 13.7, against Lumeth's 89.1 and Quillon's 73.3)
and the roster-v1 web is already inverted the same way, so the inversion is the
bots' strength order across the melee kits and not a Brimwick fault. Tuning her
web would need her 16 inverted cells moved 7 to 39 points to reach the band (17
to 49 to cross 50), and the limit that makes a tuning package the wrong
instrument is the keep rule and the per-champion cap of section 6 (6.2: a summed
distance that falls by at least 7.0 points, and at most 4 kept changes and 10
full runs a champion), not rule 6.3, which is the fixture-search rule. The
720-match table of #165 agrees. The open question is that bots-side reading: it
goes to the next bots package (with the carries of #192), which decides whether
the profiles or the kits move before any roster-v2 rewrite. Sections 1 and 3 of
roster-v2.md stay as the design intent, and #188 closes with PR #200. This
package changes no kit and no bots rule.

Note (2026-10-27, #186): the open question above, whether the profiles or the
kits move first, is read in section 5.10 on a measurement. The figures of this
section stay those of the block of #189, which the #186 block replaced; section
5.10 lists what moved, and #238 extended the block of #213 with arena03 into the
90-cell three-arena block that section 5.11 reads.

### 5.10 The melee presses of #186 (batch 16)

[bots.md](../architecture/bots.md), Testing, "The rule of #186", holds the rule,
its pins and the measurement; this section holds what it did to the block. The
bots' clear-shot test refused a melee press the sim's arc lands (the sim's melee
arc ignores obstacles). #186 exempts a press whose ability's first top-level
effect is a `meleeArc` (Hargrim M1, Skerrow M1, Rend and its EX variant); an arc
after a dash or a teleport, every area, and the stand, the finisher and the
deadlock checks keep the 0.5 m test. It changes no kit and no sim rule. No
identity row of the bots tests moves (all 16 hashes are the same on main and on
the branch), but the change acts only near obstacles, in long matches, and moves
18 of the 36 cells of Hargrim and Skerrow, so the block was regenerated
(`npm run balance` on Node 22.23.2: 11 760 matches, 991.8 s, with two other
runs on the machine).

**The block against the block of #189.** Cells in band: 7 of 60 (8). One cell
leaves the band: 3v3 on arena02, Brimwick v Ondrel, 40.6 to 38.5, 1.5 points
outside it, within the noise of section 3 (Hargrim and Skerrow are among its
fills and it has no Hargrim or Skerrow as X or Y). The 36 new cells have 4 in
band (5) and the 24 four-kit cells 3 (3). The summed distance falls from 1561.3
to 1552.9 points (883.9 to 882.7 in the new cells, 677.4 to 670.2 in the
four-kit cells). 33 of the 60 rates move: 18 of the 36 cells where Hargrim or
Skerrow is X or Y and 15 of the other 24, where the two are fill. Two cells move
more than 4 points, both 3v3 on arena02 with Skerrow: Brimwick v Skerrow 88.5 to
82.8 and Quillon v Skerrow 95.3 to 90.6; the other 31 move by 2.6 points or
less, and no cell moves past the 7 points of the noise. No match hit the budget.
Per champion over all of its cells: Brimwick 52.3 to 51.9, Hargrim 11.4 to 11.7,
Lumeth 89.1 to 89.3, Ondrel 60.1 to 60.2, Quillon 73.3 to 73.0 and Skerrow 13.7
to 13.9.

**The answer to the open question of 5.9.** Do the refused melee presses
explain the low standing of Hargrim (11.4) and Skerrow (13.7)? No. Over the 36
cells (7 056 matches a side, the block's schedule, before and after the change)
the refused presses are 928 episodes of Hargrim M1 against 104 284 presses
(0.9 percent), 728 of Skerrow M1 against 82 758 (0.9) and 933 of Rend against
25 457 (3.7); lifting them adds about 200, 110 and 70 presses and moves the two
kits by 0.3 and 0.2 points over all their cells. The before side of the
measurement reproduces the committed rates of all 36 cells.

**The next step.** The diagnostic (60 cells, seeds 1 to 8 in 2v2 and 1 to 2 in
3v3, after the change) puts the melee kits apart from the other four on three
numbers: Hargrim and Skerrow have the target within their reach on 33.5 and 21.9
percent of their acting thinks (80 to 90 percent for the ranged kits), take 16.1
and 15.3 damage per alive second (5.3 to 8.6), and are retreating for 34.0 and
31.1 percent of their alive thinks (10 to 13); their damage dealt per alive
second (8.6 and 10.3) is that of the ranged damage kits (9.5 to 10.5). So the
two kits are exposed while they close and while they retreat, and not blind at
the press. The next bots step moves the approach and the retreat of the
rangeMin-0 profiles, before any kit change and before a roster-v2 rewrite; a
kit change is the step after, if the standing stays. That is one scratch
diagnostic, no share of any cell is stated as the cause, and the decision stays
with the lead.

### 5.11 The melee stand of #213 (batch 17)

[bots.md](../architecture/bots.md), Testing, "The approach and retreat of #213",
holds the measurement, the rule, its pins and the cascade; this section holds
what it did to the block. A new profile field, `standReach`, makes the two
rangeMin-0 profiles (Hargrim and Skerrow, with a kit and without) stand to engage
once the target is within 0.8 of `rangeMax` (1.6 m and 1.2 m with the shipped
kits), where they stood on the edge of it: the walk-in no longer restarts each
time a target steps back a little. The finisher and the sight logic keep
`rangeMax`; the deadlock check reads `latchReach` since #222 (section 5.13). The
latch of the deadlock rule was left to #222, and no kit or sim rule changes. 14
of the 16 identity rows of the bots tests move
(the first diff ticks are 58 to 320), the Lumeth runs and match-end budgets
re-record, and the rule moves 33 of the 36 cells of Hargrim and Skerrow, so the
block was regenerated on the committed head (decision 1 on #213: a bot change is
measured whole, as in 5.10; `npm run balance` on Node 22.23.2: 11 760 matches,
1348.2 s, with other runs on the machine). Its 36 melee rows equal the 36 rows
of the scratch after side of the measurement (7 056 matches, the block's
schedule, the same schedule and bot seeds).

**The block against the block of 5.10.** Cells in band: 7 of 60 (7), the same
seven, and no verdict changes. The summed distance falls from 1552.9 to 1492.0
points (882.7 to 847.2 in the 36 new cells, 670.2 to 644.8 in the 24 four-kit
cells). 55 of the 60 rates move: 33 of the 36 cells where Hargrim or Skerrow is X
or Y and 22 of the other 24, where the two are fills. Five cells move by more than
the 7 points of the noise of section 3: 2v2 on arena01 Brimwick v Hargrim 90.0 to
78.0, Hargrim v Skerrow 52.5 to 43.0 (still in band) and Brimwick v Skerrow 94.0 to
85.0, 2v2 on arena02 Hargrim v Skerrow 33.5 to 24.0 (outside, 16.0 under the band),
and 3v3 on arena02 Quillon v Skerrow 90.6 to 83.3; 3v3 on arena02 Ondrel v Skerrow
(90.1 to 83.3) moves by 6.8; 42 of the 55 move by less than 4 points. No match hit
the budget. Per champion over all of its cells: Brimwick 51.9 to 50.6, Hargrim 11.7
to 12.6, Lumeth 89.3 to 89.0, Ondrel 60.2 to 59.2, Quillon 73.0 to 72.0 and
Skerrow 13.9 to 16.6.

**What it did.** Over their 20 cells the mean rate of Hargrim goes from 11.77 to
12.64 and Skerrow's from 13.89 to 16.55; their closing damage per alive second
falls (6.07 to 5.71 and 7.00 to 6.32) and so does the share of closing runs that
are re-closes (80.9 to 57.7 percent and 79.9 to 53.2). The stand moves the two kits
by 0.9 and 2.7 points over all their cells and leaves them 23 to 27 points under the
band, so the approach is not what holds them down. What is left of the diagnostic is
the exchange in reach, which is about even, and the latch, which carries half of
their deaths (bots.md, #222). A kit change stays the step after, if the standing
stays; no share of any cell is stated as the cause, and the decision stays with the
lead.

### 5.12 The seven-kit report (batch #251, #244)

Durnhal joins the harness roster and the harness plays the standard match: the
energy orb on, at the arena's point of `data/orbs.json`, in every cell (spec
section 6; rules.md 3.3). His kit is data (#204) and his bot profile is #211, so
nothing about him is new here but his 36 cells: the six pairings against the six
shipped kits, on the three arenas and in both modes. The block was regenerated
on the merged head, on the committed sources, after #187 capped the lead of a
one-hit aim-placed area (at 4407c96): 126 cells, 25 200 matches, 15 in band and
no budget hit; every figure of this section is of that block (section 4 now
holds its regeneration with the deadlock reach of #222, at 0246028, read against
it in section 5.13). Three things move at once and the reading keeps them apart
— the orb, which rides on every cell of the seven kits, Durnhal himself, a new
X, Y and fill of the six, and the cap, whose reach is wide because the capped
areas are the Firecracker of Brimwick and the Binding Sigil of Lumeth and a
Brimwick or Lumeth bot is in all 90 shared cells, as X, Y or one of the fills
(against the #244 block, which holds the orb and the fill already, the cap alone
moves 68 of the 90 and 24 of Durnhal's 36). Per champion over all of its cells
that block reads Brimwick 60.3, Durnhal 21.4, Hargrim 14.7, Lumeth 89.0, Ondrel
66.1, Quillon 77.3 and Skerrow 21.1. The seven-kit block of #244, before the
cap, is the reference the section compares against (its head line and
figures are in the section 4 intro, the `ac23e84` entry).

**Durnhal's 36 cells.** 4 are in band and 32 are out, the summed distance 950.0
points, 26.4 a cell, second only to Lumeth's 29.3. Against the web of roster-v3.md
section 1, which has him beat Lumeth, Skerrow and Hargrim and lose to Quillon
and Brimwick, four of the five hold in direction and one is inverted. The mean
over his six cells (the two modes on the three arenas), Durnhal's own rate:
Brimwick 8.3, Hargrim 65.1, Lumeth 0.1, Ondrel 1.9, Quillon 2.4 and Skerrow
50.8.

| Mode | Arena | X v Y | Durnhal's rate | Standing |
|------|-------|-------|----------------|----------|
| 2v2 | arena01 | durnhal v brimwick | 10.0 | outside, 30.0 from the band |
| 2v2 | arena01 | durnhal v hargrim | 63.0 | outside, 3.0 from the band |
| 2v2 | arena01 | durnhal v lumeth | 0.0 | outside, 40.0 from the band |
| 2v2 | arena01 | durnhal v ondrel | 0.5 | outside, 39.5 from the band |
| 2v2 | arena01 | durnhal v quillon | 0.0 | outside, 40.0 from the band |
| 2v2 | arena01 | durnhal v skerrow | 51.5 | in band |
| 2v2 | arena02 | durnhal v brimwick | 9.0 | outside, 31.0 from the band |
| 2v2 | arena02 | durnhal v hargrim | 64.0 | outside, 4.0 from the band |
| 2v2 | arena02 | durnhal v lumeth | 0.0 | outside, 40.0 from the band |
| 2v2 | arena02 | durnhal v ondrel | 1.5 | outside, 38.5 from the band |
| 2v2 | arena02 | durnhal v quillon | 0.5 | outside, 39.5 from the band |
| 2v2 | arena02 | durnhal v skerrow | 25.5 | outside, 14.5 from the band |
| 2v2 | arena03 | durnhal v brimwick | 9.0 | outside, 31.0 from the band |
| 2v2 | arena03 | durnhal v hargrim | 82.5 | outside, 22.5 from the band |
| 2v2 | arena03 | durnhal v lumeth | 0.0 | outside, 40.0 from the band |
| 2v2 | arena03 | durnhal v ondrel | 0.5 | outside, 39.5 from the band |
| 2v2 | arena03 | durnhal v quillon | 0.0 | outside, 40.0 from the band |
| 2v2 | arena03 | durnhal v skerrow | 55.5 | in band |
| 3v3 | arena01 | durnhal v brimwick | 6.5 | outside, 33.5 from the band |
| 3v3 | arena01 | durnhal v hargrim | 64.0 | outside, 4.0 from the band |
| 3v3 | arena01 | durnhal v lumeth | 0.0 | outside, 40.0 from the band |
| 3v3 | arena01 | durnhal v ondrel | 4.0 | outside, 36.0 from the band |
| 3v3 | arena01 | durnhal v quillon | 2.0 | outside, 38.0 from the band |
| 3v3 | arena01 | durnhal v skerrow | 63.0 | outside, 3.0 from the band |
| 3v3 | arena02 | durnhal v brimwick | 12.0 | outside, 28.0 from the band |
| 3v3 | arena02 | durnhal v hargrim | 50.0 | in band |
| 3v3 | arena02 | durnhal v lumeth | 0.5 | outside, 39.5 from the band |
| 3v3 | arena02 | durnhal v ondrel | 4.0 | outside, 36.0 from the band |
| 3v3 | arena02 | durnhal v quillon | 7.5 | outside, 32.5 from the band |
| 3v3 | arena02 | durnhal v skerrow | 41.0 | in band |
| 3v3 | arena03 | durnhal v brimwick | 3.0 | outside, 37.0 from the band |
| 3v3 | arena03 | durnhal v hargrim | 67.0 | outside, 7.0 from the band |
| 3v3 | arena03 | durnhal v lumeth | 0.0 | outside, 40.0 from the band |
| 3v3 | arena03 | durnhal v ondrel | 1.0 | outside, 39.0 from the band |
| 3v3 | arena03 | durnhal v quillon | 4.5 | outside, 35.5 from the band |
| 3v3 | arena03 | durnhal v skerrow | 68.0 | outside, 8.0 from the band |

The one pairing left open by the web is Skerrow (roots and shields stop the
dive): the cell is in band on two of the three arenas in 2v2 (arena01 and
arena03; 3v3 keeps only arena02, and its arena01 cell left the band under the
cap, 58.5 to 63.0), and the
pairing is a near-even split (Durnhal 50.8), where the web expects him ahead.
Against Lumeth the web expects the `wound` anti-heal (#158) to press her healing
down; instead she takes all six of their cells (Durnhal's rate 0.0, 0.0, 0.0,
0.0, 0.5 and 0.0), five of them without a loss, the widest of his six results
and the one line of the web that is reversed. Against
Quillon the web expects him to be kited from 13 m, and he is: 2.4 means Durnhal
takes none of their six cells, and Quillon's own overall rate is 77.3. Against
Brimwick the web expects her burst to ignore his shields; she takes all six of
their cells (Durnhal 8.3 to her 91.8, 31.8 points over the band), so that is
right in direction. Against Ondrel (1.9) the web has no line at all, because
roster-v3.md section 1 fixes his counter web against the seven existing kits and
his own row against Ysmeer waits for her series; the measured cell is a rout for
Ondrel. Hargrim (65.1) is the one the web gives Durnhal, and he takes it, the
most positive of his six. What every line shares is that the measured cell sits
further from the band than the intent: the pattern is what the bots play. Durnhal
stands at 2.4 m (`rangeMin` 0, his profile of #211) and throws Breaker Throw at a
target walking away, so a melee tank of 160 health walks into the range of the
kits that out-reach him, and his two fixed numbers (`wound` at 10 percent a
stack, 240 ticks) are the ones a later pass would move. The reading is a
candidate for such a package (decision 7 of #193: no tuning here), with the
table above as its first evidence; the four cells in band are the ones such a
candidate would have to hold.

**What the orb, the Durnhal fill and the cap moved.** Of the 90 cells the six
shipped kits shared with the six-kit block, 78 move at all and 12 move by more
than the 7 points of one cell's noise (section 3); 62 move by less than 4. Three
changes are confounded here: the orb and Durnhal, which the #244 block
(`ac23e84`, now in the section 4 intro's history) already held (the orb on every
cell of every kit, Durnhal a new fill of every six-kit cell, so its fills go
from 4 to 5 in 2v2 and from 12 to 20 in 3v3), and #187's cap, which this block
adds on every cell with a Brimwick or Lumeth bot. The seeds are per fill, so the
old fills of a 2v2 cell now play seeds 1 to 40 instead of 1 to 50 (160 of the
cell's 200 matches) and the new fill takes the other 40; in 3v3 the old fills
play 1 to 10 instead of 1 to 16 (120 of 200). The move against the six-kit block
is all three together, as the fill change of #189 was read (5.9); the move
against the #244 block is the cap alone (68 of the 90 cells move, none by more
than 6.5 points, and 24 of Durnhal's 36). No reading separates the orb from the
fill; the cap is separated by the #244 block (`ac23e84`).

Cells in band held in the shared 90, at 11, five left it while five entered. Left
against the six-kit block: Hargrim v Skerrow in 2v2 on arena01 (43.0 to 32.5),
2v2 on arena03 (45.0 to 32.5) and 3v3 on arena02 (40.6 to 34.5), Lumeth v Ondrel
in 2v2 on arena03 (60.0 to 62.0), and Brimwick v Ondrel in 2v2 on arena01 (50.5
to 61.0). Entered: Lumeth v Quillon in 2v2 on arena02 (65.5 to 56.5), Brimwick v
Ondrel in 2v2 on arena03 (37.5 to 47.0) and 3v3 on arena02 (37.0 to 45.0) and
arena01 (34.9 to 45.0), and Hargrim v Skerrow in 3v3 on arena03 (68.8 to 53.0).
The summed distance of the shared 90 rises from 2205.9 to 2254.5 points, and the
per-champion cell count is unchanged at 30. Per champion over its 30
cells within the shared 90: Brimwick 50.3 to 54.0 (+3.7), Hargrim 13.7 to 10.7
(-3.0), Lumeth 87.2 to 86.8 (-0.4), Ondrel 62.2 to 59.7 (-2.5), Quillon 71.8 to
73.3 (+1.4) and Skerrow 14.7 to 15.5 (+0.7): the two kits that were nearest the
band, Hargrim and Skerrow, move apart, the melee one down and the other up, while
the ranged kits move the other way except Quillon. Every
out-of-band cell of the six-kit block that was already accepted stays accepted as
it was; the five that left the band are named above, and their reasons are those
of 5.9 and 5.11 (the melee kits' standing on the approach, the ranged kits'
reach), read here with the orb in. No cell is a tuning candidate on this reading
alone except Durnhal's, and no kit change is made (decision 7 of #193).

**Lumeth's orb contest.** bots.md, "The energy orb", records the flip mechanism:
a ranged kit's reach is 9 to 13 m, so a champion that kites in and out of an
enemy's reach flips the threat test that starts and stops the contest, and
Lumeth's cells read 0 to 46 flips an orb round, the widest of the six. Here her
30 shared cells move by 0.4 point on the mean (87.2 to 86.8), the smallest move
of the six, and 21 of the 30 move by less than 3 points; the nine that move by
3 points or more are 2v2 on arena02 Lumeth v Quillon (65.5 to 56.5, her cell
that entered the band), 3v3 on arena03 Lumeth v Ondrel (69.8 to 76.0), 3v3 on
arena03 Brimwick v Lumeth (6.8 to 12.0), 3v3 on arena01 Brimwick v Lumeth (4.7
to 9.0), 3v3 on arena02 Lumeth v Ondrel (82.8 to 86.5), 2v2 on arena01 Lumeth v
Ondrel (84.0 to 87.5), 2v2 on arena01 Lumeth v Quillon (69.5 to 66.0), 2v2 on
arena03 Lumeth v Quillon (55.0 to 52.0) and 3v3 on arena02 Lumeth v Quillon
(74.0 to 71.0). This move is not the orb alone: it is read against the six-kit
block, so the Durnhal fill and #187's cap (Binding Sigil is a one-hit aim-placed
area) ride on it too, as they do on the whole shared 90. So the
flips, which the single-cell measurement is large enough to see, average out
over her 30 cells: the three changes together move her standing by 0.4 of a
point, and one of her
cells swaps band membership (Lumeth v Quillon in 2v2 on arena02 enters it and
Lumeth v Ondrel in 2v2 on arena03 leaves it), so her count is two either way. The
effect is recorded, not fixed. No bots rule
changes: the contest, the threat range (`rangeMax`, `enemyInReach`) and the
delay ring stay as #225 built them, and no hysteresis is added for the flips
(bots.md, "Not built yet").

No match hit the budget of 60 000 ticks in any of the 126 cells, and the stall
of #123 stays pinned and absent. The reproduction on the linux/amd64 runner
(the manual workflow, `--check --mode`, one job a mode) is the acceptance check
of the issue; the job ids are in the PR of batch #251.

### 5.13 The deadlock reach of #222 (batch 18)

[bots.md](../architecture/bots.md), Testing, "The rule of #222", holds the
measurement, the rule, its pins and the cascade; this section holds what it did to
the block. A new profile field, `latchReach`, replaces `rangeMax` in both the
deadlock rule's entry test and the latched stand of the advance (the rule the
issue names, the lead's rule (a) on #222): it is `rangeMax` for every champion
that keeps its range and 1.25 of it (`LATCH_FRACTION`, `profile.ts`) for the
champions with rangeMin 0, Hargrim, Skerrow and Durnhal, with their kit and
without (2.5 m, 1.875 m and 3.75 m with the shipped kits, 3.75 m, 3.125 m and
4.375 m from the table). `enemyInReach` itself is untouched, so the orb threat
test and the finisher keep `rangeMax`, and no kit or sim rule changes. The 1.25
was screened on seeds 1 to 8 (2v2) and 1 to 2 (3v3) of the 36 cells of #213 and
confirmed on the full cap (the tables are in bots.md); the value is the smallest
reach above 1.0 that lowers both melee kits' latch deaths and `retreatAdvance`
damage taken, and it stays inside the raw M1 arc so the latched bot keeps casting.
11 of the 16 identity rows of the bots tests move (the first diff ticks are 140 to
1 965; five rows never latch within their length), the seeded runs re-record,
and the six-kit block was regenerated on the branch's committed head (at
094b42e; decision 1 on #213: a bot change is measured whole; `npm run balance`
on Node 22.23.2: 17 640 matches, 1264.4 s), and the seven-kit block again on the
merge with main (at 0246028; 25 200 matches, 1797.6 s).

**The six-kit block (094b42e) against the block of 5.11 and #238.** Cells in
band: 12 of 90 (11), a net of one. The summed distance rises from 2205.9 to
2228.5 points, the first regeneration of the six-kit block under which it rises:
847.2 to 856.3 in the 36 new-kit cells of the first two arenas, 644.8 to 654.2
in their 24 four-kit cells, 389.0 to 389.7 in the 18 new-kit arena03 cells and
324.9 to 328.3 in the 12 four-kit arena03 cells. 77 of the 90 rates move, none
by more than the 6.0 points of 2v2 arena01 Brimwick v Ondrel (50.5 to 44.5,
after the #213 stand had already taken it from 52.5 to 43.0 and back; the next
largest are 3v3 arena03 Hargrim v Skerrow, 68.8 to 66.1, and 2v2 arena03
Brimwick v Ondrel, 37.5 to 41.5). Three verdicts change, all in arena03: 2v2
Brimwick v Ondrel in (37.5 to 41.5), 2v2 Lumeth v Ondrel out (60.0 to 61.5, 1.5
points over) and 3v3 Brimwick v Quillon in (37.5 to 41.1), so two cells come in
and one goes out. No match hit the budget. Per champion over all of its cells:
Brimwick 50.3 to 51.5, Hargrim 13.6 to 12.7, Lumeth 87.2 to 87.3, Ondrel 62.2 to
62.6, Quillon 71.9 to 71.8 and Skerrow 14.8 to 14.1.

**What it did.** Over the 20 cells Hargrim and Skerrow are in on the first two
arenas (the cells of 5.11, so the two blocks are comparable) the mean rate of
Hargrim goes from 12.65 to 11.82 and Skerrow's from 16.55 to 15.47: the reach
costs each of the two melee kits about one point, against the 0.9 and 2.7 the
#213 stand had just given them, and leaves them 28 and 25 points under the band.
The latch shrinks a little in time and price (Hargrim 15.5 to 14.9 percent of
alive thinks and 1.42 to 1.37 damage taken per alive second in the advance,
Skerrow 16.8 to 16.3 and 1.48 to 1.42) and the two kits' latch deaths fall
(13 135 to 12 931 and 13 647 to 13 590), still about 70 percent of each kit's
deaths (bots.md, #222). The latch is not the whole of what holds the melee kits
down, and the reach does not close the band: the step after stays a kit change,
if the standing stays. No share of any cell is stated as the cause, and the
decision stays with the lead.

**The seven-kit block on the merge with main.** Section 4 held, until the
nine-kit report, the block regenerated on the merge of #222 with main (0246028: seven kits, the orb on,
#187's cap; #160's endArea and #254's spend verbs are in no shipped kit), so
against the block 5.12 reads (4407c96) the move is the reach alone. Cells in
band: 15 of 126 (15), still 4 of Durnhal's 36 and 11 of the shared 90. 110 of
the 126 rates move (81 of the shared 90, 29 of Durnhal's 36), 5 by more than the
7 points of one cell's noise, the largest 3v3 arena02 Durnhal v Hargrim (50.0 to
62.0) and 2v2 arena02 Durnhal v Hargrim (64.0 to 75.5). Four verdicts change:
2v2 arena01 Brimwick v Ondrel in (61.0 to 57.0), 3v3 arena01 Durnhal v Hargrim
in (64.0 to 59.0), 2v2 arena02 Lumeth v Quillon out (56.5 to 66.0) and 3v3
arena02 Durnhal v Hargrim out (50.0 to 62.0). The summed distance rises from
3204.5 to 3227.5 points (2254.5 to 2266.5 in the shared 90, 950.0 to 961.0 in
Durnhal's 36). No match hit the budget. Per champion over all of its cells:
Brimwick 60.3 to 60.6, Durnhal 21.4 to 21.5, Hargrim 14.7 to 13.8, Lumeth 89.0
to 88.5, Ondrel 66.1 to 66.6, Quillon 77.3 to 78.1 and Skerrow 21.1 to 20.9.

### 5.14 The nine-kit report with the sight (fog of war F6, #454)

The harness now plays each bot with its team's sight and a memory of 5 s (section
3, Tier and rules), as the local game has done since F9 (#423). The spec of the
fog says the block must be played again (decision 4) and expects `--vision full`
to reproduce the block of `b6978fa`. It does not, because two bot changes landed
between them that change full-vision play: #437 (the walk to the energy orb from
its warning, PR #446) and #438 (Skerrow's Lunge away on an escape think, PR
#448). So the reading uses three blocks, played with the same kits, cells and
seeds (28 seeds a 2v2 config, 4 a 3v3 config; 216 cells, 39 312 matches each):

- **A**, the committed block of `b6978fa` before this package (#327): full
  vision, before #437 and #438.
- **B**, a full-vision run at the head of the block (`299bb4d`,
  `--vision full --out`, not committed): full vision, with #437 and #438.
- **C**, the block of section 4 (`299bb4d`): the sight.

A to B is the effect of the bot changes, B to C the effect of the fog. "Moved"
below means the cell's X rate is not the same to the tenth, and "beyond the noise"
means by more than the 7.0 points of a 2v2 cell (196 matches) or the 7.6 of a
3v3 cell (168), section 3. The counts come from the cell rows of the three
blocks; nothing is read for a single kit (#334 does that), and no kit, bot or
sim number is changed here.

| Block | In band 2v2 | In band 3v3 | In band | Distance to the band, points | Budget hits |
|-------|-------------|-------------|---------|------------------------------|-------------|
| A, `b6978fa`, full vision | 12 of 108 | 17 of 108 | 29 of 216 | 4907.7 (2516.0 and 2391.7) | 0 |
| B, `299bb4d`, full vision | 10 of 108 | 15 of 108 | 25 of 216 | 4917.7 (2534.0 and 2383.7) | 0 |
| C, `299bb4d`, sight (section 4) | 12 of 108 | 16 of 108 | 28 of 216 | 5256.1 (2679.7 and 2576.4) | 253 |

Per champion over all of its cells, A, B and C: Brimwick 51.9, 52.5, 50.9;
Durnhal 17.7, 18.0, 15.3; Hargrim 13.2, 13.3, 12.9; Lumeth 84.4, 84.4, 86.8;
Ondrel 55.6, 55.3, 55.4; Quillon 73.1, 73.8, 73.3; Skerrow 17.6, 17.1, 15.4;
Wrenna 65.9, 65.8, 67.2 and Ysmeer 70.5, 69.8, 72.9.

**A to B, the bot changes.** 192 of the 216 rates moved (all 216 rows differ in
some figure, the round mean alone in 106 of 2v2 and 105 of 3v3; the Fills column
changed in 101 of the 108 cells of 2v2 and 102 of 3v3), but by little: the mean
distance a rate moved is 1.7 points in 2v2 and 2.2 in 3v3, no 2v2 cell moved
beyond the noise and one 3v3 cell did (arena01 Quillon v Wrenna, 52.4 to 61.3).
The count in band falls from 29 to 25, 12 to 10 in 2v2 and 17 to 15 in 3v3.
Seven cells left the band and three entered:

- 2v2 left (3): arena01 Brimwick v Ondrel (59.7 to 65.3), arena02 Brimwick v
  Ondrel (57.7 to 62.8), arena03 Quillon v Wrenna (56.1 to 60.7); entered (1):
  arena01 Quillon v Wrenna (61.7 to 59.2).
- 3v3 left (4): arena01 Quillon v Wrenna (52.4 to 61.3), arena02 Durnhal v
  Hargrim (57.1 to 60.7), arena02 Quillon v Ysmeer (57.1 to 61.9), arena03 Wrenna
  v Ysmeer (54.8 to 61.3); entered (2): arena03 Ondrel v Wrenna (39.3 to 40.5) and
  arena03 Quillon v Ysmeer (34.5 to 41.7).

Every one of the ten crossings is a cell within 10 points of the band edge
before and after. The probable cause is the bot changes #437 and #438: they are
the two commits between A and B that change what a full-vision bot decides (the
others, F5a, F5b, #439, the perf changes #424 and #425 and the sim's #429, are
pinned or meant not to move a bot with no sight record, bots.md, Fog of war, and
this run does not test that apart from the sum; the sim's F1 (#389), F2 (#399)
and #418 are among the others too, and `step` calls none of them). The walk to
the orb of #437 is in every cell, the orb being on everywhere, and would move all
of them a little, which is the spread seen; #438 changes only Skerrow's escape. The two were not
run apart, so this reading does not split the effect between them.

**B to C, the fog.** 205 of the 216 rates moved, and the moves are larger: the
mean distance is 5.0 points in 2v2 and 4.6 in 3v3, and 43 cells moved beyond the
noise (24 of 108 in 2v2, 19 of 108 in 3v3) against one from A to B. All 43 are on
arena02 and arena03 or in 2v2 on arena01: arena02 has 13 in 2v2 and 13 in 3v3,
arena03 6 and 6, arena01 5 in 2v2 and none in 3v3. The count in band goes from 25
to 28, 10 to 12 in 2v2 and 15 to 16 in 3v3, with eleven cells leaving the band
and fourteen entering it:

- 2v2 left (6): arena01 Durnhal v Skerrow (47.4 to 37.0), arena01 Lumeth v
  Quillon (53.6 to 64.5), arena02 Quillon v Wrenna (59.7 to 64.3), arena03
  Brimwick v Ondrel (58.7 to 61.7), arena03 Lumeth v Ondrel (53.1 to 67.3), arena03
  Lumeth v Quillon (47.4 to 75.0); entered (8): arena01 Brimwick v Ondrel (65.3 to
  55.0), arena01 Durnhal v Hargrim (60.2 to 59.7), arena02 Brimwick v Ondrel (62.8
  to 53.1), arena02 Durnhal v Hargrim (69.9 to 49.5), arena02 Lumeth v Quillon
  (61.7 to 58.7), arena02 Wrenna v Ysmeer (60.7 to 45.4), arena03 Hargrim v
  Skerrow (37.8 to 45.9), arena03 Quillon v Wrenna (60.7 to 51.3).
- 3v3 left (5): arena02 Quillon v Wrenna (42.3 to 63.7), arena02 Wrenna v Ysmeer
  (52.4 to 28.6), arena03 Brimwick v Ondrel (43.5 to 38.7), arena03 Ondrel v
  Wrenna (40.5 to 35.7), arena03 Quillon v Ysmeer (41.7 to 34.9); entered (6):
  arena02 Brimwick v Wrenna (31.5 to 41.1), arena02 Durnhal v Hargrim (60.7 to
  56.0), arena02 Ondrel v Quillon (36.3 to 45.2), arena02 Quillon v Ysmeer (61.9 to
  50.0), arena03 Durnhal v Hargrim (69.0 to 59.5), arena03 Wrenna v Ysmeer (61.3 to
  57.5).

That is 11 cells leaving and 14 entering, a net of three. The probable cause is
the fog: B and C are the same sources, kits, seeds and cells, and differ only in
what the bots read, so the move is theirs: the sight, the memory and the search
of F5a, F5b and #439. The moves beyond the noise are on arena02 and arena03 in
both modes and on arena01 in 2v2 only; bots.md records that on arena02 and
arena03 the record hides the other side at the start of a round, and this
reading goes no further than that. The distance to the band rises by 338.4
points (4917.7 to 5256.1) while the count in band rises by three. C's rates are
also over fewer matches than B's where a cell has budget hits, which are left
out of the rates; what that can do to a verdict is bounded under the budget hits
below.

**The budget hits.** Block C has 253 matches that did not end in 60 000 ticks
(0.64 percent of 39 312), where A and B have none: 165 in 2v2 and 88 in 3v3, in 95
of the 216 cells, 207 of them on arena01 and 46 on arena03 and none on arena02,
with every one of the nine kits among the X, Y and fills (41 to 72 a kit as X or
Y). They are left out of every rate (the decided matches are the base), listed
under the table of section 4, and 12 of the 95 cells are in band.

*The effect on the cells is bounded.* A cell has at most 10 hits, in 196 matches
(2v2) or 168 (3v3), so its rate could move by at most 5.1 points (10 of 196) if
the hits were played out as all wins or all losses of X. Counted that way, only
two in-band verdicts depend on how the hits would end, and no other verdict can
move: 2v2 arena01 Durnhal v Hargrim, 59.7 with 10 hits (56.6 to 61.7), which is
one of the 14 cells counted above as entering the band from B to C, and 3v3
arena01 Brimwick v Ondrel, 40.2 with 4 hits (39.3 to 41.7). The counts of this
section stand with that caveat on those two.

*The cause is the same in all 253.* A replay of all of them at the head (a
scratch script running the loop of `playSpec`, not committed) hits the budget in
each and ends in the same state:

- Every living champion stands inside the 3 m end circle, which holds, and none
  of them is seen by the other team (the record of each team marks no champion of
  the other side).
- Every living bot is idle, after the orb was taken. The orb was taken in every
  stalled round, and the last move of a bot came a median of 32 ticks after the
  pickup, in 250 of the 253 before the round timer ran out. No bot has a place
  left to search, and none moves afterwards.
- The orb point lies in the end circle by rule, and what stands in that circle
  decides whether the two sides can see each other there: on arena01 the pillar
  of 1.5 m radius and on arena03 the wall of 1 by 4 m block sight, and arena02's
  circle is open (fog spec, section 10). That is the split of 207, 46 and none.
- No match rule ends such a round: the ring holds at 3 m after its 30 s and there
  is no win by timer (rules.md 1.1 and 1.3). The harness budget is the only stop,
  and a local round with only bots left alive would not end either.

One of them, as an example: arena01, 2v2, Brimwick v Durnhal with the fill
Lumeth, seed 13. At ticks 20 000, 40 000 and 59 990 of round 1 the state is the
same: one champion of the Durnhal team is dead, Brimwick and Lumeth (team A) stand
at the same points on one side, and the other Lumeth (team B, 18 health left) at
one point on the other. It ends as #123 did, with bots standing until the budget,
but by another cause, and it is a bots matter: a bot whose memory has run out
stands (bots.md, "Fog of war: the memory and the search": "it stands as it does
with every enemy dead once the memory has run out"). The bots follow-up is issue
#460; this package changes no bot and tunes no kit for it. The block is committed
with the hits on purpose: it measures the game as it ships, and the stall shows in
the Budget hits column, in the list under the table and in this reading.

Gone since #460 (2026-12-16): a bot with no seen enemy, no remembered place and nothing to search now
explores, and a bot that retreated from an enemy it has just lost goes on to its spawn for a second
(bots.md, "Fog of war: the exploration"). The 253 matches of the list under the table and the one of
#466 (2v2 Lumeth v Quillon, fill Skerrow, arena01, seed 2), 254 configs, were played again with the
sight: 0 of the 254 reach the budget, and the longest ends at tick 18 344 (Brimwick v Ondrel with
Wrenna, 2v2, arena01, seed 3). The example above, seed 13, ends at tick 4829. The block itself is as it
was: it predates the change and still lists the 253, so the reading above is the reading of the
committed block and not of the bots as they ship; the regeneration (#356) replaces it.

The hits are also a cost, but a small one: the 253 matches play 60 000 ticks each,
and the 253 configs replay in 52 s with the sight and 30 s with full vision, so
they account for about 22 s of the 579 s of user CPU time that the sight run used
more than the full-vision one (section 7).

**What it says.** The count in band moved from 29 (A) to 25 (B) to 28 (C), two
opposite moves of the bot changes (down four) and of the fog (up three). The
cells that differ in band membership between A and C are 19 (10 left, 9 entered;
12 in 2v2 and 7 in 3v3): 17 of them crossed from B to C and 2 from A to B, and a
further 8 cells crossed out and back across the two steps and are in A's verdict
again in C. So the fog, and not the bot changes, is what moves the block of section 4 away
from the block it replaced: 17 of the 19 changed verdicts and 43 of the 44 moves
beyond the noise (the other one is the 3v3 cell of A to B) are of the B to C step.
Which kit a move belongs to, and what to do about it, is the work of #334; no kit
is tuned here, and the stall above is not chased with kit numbers.

## 6. Changes made

Two numbers changed, both in #121; #124 changed none. The rates are X's, in
percent, from full `--out` runs (100 seeds on each of 24 configs); the summed
distance is the sum over the 24 cells of the distance to the 40 to 60 band.

| Change | Number | Old | New | Target cell | Rate before | Rate after |
|--------|--------|-----|-----|-------------|-------------|------------|
| 1 | Skerrow E (Rend) direct damage, the base only | 20 | 14 | hargrim v skerrow, 2v2 arena01 | 31.0 | 45.0 |
| 1 | the same | 20 | 14 | hargrim v skerrow, 3v3 arena02 | 28.5 | 44.5 |
| 2 | Lumeth Q (Binding Sigil) radius | 1.5 m | 2.0 m | lumeth v quillon, 2v2 arena02 | 13.5 | 15.0 |
| 2 | the same | 1.5 m | 2.0 m | lumeth v quillon, 3v3 arena02 | 15.5 | 17.5 |

- Change 1 took the cells in band from 1 to 3 and the summed distance from
  695.5 to 679.0, and no cell left the band. Rend EX keeps its 28.
- Change 2 kept 3 cells in band and took the summed distance from 679.0 to
  675.5, and no cell left the band. It moves Binding Sigil's band from 11 m to
  11.5 m (the range 9 plus the radius plus 0.5). Its measured effect is inside
  the noise of one run (section 3): the targets moved by 1.5 and 2.0 points (3
  and 4 more wins out of 200), and the fall of 3.5 in the sum is the net of 14
  moves of 0.5 to 4 points. The keep rests on the rule of decision 28 and not on
  a measured gain. Two side effects went the wrong way: Hargrim v Skerrow 2v2
  arena01, in band, fell from 45.0 to 41.0, and Lumeth v Quillon 2v2 arena01
  rose from 63.5 to 65.5, further out of the band.
- The report at 9a9c653 is the result: 3 cells in band of 24, and the summed
  distance 675.5. By champion over its cells: Hargrim 16.4 (14.2 before),
  Lumeth 79.1 (77.9), Quillon 85.3 (86.4) and Skerrow 19.2 (21.5).
- #124 kept none of its 20 candidates (section 6.2), so that report is also its
  result: `npm run balance -- --check` on its head reproduces it.

### 6.1 Candidates tried and dropped

The rule of decision 28: a change is kept when its target cell moves toward
the band, no cell in band leaves it and the summed distance falls; one that
turns a pinned run, the fixture coverage or allocation.test.ts red is dropped.
Skerrow had 8 full runs and 1 kept change, Lumeth 9 and 1; neither champion
reached its cap of 4 kept changes or 10 runs, since every candidate screened on
the way (at 40 seeds) either failed a check or moved nothing the rule could
use. The fixture coverage and allocation.test.ts were run on a candidate before
its full run only from some point on: Skerrow runs 3 and 6 and Lumeth run 2 were
checked after theirs, and each of the three fails the coverage. Run 7 was
checked first and fails as well; every remaining candidate with a full run
passes both.

| Champion | Number | Old to new | Run | Why dropped |
|----------|--------|------------|-----|-------------|
| Skerrow | M1 damage | 9 to 8 | 1 | Lumeth v Quillon 3v3 arena01 left the band (56.5 to 62.0). |
| Skerrow | E cooldown | 420 to 240 | 3 | Three cells left the band; the fixture coverage is red too. |
| Skerrow | M1 damage | 9 to 8 | 4 | Target cell moved away (34.5 to 33.0); the sum fell by 1. |
| Skerrow | Q silence | 90 to 120 ticks | 5 | The sum rose to 703.0; two cells left the band. |
| Skerrow | M2 cooldown | 180 to 300 | 6 | The sum rose from 679.0 to 687.5; the fixture coverage is red too (the fixture is a Skerrow mirror, so on any base). |
| Skerrow | M2 cooldown | 180 to 300 | 7 | The fixture coverage turned red, and the sum rose to 692.0. |
| Skerrow | max health | 130 to 120 | 8 | The sum rose from 675.5 to 686.0. |
| Lumeth | M1 damage on enemies | 10 to 8 | 1 | The sum did not fall (679.0 to 679.0). |
| Lumeth | M2 windup (EX too) | 18 to 30 | 2 | The Lumeth fixture lost the M2 energy coverage (the run itself: 679.0 to 676.5). |
| Lumeth | Q root | 90 to 60 ticks | 3 | The sum rose by 1.0. |
| Lumeth | R absorb | 30 to 40 | 4 | Hargrim v Skerrow 3v3 arena02 left the band. |
| Lumeth | M2 heal | 14 to 20 | 5 | Hargrim v Skerrow 2v2 arena01 left the band. |
| Lumeth | F slow | 30 percent for 2 s to 60 for 3 s | 6 | Hargrim v Skerrow 2v2 arena01 left the band. |
| Lumeth | R and R EX radius | 5 to 4 m | 8 | The sum rose by 3.5. |
| Lumeth | M1 heal | 10 to 12 | 9 | Three cells left the band; the sum rose to 692.5. |

Before any full run these failed the fixture coverage of
`roster-fixtures.test.ts` on a Lumeth or Skerrow change and were not run: for
Lumeth the M1 windup, M1 speed and radius, Q cooldown, windup and radius 1 m,
E cooldown and windup and knockback, Glide's cooldown and haste, M2's cooldown,
R's cooldown, F's windup and M1's cooldown to 70 ticks; for Skerrow the M1 and
E cooldowns, Lunge's and Quiet Dart's and Vanish Step's cooldowns, max health
140 and Throwing Knife's slow. The fixtures are the shipped scripts, and the
search that found them is not in the repository (roster-fixtures.test.ts,
header), so a coverage miss ends a candidate (at the time; #128 added the
tool, and section 6.3 gives the rule for the next pass).

### 6.2 Candidates of #124, all dropped

The rule is decision 28's with the threshold of decision 32: a change is kept
when its target cell moves toward the band, no cell in band leaves it, and the
summed distance falls by at least 7.0 points (the 95 percent half-width of one
cell at n = 200, section 3). A candidate that turns a pinned run, the fixture
coverage or allocation.test.ts red is dropped with no full run. The lists are
the architect's, Quillon's ten and then Hargrim's ten, one number each (with
any field its EX shares); a 40-seed screen could only have ordered them and
none was run. Nothing was kept, so every full run (100 seeds on 24 configs)
is measured against the report at 9a9c653, the sum 675.5. The cap is 4 kept
changes and 10 full runs per champion: Quillon used 2 runs and Hargrim 5, and
neither kept one.

Before a full run each candidate met these pre-checks: the fixture coverage
and oracle of the changed kit (roster-fixtures.test.ts), allocation.test.ts
(green for all 20), the pinned runs of headless-kits.test.ts and
deadlock.test.ts, the qualitative clauses of lumeth.test.ts (its end ticks,
terms and budgets, and the four end ticks of harness.test.ts, are figures a
kept change would update, so they are not drops) and the two-seed run of
harness.test.ts with no budget hit (green for all 20).

The seven candidates that got a full run (the cell is X's rate before and
after):

| Champion | Run | Number | Old to new | Target cell | Sum before to after | Result |
|----------|-----|--------|------------|-------------|---------------------|--------|
| Quillon | Q1 | Hush Ward (R) absorb | 30 to 20 | hargrim v quillon, 2v2 arena01, 0.0 to 0.0 | 675.5 to 692.0 | dropped: the target did not move; lumeth v quillon 3v3 arena01 (58.5 to 61.5) and hargrim v skerrow 3v3 arena02 (44.5 to 38.5) left the band |
| Quillon | Q2 | Lance (E) damage | 28 to 22 | quillon v skerrow, 3v3 arena02, 95.0 to 95.5 | 675.5 to 690.0 | dropped: the target moved away; lumeth v quillon 3v3 arena01 left the band (58.5 to 65.0) |
| Hargrim | H1 | Iron Hide (R) absorb | 40 to 60 | hargrim v quillon, 2v2 arena02, 0.0 to 1.0 | 675.5 to 691.0 | dropped: the sum rose by 15.5 (no cell left the band; hargrim v skerrow 3v3 arena01 63.5 to 70.0 and lumeth v quillon 2v2 arena01 65.5 to 72.5) |
| Hargrim | H2 | Chain Hook (E) damage | 14 to 20 | hargrim v lumeth, 3v3 arena02, 1.0 to 1.0 | 675.5 to 675.5 | dropped: the target did not move and the sum did not fall |
| Hargrim | H3 | Chain Hook (E) windup | 18 to 12 ticks | hargrim v quillon, 3v3 arena01, 3.5 to 2.5 | 675.5 to 699.4 | dropped: the target moved away and three cells left the band (no cell in band); 8 budget hits (5.8) |
| Hargrim | H4 | Ground Slam (M2) slow | 30 to 40 percent | hargrim v quillon, 3v3 arena02, 6.5 to 4.5 | 675.5 to 702.5 | dropped: the target moved away; hargrim v skerrow 2v2 arena01 left the band (41.0 to 35.5) |
| Hargrim | H5 | Iron Hide (R) cooldown | 720 to 540 | hargrim v quillon, 2v2 arena01, 0.0 to 0.0 | 675.5 to 685.0 | dropped: the target did not move and the sum rose by 9.5 |

The thirteen that failed a pre-check and got no run (the fixture coverage
names what the changed kit's replay no longer shows, as in
roster-fixtures.test.ts; the search that found the committed fixtures is not in
the repository, so a miss ends a candidate (at the time; #128 added the tool,
section 6.3)):

| Champion | Number | Old to new | Target cell | The red pre-check |
|----------|--------|------------|-------------|-------------------|
| Quillon | Skip (SPACE) cooldown | 540 to 720 | Q v S 2v2 arena01 | Fixture coverage: no energyGained of Bind Shot EX or of Lance EX. |
| Quillon | Bind Shot (M2) slow | 40 to 30 percent | H v Q 2v2 arena02 | Fixture coverage: no energyGained of Lance or of Lance EX. |
| Quillon | Rod Bolt (M1) reach | lifetime 38 to 33 ticks, 13.93 to 12.1 m | L v Q 2v2 arena02 | lumeth.test.ts, no-stall clause: a bot stalled 3392 ticks in engage from tick 2650 (3v3, arena01). Gone since #137 (#129): a champion one ulp inside an obstacle reads as touching, and on the bots of f0e8781 the clause passes, with a worst stall over lumeth.test.ts's four matches (2v2 and 3v3 on both arenas) of 26 ticks. |
| Quillon | Rod Bolt (M1) damage | 11 to 9 | Q v S 2v2 arena02 | lumeth.test.ts, no-stall clause: a bot stalled 706 ticks in idle from tick 4635 (3v3, arena02). Gone since #137 (#129): a champion one ulp inside an obstacle reads as touching, and on the bots of f0e8781 the clause passes, with a worst stall over lumeth.test.ts's four matches (2v2 and 3v3 on both arenas) of 25 ticks. |
| Quillon | Snare Orb (Q) cooldown | 720 to 960 | H v Q 3v3 arena01 | Fixture coverage: no energyGained of Lance. |
| Quillon | Rod Bolt (M1) cooldown | 30 to 36 | L v Q 3v3 arena02 | Fixture coverage (Bind Shot EX, Lance, Lance EX), and the 3v3 ultimate run of headless-kits.test.ts (no F cast). |
| Quillon | Bind Shot (M2) slow duration | 90 to 60 ticks | H v Q 3v3 arena02 | Fixture coverage: no energyGained of Bind Shot EX. |
| Quillon | Lance (E) windup | 36 to 48 ticks | Q v S 3v3 arena01 | Fixture coverage: no energyGained of Bind Shot EX, Lance or Lance EX. |
| Hargrim | Chain Hook (E) cooldown | 540 to 360 | H v L 2v2 arena01 | lumeth.test.ts, no-stall clause: a bot stalled 123 ticks in retreat against the 120 allowed, from tick 7723 (3v3, arena02). Gone since #137 (#129): a champion one ulp inside an obstacle reads as touching, and on the bots of f0e8781 the clause passes, with a worst stall over lumeth.test.ts's four matches (2v2 and 3v3 on both arenas) of 27 ticks. |
| Hargrim | Chain Hook (E) slow duration | 60 to 120 ticks | H v L 2v2 arena02 | Fixture coverage: no energyGained of Rush EX. |
| Hargrim | Rush (SPACE) cooldown | 420 to 300 | H v Q 2v2 arena01 | Fixture coverage: no energyGained of Ground Slam EX. |
| Hargrim | Maul Swing (M1) damage | 12 to 16 | H v L 3v3 arena01 | lumeth.test.ts, no-stall clause: a bot stalled 6003 ticks in kite from tick 956 (2v2, arena02). Gone since #137 (#129): a champion one ulp inside an obstacle reads as touching, and on the bots of f0e8781 the clause passes, with a worst stall over lumeth.test.ts's four matches (2v2 and 3v3 on both arenas) of 24 ticks. |
| Hargrim | Chain Hook (E) speed and lifetime | 20 to 25 m/s, 27 to 22 ticks | H v L 2v2 arena01 | Fixture coverage: no energyGained of Ground Slam or of Rush EX. |

### 6.3 The rule for the next pass: the fixture search

#128 put the search in the repository: `npm run fixtures:search -- <kit>`
(testing.md, "Fixture search"). The clause of decisions 28 and 32 that dropped
a candidate on a red fixture coverage rested on there being no search, so it
changes for the next pass; the records of 6.1 and 6.2 stand as they were
tried.

- A candidate whose fixture coverage turns red gets its fixture rebuilt with
  `npm run fixtures:search -- <kit>` in the same commit as the kit change, with
  the roster-v1 text and the roster-kits.test.ts literals, and the pre-checks
  continue.
- The candidate is still dropped when the tool exits 1: the first attempt that
  covers everything has an oracle problem, or no attempt within the limit
  covers. The tool stops on the oracle problem instead of skipping that
  attempt, so the oracle check stays a drop.
- A dropped candidate takes its rebuilt fixture with it: the file goes back to
  the committed one with the kit change.
- A change whose coverage stays green regenerates only the checksums, by the
  method in the header of roster-fixtures.test.ts. No fixture is rebuilt for
  it.
- A rebuilt fixture is a new script, so every one of its checkpoints moves and
  its replay checksums are new: the pull request replays it in the
  linux/amd64 container (testing.md, "Fixture search").

What either change does to `tools/fixtures/reproduce.test.ts`, which pins the
attempt each committed fixture is the output of (decision 13 of batch #134), is
set out below. A red row after a kit change is not a failed pre-check: it says
that row's pin is out of date, and it is no ground to drop a candidate.

- After a rebuild, the row takes the new attempt the tool printed, its kit is
  the current one, and the header of roster-fixtures.test.ts records the new
  attempt.
- After a green change, the row is pinned on the kit as searched: the number
  the committed script was searched on goes back in memory, as the Skerrow and
  Lumeth rows are pinned today, with the change that moved it named in a
  comment, and the checkpoints written are those of the current kit. A search
  on the current kit may settle on another attempt without any rebuild (#125
  moved Skerrow from attempt 6 to 2 and Lumeth from 2 to 5). The header
  records which kit numbers each search ran on.

## 7. How to regenerate

- `npm run balance` plays all 39 312 matches of the nine listed kits, each bot
  with its team's sight (`--vision sight`, the default; see the `--vision` entry
  below), and writes the block of section 4. It needs Node 22.15 or later (the
  resolve hook is `module.registerHooks`) and stops with a message below that.
  **Local time, measured (the sight run of #454, which wrote the block of section
  4):** `played 39312 matches in 11789.5 s`, which is 196.5 minutes, run on the
  same 6-core Linux host with Node 24.22.3, one process, from about 07:18:50 to
  10:35:20 UTC on 2026-12-15 at `299bb4d` (`time -v`: 3 h 16 min 30 s wall, 6869.0 s
  of user CPU time, 58 percent of a core). The full-vision run of the same head
  for the comparison of section 5.14 (`--vision full --out`, not committed) was
  started with it and printed `played 39312 matches in 11232.6 s` (3 h 07 min 13 s
  wall, 6290.1 s of user CPU time, 56 percent of a core). The host was shared and
  heavily loaded by the other packages of batch #453 (CPU load loops of #451, the
  fused-area measurement of #335, a unit run and the quick check below of this
  package): `uptime` read a 1-minute load average of 43.1 at 07:18:54; `sar -q`,
  every 10 minutes from 07:30 to 10:30 UTC, read 40.8, 43.8, 37.7, 48.4, 55.3,
  45.2, 45.4, 29.2, 51.9, 7.6, 29.0, 23.3, 13.8, 38.2, 22.0, 25.7, 9.9, 3.6 and
  1.0 (mean 30.1 over the 19 samples, 14 of them at 20 or more) on 6 cores, with
  the CPU 7.8 percent idle on average over the window, and `uptime` read 0.5 at
  the end (10:36). So the wall times are times under load, a factor of 1.6 and
  1.5 over the 7511.9 s of #327 for the two runs, and not a quiet-host time; the
  comparable figure is the user CPU time, 6869.0 s with the sight against 6290.1
  s at full vision (9.2 percent more; 253 of the sight matches ran to the 60 000
  tick budget) and 5933.8 s of #327's run (that one at an earlier head, before
  #437). It was not measured on the runner: the 150 and 250 minute timeouts of
  `balance.yml` were sized on the 47.9 and 97.8 minutes of #327 (the 3v3 one is
  290 since #461, below). 9.2 percent more
  CPU does not fit the sizing rule below for 3v3: 97.8 x 1.092 x 2 x 1.25 is 267,
  so 270, and against #327's CPU (6869.0 s is 15.8 percent more than 5933.8 s)
  97.8 x 1.158 x 2 x 1.25 is 283, so 290. With 250 a failure replay of 3v3 keeps
  a margin of 17 or 10 percent, not 25, the kind of shortfall that made #327 raise
  220. 2v2 holds (47.9 x 1.092 x 2 x 1.25 is 131, so 140, under its 150). These
  are estimates from local CPU time, not a measurement: the runner measurement
  decides: #461 raised the 3v3 timeout from 250 to 290 on the second estimate, the
  top of the two, with a comment in the workflow marking it as an estimate, and
  dispatched no run (it costs Actions minutes). The runner run of #356 measures the
  real time of the block played with the sight, and the timeout is resized from it.
  The block was reproduced in 2v2 after its commit (`0a3d937`): `npm run balance
  -- --check --mode 2v2` printed `played 21168 matches in 2943.9 s` and
  `reproduces in 2v2` (49 min 4 s wall, from 10:39 UTC; `sar -q` read 23.3 at
  10:50 while the check suite of the package ran, then 1.6, 1.0 and 1.2 to
  11:20). The 3v3 half was not repeated locally: the head line names the run
  that wrote the block, and the manual workflow is the owner's to dispatch.
  **Local time, measured (the generating run of #327, full vision):** `played 39312 matches
  in 7511.9 s`, which is 125 minutes, run on a 6-core Linux host with Node
  24.22.3, one process, from 11:11 to 13:16 UTC on 2026-11-24 (`time -v`: 2 h
  5 min 12 s wall, 5933.8 s of user CPU time, 79 percent of a core). The host
  was shared: other work of the same batch (check suites, Playwright e2e) ran
  on it while this one played, so this is a time under load and not a quiet-host
  time. The 1-minute load average, read about every three minutes, was 10.2 at
  the start, 15 to 53 from 11:15 to 11:48 UTC, 1.5 to 17 from 11:50 to 12:47, and
  about 1.0 from 12:50 to the end. The run prints one total, so there is no measured local split by mode.
  The earlier local figures were estimates by match count on one core of an
  Apple silicon laptop and were never measured: about 47 minutes for the nine
  kits and about 31 for the seven-kit block of #244 (the cells are about 52 ms a
  2v2 match and 92 ms a 3v3 match before the orb, which is 7.8 and 13.2 minutes
  over the six-kit three-arena 9000 and 8640 matches; the 8.0 and 13.4 minutes
  that run gave scale by the seven-kit match counts to 2v2 11.2 and 3v3 19.5).
  **Runner time, measured (the one run of #327, run
  [45402308044](https://github.com/sv-tmueller/claudeline-champions/actions/runs/45402308044),
  `workflow_dispatch` on `7f4d51b`, both jobs successful):** the
  `--check --mode 2v2` check step logged `played 21168 matches in 2876.1 s`
  (47 min 56 s; the job
  [138473829722](https://github.com/sv-tmueller/claudeline-champions/actions/runs/45402308044/job/138473829722)
  ran 13:19:57 to 14:08:22 UTC, 48 min 25 s, timeout 150) and the
  `--check --mode 3v3` check step `played 18144 matches in 5868.4 s` (97 min
  48 s; the job
  [138473829386](https://github.com/sv-tmueller/claudeline-champions/actions/runs/45402308044/job/138473829386)
  ran 13:19:56 to 14:57:59 UTC, 98 min 3 s, timeout 250 after the decision
  below). Both printed `reproduces in <mode>` and skipped the failure step. The
  jobs ran side by side, so the wall time of the run was that of the 3v3 job.
  On the runner of the manual
  workflow the four-kit run took 12 to 16 minutes in one job (runs 38990892639
  at 933 s, 38997052269 at 953 s and 39005677735 at 737 s) and 6 min 28 s (2v2)
  and 11 min 26 s (3v3) in the check steps of the split (run 40461329366), 2.9
  to 3.1 times the local time in 3v3.
  **The estimate made before the nine-kit run, by match count and not a
  measurement:** the same factor projected about 55 to 58 minutes for 2v2 and
  about 82 to 87 for 3v3, one mode a job. The six-kit three-arena 8.0 and 13.4
  minutes (from the 52 and 92 ms a match above, over 9000 and 8640 matches,
  about 7.8 and 13.2 minutes) scale by the nine-kit counts, 21 168 in 2v2 and
  18 144 in 3v3, to 18.8 and 28.1 minutes locally (about 47 together), and the
  runner factor 2.9 to 3.1 takes those to the two ranges. The factor held at
  seven kits: the two check jobs of the seven-kit block's PR (#257, jobs
  128743268960 and 128743268704) took 34 min 18 s (2v2) and 57 min 55 s (3v3) on
  the runner, 3.06 and 2.97 times the 11.2 and 19.5 minute local estimates (the
  projection then was about 34 and 59); scaled by the nine-kit match counts
  those two jobs give 57.6 and 83.4 minutes, which are estimates too. It did not
  hold at nine kits: the measured 47.9 and 97.8 minutes are 2.55 and 3.48 times
  the 18.8 and 28.1 minute local estimates, so 2v2 came in below its range and
  3v3 above its range. Against the 57.6 and 83.4 minutes of the seven-kit
  scaling the 2v2 run is 17 percent under and the 3v3 run 17 percent over. The
  wall time goes to stdout and never into the file.
- It refuses to write when `data/`, `packages/sim/src`, `packages/bots/src` or
  `tools/balance` differ from HEAD, because the head line would then name a
  commit that does not hold the sources. Commit the change first.
- `npm run balance -- --vision sight|full` says what the bots read: `sight`, the
  default, is their team's sight with a memory of 5 s (section 3, Tier and rules);
  `full` is the whole state, which decides exactly as the harness did before the
  fog of war (#454; a unit test pins three match digests taken on main, and a
  2v2 run of 2 seeds on `7171030` and `--vision full` on `299bb4d` wrote files
  that differ only in the head line). The block's text names the sight and says
  nothing for `full`, so a full `--check` between the two visions fails on the
  seeds line of the text (a `--check --mode` compares cell rows only): check with
  the vision the block was written with, and use `--vision full --out <file>` for a comparison. It does not change what
  `--check`, `--out`, `--seeds` or `--mode` mean.
- `npm run balance -- --out <file>` writes the block to a file and touches no
  document: the way to explore. `-- --seeds N` plays the seeds 1 to N in every
  mode played, instead of the schedule of section 3.
- `npm run balance -- --mode 2v2` (or `3v3`) plays the cells of one mode only.
  It needs `--out <file>` or `--check`: a single mode never writes the document.
  With `--check` it compares that mode's cell rows and budget-hit lines with the
  committed block and nothing else (not the other mode's rows, the cells-in-band
  count or the Champions table, which the full check covers).
- `npm run balance -- --check` regenerates the block in memory and compares it
  with the committed one except for the head line. It exits 1 on a difference.
  Run it after any change to a kit, the sim or the bots.
- The earlier full-vision reports were reproduced with `--check` on the manual
  workflow of the linux/amd64 runner: the nine-kit block of `b6978fa` by run
  [45402308044](https://github.com/sv-tmueller/claudeline-champions/actions/runs/45402308044)
  (#327, both jobs, the times above), and before it the seven-kit block of #244
  (the job ids in its PR). The block of section 4 (played with the sight, #454)
  has not been reproduced on the runner: dispatching the workflow costs Actions
  minutes, so the owner decides when. The six-kit three-arena block was reproduced with `--check` on macOS (Apple
  silicon) with Node 22.23.2 (`played 17640 matches in 1230.1 s`, the generating
  run before it 1246.0 s, and the two-arena block 11760 matches in 842.7 s)
  and, for the four-kit report, Node 26.7.0. The linux/amd64 reproduction is the
  manual workflow `.github/workflows/balance.yml` (`workflow_dispatch` only,
  never on pull requests or pushes): trigger it with
  `gh workflow run balance.yml --ref <branch>`. It runs `npm ci` and
  `npm run balance -- --check --mode <mode>` on ubuntu, as two jobs side by
  side, one for 2v2 and one for 3v3 (a matrix by mode, so each stays inside its
  `timeout-minutes`: 150 for 2v2 and 290 for 3v3 since #461, 250 before). The sizing rule: twice the
  measured check time of the mode (the failure step plays the mode again), plus
  a margin of at least 25 percent, rounded up to the next multiple of 10
  minutes, and under the 6 hours (360 minutes) GitHub allows a hosted job. With the
  nine-kit run above: 3v3 is 97.8 x 2 x 1.25 = 244.5, so 250; 2v2 is 47.9 x 2 x
  1.25 = 119.8, so the rule gives 120, and 150 stays, which is above the rule
  (a failure replay of 2v2 would take about 96 of 150 minutes, one of 3v3 about
  196 of 250). The pair was an estimate by match count before that run (twice
  the check time at 3.1, 117 and 175 minutes, times 1.25, which is 146.25 and
  218.75 before rounding, so 150 and 220); the 3v3 check step, at 97.8 minutes
  against the 82 to 87 estimated, broke the premise of 220 (a failure replay
  of about 196 of 220 minutes is a margin of 12 percent, not 25), so the
  timeout of 3v3 was raised to 250 (owner-delegated decision of 2026-12-07,
  #327), and to 290 for the block played with the sight (#461, an estimate from the
  CPU time of the sight run, 97.8 x 1.158 x 2 x 1.25 = 283, so 290, not a runner
  measurement; a failure replay of 227 minutes would keep a margin of 28 percent, and the run
  of #356 resizes it). It took the measurement of the nine-kit report to size 250
  (the 290 is an estimate), and a timeout value does not change what the run
  computes, so run 45402308044 stays valid for the full-vision block of #327. Earlier pairs: 45 and 75 for the two-arena four-kit
  report, raised by a third for arena03, then 90 and 150 for the seven-kit orb
  block, then 150 and 220 for the nine-kit counts (#307), all estimates by
  match count until the run above. The seeds are
  never lowered to fit the runner: they set the noise of section 3, and a
  timeout is raised instead. On a difference a job prints the differing rows of
  its mode (its cell rows and budget-hit lines, from a fresh `--out` against the
  committed block). A newer run on the same ref cancels the older one
  (`concurrency`). The run on the branch of #189 is
  [40475468875](https://github.com/sv-tmueller/claudeline-champions/actions/runs/40475468875),
  conclusion success: the `--check --mode 2v2` job ran 08:43:16 to 08:58:56 (15
  min 40 s, timeout 45) and the `--check --mode 3v3` job 08:43:15 to 09:09:54
  (26 min 39 s, timeout 75). Against the local 315 s and 532 s of the default
  schedule that is a factor of 3.0 in both modes (the job times include setup),
  so a replayed 3v3 check was about 53 minutes on two arenas, inside 75; on three
  it is about 80 minutes, inside 105. Bot output across
  platforms is not promised (bots.md, "Determinism"), so the macOS table is the
  report, and a table that differs on another platform gets a platform note here
  with the differing cells.
