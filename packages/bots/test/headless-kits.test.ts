import { describe, expect, it } from 'vitest';
import type { ChampionState, MatchConfig, Slot } from '@claudeline/sim';
import type { AbilitySpec, KitDef } from '@claudeline/sim';
import { SLOTS } from '@claudeline/sim';
import { RANGE_MIN, WITHIN } from './escape-oracle';
import { configMirror, configLumeth, configSkerrow, createRun, eightKits, nineKits, rosterKits, sevenKits, sixKits } from './helpers';
import { EIGHT_SET, ESCAPES, HELD, KIT_SETS, LUMETH_SET, MELEE, NINE_SET, SEVEN_SET, SIX_SET, TICKS, expectNoStall, play } from './press-oracle';
import type { AllyRow, KitSet } from './press-oracle';

// The death this run asserts depends on these seeds: seeds 301 to 304 give none. A miss
// after a change to the bots, the sim or the Node version is governed by batch #53 decision 8.3.
const SEEDS = [101, 102, 103, 104];
const TIERS = ['easy', 'normal', 'hard', 'normal'] as const;
// The 3v3 that must start an ultimate: seeds and tiers pinned for that alone (see its test).
const ULTIMATE_SEEDS = [101, 102, 103, 104, 105, 106];
const ULTIMATE_TIERS = ['hard', 'hard', 'hard', 'hard', 'hard', 'hard'] as const;

/** Hargrim and two Quillons on each team. */
function config3v3(): MatchConfig {
  return {
    teamSize: 3,
    players: [
      { championId: 'hargrim', team: 'A' },
      { championId: 'quillon', team: 'A' },
      { championId: 'quillon', team: 'A' },
      { championId: 'hargrim', team: 'B' },
      { championId: 'quillon', team: 'B' },
      { championId: 'quillon', team: 'B' },
    ],
  };
}


describe.each(KIT_SETS)('headless matches of bots with $name', (set) => {
  it('a 2v2 of four bots on two kits ends with a death from a cast within 3600 ticks', () => {
    const run = createRun(SEEDS, TIERS, 7, { config: configMirror(), kits: set.kits() });
    const played = play(set, run);
    expect(played.killed, played.summary).toBe(true);
    played.state.champions.forEach((c, id) => {
      expect(played.started[id], `champion ${id} started no cast: ${played.summary}`).toBeGreaterThan(0);
    });
    expect(
      played.exStarted.some((n) => n > 0),
      `no EX cast: ${played.summary}`,
    ).toBe(true);
    expect(played.state.tick).toBe(TICKS);
    expect(played.tally.blockedEscapes, played.summary).toBe(0);
    expectNoStall(played);
  }, 30_000);

  // The 2v2 above ends its fights by tick 700 with the energy bar at 75 at most (the energy of a
  // champion comes from damage, and four champions die quickly), so the ultimate never fires in it:
  // 9000 matches of that mirror on the shipped kits (seeds 4 to 12003 in groups of four, three tier
  // sets, each stopped when one champion was left) gave no F cast. A 3v3 (Hargrim and two Quillons
  // a side) lasts longer and its bar reaches 100. These seeds and tiers are pinned for this
  // criterion alone; the death run above keeps its seeds.
  //
  // A declared start edit (batch #134 decision 4, the precedent of the Reaper's Dance run below):
  // every champion starts at 75 energy. Since the bots dodge (#137) the hard bots land fewer hits,
  // and no seed set tried (101 to 106 among them) reached an F by landing hits alone, in either
  // kit set. At 75 the energy reserve is what is tested: four (test kits) or five (shipped kits)
  // of six champions press F, and with the reserve dropped none does, since they spend the 25 of
  // an EX press first.
  it('a 3v3 of six bots on two kits starts an ultimate within 3600 ticks', () => {
    const config = config3v3();
    const run = createRun(ULTIMATE_SEEDS, ULTIMATE_TIERS, 7, { config, kits: set.kits() });
    for (const champion of run.state.champions) champion.energy = 75;
    const played = play(set, run);
    expect(
      played.ultimates.some((n) => n > 0),
      `no F cast: ${played.summary}`,
    ).toBe(true);
    expect(played.state.tick).toBe(TICKS);
    expect(played.tally.blockedEscapes, played.summary).toBe(0);
    expectNoStall(played);
  }, 30_000);
});

// Free play of the same 3v3 on the shipped kits with no start edit, seeds 768 to 773 (#146; #213
// moved 648 to 653 to 738; #222 moved 738 to 768, since the deadlock reach moved the run and no
// window of six seeds from 600 to 767 displaced it). On tick 366 champion 2's Skip ends 0.12 m from
// the standing landing (-5.7349, 3.6860 to -5.6317, 3.6332): a champion ahead of it in the step's turn
// order walked first, and the teleport then pushed champion 2's end out of where that champion now
// stands, which the oracle's own clone does not see. The
// oracle models the walks of the champions ahead. The seeds are pinned for that alone: a miss
// after a change to the bots, the sim or the Node version is governed by batch #53 decision 8.3.
describe('a headless 3v3 free play on the three shipped kits, seeds 768 to 773', () => {
  const set = KIT_SETS[1] as KitSet;
  const DISPLACED_SEEDS = [768, 769, 770, 771, 772, 773];

  it('every escape teleport passes the oracle, one displaced by a champion ahead of it in turn order', () => {
    const run = createRun(DISPLACED_SEEDS, ULTIMATE_TIERS, 7, { config: config3v3(), kits: set.kits() });
    const played = play(set, run);
    expect(played.state.tick).toBe(TICKS);
    expect(played.tally.blockedEscapes, played.summary).toBe(0);
    expect(played.displaced, played.summary).toBeGreaterThanOrEqual(1);
    expectNoStall(played);
  }, 30_000);
});

