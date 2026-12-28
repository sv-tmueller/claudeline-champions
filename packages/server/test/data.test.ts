import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { loadRoomData } from '../src/data';
import { createLobby } from '../src/lobby';

// The server is the authority on data (online design section 5, Lists): all kits sorted by id, the
// arenas through parseArenaDef, the roster and the listings with each arena's largest team size.

const repoData = new URL('../../../data/', import.meta.url);

function jsonNames(dir: string): string[] {
  return readdirSync(new URL(dir, repoData))
    .filter((name) => name.endsWith('.json'))
    .sort();
}

describe('loadRoomData on the shipped data', () => {
  const data = loadRoomData();

  it('holds every kit file, sorted by id, and the roster is their ids in that order', () => {
    const ids = jsonNames('kits/').map((name) => {
      const kit = JSON.parse(readFileSync(new URL(`kits/${name}`, repoData), 'utf8')) as { id: string };
      return kit.id;
    });
    expect(data.kits.map((k) => k.id)).toEqual([...ids].sort());
    expect(data.roster).toEqual(data.kits.map((k) => k.id));
    expect(data.roster.length).toBeGreaterThanOrEqual(4);
  });

  it('lists Quarry Court, The Lockworks and The Meridian, in this order, each with room for 3v3', () => {
    expect(data.listings).toEqual([
      { id: 'quarry', name: 'Quarry Court', maxTeamSize: 3 },
      { id: 'lockworks', name: 'The Lockworks', maxTeamSize: 3 },
      { id: 'meridian', name: 'The Meridian', maxTeamSize: 3 },
    ]);
    // A new room starts on the first listing.
    expect(createLobby(data).settings.arenaId).toBe('quarry');
  });

  it('holds the arenas of arena-order.json, in its order, with a listing each', () => {
    const order = JSON.parse(readFileSync(new URL('arena-order.json', repoData), 'utf8')) as string[];
    expect(data.arenas.map((a) => a.id)).toEqual(data.listings.map((l) => l.id));
    expect(data.arenas.map((a) => a.id)).toEqual(order);
    for (const listing of data.listings) {
      const arena = data.arenas.find((a) => a.id === listing.id);
      expect(listing.name).toBe(arena?.name);
      const spawns = Math.min(arena?.spawns.teamA.length ?? 0, arena?.spawns.teamB.length ?? 0);
      expect(listing.maxTeamSize).toBe(spawns >= 3 ? 3 : 2);
    }
  });
});

describe('loadRoomData orb points', () => {
  it('holds the shipped orb point of each arena, read from data/orbs.json', () => {
    const data = loadRoomData();
    expect(data.orbs.get('quarry')).toEqual({ x: 0, y: 2.5 });
    expect(data.orbs.get('lockworks')).toEqual({ x: 0, y: 0 });
    expect(data.orbs.size).toBe(data.arenas.length);
  });
});

