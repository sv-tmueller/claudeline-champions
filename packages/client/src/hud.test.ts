import {
  RING_SOURCE_ID,
  SLOTS,
  createMatch,
  parseArenaDef,
  type CastState,
  type GameState,
  type StatusInstance,
} from '@claudeline/sim';
import { describe, expect, it, vi } from 'vitest';
import arena01Json from '../../../data/test-arenas/arena01.json';
import { DEFAULT_BINDINGS } from './bindings';
import { Hud, type HudHandles } from './hud';
import { KILL_FEED_LINES, KILL_FEED_TICKS, createKillFeed, type KillFeed } from './kill-feed';
import type { SlotSource } from './hud-views';
import { fake, type Fake } from './test-fake';
import { TEST_KITS, HARGRIM_KIT, QUILLON_KIT } from './test-kits';

interface Rig {
  hud: Hud;
  state: GameState;
  feed: KillFeed;
  elements: {
    healthText: Fake;
    healthFill: Fake;
    energyFill: Fake;
    exMark: Fake;
    ultimateMark: Fake;
    shield: { root: Fake; fill: Fake };
    band: { root: Fake; fill: Fake };
    pips: { root: Fake; slots: Fake[] };
    slots: { icon: Fake; seconds: Fake; key: Fake; tipKey: Fake; exKey: Fake | null }[];
    score: Fake;
    timer: Fake;
    countdown: Fake;
    ring: { root: Fake; countdown: Fake; radius: Fake; distance: Fake };
    lines: { line: Fake; killer: Fake; victim: Fake }[];
  };
}

function rig(threeVThree = false, counterCap = 0): Rig {
  const state = createMatch(
    threeVThree
      ? {
          teamSize: 3,
          players: [
            { championId: 'hargrim', team: 'A' },
            { championId: 'quillon', team: 'A' },
            { championId: 'quillon', team: 'A' },
            { championId: 'hargrim', team: 'B' },
            { championId: 'quillon', team: 'B' },
            { championId: 'quillon', team: 'B' },
          ],
          roundsToWin: 3,
        }
      : {
          teamSize: 2,
          players: [
            { championId: 'hargrim', team: 'A' },
            { championId: 'quillon', team: 'A' },
            { championId: 'lumeth', team: 'B' },
            { championId: 'skerrow', team: 'B' },
          ],
          roundsToWin: 3,
        },
    parseArenaDef(arena01Json),
    1,
    counterCap > 0
      ? [{ ...HARGRIM_KIT, counter: { from: 'Q', cap: counterCap, windowTicks: 120 } }, QUILLON_KIT]
      : TEST_KITS,
  );
  const elements = {
    healthText: fake(),
    healthFill: fake(),
    energyFill: fake(),
    exMark: fake(),
    ultimateMark: fake(),
    shield: { root: fake(), fill: fake() },
    band: { root: fake(), fill: fake() },
    pips: { root: fake(), slots: Array.from({ length: counterCap }, () => fake()) },
    // The tooltip of every slot has its key; the kit of the rig has an EX line on Q and F.
    slots: SLOTS.map((slot) => ({
      icon: fake(),
      seconds: fake(),
      key: fake(),
      tipKey: fake(),
      exKey: slot === 'Q' || slot === 'F' ? fake() : null,
    })),
    score: fake(),
    timer: fake(),
    countdown: fake(),
    ring: { root: fake(), countdown: fake(), radius: fake(), distance: fake() },
    lines: Array.from({ length: KILL_FEED_LINES }, () => ({ line: fake(), killer: fake(), victim: fake() })),
  };
  const feed = createKillFeed();
  const handles: HudHandles = elements;
  const hud = new Hud(handles, state.champions, 0, feed, 3, counterCap);
  return { hud, state, feed, elements };
}

function allElements(elements: Rig['elements']): Fake[] {
  return [
    elements.healthText,
    elements.healthFill,
    elements.energyFill,
    elements.exMark,
    elements.ultimateMark,
    elements.shield.root,
    elements.shield.fill,
    elements.band.root,
    elements.band.fill,
    elements.pips.root,
    ...elements.pips.slots,
    ...elements.slots.flatMap((slot) => [slot.icon, slot.seconds, slot.key, slot.tipKey, ...(slot.exKey ? [slot.exKey] : [])]),
    elements.score,
    elements.timer,
    elements.countdown,
    elements.ring.root,
    elements.ring.countdown,
    elements.ring.radius,
    elements.ring.distance,
    ...elements.lines.flatMap((line) => [line.line, line.killer, line.victim]),
  ];
}

function writeCount(elements: Rig['elements']): number {
  return allElements(elements).reduce((sum, element) => sum + element.log.length, 0);
}

function clearLogs(elements: Rig['elements']): void {
  for (const element of allElements(elements)) element.log.length = 0;
}

function local(state: GameState): SlotSource & GameState['champions'][number] {
  const champion = state.champions[0];
  if (!champion) throw new Error('no champion');
  return champion;
}

describe('HUD first update', () => {
  it('writes every element once', () => {
    const { hud, state, elements } = rig();
    hud.update(state);
    expect(elements.healthText.log).toEqual(['text=160 / 160']);
    expect(elements.healthFill.log).toEqual(['transform=scaleX(1)']);
    expect(elements.energyFill.log).toEqual(['transform=scaleX(0)']);
    expect(elements.exMark.log).toEqual(['data-ready=false']);
    expect(elements.ultimateMark.log).toEqual(['data-ready=false']);
    for (const [i, slot] of elements.slots.entries()) {
      expect(slot.seconds.log).toEqual(['text=']);
      expect(slot.icon.log).toEqual([
        'data-ready=true',
        'data-windup=false',
        `data-blocked=${i === SLOTS.length - 1}`,
        'data-silenced=false',
      ]);
    }
    // The shield is built hidden at 0, so the first update writes nothing for it.
    expect(elements.shield.root.log).toEqual([]);
    expect(elements.shield.fill.log).toEqual([]);
    // The pip container is built hidden for a kit with no counter, so nothing is written.
    expect(elements.pips.root.log).toEqual([]);
    expect(elements.score.log).toEqual(['text=0 : 0']);
    expect(elements.timer.log).toEqual(['text=1:30', 'data-sudden=false']);
    // The rig's state is in the warmup, so the countdown shows from the first update.
    expect(elements.countdown.log).toEqual(['text=3', 'data-visible=true']);
    for (const { line, killer, victim } of elements.lines) {
      expect(line.log).toEqual(['data-visible=false']);
      expect(killer.log).toEqual([]);
      expect(victim.log).toEqual([]);
    }
  });

  it('writes nothing on a second update of the same state', () => {
    const { hud, state, elements } = rig();
    hud.update(state);
    clearLogs(elements);
    hud.update(state);
    hud.update(state);
    expect(writeCount(elements)).toBe(0);
  });
});