describe('a headless match with Skerrow on the three shipped kits', () => {
  const set = KIT_SETS[1] as KitSet;
  const NORMAL = ['normal', 'normal', 'normal', 'normal'] as const;

  // Free play with no match flow: one team has no champion left by tick 3600 (a round is 5400 ticks
  // in match flow, which would decide the same way). Pinned seeds: a miss after a change to the
  // bots, the sim or the Node version is governed by batch #53 decision 8.3.
  it('Skerrow and Quillon against Hargrim and Quillon: a team is eliminated by tick 3600', () => {
    const run = createRun(SEEDS, NORMAL, 7, { config: configSkerrow(), kits: set.kits() });
    const played = play(set, run);
    expect(played.eliminatedAt, played.summary).toBeGreaterThan(0);
    expect(played.eliminatedAt, played.summary).toBeLessThanOrEqual(TICKS);
    expect(played.firstLunge, `Skerrow started no Lunge: ${played.summary}`).toBeGreaterThanOrEqual(0);
    expect(played.tally.blockedEscapes, played.summary).toBe(0);
    expect(played.state.tick).toBe(TICKS);
    expectNoStall(played);
  }, 30_000);

  // The same match with a start edit that makes Reaper's Dance reachable: Skerrow at 100 energy and
  // both enemies at 40 health, the damage F does, so the hold lets it go. It runs the whole play
  // loop, so the oracle's Skerrow F row (the hold, the band, the clear shot, the gates) runs on a
  // real press. One run: a miss after a change to the bots, the sim or the Node version is governed
  // by batch #53 decision 8.3; the fallback is Skerrow against a Quillon at 40 health, the other
  // two champions dead, 9 m apart.
  it("Skerrow starts Reaper's Dance at a target at 40 health, and no escape teleport is blocked", () => {
    const run = createRun(SEEDS, NORMAL, 7, { config: configSkerrow(), kits: set.kits() });
    const skerrow = run.state.champions[0] as ChampionState;
    skerrow.energy = 100;
    for (const id of [2, 3]) (run.state.champions[id] as ChampionState).health = 40;
    const played = play(set, run);
    expect(played.ultimates[0], played.summary).toBeGreaterThan(0);
    // The teleport counted apart is Skerrow's own (champion 0): Reaper's Dance, not another's.
    expect(played.tally.others, played.summary).toBeGreaterThan(0);
    expect(played.otherTeleporters, played.summary).toEqual(Array(played.tally.others).fill(0));
    expect(played.tally.escapes, played.summary).toBe(2);
    expect(played.tally.blockedEscapes, played.summary).toBe(0);
    expect(played.state.tick).toBe(TICKS);
    expectNoStall(played);
  }, 30_000);
});

describe('a headless match with Lumeth on the four shipped kits', () => {
  const NORMAL = ['normal', 'normal', 'normal', 'normal'] as const;

  // Free play, 3600 ticks, pinned seeds: a miss after a change to the bots, the sim or the Node
  // version is governed by batch #53 decision 8.3. Her ally presses (heals, the shield, Dawnbloom)
  // pass through the ally rows of the oracle, and a press that has no row or no ally fails the run.
  it('Hargrim and Lumeth against Hargrim and Quillon: every press passes the oracle', () => {
    const run = createRun(SEEDS, NORMAL, 7, { config: configLumeth(), kits: LUMETH_SET.kits() });
    const played = play(LUMETH_SET, run);
    expect(played.eliminatedAt, played.summary).toBeGreaterThan(0);
    expect(played.slots['lumeth:M1'], `Lumeth started no M1: ${played.summary}`).toBeGreaterThan(0);
    expect(played.tally.blockedEscapes, played.summary).toBe(0);
    expect(played.state.tick).toBe(TICKS);
    expectNoStall(played);
  }, 30_000);

  // The same match with a declared start edit: the enemy Hargrim stands 2 m east of Lumeth on tick
  // 0, so her trigger (3 m) holds at once and Lantern Burst is pressed through the oracle's escape
  // row. In the unedited run above she is never that close to anyone with E ready.
  it('Lumeth presses Lantern Burst at a Hargrim 2 m away on tick 0', () => {
    const run = createRun(SEEDS, NORMAL, 7, { config: configLumeth(), kits: LUMETH_SET.kits() });
    const lumeth = run.state.champions[1] as ChampionState;
    const hargrim = run.state.champions[2] as ChampionState;
    hargrim.x = lumeth.x + 2;
    hargrim.y = lumeth.y;
    const played = play(LUMETH_SET, run);
    expect(played.slots['lumeth:E'], `Lumeth started no Lantern Burst: ${played.summary}`).toBeGreaterThan(0);
    expect(played.tally.blockedEscapes, played.summary).toBe(0);
    expect(played.state.tick).toBe(TICKS);
    expectNoStall(played);
  }, 30_000);

  // The same edit with Lantern Burst cooling down: Glide is her only escape, and the oracle checks
  // its landing (the first of five whose dash path is clear), the aim and the dash the sim starts.
  it('Lumeth glides away from a Hargrim 2 m off with Lantern Burst cooling down', () => {
    const run = createRun(SEEDS, NORMAL, 7, { config: configLumeth(), kits: LUMETH_SET.kits() });
    const lumeth = run.state.champions[1] as ChampionState;
    const hargrim = run.state.champions[2] as ChampionState;
    hargrim.x = lumeth.x + 2;
    hargrim.y = lumeth.y;
    lumeth.cooldowns[SLOTS.indexOf('E')] = 600;
    const played = play(LUMETH_SET, run);
    expect(played.glides, `Lumeth started no Glide: ${played.summary}`).toBeGreaterThan(0);
    expect(played.tally.blockedEscapes, played.summary).toBe(0);
    expect(played.state.tick).toBe(TICKS);
    expectNoStall(played);
  }, 30_000);
});

