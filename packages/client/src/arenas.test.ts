import { parseArenaDef } from '@claudeline/sim';
import { describe, expect, it } from 'vitest';
import arena01Json from '../../../data/arenas/arena01.json';
import arena02Json from '../../../data/arenas/arena02.json';
import arena03Json from '../../../data/arenas/arena03.json';
import lockworksJson from '../../../data/arenas/lockworks.json';
import meridianJson from '../../../data/arenas/meridian.json';
import quarryJson from '../../../data/arenas/quarry.json';
import { arenaById, pageArenas } from './arenas';
import { parseLaunch, selectLaunch } from './launch';

const ARENAS = [parseArenaDef(arena01Json), parseArenaDef(arena02Json)];

describe('arenaById', () => {
  it('returns the arena with the id', () => {
    expect(arenaById(ARENAS, 'arena02').id).toBe('arena02');
    expect(arenaById(ARENAS, 'arena01').id).toBe('arena01');
  });

  it('throws on a missing id, naming it', () => {
    expect(() => arenaById(ARENAS, 'arena03')).toThrow(/arena03/);
    expect(() => arenaById([], 'arena01')).toThrow(/arena01/);
  });
});

describe('pageArenas', () => {
  // By file name, as the page reads them.
  const files = [arena01Json, arena02Json, arena03Json, lockworksJson, meridianJson, quarryJson];
  const ids = pageArenas(files).map((arena) => arena.id);

  it('gives the select the three arenas of data/arena-order.json', () => {
    expect(ids).toEqual(['arena01', 'arena02', 'arena03']);
  });

  it('starts the default arena for an address that names an arena outside the list', () => {
    for (const id of ['quarry', 'lockworks', 'meridian']) {
      expect(parseLaunch(`?arena=${id}`, ['hargrim'], ids, false).arena, id).toBe('arena01');
      expect(selectLaunch(`?arena=${id}`, ['hargrim'], ids).arena, id).toBe('arena01');
    }
  });
});