describe('HUD health', () => {
  it('writes the rounded-up health and the fill once per change', () => {
    const { hud, state, elements } = rig();
    hud.update(state);
    clearLogs(elements);
    local(state).health = 90.5;
    hud.update(state);
    expect(elements.healthText.log).toEqual(['text=91 / 160']);
    expect(elements.healthFill.log).toEqual([`transform=scaleX(${91 / 160})`]);
    expect(writeCount(elements)).toBe(2);
  });

  it('writes nothing while the rounded-up health stays the same', () => {
    const { hud, state, elements } = rig();
    local(state).health = 91;
    hud.update(state);
    clearLogs(elements);
    local(state).health = 90.2;
    hud.update(state);
    expect(writeCount(elements)).toBe(0);
  });

  it('writes the text and the fill once when only the maximum health changes', () => {
    const { hud, state, elements } = rig();
    local(state).health = 91;
    hud.update(state);
    clearLogs(elements);
    local(state).maxHealth = 130;
    hud.update(state);
    expect(elements.healthText.log).toEqual(['text=91 / 130']);
    expect(elements.healthFill.log).toEqual([`transform=scaleX(${91 / 130})`]);
    expect(writeCount(elements)).toBe(2);
  });

  it('writes the template text and fill for every whole health from 0 to the maximum', () => {
    const { hud, state, elements } = rig();
    for (let health = 0; health <= 160; health++) {
      local(state).health = health;
      hud.update(state);
      expect(elements.healthText.log.at(-1), `health ${health}`).toBe(`text=${health} / 160`);
      expect(elements.healthFill.log.at(-1), `health ${health}`).toBe(`transform=scaleX(${health / 160})`);
    }
  });

  it('shows 1 for health 0.2 and 0 for none', () => {
    const { hud, state, elements } = rig();
    hud.update(state);
    local(state).health = 0.2;
    hud.update(state);
    expect(elements.healthText.log.at(-1)).toBe('text=1 / 160');
    local(state).health = 0;
    hud.update(state);
    expect(elements.healthText.log.at(-1)).toBe('text=0 / 160');
    expect(elements.healthFill.log.at(-1)).toBe('transform=scaleX(0)');
  });
});

describe('HUD clamps', () => {
  it('clamps the health fill to full when health is above the maximum', () => {
    const { hud, state, elements } = rig();
    local(state).maxHealth = 160;
    local(state).health = 170;
    hud.update(state);
    expect(elements.healthFill.log).toEqual(['transform=scaleX(1)']);
  });

  it('clamps the health fill to empty when health is negative', () => {
    const { hud, state, elements } = rig();
    local(state).maxHealth = 160;
    local(state).health = -3;
    hud.update(state);
    expect(elements.healthFill.log).toEqual(['transform=scaleX(0)']);
  });

  it('clamps the energy fill to full above 100', () => {
    const { hud, state, elements } = rig();
    local(state).energy = 130;
    hud.update(state);
    expect(elements.energyFill.log).toEqual(['transform=scaleX(1)']);
  });

  it('clamps the energy fill to empty below 0', () => {
    const { hud, state, elements } = rig();
    local(state).energy = -10;
    hud.update(state);
    expect(elements.energyFill.log).toEqual(['transform=scaleX(0)']);
  });
});

describe('HUD energy', () => {
  it('flips the EX mark once at 25', () => {
    const { hud, state, elements } = rig();
    local(state).energy = 24;
    hud.update(state);
    clearLogs(elements);
    local(state).energy = 25;
    hud.update(state);
    expect(elements.exMark.log).toEqual(['data-ready=true']);
    expect(elements.energyFill.log).toEqual(['transform=scaleX(0.25)']);
    expect(elements.ultimateMark.log).toEqual([]);
    expect(writeCount(elements)).toBe(2);
  });

  it('writes the template fill for every whole energy from 0 to 100', () => {
    const { hud, state, elements } = rig();
    for (let energy = 0; energy <= 100; energy++) {
      local(state).energy = energy;
      hud.update(state);
      expect(elements.energyFill.log.at(-1), `energy ${energy}`).toBe(`transform=scaleX(${energy / 100})`);
    }
  });

  it('flips the ultimate mark and unblocks F once at 100', () => {
    const { hud, state, elements } = rig();
    local(state).energy = 99;
    hud.update(state);
    clearLogs(elements);
    local(state).energy = 100;
    hud.update(state);
    expect(elements.ultimateMark.log).toEqual(['data-ready=true']);
    expect(elements.energyFill.log).toEqual(['transform=scaleX(1)']);
    const ultimate = elements.slots[SLOTS.indexOf('F')];
    expect(ultimate?.icon.log).toEqual(['data-blocked=false']);
    expect(writeCount(elements)).toBe(3);
  });
});