// The run presses only some slots, so a wrong row of a table could go unseen. This reads the
// kit files and works every row out again, by the rule of docs/architecture/bots.md (the end of
// the first effect that reaches an enemy) written here by hand for the shapes these kits use.
describe('the band and clearance tables of the four shipped kits', () => {
  const set = KIT_SETS[1] as KitSet;
  const kits = rosterKits();
  const slotOf = (id: string, key: string): AbilitySpec => {
    const kit = kits.find((k) => k.id === id) as KitDef;
    const [slot, variant] = key.split(':') as [Slot, string | undefined];
    const base = kit.slots[slot];
    return variant === 'ex' ? (base.ex as AbilitySpec) : base;
  };
  const projectile = (spec: AbilitySpec) => {
    const effect = spec.effects[0];
    if (effect === undefined || effect.type !== 'projectile') throw new Error('not a projectile');
    return effect;
  };

  // The keys the oracle asks no line of sight and no clear shot of (#186): every ability, base or EX
  // variant of an EX slot, whose first top-level effect is a melee arc. The EX Lunge and Reaper's
  // Dance start with a dash and a teleport, so they are not among them.
  it('has the melee keys of the nine shipped kits: the abilities whose first effect is a melee arc', () => {
    const found = new Set<string>();
    for (const kit of nineKits()) {
      for (const slot of SLOTS) {
        const spec = kit.slots[slot];
        if (spec.effects[0]?.type === 'meleeArc') found.add(`${kit.id}:${slot}`);
        if (kit.ex.includes(slot) && spec.ex?.effects[0]?.type === 'meleeArc') found.add(`${kit.id}:${slot}:ex`);
      }
    }
    expect([...found].sort()).toEqual(['durnhal:M1', 'hargrim:M1', 'skerrow:E', 'skerrow:E:ex', 'skerrow:M1']);
    expect(MELEE).toEqual(found);
  });

  it('has the reach and the shot width of every Quillon bolt', () => {
    for (const key of ['M1', 'M2', 'M2:ex', 'Q', 'E', 'E:ex', 'F']) {
      const bolt = projectile(slotOf('quillon', key));
      // The speed is multiplied by the lifetime first: 22 x 38 / 60, not 22 x (38 / 60).
      const reach = { min: 0, max: (bolt.speed * bolt.lifetimeTicks) / 60 };
      // Snare Orb is an opener: the kit band less the margin, and a target walking toward her.
      expect(set.bands[`quillon:${key}`], key).toEqual(
        key === 'Q' ? { ...reach, motion: 'closing' } : reach,
      );
      expect(set.clearances[`quillon:${key}`], key).toBe(bolt.radius);
    }
  });

  it('has the reach and the shot width of every Hargrim ability that is pressed', () => {
    const arc = slotOf('hargrim', 'M1').effects[0];
    if (arc === undefined || arc.type !== 'meleeArc') throw new Error('no arc');
    expect(set.bands['hargrim:M1']).toEqual({ min: 0, max: arc.radius + 0.5 });
    for (const key of ['M2', 'M2:ex']) {
      const area = slotOf('hargrim', key).effects[0];
      if (area === undefined || area.type !== 'area' || area.placement.type !== 'ahead') {
        throw new Error('no area ahead');
      }
      expect(set.bands[`hargrim:${key}`], key).toEqual({
        min: 0,
        max: area.placement.distance + area.radius + 0.5,
      });
    }
    const dash = slotOf('hargrim', 'SPACE:ex').effects[0];
    if (dash === undefined || dash.type !== 'dash') throw new Error('no dash');
    const burst = dash.then[0];
    if (burst === undefined || burst.type !== 'area') throw new Error('no burst');
    const burstReach = dash.distance + burst.radius + 0.5;
    expect(set.bands['hargrim:SPACE:ex']).toEqual({ min: 0, max: burstReach });
    const hook = projectile(slotOf('hargrim', 'E'));
    // Chain Hook is an opener: the roster's literal 4 to 7 m, with no margin, at a target walking
    // away. It lies inside the kit band less the margin, so it only restricts the press.
    expect(set.bands['hargrim:E']).toEqual({ min: 4, max: 7, margin: 0, motion: 'away' });
    expect(7).toBeLessThanOrEqual((hook.speed * hook.lifetimeTicks) / 60 - 1);
    expect(set.clearances['hargrim:E']).toBe(hook.radius);
    // Rush is the base dash: [D - 1, D] with no margin, a dash that a root skips.
    const rush = slotOf('hargrim', 'SPACE').effects[0];
    if (rush === undefined || rush.type !== 'dash') throw new Error('no dash');
    expect(set.bands['hargrim:SPACE']).toEqual({ min: rush.distance - 1, max: rush.distance, margin: 0 });
    expect(set.clearances['hargrim:SPACE']).toBe(0.5);
    const ultimate = slotOf('hargrim', 'F').effects[0];
    if (ultimate === undefined || ultimate.type !== 'dash') throw new Error('no dash');
    const slam = ultimate.then[0];
    if (slam === undefined || slam.type !== 'area') throw new Error('no slam');
    expect(set.bands['hargrim:F']).toEqual({ min: 0, max: ultimate.distance + slam.radius + 0.5 });
  });

  it('has the reach, the width, the Lunge band and the hold of every Skerrow ability', () => {
    const shipped = KIT_SETS[1] as KitSet;
    const arcOf = (spec: AbilitySpec) => {
      const effect = spec.effects[0];
      if (effect === undefined || effect.type !== 'meleeArc') throw new Error('no arc');
      return effect;
    };
    expect(shipped.bands['skerrow:M1']).toEqual({ min: 0, max: arcOf(slotOf('skerrow', 'M1')).radius + 0.5 });
    for (const key of ['E', 'E:ex']) {
      expect(shipped.bands[`skerrow:${key}`], key).toEqual({
        min: 0,
        max: arcOf(slotOf('skerrow', key)).radius + 0.5,
      });
    }
    for (const key of ['M2', 'Q']) {
      const bolt = projectile(slotOf('skerrow', key));
      // Quiet Dart is an opener: the kit band less the margin, at a target with an escape ready.
      const reach = { min: 0, max: (bolt.speed * bolt.lifetimeTicks) / 60 };
      expect(shipped.bands[`skerrow:${key}`], key).toEqual(
        key === 'Q' ? { ...reach, needs: 'escapeReady' } : reach,
      );
      expect(shipped.clearances[`skerrow:${key}`], key).toBe(bolt.radius);
    }
    // Lunge: the base dash gives [D - 1, D] with no margin; the EX dash its distance plus its arc.
    const lunge = slotOf('skerrow', 'SPACE').effects[0];
    if (lunge === undefined || lunge.type !== 'dash') throw new Error('no dash');
    expect(shipped.bands['skerrow:SPACE']).toEqual({ min: lunge.distance - 1, max: lunge.distance, margin: 0 });
    const exLunge = slotOf('skerrow', 'SPACE:ex').effects[0];
    if (exLunge === undefined || exLunge.type !== 'dash') throw new Error('no dash');
    const exArc = exLunge.then[0];
    if (exArc === undefined || exArc.type !== 'meleeArc') throw new Error('no arc');
    expect(shipped.bands['skerrow:SPACE:ex']).toEqual({ min: 0, max: exLunge.distance + exArc.radius + 0.5 });
    // Lunge away, base and EX (#475): the oracle's rows carry the two dash distances.
    expect(ESCAPES['skerrow:SPACE']?.dash).toBe(lunge.distance);
    expect(ESCAPES['skerrow:SPACE:ex']?.dash).toBe(exLunge.distance);
    // Reaper's Dance: the teleport plus its arc; held for a target at or below the damage it does.
    const [jump, reap] = slotOf('skerrow', 'F').effects;
    if (jump === undefined || jump.type !== 'teleport') throw new Error('no teleport');
    if (reap === undefined || reap.type !== 'meleeArc') throw new Error('no arc');
    expect(shipped.bands['skerrow:F']).toEqual({ min: 0, max: jump.range + reap.radius + 0.5 });
    const damage = reap.effects.find((e) => e.type === 'damage');
    expect(damage?.type === 'damage' && damage.amount).toBe(HELD['skerrow:F']);
    // Vanish Step: a teleport the oracle finds a landing for.
    const vanish = slotOf('skerrow', 'R').effects[0];
    if (vanish === undefined || vanish.type !== 'teleport') throw new Error('no teleport');
    expect(ESCAPES['skerrow:R']?.teleport).toBe(vanish.range);
    expect(vanish.fixed).toBe(false);
    const skip = slotOf('quillon', 'SPACE').effects[0];
    if (skip === undefined || skip.type !== 'teleport') throw new Error('no teleport');
    expect(ESCAPES['quillon:SPACE']?.teleport).toBe(skip.range);
    expect(ESCAPES['quillon:R']?.after?.teleport).toBe(skip.range);
  });
  it('has the reach, the width, the opener condition and the escape of every Lumeth ability that is pressed', () => {
    const shipped = KIT_SETS[1] as KitSet;
    const bolt = projectile(slotOf('lumeth', 'M1'));
    expect(shipped.bands['lumeth:M1']).toEqual({ min: 0, max: (bolt.speed * bolt.lifetimeTicks) / 60 });
    expect(shipped.clearances['lumeth:M1']).toBe(bolt.radius);
    // Binding Sigil: the area at the aim, range plus radius plus 0.5, at a target beside an ally.
    const sigil = slotOf('lumeth', 'Q').effects[0];
    if (sigil === undefined || sigil.type !== 'area' || sigil.placement.type !== 'aim') {
      throw new Error('no area at the aim');
    }
    expect(shipped.bands['lumeth:Q']).toEqual({
      min: 0,
      max: sigil.placement.range + sigil.radius + 0.5,
      needs: 'nearAlly',
    });
    expect(shipped.clearances['lumeth:Q']).toBe(0.5);
    // Lantern Burst: an area around her; the trigger of the oracle is her 3 m.
    const burst = slotOf('lumeth', 'E').effects[0];
    if (burst === undefined || burst.type !== 'area') throw new Error('no area');
    expect(shipped.bands['lumeth:E']).toEqual({ min: 0, max: burst.radius + 0.5 });
    expect(ESCAPES['lumeth:E']).toEqual({ slot: 'E', teleport: null, after: null });
    expect(WITHIN['lumeth']).toBe(3);
    // Glide: the dash of the row is the kit's, and it goes after Lantern Burst.
    const glide = slotOf('lumeth', 'SPACE').effects[0];
    if (glide === undefined || glide.type !== 'dash') throw new Error('no dash');
    expect(ESCAPES['lumeth:SPACE']).toEqual({
      slot: 'SPACE',
      teleport: null,
      dash: glide.distance,
      after: { slot: 'E', teleport: null },
    });
    // Soothing Surge, Aegis Veil and Dawnbloom reach allies only: no enemy band, whatever else the
    // kit lists (Dawnbloom's slow on enemies is no reason to press it).
    for (const key of ['M2', 'M2:ex', 'R', 'R:ex', 'F']) {
      expect(shipped.bands[`lumeth:${key}`], key).toBeUndefined();
    }
  });

  it('has the reach, the need, the width and the speed of every Lumeth ally row', () => {
    const shipped = KIT_SETS[1] as KitSet;
    // What a slot does to allies: the allyEffects of its bolt, or the effects of its area on allies.
    const toAllies = (slot: Slot) => {
      const first = slotOf('lumeth', slot).effects[0];
      if (first === undefined) throw new Error('no effect');
      if (first.type === 'projectile') {
        return { bolt: first, area: undefined, effects: first.allyEffects ?? [] };
      }
      if (first.type === 'area' && first.targets === 'allies') {
        return { bolt: undefined, area: first, effects: first.effects };
      }
      throw new Error('reaches no ally');
    };
    const given = (effects: readonly { type: string; amount?: number; absorb?: number }[]) => {
      const heals = effects.flatMap((e) => (e.type === 'heal' ? [e.amount ?? 0] : []));
      const shields = effects.flatMap((e) => (e.type === 'shield' ? [e.absorb ?? 0] : []));
      return heals.length > 0 ? heals.reduce((a, b) => a + b, 0) : shields.reduce((a, b) => a + b, 0);
    };
    expect(Object.keys(shipped.allies).sort()).toEqual(['lumeth:F', 'lumeth:M1', 'lumeth:M2', 'lumeth:R']);
    for (const slot of ['M1', 'M2', 'R', 'F'] as const) {
      const { bolt, area, effects } = toAllies(slot);
      const row = shipped.allies[`lumeth:${slot}`] as AllyRow;
      expect(row.bolt, slot).toBe(bolt !== undefined);
      // A bolt reaches speed times lifetime over 60 (multiplied first), an area its radius plus 0.5.
      expect(row.reach, slot).toBe(
        bolt !== undefined ? (bolt.speed * bolt.lifetimeTicks) / 60 : (area?.radius ?? NaN) + 0.5,
      );
      expect(row.need, slot).toBe(given(effects));
      // A row whose need is a heal reads the ally's recoverable band (#463); a shield's does not.
      expect(row.heals, slot).toBe(effects.some((e) => e.type === 'heal'));
      expect(row.clearance, slot).toBe(bolt !== undefined ? bolt.radius : 0);
      expect(row.speed, slot).toBe(bolt !== undefined ? bolt.speed : 0);
    }
    // The numbers of the roster and of the sub-plan: needs 10, 14, 30 and 30; reaches 12 (11 with
    // the margin), 10.133 (9.133), and 5.5 (4.5); clearances 0.35 and 0.5.
    expect(shipped.allies['lumeth:M1']).toMatchObject({ need: 10, reach: 12, clearance: 0.35 });
    expect(shipped.allies['lumeth:M2']).toMatchObject({ need: 14, clearance: 0.5 });
    expect(shipped.allies['lumeth:R']).toMatchObject({ need: 30, reach: 5.5 });
    expect(shipped.allies['lumeth:F']).toMatchObject({ need: 30, reach: 5.5 });
    // Her M1 is also pressed at an enemy, so it keeps its band beside its ally row.
    expect(shipped.bands['lumeth:M1']).toBeDefined();
  });
});