describe('loadRoomData on a data directory of its own', () => {
  function arenaFile(id: string, teamA: number, teamB: number): string {
    const base = JSON.parse(readFileSync(new URL('test-arenas/arena01.json', repoData), 'utf8')) as {
      id: string;
      name: string;
      spawns: { teamA: [number, number][]; teamB: [number, number][] };
    };
    const spawn = (n: number): [number, number][] => Array.from({ length: n }, (_, i) => [1 + i, 1]);
    return JSON.stringify({ ...base, id, name: `Arena ${id}`, spawns: { teamA: spawn(teamA), teamB: spawn(teamB) } });
  }

  const made: string[] = [];
  afterAll(() => {
    for (const dir of made) rmSync(dir, { recursive: true, force: true });
  });

  function dataDir(): { root: URL; dir: string } {
    const dir = mkdtempSync(join(tmpdir(), '167-data-'));
    made.push(dir);
    mkdirSync(join(dir, 'kits'));
    mkdirSync(join(dir, 'arenas'));
    const kit = JSON.parse(readFileSync(new URL('kits/hargrim.json', repoData), 'utf8')) as object;
    writeFileSync(join(dir, 'kits', 'b.json'), JSON.stringify({ ...kit, id: 'zeta' }));
    writeFileSync(join(dir, 'kits', 'a.json'), JSON.stringify({ ...kit, id: 'alpha' }));
    return { root: pathToFileURL(`${dir}/`), dir };
  }

  it('sorts by id rather than by file name, caps the team size at 3 and drops arenas under 2', () => {
    const { root, dir } = dataDir();
    writeFileSync(join(dir, 'arenas', 'a.json'), arenaFile('zz', 5, 4));
    writeFileSync(join(dir, 'arenas', 'b.json'), arenaFile('mm', 3, 2));
    writeFileSync(join(dir, 'arenas', 'c.json'), arenaFile('aa', 1, 3));
    writeFileSync(join(dir, 'arenas', 'd.json'), arenaFile('bb', 2, 2));
    const data = loadRoomData(root);
    expect(data.kits.map((k) => k.id)).toEqual(['alpha', 'zeta']);
    expect(data.roster).toEqual(['alpha', 'zeta']);
    expect(data.listings).toEqual([
      { id: 'bb', name: 'Arena bb', maxTeamSize: 2 },
      { id: 'mm', name: 'Arena mm', maxTeamSize: 2 },
      { id: 'zz', name: 'Arena zz', maxTeamSize: 3 },
    ]);
    expect(data.arenas.map((a) => a.id)).toEqual(['bb', 'mm', 'zz']);
  });

  it('offers the arenas of arena-order.json in its order, and no other', () => {
    const { root, dir } = dataDir();
    for (const id of ['aa', 'bb', 'cc']) writeFileSync(join(dir, 'arenas', `${id}.json`), arenaFile(id, 3, 3));
    writeFileSync(join(dir, 'arena-order.json'), JSON.stringify(['bb', 'aa']));
    writeFileSync(join(dir, 'orbs.json'), JSON.stringify({ bb: { x: 0, y: 2.5 }, cc: { x: 0, y: 2.5 } }));
    const data = loadRoomData(root);
    expect(data.listings.map((l) => l.id)).toEqual(['bb', 'aa']);
    expect(data.arenas.map((a) => a.id)).toEqual(['bb', 'aa']);
    expect([...data.orbs.keys()]).toEqual(['bb']);
    // A new room starts on the first listing.
    expect(createLobby(data).settings.arenaId).toBe('bb');
  });

  it('throws on a broken arena-order.json', () => {
    const { root, dir } = dataDir();
    writeFileSync(join(dir, 'arenas', 'a.json'), arenaFile('aa', 3, 3));
    writeFileSync(join(dir, 'arena-order.json'), '["aa",');
    expect(() => loadRoomData(root)).toThrow(SyntaxError);
    writeFileSync(join(dir, 'arena-order.json'), JSON.stringify(['aa', 'zz']));
    expect(() => loadRoomData(root)).toThrow('Invalid arena order: no arena has the id "zz"');
  });

  it('has no orb for a data directory without orbs.json, and none for an arena without a row', () => {
    const { root, dir } = dataDir();
    writeFileSync(join(dir, 'arenas', 'a.json'), arenaFile('aa', 3, 3));
    expect(loadRoomData(root).orbs.size).toBe(0);
    writeFileSync(join(dir, 'orbs.json'), JSON.stringify({ other: { x: 0, y: 0 } }));
    expect(loadRoomData(root).orbs.size).toBe(0);
  });

  it('reads the row of an arena from orbs.json', () => {
    const { root, dir } = dataDir();
    writeFileSync(join(dir, 'arenas', 'a.json'), arenaFile('aa', 3, 3));
    writeFileSync(join(dir, 'orbs.json'), JSON.stringify({ aa: { x: 0, y: 2.5 } }));
    expect(loadRoomData(root).orbs.get('aa')).toEqual({ x: 0, y: 2.5 });
  });

  it('throws Invalid orb table for a row that is not a valid point', () => {
    const { root, dir } = dataDir();
    writeFileSync(join(dir, 'arenas', 'a.json'), arenaFile('aa', 3, 3));
    writeFileSync(join(dir, 'orbs.json'), JSON.stringify({ aa: { x: 3, y: 1 } }));
    expect(() => loadRoomData(root)).toThrow(/Invalid orb table/);
  });

  it('refuses a data directory with no arena a team of two fits', () => {
    const { root, dir } = dataDir();
    writeFileSync(join(dir, 'arenas', 'a.json'), arenaFile('tiny', 1, 1));
    expect(() => loadRoomData(root)).toThrow(/arena/);
  });
});