describe('HUD cooldowns and windup', () => {
  it('writes nothing while the whole seconds stay the same, then once per change', () => {
    const { hud, state, elements } = rig();
    const source: SlotSource = local(state);
    source.cooldowns = [120, 0, 0, 0, 0, 0, 0];
    hud.update(state);
    expect(elements.slots[0]?.seconds.log).toEqual(['text=2']);
    expect(elements.slots[0]?.icon.log[0]).toBe('data-ready=false');
    clearLogs(elements);
    source.cooldowns = [61, 0, 0, 0, 0, 0, 0];
    hud.update(state);
    expect(writeCount(elements)).toBe(0);
    source.cooldowns = [60, 0, 0, 0, 0, 0, 0];
    hud.update(state);
    expect(elements.slots[0]?.seconds.log).toEqual(['text=1']);
    expect(writeCount(elements)).toBe(1);
  });

  it('marks a slot ready again when its cooldown ends', () => {
    const { hud, state, elements } = rig();
    const source: SlotSource = local(state);
    source.cooldowns = [0, 0, 0, 5, 0, 0, 0];
    hud.update(state);
    clearLogs(elements);
    source.cooldowns = [0, 0, 0, 0, 0, 0, 0];
    hud.update(state);
    expect(elements.slots[3]?.seconds.log).toEqual(['text=']);
    expect(elements.slots[3]?.icon.log).toEqual(['data-ready=true']);
  });

  it('shows 99 up to 5940 ticks of cooldown and the number itself above', () => {
    const { hud, state, elements } = rig();
    const source: SlotSource = local(state);
    source.cooldowns = [5940, 0, 0, 0, 0, 0, 0];
    hud.update(state);
    expect(elements.slots[0]?.seconds.log).toEqual(['text=99']);
    source.cooldowns = [5941, 0, 0, 0, 0, 0, 0];
    hud.update(state);
    expect(elements.slots[0]?.seconds.log).toEqual(['text=99', 'text=100']);
    source.cooldowns = [6000, 0, 0, 0, 0, 0, 0];
    hud.update(state);
    expect(elements.slots[0]?.seconds.log).toEqual(['text=99', 'text=100']);
  });

  it('writes the windup flag on all seven slots once', () => {
    const { hud, state, elements } = rig();
    const source: SlotSource = local(state);
    hud.update(state);
    clearLogs(elements);
    const windup: CastState = { castId: 1, slot: 'Q', ex: false, windupTicks: 12, windupLeft: 12 };
    source.cast = windup;
    hud.update(state);
    for (const slot of elements.slots) expect(slot.icon.log).toEqual(['data-windup=true']);
    expect(writeCount(elements)).toBe(7);
    hud.update(state);
    expect(writeCount(elements)).toBe(7);
    source.cast = null;
    hud.update(state);
    for (const slot of elements.slots) expect(slot.icon.log).toEqual(['data-windup=true', 'data-windup=false']);
  });
});

function shield(absorb: number): StatusInstance {
  return { type: 'shield', sourceId: 0, slot: 'R', remainingTicks: 240, absorb };
}

function lastTransform(element: Fake): string | undefined {
  return element.log.filter((entry) => entry.startsWith('transform=')).at(-1);
}

function silence(): StatusInstance {
  return { type: 'silence', sourceId: 3, slot: 'Q', remainingTicks: 90 };
}

describe('HUD shield', () => {
  it('shows 40 absorb on full health as the last quarter of the track', () => {
    const { hud, state, elements } = rig();
    hud.update(state);
    clearLogs(elements);
    local(state).statuses = [shield(40)];
    hud.update(state);
    expect(elements.shield.root.log).toEqual(['data-absorb=40', 'data-visible=true', 'transform=translateX(75%)']);
    expect(elements.shield.fill.log).toEqual(['transform=scaleX(0.25)']);
    expect(writeCount(elements)).toBe(4);
  });

  it('puts the segment just past the health: 100 of 160 with 40 absorb starts at 62.5%', () => {
    const { hud, state, elements } = rig();
    local(state).health = 100;
    local(state).statuses = [shield(40)];
    hud.update(state);
    expect(elements.shield.root.log).toEqual(['data-absorb=40', 'data-visible=true', 'transform=translateX(62.5%)']);
    expect(elements.shield.fill.log).toEqual(['transform=scaleX(0.25)']);
  });

  it('fills the whole track from its start when the absorb is above the maximum', () => {
    const { hud, state, elements } = rig();
    local(state).statuses = [shield(200)];
    hud.update(state);
    expect(elements.shield.root.log).toEqual(['data-absorb=200', 'data-visible=true', 'transform=translateX(0%)']);
    expect(elements.shield.fill.log).toEqual(['transform=scaleX(1)']);
  });

  it('adds two shields and rounds a fraction up', () => {
    const { hud, state, elements } = rig();
    local(state).statuses = [shield(20.5), shield(19)];
    hud.update(state);
    expect(elements.shield.root.log[0]).toBe('data-absorb=40');
  });

  it('slides back over the end of the health when health plus shield passes the maximum', () => {
    const { hud, state, elements } = rig();
    local(state).health = 150;
    local(state).statuses = [shield(40)];
    hud.update(state);
    expect(elements.shield.root.log.at(-1)).toBe('transform=translateX(75%)');
    expect(elements.shield.fill.log).toEqual(['transform=scaleX(0.25)']);
  });

  it('writes the transforms of every whole health and absorb the way the template builds them', () => {
    const { hud, state, elements } = rig();
    for (const health of [0, 1, 7, 80, 159, 160]) {
      for (const absorb of [1, 3, 40, 100, 160, 161]) {
        local(state).health = health;
        local(state).statuses = [shield(absorb)];
        hud.update(state);
        const width = Math.min(absorb, 160);
        const offset = Math.max(0, Math.min(health, 160 - width));
        expect(lastTransform(elements.shield.root), `health ${health} absorb ${absorb}`).toBe(
          `transform=translateX(${(offset / 160) * 100}%)`,
        );
        expect(lastTransform(elements.shield.fill), `health ${health} absorb ${absorb}`).toBe(
          `transform=scaleX(${width / 160})`,
        );
        // Hidden again, so the next pair starts from a clean visibility flip.
        local(state).statuses = [];
        hud.update(state);
      }
    }
  });

  it('builds the text for a maximum the tables were not made for', () => {
    const { hud, state, elements } = rig();
    local(state).maxHealth = 130;
    local(state).health = 130;
    local(state).statuses = [shield(40)];
    hud.update(state);
    expect(elements.shield.root.log.at(-1)).toBe(`transform=translateX(${(90 / 130) * 100}%)`);
    expect(elements.shield.fill.log.at(-1)).toBe(`transform=scaleX(${40 / 130})`);
  });

  it('writes nothing on a second update with the same shield', () => {
    const { hud, state, elements } = rig();
    local(state).statuses = [shield(40)];
    hud.update(state);
    clearLogs(elements);
    hud.update(state);
    hud.update(state);
    expect(writeCount(elements)).toBe(0);
  });

  it('writes only the width when the absorb falls on a health that has not changed', () => {
    const { hud, state, elements } = rig();
    local(state).health = 100;
    local(state).statuses = [shield(40)];
    hud.update(state);
    clearLogs(elements);
    // 8 absorbed: 32 left. The segment still starts at the health.
    local(state).statuses = [shield(32)];
    hud.update(state);
    expect(elements.shield.root.log).toEqual(['data-absorb=32']);
    expect(elements.shield.fill.log).toEqual([`transform=scaleX(${32 / 160})`]);
  });

  it('writes only the start when the health falls and the absorb stays', () => {
    const { hud, state, elements } = rig();
    local(state).health = 100;
    local(state).statuses = [shield(40)];
    hud.update(state);
    clearLogs(elements);
    local(state).health = 90;
    hud.update(state);
    expect(elements.shield.root.log).toEqual([`transform=translateX(${(90 / 160) * 100}%)`]);
    expect(elements.shield.fill.log).toEqual([]);
  });

  it('hides at 0 absorb and keeps the transforms, so a shield that comes back writes only what differs', () => {
    const { hud, state, elements } = rig();
    local(state).statuses = [shield(40)];
    hud.update(state);
    clearLogs(elements);
    local(state).statuses = [];
    hud.update(state);
    expect(elements.shield.root.log).toEqual(['data-absorb=0', 'data-visible=false']);
    expect(elements.shield.fill.log).toEqual([]);
    hud.update(state);
    expect(writeCount(elements)).toBe(2);
    clearLogs(elements);
    local(state).statuses = [shield(40)];
    hud.update(state);
    expect(elements.shield.root.log).toEqual(['data-absorb=40', 'data-visible=true']);
    expect(elements.shield.fill.log).toEqual([]);
  });

  it('keeps its writes off the health bar elements', () => {
    const { hud, state, elements } = rig();
    hud.update(state);
    clearLogs(elements);
    local(state).statuses = [shield(40)];
    hud.update(state);
    expect(elements.healthFill.log).toEqual([]);
    expect(elements.healthText.log).toEqual([]);
  });
});