// The two new kits, worked out again from ondrel.json and brimwick.json by the rule of bots.md for
// the shapes they use: a bolt reaches speed times lifetime over 60 (multiplied first), an area at the
// aim its range plus its radius plus 0.5, an area around the champion its radius plus 0.5, and the
// first effect that reaches an enemy sets the band (the shield of Reed Screen reaches nobody).
describe('the band and clearance tables of Ondrel and Brimwick', () => {
  const kits = sixKits();
  const slotOf = (id: string, key: string): AbilitySpec => {
    const kit = kits.find((k) => k.id === id) as KitDef;
    const [slot, variant] = key.split(':') as [Slot, string | undefined];
    const base = kit.slots[slot];
    return variant === 'ex' ? (base.ex as AbilitySpec) : base;
  };
  const bolt = (id: string, key: string) => {
    const effect = slotOf(id, key).effects[0];
    if (effect === undefined || effect.type !== 'projectile') throw new Error(`${id} ${key} is no bolt`);
    return effect;
  };
  const area = (id: string, key: string, index = 0) => {
    const effect = slotOf(id, key).effects[index];
    if (effect === undefined || effect.type !== 'area') throw new Error(`${id} ${key} has no area`);
    return effect;
  };
  /** The reach of an area: at the aim its range plus its radius, around the champion its radius, plus 0.5. */
  const areaReach = (id: string, key: string, index = 0) => {
    const effect = area(id, key, index);
    const range = effect.placement.type === 'aim' ? effect.placement.range : 0;
    return { reach: range + effect.radius + 0.5, aim: effect.placement.type === 'aim' };
  };

  it('has the reach and the shot width of every Ondrel ability that is pressed', () => {
    const shipped = SIX_SET;
    expect(shipped.bands['ondrel:M1']).toEqual({ min: 0, max: (bolt('ondrel', 'M1').speed * bolt('ondrel', 'M1').lifetimeTicks) / 60 });
    expect(shipped.clearances['ondrel:M1']).toBe(bolt('ondrel', 'M1').radius);
    // The Mire and Drowned Ground are areas at the aim, Reed Fence, Reed Step and Reed Screen areas
    // around her: the clearance of an area is her own body, 0.5.
    for (const key of ['M2', 'M2:ex', 'F']) {
      expect(areaReach('ondrel', key).aim, key).toBe(true);
      expect(shipped.bands[`ondrel:${key}`], key).toEqual({ min: 0, max: areaReach('ondrel', key).reach });
      expect(shipped.clearances[`ondrel:${key}`], key).toBe(0.5);
    }
    // Reed Fence is the first area, the burst of its two; Reed Step's area comes after its dash.
    expect(shipped.bands['ondrel:Q']).toEqual({ min: 0, max: areaReach('ondrel', 'Q').reach });
    expect(shipped.bands['ondrel:SPACE']).toEqual({ min: 0, max: areaReach('ondrel', 'SPACE', 1).reach });
    // Reed Screen: the shield reaches nobody, so the band is its area's.
    expect(slotOf('ondrel', 'R').effects[0]?.type).toBe('shield');
    expect(shipped.bands['ondrel:R']).toEqual({ min: 0, max: areaReach('ondrel', 'R', 1).reach });
    for (const key of ['Q', 'SPACE', 'R']) expect(shipped.clearances[`ondrel:${key}`], key).toBe(0.5);
    // Undertow is an opener on a target walking away: the kit band less the margin, EX without the condition.
    for (const key of ['E', 'E:ex']) {
      const undertow = bolt('ondrel', key);
      const reach = { min: 0, max: (undertow.speed * undertow.lifetimeTicks) / 60 };
      expect(shipped.bands[`ondrel:${key}`], key).toEqual(key === 'E' ? { ...reach, motion: 'away' } : reach);
      expect(shipped.clearances[`ondrel:${key}`], key).toBe(undertow.radius);
    }
  });

  it('has the reach, the shot width, the opener condition and the hold of every Brimwick ability', () => {
    const shipped = SIX_SET;
    for (const key of ['M1', 'Q', 'E', 'E:ex', 'F']) {
      const b = bolt('brimwick', key);
      const reach = { min: 0, max: (b.speed * b.lifetimeTicks) / 60 };
      // Flash Powder is an opener: the kit band less the margin, at a target walking toward her.
      expect(shipped.bands[`brimwick:${key}`], key).toEqual(key === 'Q' ? { ...reach, motion: 'closing' } : reach);
      expect(shipped.clearances[`brimwick:${key}`], key).toBe(b.radius);
    }
    for (const key of ['M2', 'M2:ex', 'R']) {
      expect(shipped.bands[`brimwick:${key}`], key).toEqual({ min: 0, max: areaReach('brimwick', key).reach });
      expect(shipped.clearances[`brimwick:${key}`], key).toBe(0.5);
    }
    // Flare Step reaches nobody: no band, only its escape row. Grand Finale is held for the damage it does.
    expect(shipped.bands['brimwick:SPACE']).toBeUndefined();
    const damage = bolt('brimwick', 'F').effects.find((e) => e.type === 'damage');
    expect(damage?.type === 'damage' && damage.amount).toBe(HELD['brimwick:F']);
    // Drowned Ground is not held: its damage reads one pulse of five.
    expect(HELD['ondrel:F']).toBeUndefined();
  });

  it('has the escape rows of Reed Step, Reed Screen, Flare Step and Smoke Pot, from the kit literals', () => {
    const reedStep = slotOf('ondrel', 'SPACE').effects[0];
    if (reedStep === undefined || reedStep.type !== 'dash') throw new Error('no dash');
    expect(ESCAPES['ondrel:SPACE']).toEqual({ slot: 'SPACE', teleport: null, dash: reedStep.distance, after: null });
    expect(ESCAPES['ondrel:R']).toEqual({
      slot: 'R',
      teleport: null,
      after: { slot: 'SPACE', teleport: null, dash: reedStep.distance },
    });
    const flare = slotOf('brimwick', 'SPACE').effects[0];
    if (flare === undefined || flare.type !== 'teleport') throw new Error('no teleport');
    expect(flare.fixed).toBe(false);
    expect(ESCAPES['brimwick:SPACE']).toEqual({ slot: 'SPACE', teleport: flare.range, after: null });
    expect(ESCAPES['brimwick:R']).toEqual({
      slot: 'R',
      teleport: null,
      after: { slot: 'SPACE', teleport: flare.range },
    });
    // Reed Step is a dash, which a root skips and an escape think holds; Flare Step is not.
    expect(slotOf('ondrel', 'SPACE').effects[0]?.type).toBe('dash');
  });

  it('has the trigger of the common kind: rangeMin 5 and 7 of the roster, and no trigger of their own', () => {
    expect(RANGE_MIN['ondrel']).toBe(5);
    expect(RANGE_MIN['brimwick']).toBe(7);
    expect(WITHIN['ondrel']).toBeUndefined();
    expect(WITHIN['brimwick']).toBeUndefined();
  });
});

