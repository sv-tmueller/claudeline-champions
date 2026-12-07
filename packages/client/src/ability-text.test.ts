import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SLOTS } from '@claudeline/sim';
import type { AbilityEffect, AbilitySpec, KitDef, Slot } from '@claudeline/sim';
import brimwickJson from '../../../data/kits/brimwick.json';
import durnhalJson from '../../../data/kits/durnhal.json';
import hargrimJson from '../../../data/kits/hargrim.json';
import lumethJson from '../../../data/kits/lumeth.json';
import ondrelJson from '../../../data/kits/ondrel.json';
import quillonJson from '../../../data/kits/quillon.json';
import skerrowJson from '../../../data/kits/skerrow.json';
import wrennaJson from '../../../data/kits/wrenna.json';
import ysmeerJson from '../../../data/kits/ysmeer.json';
import { ABILITY_TEXT, abilityText, digitsIn, type ChampionAbilityText } from './ability-text';
import { ROSTER_IDS } from './roster';

const kitOf = (json: unknown): KitDef => json as KitDef;
const KITS: Readonly<Record<string, KitDef>> = {
  hargrim: kitOf(hargrimJson),
  quillon: kitOf(quillonJson),
  lumeth: kitOf(lumethJson),
  skerrow: kitOf(skerrowJson),
  ondrel: kitOf(ondrelJson),
  brimwick: kitOf(brimwickJson),
  durnhal: kitOf(durnhalJson),
  wrenna: kitOf(wrennaJson),
  ysmeer: kitOf(ysmeerJson),
};

function docOf(file: string): string {
  return readFileSync(fileURLToPath(new URL(`../../../docs/design/${file}`, import.meta.url)), 'utf8');
}

/**
 * The ability names of every champion of the three roster docs, by champion id and slot. A champion
 * is a `## N. Name, the ...` section; its abilities table is the first table row of each slot in
 * it, whose second cell reads `Name: effects` in roster-v1.md and roster-v2.md and `Name` alone in
 * roster-v3.md. The ultimate's `(ultimate)` marker is not part of the name.
 */
function docNames(): Record<string, Partial<Record<Slot, string>>> {
  const names: Record<string, Partial<Record<Slot, string>>> = {};
  for (const file of ['roster-v1.md', 'roster-v2.md', 'roster-v3.md']) {
    let champion: string | undefined;
    for (const line of docOf(file).split('\n')) {
      const heading = /^## \d+\. (\w+), the /.exec(line);
      if (heading) {
        champion = (heading[1] as string).toLowerCase();
        continue;
      }
      if (line.startsWith('## ')) champion = undefined;
      if (!champion) continue;
      const row = /^\| (M1|M2|SPACE|Q|E|R|F) \| ([^|]+?) \|/.exec(line);
      if (!row) continue;
      const slot = row[1] as Slot;
      const own = (names[champion] ??= {});
      if (own[slot] !== undefined) continue;
      own[slot] = (row[2] as string).split(':')[0]!.replace(/ \(ultimate\)$/, '').trim();
    }
  }
  return names;
}

describe('the ability table', () => {
  it('has an entry for exactly the nine roster champions', () => {
    expect(Object.keys(ABILITY_TEXT).sort()).toEqual([...ROSTER_IDS].sort());
  });

  it.each(ROSTER_IDS)('gives %s a name and a description for each of the seven slots', (id) => {
    const entry = ABILITY_TEXT[id] as ChampionAbilityText;
    expect(Object.keys(entry.slots).sort()).toEqual([...SLOTS].sort());
    for (const slot of SLOTS) {
      const ability = entry.slots[slot];
      expect(ability.name.trim(), `${id} ${slot} name`).not.toBe('');
      expect(ability.text.trim(), `${id} ${slot} text`).not.toBe('');
      expect(ability.text, `${id} ${slot} text ends as a sentence`).toMatch(/[.!]$/);
    }
  });

  it.each(ROSTER_IDS)('gives %s EX descriptions for exactly the two slots of its kit', (id) => {
    const entry = ABILITY_TEXT[id] as ChampionAbilityText;
    const kit = KITS[id] as KitDef;
    expect(Object.keys(entry.ex).sort()).toEqual([...kit.ex].sort());
    for (const slot of kit.ex) expect(entry.ex[slot]?.trim(), `${id} ${slot} EX`).toBeTruthy();
  });

  it('shows no digit in any description, since every number comes from the kit data', () => {
    expect(digitsIn(ABILITY_TEXT)).toEqual([]);
  });

  it('finds a digit in a description, an EX description and nowhere else', () => {
    const entry = ABILITY_TEXT['hargrim'] as ChampionAbilityText;
    const dirty: Record<string, ChampionAbilityText> = {
      hargrim: {
        slots: { ...entry.slots, M1: { name: 'Maul Swing 2', text: 'Swings the maul for 12 damage.' } },
        ex: { ...entry.ex, M2: 'Hits harder, 2 m wider.' },
      },
    };
    expect(digitsIn(dirty)).toEqual(['hargrim M1', 'hargrim M2 EX']);
  });

  it('names every ability as the roster docs do', () => {
    const docs = docNames();
    for (const id of ROSTER_IDS) {
      for (const slot of SLOTS) {
        expect((ABILITY_TEXT[id] as ChampionAbilityText).slots[slot].name, `${id} ${slot}`).toBe(docs[id]?.[slot]);
      }
    }
  });

  it('reads all 63 names out of the roster docs, so the name check cannot pass on an empty parse', () => {
    const docs = docNames();
    expect(Object.keys(docs).sort()).toEqual([...ROSTER_IDS].sort());
    for (const id of ROSTER_IDS) expect(Object.keys(docs[id] ?? {}).sort(), id).toEqual([...SLOTS].sort());
  });
});