describe('HUD recoverable band', () => {
  // The band (rules.md section 5, #354) sits just past the health, like the shield: `data-recoverable` and
  // `data-visible` on the root, the start as a translate on the root and the width as a scale on the fill.
  function wounded(health: number, recoverable: number) {
    const r = rig();
    local(r.state).health = health;
    local(r.state).recoverable = recoverable;
    return r;
  }

  it('is built hidden at 0, so a full-health champion writes nothing for it', () => {
    const { hud, state, elements } = rig();
    hud.update(state);
    expect(elements.band.root.log).toEqual([]);
    expect(elements.band.fill.log).toEqual([]);
  });

  it('writes no band at zero: 100 of 160 health with an empty band stays hidden', () => {
    const { hud, state, elements } = wounded(100, 0);
    hud.update(state);
    expect(elements.band.root.log).toEqual([]);
    expect(elements.band.fill.log).toEqual([]);
  });

  it('shows a partial band as the share of the track just past the health', () => {
    const { hud, state, elements } = wounded(100, 40);
    hud.update(state);
    expect(elements.band.root.log).toEqual(['data-recoverable=40', 'data-visible=true', 'transform=translateX(62.5%)']);
    expect(elements.band.fill.log).toEqual(['transform=scaleX(0.25)']);
  });

  it('shows a full band, all the damage taken, up to the end of the track', () => {
    const { hud, state, elements } = wounded(100, 60);
    hud.update(state);
    expect(elements.band.root.log).toEqual(['data-recoverable=60', 'data-visible=true', 'transform=translateX(62.5%)']);
    expect(elements.band.fill.log).toEqual(['transform=scaleX(0.375)']);
  });

  it('shows the cap of the band, 40 percent of the maximum, as 0.4 of the track', () => {
    const { hud, state, elements } = wounded(40, 64);
    hud.update(state);
    expect(elements.band.root.log.at(-1)).toBe('transform=translateX(25%)');
    expect(elements.band.fill.log).toEqual(['transform=scaleX(0.4)']);
  });

  it('is cut at the end of the track when it would pass it, and rounds a fraction up like the health', () => {
    const { hud, state, elements } = wounded(150, 40);
    hud.update(state);
    expect(elements.band.root.log).toEqual(['data-recoverable=10', 'data-visible=true', 'transform=translateX(93.75%)']);
    expect(elements.band.fill.log).toEqual(['transform=scaleX(0.0625)']);
    const fraction = wounded(100.5, 30.2);
    fraction.hud.update(fraction.state);
    // The health shows 101, the band 31 of what is left.
    expect(fraction.elements.band.root.log[0]).toBe('data-recoverable=31');
    expect(fraction.elements.band.root.log.at(-1)).toBe(`transform=translateX(${(101 / 160) * 100}%)`);
  });

  it('empties as a heal drains it: only the width and the number change, then it hides at 0', () => {
    const { hud, state, elements } = wounded(100, 40);
    hud.update(state);
    clearLogs(elements);
    // A heal of 15 moves the health up and drains the band by the same amount.
    local(state).health = 115;
    local(state).recoverable = 25;
    hud.update(state);
    expect(elements.band.root.log).toEqual(['data-recoverable=25', `transform=translateX(${(115 / 160) * 100}%)`]);
    expect(elements.band.fill.log).toEqual([`transform=scaleX(${25 / 160})`]);
    clearLogs(elements);
    local(state).health = 140;
    local(state).recoverable = 0;
    hud.update(state);
    expect(elements.band.root.log).toEqual(['data-recoverable=0', 'data-visible=false']);
    expect(elements.band.fill.log).toEqual([]);
  });

  it('writes the start only when the health falls and the band stays', () => {
    const { hud, state, elements } = wounded(100, 40);
    hud.update(state);
    clearLogs(elements);
    local(state).health = 90;
    hud.update(state);
    expect(elements.band.root.log).toEqual([`transform=translateX(${(90 / 160) * 100}%)`]);
    expect(elements.band.fill.log).toEqual([]);
  });

  it('writes nothing on a second update with the same band', () => {
    const { hud, state, elements } = wounded(100, 40);
    hud.update(state);
    clearLogs(elements);
    hud.update(state);
    hud.update(state);
    expect(writeCount(elements)).toBe(0);
  });

  it('writes the transforms of every whole health and band the way the template builds them', () => {
    const { hud, state, elements } = rig();
    for (const health of [1, 7, 80, 159]) {
      for (const band of [1, 3, 40, 64, 200]) {
        local(state).health = health;
        local(state).recoverable = band;
        hud.update(state);
        const width = Math.min(band, 160 - health);
        expect(lastTransform(elements.band.root), `health ${health} band ${band}`).toBe(
          `transform=translateX(${(health / 160) * 100}%)`,
        );
        expect(lastTransform(elements.band.fill), `health ${health} band ${band}`).toBe(`transform=scaleX(${width / 160})`);
        local(state).recoverable = 0;
        hud.update(state);
      }
    }
  });

  it('builds the text for a maximum the tables were not made for', () => {
    const { hud, state, elements } = rig();
    local(state).maxHealth = 130;
    local(state).health = 90;
    local(state).recoverable = 40;
    hud.update(state);
    expect(elements.band.root.log.at(-1)).toBe(`transform=translateX(${(90 / 130) * 100}%)`);
    expect(elements.band.fill.log.at(-1)).toBe(`transform=scaleX(${40 / 130})`);
  });

  it('shows no band for a dead champion, whatever the band held', () => {
    const { hud, state, elements } = wounded(0, 40);
    local(state).alive = false;
    hud.update(state);
    expect(elements.band.root.log).toEqual([]);
    expect(elements.band.fill.log).toEqual([]);
  });

  it('shows no band for a redacted champion, which holds health and band as 0', () => {
    const { hud, state, elements } = wounded(100, 40);
    hud.update(state);
    clearLogs(elements);
    local(state).health = 0;
    local(state).recoverable = 0;
    hud.update(state);
    expect(elements.band.root.log).toEqual(['data-recoverable=0', 'data-visible=false']);
    expect(elements.healthText.log).toEqual(['text=0 / 160']);
  });

  it('shows no band for a value that is negative or not a number', () => {
    for (const value of [-5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const { hud, state, elements } = wounded(100, value);
      hud.update(state);
      expect(elements.band.root.log, `band ${value}`).toEqual([]);
      expect(elements.band.fill.log, `band ${value}`).toEqual([]);
    }
  });

  it('keeps its writes off the health bar and the shield', () => {
    const { hud, state, elements } = rig();
    hud.update(state);
    clearLogs(elements);
    local(state).health = 100;
    local(state).recoverable = 40;
    hud.update(state);
    expect(elements.shield.root.log).toEqual([]);
    expect(elements.shield.fill.log).toEqual([]);
  });
});

describe('HUD silence', () => {
  it('writes data-silenced true on all seven slots once, and false once when it ends', () => {
    const { hud, state, elements } = rig();
    hud.update(state);
    clearLogs(elements);
    local(state).statuses = [silence()];
    hud.update(state);
    for (const slot of elements.slots) expect(slot.icon.log).toEqual(['data-silenced=true']);
    expect(writeCount(elements)).toBe(7);
    hud.update(state);
    expect(writeCount(elements)).toBe(7);
    local(state).statuses = [];
    hud.update(state);
    for (const slot of elements.slots) expect(slot.icon.log).toEqual(['data-silenced=true', 'data-silenced=false']);
  });

  it('leaves data-blocked to the energy gate while silenced', () => {
    const { hud, state, elements } = rig();
    local(state).energy = 100;
    hud.update(state);
    clearLogs(elements);
    local(state).statuses = [silence()];
    hud.update(state);
    for (const slot of elements.slots) expect(slot.icon.log.some((entry) => entry.startsWith('data-blocked'))).toBe(false);
  });
});

function match(state: GameState): NonNullable<GameState['match']> {
  if (!state.match) throw new Error('no match flow');
  return state.match;
}

describe('HUD round', () => {
  const RING = { x: 0, y: 0, radius: 12, damagePerTick: 0.1 };

  it('shows the full round in the warmup', () => {
    const { hud, state, elements } = rig();
    for (const phaseTicks of [0, 90, 179]) {
      match(state).phaseTicks = phaseTicks;
      hud.update(state);
    }
    expect(elements.timer.log).toEqual(['text=1:30', 'data-sudden=false']);
  });

  it('writes the countdown only when the number changes, and hides it when the round starts', () => {
    const { hud, state, elements } = rig();
    for (const phaseTicks of [0, 1, 59, 60, 90, 119, 120, 179]) {
      match(state).phaseTicks = phaseTicks;
      hud.update(state);
    }
    expect(elements.countdown.log).toEqual(['text=3', 'data-visible=true', 'text=2', 'text=1']);
    clearLogs(elements);
    match(state).phase = 'round';
    match(state).phaseTicks = 0;
    hud.update(state);
    hud.update(state);
    expect(elements.countdown.log).toEqual(['data-visible=false']);
    // The next countdown writes its first number again.
    clearLogs(elements);
    match(state).phase = 'warmup';
    hud.update(state);
    expect(elements.countdown.log).toEqual(['text=3', 'data-visible=true']);
  });

  it('writes the timer for round ticks 0, 59 and 60 and 5400', () => {
    const { hud, state, elements } = rig();
    match(state).phase = 'round';
    for (const [phaseTicks, text] of [
      [0, '1:30'],
      [59, '1:30'],
      [60, '1:29'],
      [5400, '0:00'],
    ] as const) {
      match(state).phaseTicks = phaseTicks;
      hud.update(state);
      expect(elements.timer.log.filter((entry) => entry.startsWith('text=')).at(-1), `phase tick ${phaseTicks}`).toBe(
        `text=${text}`,
      );
    }
    // Written at 1:30 once, then at 1:29 and 0:00.
    expect(elements.timer.log.filter((entry) => entry.startsWith('text='))).toEqual([
      'text=1:30',
      'text=1:29',
      'text=0:00',
    ]);
  });

  it('writes sudden death and its flag once when the ring comes, and the time again when it goes', () => {
    const { hud, state, elements } = rig();
    match(state).phase = 'round';
    match(state).phaseTicks = 5400;
    hud.update(state);
    clearLogs(elements);
    match(state).phaseTicks = 5401;
    match(state).ring = RING;
    hud.update(state);
    expect(elements.timer.log).toEqual(['text=Sudden death', 'data-sudden=true']);
    match(state).phaseTicks = 5402;
    hud.update(state);
    hud.update(state);
    expect(elements.timer.log).toEqual(['text=Sudden death', 'data-sudden=true']);
    // The next round: the ring is gone and the clock starts again.
    clearLogs(elements);
    match(state).ring = null;
    match(state).phaseTicks = 0;
    hud.update(state);
    expect(elements.timer.log).toEqual(['text=1:30', 'data-sudden=false']);
  });

  it('keeps the timer text after the round is decided', () => {
    const { hud, state, elements } = rig();
    match(state).phase = 'round';
    match(state).phaseTicks = 600;
    hud.update(state);
    clearLogs(elements);
    match(state).phase = 'roundEnd';
    match(state).phaseTicks = 0;
    hud.update(state);
    match(state).phase = 'matchEnd';
    hud.update(state);
    expect(elements.timer.log).toEqual([]);
  });

  it('keeps sudden death on the timer through the pause after the round', () => {
    const { hud, state, elements } = rig();
    match(state).phase = 'round';
    match(state).phaseTicks = 5500;
    match(state).ring = RING;
    hud.update(state);
    clearLogs(elements);
    match(state).phase = 'roundEnd';
    match(state).phaseTicks = 1;
    hud.update(state);
    expect(elements.timer.log).toEqual([]);
  });

  it('writes a new score once', () => {
    const { hud, state, elements } = rig();
    hud.update(state);
    expect(elements.score.log).toEqual(['text=0 : 0']);
    match(state).phase = 'roundEnd';
    match(state).score = { A: 1, B: 0 };
    hud.update(state);
    hud.update(state);
    expect(elements.score.log).toEqual(['text=0 : 0', 'text=1 : 0']);
  });

  it('writes the score for a match of one round to win and past the rounds to win', () => {
    const { elements, state, feed } = rig();
    const hud = new Hud(elements, state.champions, 0, feed, 1);
    match(state).score = { A: 1, B: 0 };
    hud.update(state);
    // A score past the table falls back to the template, whatever the rounds to win.
    match(state).score = { A: 4, B: 2 };
    hud.update(state);
    expect(elements.score.log).toEqual(['text=1 : 0', 'text=4 : 2']);
  });

  it('writes the score with the local team first, whichever team she is on', () => {
    // Champion 2 is on team B (online the local player can be on either team): A 2, B 1 reads 1 : 2 for her.
    const { elements, state, feed } = rig();
    const hud = new Hud(elements, state.champions, 2, feed, 3);
    hud.update(state);
    match(state).phase = 'roundEnd';
    match(state).score = { A: 2, B: 1 };
    hud.update(state);
    hud.update(state);
    expect(elements.score.log).toEqual(['text=0 : 0', 'text=1 : 2']);
    // A score past the table still falls back to the template, local team first.
    match(state).score = { A: 5, B: 4 };
    hud.update(state);
    expect(elements.score.log.at(-1)).toBe('text=4 : 5');
  });

  it('reads a state without match flow as 0 : 0 and 1:30', () => {
    const { hud, state, elements } = rig();
    delete state.match;
    hud.update(state);
    expect(elements.score.log).toEqual(['text=0 : 0']);
    expect(elements.timer.log).toEqual(['text=1:30', 'data-sudden=false']);
  });

  it('writes nothing on a second update of a round in progress', () => {
    const { hud, state, elements } = rig();
    match(state).phase = 'round';
    match(state).phaseTicks = 1234;
    hud.update(state);
    clearLogs(elements);
    hud.update(state);
    expect(writeCount(elements)).toBe(0);
  });
});

describe('HUD kill feed', () => {
  it('writes one line for a death, with names and sides', () => {
    const { hud, state, feed, elements } = rig();
    state.tick = 100;
    hud.update(state);
    clearLogs(elements);
    feed.push(100, 0, 2);
    hud.update(state);
    const [first] = elements.lines;
    expect(first?.line.log).toEqual(['data-visible=true']);
    expect(first?.killer.log).toEqual(['text=Hargrim', 'data-team=ally']);
    expect(first?.victim.log).toEqual(['text=Lumeth', 'data-team=enemy']);
    expect(writeCount(elements)).toBe(5);
  });

  it('reads no line while the feed has not changed', () => {
    const { hud, state, feed, elements } = rig();
    state.tick = 100;
    feed.push(100, 2, 0);
    hud.update(state);
    const read = vi.spyOn(feed, 'line');
    state.tick = 101;
    hud.update(state);
    expect(read).not.toHaveBeenCalled();
    state.tick = 100 + KILL_FEED_TICKS;
    hud.update(state);
    // The expiry changed the feed, so the loop ran and hid the line without reading it.
    expect(elements.lines[0]?.line.log).toEqual(['data-visible=true', 'data-visible=false']);
    expect(read).not.toHaveBeenCalled();
    feed.push(state.tick, 0, 2);
    hud.update(state);
    expect(read).toHaveBeenCalled();
  });

  it('hides the line once when it expires and writes nothing else', () => {
    const { hud, state, feed, elements } = rig();
    state.tick = 100;
    feed.push(100, 2, 0);
    hud.update(state);
    const others = (): number => writeCount(elements);
    clearLogs(elements);
    state.tick = 100 + KILL_FEED_TICKS - 1;
    hud.update(state);
    expect(others()).toBe(0);
    state.tick = 100 + KILL_FEED_TICKS;
    hud.update(state);
    expect(elements.lines[0]?.line.log).toEqual(['data-visible=false']);
    expect(others()).toBe(1);
    hud.update(state);
    expect(others()).toBe(1);
  });

  it('moves a line up when an older one expires', () => {
    const { hud, state, feed, elements } = rig();
    state.tick = 100;
    feed.push(100, 2, 0);
    feed.push(200, 0, 3);
    hud.update(state);
    clearLogs(elements);
    state.tick = 400;
    hud.update(state);
    expect(elements.lines[0]?.killer.log).toEqual(['text=Hargrim', 'data-team=ally']);
    expect(elements.lines[0]?.victim.log).toEqual(['text=Skerrow', 'data-team=enemy']);
    expect(elements.lines[1]?.line.log).toEqual(['data-visible=false']);
  });

  it('names an unknown killer as the ring', () => {
    const { hud, state, feed, elements } = rig();
    feed.push(0, RING_SOURCE_ID, 1);
    hud.update(state);
    expect(elements.lines[0]?.killer.log).toEqual(['text=Ring', 'data-team=ring']);
    expect(elements.lines[0]?.victim.log).toEqual(['text=Quillon', 'data-team=ally']);
  });
});

describe('HUD kill feed, an orb pickup', () => {
  it('names the taker and the orb: the line is of kind orb, the victim part the orb label', () => {
    const { hud, state, feed, elements } = rig();
    state.tick = 100;
    hud.update(state);
    clearLogs(elements);
    feed.pushOrb(100, 2);
    hud.update(state);
    const [first] = elements.lines;
    expect(first?.line.log).toEqual(['data-visible=true', 'data-kind=orb']);
    expect(first?.killer.log).toEqual(['text=Lumeth', 'data-team=enemy']);
    expect(first?.victim.log).toEqual(['text=Energy orb', 'data-team=orb']);
  });

  it('writes the kind only when the line changes kind, and rewrites both names then', () => {
    const { hud, state, feed, elements } = rig();
    state.tick = 100;
    feed.pushOrb(100, 0);
    hud.update(state);
    clearLogs(elements);
    // A second line of the same kind in another slot leaves the first line alone.
    feed.pushOrb(101, 1);
    hud.update(state);
    expect(elements.lines[0]?.line.log).toEqual([]);
    expect(elements.lines[0]?.killer.log).toEqual([]);
    expect(elements.lines[0]?.victim.log).toEqual([]);
    // The first expires, the second moves up with its kind kept: nothing is rewritten.
    clearLogs(elements);
    state.tick = 100 + KILL_FEED_TICKS;
    hud.update(state);
    expect(elements.lines[0]?.killer.log).toEqual(['text=Quillon', 'data-team=ally']);
    // A death line pushed after it takes the second slot, which showed an orb line: the kind is written back.
    clearLogs(elements);
    feed.push(state.tick, 2, 0);
    hud.update(state);
    expect(elements.lines[1]?.line.log).toEqual(['data-visible=true', 'data-kind=death']);
    expect(elements.lines[1]?.killer.log).toEqual(['text=Lumeth', 'data-team=enemy']);
    expect(elements.lines[1]?.victim.log).toEqual(['text=Hargrim', 'data-team=ally']);
  });

  it('sets the kind back to death when a death line replaces an orb line in a slot', () => {
    const { hud, state, feed, elements } = rig();
    state.tick = 100;
    feed.pushOrb(100, 0);
    hud.update(state);
    clearLogs(elements);
    state.tick = 100 + KILL_FEED_TICKS;
    hud.update(state);
    clearLogs(elements);
    feed.push(state.tick, 2, 0);
    hud.update(state);
    expect(elements.lines[0]?.line.log).toEqual(['data-visible=true', 'data-kind=death']);
    expect(elements.lines[0]?.killer.log).toEqual(['text=Lumeth', 'data-team=enemy']);
    expect(elements.lines[0]?.victim.log).toEqual(['text=Hargrim', 'data-team=ally']);
  });
});

describe('HUD kill feed of a 3v3', () => {
  it('names all six champions with their sides', () => {
    const { hud, state, feed, elements } = rig(true);
    state.tick = 100;
    // Ids 0 to 2 are allies of the human, 3 to 5 enemies. The five lines cover ids 0 to 4.
    feed.push(100, 3, 0);
    feed.push(100, 4, 1);
    feed.push(100, 5, 2);
    feed.push(100, 0, 3);
    feed.push(100, 1, 4);
    hud.update(state);
    const names = (): unknown[] =>
      elements.lines.map((line) => [line.killer.log.slice(-2), line.victim.log.slice(-2)]);
    expect(names()).toEqual([
      [['text=Hargrim', 'data-team=enemy'], ['text=Hargrim', 'data-team=ally']],
      [['text=Quillon', 'data-team=enemy'], ['text=Quillon', 'data-team=ally']],
      [['text=Quillon', 'data-team=enemy'], ['text=Quillon', 'data-team=ally']],
      [['text=Hargrim', 'data-team=ally'], ['text=Hargrim', 'data-team=enemy']],
      [['text=Quillon', 'data-team=ally'], ['text=Quillon', 'data-team=enemy']],
    ]);
    // A sixth death pushes the oldest out and names the last two ids, 2 as killer and 5 as victim.
    feed.push(100, 2, 5);
    hud.update(state);
    expect(elements.lines[4]?.killer.log.slice(-2)).toEqual(['text=Quillon', 'data-team=ally']);
    expect(elements.lines[4]?.victim.log.slice(-2)).toEqual(['text=Quillon', 'data-team=enemy']);
    expect(elements.lines[0]?.killer.log.slice(-2)).toEqual(['text=Quillon', 'data-team=enemy']);
  });
});

describe('HUD counter pips', () => {
  it('hides the pip row for a champion without a counter', () => {
    const { hud, state, elements } = rig();
    hud.update(state);
    clearLogs(elements);
    hud.update(state);
    expect(elements.pips.root.log).toEqual([]);
    expect(elements.pips.slots).toEqual([]);
  });

  it('shows the row of a counter champion, all slots empty at a count of 0', () => {
    const { hud, state, elements } = rig(false, 3);
    hud.update(state);
    expect(elements.pips.root.log).toEqual(['data-visible=true']);
    for (const slot of elements.pips.slots) expect(slot.log).toEqual(['data-filled=false']);
  });

  it('fills the first count pips and empties the rest, for every count of the cap', () => {
    for (const count of [0, 1, 2, 3]) {
      // A fresh rig, so each count starts from the cache of a never-written slot.
      const { hud, state, elements } = rig(false, 3);
      local(state).counter = { count, lastHitTick: 0 };
      hud.update(state);
      expect(elements.pips.slots.map((slot) => slot.log), `count ${count}`).toEqual(
        [0, 1, 2].map((i) => [`data-filled=${i < count}`]),
      );
      expect(elements.pips.root.log).toEqual(['data-visible=true']);
    }
  });

  it('writes nothing on a steady frame with a counter shown', () => {
    const { hud, state, elements } = rig(false, 3);
    local(state).counter = { count: 2, lastHitTick: 0 };
    hud.update(state);
    clearLogs(elements);
    hud.update(state);
    hud.update(state);
    expect(writeCount(elements)).toBe(0);
  });

  it('writes only the pip that changed in the very update that first sees the count', () => {
    const { hud, state, elements } = rig(false, 3);
    local(state).counter = { count: 2, lastHitTick: 0 };
    hud.update(state);
    clearLogs(elements);
    local(state).counter = { count: 3, lastHitTick: 10 };
    hud.update(state);
    expect(elements.pips.slots[2]?.log).toEqual(['data-filled=true']);
    expect(elements.pips.slots[0]?.log).toEqual([]);
    expect(elements.pips.slots[1]?.log).toEqual([]);
    expect(writeCount(elements)).toBe(1);
  });

  it('clears every pip when the count decays back to 0 in one update', () => {
    const { hud, state, elements } = rig(false, 3);
    local(state).counter = { count: 3, lastHitTick: 0 };
    hud.update(state);
    clearLogs(elements);
    local(state).counter = { count: 0, lastHitTick: 0 };
    hud.update(state);
    for (const slot of elements.pips.slots) expect(slot.log).toEqual(['data-filled=false']);
    expect(writeCount(elements)).toBe(3);
  });

  it('reads a cap of 5 as five slots, the most a kit may declare', () => {
    const { hud, state, elements } = rig(false, 5);
    local(state).counter = { count: 5, lastHitTick: 0 };
    hud.update(state);
    expect(elements.pips.slots).toHaveLength(5);
    for (const slot of elements.pips.slots) expect(slot.log).toEqual(['data-filled=true']);
    expect(elements.pips.root.log).toEqual(['data-visible=true']);
  });

  it('clamps a count past the cap to the slots it has', () => {
    const { hud, state, elements } = rig(false, 2);
    local(state).counter = { count: 3, lastHitTick: 0 };
    hud.update(state);
    expect(elements.pips.slots).toHaveLength(2);
    for (const slot of elements.pips.slots) expect(slot.log).toEqual(['data-filled=true']);
  });
});

describe('the key labels of the boxes', () => {
  const keyLogs = (elements: Rig['elements']): string[][] => elements.slots.map((slot) => slot.key.log);

  it('writes the key bound to each of SPACE, Q, E, R and F, and nothing for the mouse buttons', () => {
    const { hud, elements } = rig();
    hud.writeKeys(DEFAULT_BINDINGS);
    expect(keyLogs(elements)).toEqual([[], [], ['text=Space'], ['text=Q'], ['text=E'], ['text=R'], ['text=F']]);
  });

  it('writes nothing when the bindings are the ones it last wrote', () => {
    const { hud, elements } = rig();
    hud.writeKeys(DEFAULT_BINDINGS);
    clearLogs(elements);
    hud.writeKeys(DEFAULT_BINDINGS);
    hud.writeKeys({ ...DEFAULT_BINDINGS, up: 'KeyI' });
    expect(writeCount(elements)).toBe(0);
  });

  it('writes only the label of a rebound slot, and the old one back on a reset', () => {
    const { hud, elements } = rig();
    hud.writeKeys(DEFAULT_BINDINGS);
    clearLogs(elements);
    hud.writeKeys({ ...DEFAULT_BINDINGS, Q: 'KeyZ' });
    expect(keyLogs(elements)).toEqual([[], [], [], ['text=Z'], [], [], []]);
    clearLogs(elements);
    hud.writeKeys(DEFAULT_BINDINGS);
    expect(keyLogs(elements)).toEqual([[], [], [], ['text=Q'], [], [], []]);
  });

  it('writes the label of a key that is not a letter as keyLabel names it', () => {
    const { hud, elements } = rig();
    hud.writeKeys({ ...DEFAULT_BINDINGS, SPACE: 'Digit1', E: 'ArrowUp', R: 'Numpad5' });
    expect(keyLogs(elements).slice(2)).toEqual([['text=1'], ['text=Q'], ['text=Up'], ['text=Num 5'], ['text=F']]);
  });

  it('writes a rebound key into the tooltip of its slot, and its EX line, and the old one back on a reset', () => {
    const { hud, elements } = rig();
    hud.writeKeys(DEFAULT_BINDINGS);
    clearLogs(elements);
    hud.writeKeys({ ...DEFAULT_BINDINGS, Q: 'KeyZ' });
    expect(elements.slots.map((slot) => slot.tipKey.log)).toEqual([[], [], [], ['text=Z'], [], [], []]);
    expect(elements.slots.map((slot) => slot.exKey?.log)).toEqual([undefined, undefined, undefined, ['text=Shift + Z'], undefined, undefined, []]);
    clearLogs(elements);
    hud.writeKeys(DEFAULT_BINDINGS);
    expect(elements.slots[3]?.tipKey.log).toEqual(['text=Q']);
    expect(elements.slots[3]?.exKey?.log).toEqual(['text=Shift + Q']);
  });

  it('leaves the tooltip of M1 and M2 as built', () => {
    const { hud, elements } = rig();
    hud.writeKeys({ ...DEFAULT_BINDINGS, Q: 'KeyZ' });
    expect([0, 1].map((i) => elements.slots[i]?.tipKey.log)).toEqual([[], []]);
  });

  it('is not part of an update: a frame writes no key label', () => {
    const { hud, state, elements } = rig();
    hud.update(state);
    expect(keyLogs(elements).flat()).toEqual([]);
  });
});