// Durnhal's kit (#211), worked out again from durnhal.json by the same rules: the M1 arc reaches its
// radius plus 0.5, an area ahead of him its distance plus its radius plus 0.5, one around him its
// radius plus 0.5, a bolt speed times lifetime over 60 (multiplied first).
describe('the band and clearance tables of Durnhal', () => {
  const kits = sevenKits();
  const kit = kits.find((k) => k.id === 'durnhal') as KitDef;
  const slotOf = (key: string): AbilitySpec => {
    const [slot, variant] = key.split(':') as [Slot, string | undefined];
    const base = kit.slots[slot];
    return variant === 'ex' ? (base.ex as AbilitySpec) : base;
  };
  const area = (key: string, index = 0) => {
    const effect = slotOf(key).effects[index];
    if (effect === undefined || effect.type !== 'area') throw new Error(`${key} has no area`);
    return effect;
  };

  it('has the reach and the shot width of every Durnhal ability that is pressed', () => {
    const shipped = SEVEN_SET;
    const arc = slotOf('M1').effects[0];
    if (arc === undefined || arc.type !== 'meleeArc') throw new Error('M1 is no arc');
    expect(shipped.bands['durnhal:M1']).toEqual({ min: 0, max: arc.radius + 0.5 });
    for (const key of ['M2', 'M2:ex']) {
      const placement = area(key).placement;
      const ahead = placement.type === 'ahead' ? placement.distance : 0;
      expect(shipped.bands[`durnhal:${key}`], key).toEqual({ min: 0, max: ahead + area(key).radius + 0.5 });
    }
    expect(shipped.bands['durnhal:Q']).toEqual({ min: 0, max: area('Q').radius + 0.5 });
    expect(shipped.bands['durnhal:F']).toEqual({ min: 0, max: area('F').radius + 0.5 });
    // Breaker Throw is an opener on a target walking away; its EX variant has no condition.
    for (const key of ['E', 'E:ex']) {
      const bolt = slotOf(key).effects[0];
      if (bolt === undefined || bolt.type !== 'projectile') throw new Error(`${key} is no bolt`);
      const reach = { min: 0, max: (bolt.speed * bolt.lifetimeTicks) / 60 };
      expect(shipped.bands[`durnhal:${key}`], key).toEqual(key === 'E' ? { ...reach, motion: 'away' } : reach);
      expect(shipped.clearances[`durnhal:${key}`], key).toBe(bolt.radius);
    }
    for (const key of ['M1', 'M2', 'M2:ex', 'Q', 'F']) {
      expect(shipped.clearances[`durnhal:${key}`], key).toBe(0.5);
    }
    // Bulwark Charge is an escape only (no band, only its escape row) and Aegis Line is a shield on
    // allies (reaches no enemy): neither has a band.
    expect(shipped.bands['durnhal:SPACE']).toBeUndefined();
    expect(shipped.bands['durnhal:R']).toBeUndefined();
    expect(slotOf('R').effects[0]?.type).toBe('area');
    expect(area('R').targets).toBe('allies');
    // Last Bastion is not held: its damage is one area of 30, which the run presses at 100 energy.
    expect(HELD['durnhal:F']).toBeUndefined();
  });

  it('has the escape rows of Bulwark Charge and Aegis Line, from the kit literals', () => {
    const charge = slotOf('SPACE').effects[0];
    if (charge === undefined || charge.type !== 'dash') throw new Error('no dash');
    expect(ESCAPES['durnhal:SPACE']).toEqual({ slot: 'SPACE', teleport: null, dash: charge.distance, after: null });
    expect(ESCAPES['durnhal:R']).toEqual({
      slot: 'R',
      teleport: null,
      after: { slot: 'SPACE', teleport: null, dash: charge.distance },
    });
  });

  it('has the trigger of the common kind: rangeMin 0 (he never kites), and no trigger of his own', () => {
    expect(RANGE_MIN['durnhal']).toBe(0);
    expect(WITHIN['durnhal']).toBeUndefined();
  });
});

