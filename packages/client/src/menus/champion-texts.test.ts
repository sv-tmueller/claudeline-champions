import { describe, expect, it } from 'vitest';
import { ROSTER_IDS } from '../roster';
import { CHAMPION_TEXTS } from './champion-texts';

describe('the champion texts', () => {
  it('name the nine champions, each with every text and a colour', () => {
    expect(Object.keys(CHAMPION_TEXTS).sort()).toEqual([...ROSTER_IDS].sort());
    for (const [id, { title, role, plays, colour }] of Object.entries(CHAMPION_TEXTS)) {
      for (const text of [title, role, plays]) expect(text.trim(), id).not.toBe('');
      expect(colour, id).toMatch(/^#[0-9A-F]{6}$/);
    }
  });
});