/** The text of a base slot or of an EX variant, with the ability of the kit it describes. */
interface Described {
  label: string;
  text: string;
  spec: AbilitySpec;
}

/** Every ability sentence of the table next to the kit ability it is about: 63 slots and 18 EX variants. */
function described(): Described[] {
  const all: Described[] = [];
  for (const id of ROSTER_IDS) {
    const kit = KITS[id] as KitDef;
    const entry = ABILITY_TEXT[id] as ChampionAbilityText;
    for (const slot of SLOTS) {
      all.push({ label: `${id} ${slot}`, text: entry.slots[slot].text, spec: kit.slots[slot] });
      const ex = kit.slots[slot].ex;
      const exText = entry.ex[slot];
      if (ex !== undefined && exText !== undefined) all.push({ label: `${id} ${slot} EX`, text: exText, spec: ex });
    }
  }
  return all;
}

/** The effects of an ability with what a dash fires where it ends, which is part of the same cast. */
function flat(spec: AbilitySpec): AbilityEffect[] {
  return spec.effects.flatMap((effect) => (effect.type === 'dash' ? [effect, ...effect.then] : [effect]));
}

describe('the sentences against the kit data and the sim rules', () => {
  it('reads 81 abilities, so the checks below cannot pass on an empty list', () => {
    expect(described()).toHaveLength(81);
  });

  it('says every enemy, never everyone, since no area of any kit targets both teams', () => {
    const targetsAll = described().filter(({ spec }) =>
      flat(spec).some((e) => (e.type === 'area' && e.targets === 'all') || (e.type === 'projectile' && e.endArea?.targets === 'all')),
    );
    expect(targetsAll).toEqual([]);
    for (const { label, text } of described()) expect(text, label).not.toMatch(/\beveryone\b/i);
  });

  it('says a projectile that has an end area leaves it only when it hits no one, as projectile.ts does', () => {
    const withEndArea = described().filter(({ spec }) =>
      flat(spec).some((e) => e.type === 'projectile' && e.endArea !== undefined),
    );
    expect(withEndArea.map((d) => d.label).sort()).toEqual(['ysmeer E EX', 'ysmeer Q']);
    for (const { label, text } of withEndArea) expect(text, label).toMatch(/hits no one/);
  });

  it('says the first ally for a projectile that heals and does not pierce, and never every ally', () => {
    const healers = described().filter(({ spec }) =>
      flat(spec).some((e) => e.type === 'projectile' && e.effects.length === 0 && !e.pierce),
    );
    expect(healers.map((d) => d.label).sort()).toEqual(['lumeth M2', 'lumeth M2 EX']);
    const base = healers.find((d) => d.label === 'lumeth M2') as Described;
    expect(base.text).toMatch(/first ally/);
    expect(base.text).not.toMatch(/every ally/);
  });

  it('says pierces for exactly the abilities whose projectile pierces', () => {
    for (const { label, text, spec } of described()) {
      const pierces = flat(spec).some((e) => e.type === 'projectile' && e.pierce);
      expect(/\bpierces?\b/.test(text), label).toBe(pierces);
    }
  });

  it('does not say around her or around him for an area that stays where it was placed for longer than a tick', () => {
    const lasting = described().filter(({ spec }) =>
      flat(spec).some((e) => e.type === 'area' && e.placement.type === 'self' && e.durationTicks > 1),
    );
    expect(lasting.map((d) => d.label).sort()).toEqual(['ondrel Q', 'ondrel R', 'ondrel SPACE']);
    for (const { label, text } of lasting) expect(text, label).not.toMatch(/around (her|him)\b/);
  });
});

describe('abilityText', () => {
  it('returns the entry of a champion, and nothing for an unknown id or an inherited key', () => {
    expect(abilityText('quillon')).toBe(ABILITY_TEXT['quillon']);
    expect(abilityText('placeholder')).toBeUndefined();
    expect(abilityText('constructor')).toBeUndefined();
  });
});