// Wrenna's kit (#281), worked out again from wrenna.json by the same rules: a bolt reaches speed
// times lifetime over 60 (multiplied first), the Rain of Arrows (an area at the aim) its range plus
// its radius plus 0.5. Tumble is a dash and Fade Step a counter spend and a shield: neither reaches
// an enemy, so neither has a band, only an escape row.
describe('the band and clearance tables of Wrenna', () => {
  const kits = eightKits();
  const kit = kits.find((k) => k.id === 'wrenna') as KitDef;
  const slotOf = (key: string): AbilitySpec => {
    const [slot, variant] = key.split(':') as [Slot, string | undefined];
    const base = kit.slots[slot];
    return variant === 'ex' ? (base.ex as AbilitySpec) : base;
  };
  const bolt = (key: string) => {
    const effect = slotOf(key).effects[0];
    if (effect === undefined || effect.type !== 'projectile') throw new Error(`${key} is no bolt`);
    return effect;
  };

  it('has the reach and the shot width of every Wrenna bolt, and the opener condition of Pinning Shot', () => {
    const shipped = EIGHT_SET;
    for (const key of ['M1', 'M2', 'M2:ex', 'Q', 'E', 'E:ex']) {
      const reach = { min: 0, max: (bolt(key).speed * bolt(key).lifetimeTicks) / 60 };
      expect(shipped.bands[`wrenna:${key}`], key).toEqual(key === 'Q' ? { ...reach, motion: 'closing' } : reach);
      expect(shipped.clearances[`wrenna:${key}`], key).toBe(bolt(key).radius);
    }
  });

  it('has the reach of the Rain of Arrows: the area at the aim, range 13 plus radius 3 plus 0.5', () => {
    const rain = slotOf('F').effects[0];
    if (rain === undefined || rain.type !== 'area' || rain.placement.type !== 'aim') throw new Error('F is no aim area');
    expect(EIGHT_SET.bands['wrenna:F']).toEqual({ min: 0, max: rain.placement.range + rain.radius + 0.5 });
    expect(EIGHT_SET.clearances['wrenna:F']).toBe(0.5);
    // Held for nobody: its damage is an area of 12 a pulse, pressed at 100 energy.
    expect(HELD['wrenna:F']).toBeUndefined();
  });

  it('has no band for Tumble and Fade Step, and the escape rows from the kit literals', () => {
    expect(EIGHT_SET.bands['wrenna:SPACE']).toBeUndefined();
    expect(EIGHT_SET.bands['wrenna:R']).toBeUndefined();
    const tumble = slotOf('SPACE').effects[0];
    if (tumble === undefined || tumble.type !== 'dash') throw new Error('no dash');
    expect(ESCAPES['wrenna:SPACE']).toEqual({ slot: 'SPACE', teleport: null, dash: tumble.distance, after: null });
    expect(ESCAPES['wrenna:R']).toEqual({
      slot: 'R',
      teleport: null,
      after: { slot: 'SPACE', teleport: null, dash: tumble.distance },
    });
  });

  it('has the trigger of the common kind: rangeMin 10, and no trigger of her own', () => {
    expect(RANGE_MIN['wrenna']).toBe(10);
    expect(WITHIN['wrenna']).toBeUndefined();
  });

  it('is not a melee kit: no key of hers is in MELEE', () => {
    expect([...MELEE].filter((key) => key.startsWith('wrenna:'))).toEqual([]);
  });
});

// Ysmeer's kit (#307), worked out again from ysmeer.json by the same rules: a bolt reaches speed
// times lifetime over 60 (multiplied first) and its `endArea` adds nothing, the Falling Star and
// Supernova (areas at the aim) reach range plus radius plus 0.5, and Eclipse (an area around her)
// its radius plus 0.5. `fuseTicks` changes no band. Drift is a dash: it reaches nobody, so it has
// no band, only an escape row.
describe('the band and clearance tables of Ysmeer', () => {
  const kits = nineKits();
  const kit = kits.find((k) => k.id === 'ysmeer') as KitDef;
  const slotOf = (key: string): AbilitySpec => {
    const [slot, variant] = key.split(':') as [Slot, string | undefined];
    const base = kit.slots[slot];
    return variant === 'ex' ? (base.ex as AbilitySpec) : base;
  };
  const bolt = (key: string) => {
    const effect = slotOf(key).effects[0];
    if (effect === undefined || effect.type !== 'projectile') throw new Error(`${key} is no bolt`);
    return effect;
  };
  const area = (key: string) => {
    const effect = slotOf(key).effects[0];
    if (effect === undefined || effect.type !== 'area') throw new Error(`${key} is no area`);
    return effect;
  };

  it('has the reach and the shot width of every Ysmeer bolt, the end areas of Gravity Well and the Comet EX not counted', () => {
    for (const key of ['M1', 'Q', 'E', 'E:ex']) {
      const reach = { min: 0, max: (bolt(key).speed * bolt(key).lifetimeTicks) / 60 };
      expect(NINE_SET.bands[`ysmeer:${key}`], key).toEqual(reach);
      expect(NINE_SET.clearances[`ysmeer:${key}`], key).toBe(bolt(key).radius);
    }
    // Only Gravity Well and the Comet EX have an endArea key, and no bot reads it.
    expect(bolt('E').endArea).toBeUndefined();
    expect(bolt('E:ex').endArea).toBeDefined();
    expect(bolt('Q').endArea).toBeDefined();
  });

  it('has the reach of the fused areas at the aim (Falling Star, its EX and Supernova): range plus radius plus 0.5, the fuse not counted', () => {
    for (const key of ['M2', 'M2:ex', 'F']) {
      const spec = area(key);
      if (spec.placement.type !== 'aim') throw new Error(`${key} is no aim area`);
      expect(spec.fuseTicks, `${key} is fused`).toBeGreaterThan(0);
      expect(NINE_SET.bands[`ysmeer:${key}`], key).toEqual({ min: 0, max: spec.placement.range + spec.radius + 0.5 });
      expect(NINE_SET.clearances[`ysmeer:${key}`], key).toBe(0.5);
    }
    // Held for nobody: Supernova's fuse of 1.5 s is no answer to low health.
    expect(HELD['ysmeer:F']).toBeUndefined();
  });

  it('has the reach of Eclipse, the area around her: radius 3 plus 0.5', () => {
    const eclipse = area('R');
    if (eclipse.placement.type !== 'self') throw new Error('R is no self area');
    expect(NINE_SET.bands['ysmeer:R']).toEqual({ min: 0, max: eclipse.radius + 0.5 });
    expect(NINE_SET.clearances['ysmeer:R']).toBe(0.5);
  });

  it('has no band for Drift, and the escape rows from the kit literals', () => {
    expect(NINE_SET.bands['ysmeer:SPACE']).toBeUndefined();
    const drift = slotOf('SPACE').effects[0];
    if (drift === undefined || drift.type !== 'dash') throw new Error('no dash');
    expect(ESCAPES['ysmeer:SPACE']).toEqual({ slot: 'SPACE', teleport: null, dash: drift.distance, after: null });
    expect(ESCAPES['ysmeer:R']).toEqual({
      slot: 'R',
      teleport: null,
      after: { slot: 'SPACE', teleport: null, dash: drift.distance },
    });
  });

  it('has the trigger of the common kind: rangeMin 8, and no trigger of her own', () => {
    expect(RANGE_MIN['ysmeer']).toBe(8);
    expect(WITHIN['ysmeer']).toBeUndefined();
  });

  it('is not a melee kit: no key of hers is in MELEE', () => {
    expect([...MELEE].filter((key) => key.startsWith('ysmeer:'))).toEqual([]);
  });
});
