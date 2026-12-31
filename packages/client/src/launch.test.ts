import { createBot } from '@claudeline/bots';
import { describe, expect, it } from 'vitest';
import { DEV_LAUNCH_KEYS } from './dev-launch';
import { DIFFICULTIES, opensSelect, parseLaunch, relaunch, selectLaunch } from './launch';

const KITS = ['hargrim', 'quillon'];
const ARENAS = ['arena01', 'arena02'];
const SETUP = { champion: 'hargrim', opponent: 'hargrim', difficulty: 'normal', allyDifficulty: 'normal', arena: 'arena01', teamSize: 2 } as const;

describe('parseLaunch', () => {
  it('starts the match as hargrim on normal by default', () => {
    expect(parseLaunch('', KITS, ARENAS, false)).toEqual({
      scene: 'match',
      champion: 'hargrim',
      opponent: 'hargrim',
      difficulty: 'normal',
      allyDifficulty: 'normal',
      arena: 'arena01',
      teamSize: 2,
    });
  });

  it('reads a leading question mark like none', () => {
    expect(parseLaunch('?champion=quillon', KITS, ARENAS, false).champion).toBe('quillon');
    expect(parseLaunch('champion=quillon', KITS, ARENAS, false).champion).toBe('quillon');
  });

  it('picks the first kit of the roster order when the champion is missing, whatever the list order', () => {
    expect(parseLaunch('', ['quillon', 'hargrim'], ARENAS, false).champion).toBe('hargrim');
    expect(parseLaunch('', ['quillon'], ARENAS, false).champion).toBe('quillon');
  });

  it('falls back to the first kit for a champion without a kit', () => {
    expect(parseLaunch('?champion=lumeth', KITS, ARENAS, false).champion).toBe('hargrim');
    expect(parseLaunch('?champion=nobody', KITS, ARENAS, false).champion).toBe('hargrim');
    expect(parseLaunch('?champion=', KITS, ARENAS, false).champion).toBe('hargrim');
  });

  it('reads no inherited object key as a champion', () => {
    expect(parseLaunch('?champion=constructor', KITS, ARENAS, false).champion).toBe('hargrim');
  });

  it('reads the difficulty', () => {
    expect(parseLaunch('?difficulty=easy', KITS, ARENAS, false).difficulty).toBe('easy');
    expect(parseLaunch('?difficulty=hard', KITS, ARENAS, false).difficulty).toBe('hard');
    expect(parseLaunch('?difficulty=normal', KITS, ARENAS, false).difficulty).toBe('normal');
  });

  it('reads any other difficulty as normal', () => {
    for (const bad of ['', 'EASY', 'impossible', 'constructor', '__proto__']) {
      expect(parseLaunch(`?difficulty=${bad}`, KITS, ARENAS, false).difficulty, bad).toBe('normal');
    }
  });

  it('opens the sandbox only in a dev build', () => {
    expect(parseLaunch('?scene=sandbox', KITS, ARENAS, true).scene).toBe('sandbox');
    expect(parseLaunch('?scene=sandbox', KITS, ARENAS, false).scene).toBe('match');
    expect(parseLaunch('?scene=other', KITS, ARENAS, true).scene).toBe('match');
  });

  // The sandbox plays the pick when it has the kit (createLocalMatch), so the probe of the preview key can hold a
  // teleport slot (Quillon's SPACE, #436); with no pick, or a pick that is no kit, it is the first kit of the roster.
  it('reads the champion in the sandbox as it does in a match, and Hargrim when the address names none', () => {
    expect(parseLaunch('?scene=sandbox&champion=quillon', KITS, ARENAS, true).champion).toBe('quillon');
    expect(parseLaunch('?scene=sandbox', KITS, ARENAS, true).champion).toBe('hargrim');
    expect(parseLaunch('?scene=sandbox&champion=nobody', KITS, ARENAS, true).champion).toBe('hargrim');
  });

  // The pause and the champion screen show `launch.champion`, so it must be the champion the sandbox plays: any
  // loaded kit (createLocalMatch).
  it('reads any loaded kit in the sandbox, which plays it, and an unknown one as Hargrim', () => {
    const kits = ['hargrim', 'quillon', 'lumeth'];
    for (const id of kits) expect(parseLaunch(`?scene=sandbox&champion=${id}`, kits, ARENAS, true).champion, id).toBe(id);
    expect(parseLaunch('?scene=sandbox&champion=nobody', kits, ARENAS, true).champion).toBe('hargrim');
  });

  it('ignores the sandbox and its pick rules in a production build', () => {
    const kits = ['hargrim', 'quillon', 'lumeth'];
    expect(parseLaunch('?scene=sandbox&champion=lumeth', kits, ARENAS, false)).toMatchObject({ scene: 'match', champion: 'lumeth' });
  });

  it('reads the ally difficulty beside the enemy difficulty', () => {
    expect(parseLaunch('?difficulty=easy&allydifficulty=hard', KITS, ARENAS, false)).toMatchObject({ difficulty: 'easy', allyDifficulty: 'hard' });
    expect(parseLaunch('?allydifficulty=easy', KITS, ARENAS, false)).toMatchObject({ difficulty: 'normal', allyDifficulty: 'easy' });
  });

  it('gives the ally bots the enemy difficulty when theirs is absent or unknown', () => {
    for (const ally of ['', '&allydifficulty=', '&allydifficulty=brutal', '&allydifficulty=Easy', '&allydifficulty=constructor', '&allyDifficulty=easy']) {
      expect(parseLaunch(`?difficulty=hard${ally}`, KITS, ARENAS, false), ally).toMatchObject({ difficulty: 'hard', allyDifficulty: 'hard' });
    }
  });

  it('keeps the difficulty in the sandbox', () => {
    expect(parseLaunch('?scene=sandbox&difficulty=hard', KITS, ARENAS, true).difficulty).toBe('hard');
  });
});

describe('parseLaunch: the arena', () => {
  it('reads ?arena=arena02 as arena02', () => {
    expect(parseLaunch('?arena=arena02', KITS, ARENAS, false).arena).toBe('arena02');
    expect(parseLaunch('?arena=arena01', KITS, ARENAS, false).arena).toBe('arena01');
  });

  it('reads an unknown, empty or inherited id as the first id', () => {
    for (const bad of ['arena03', '', 'constructor', '__proto__', 'ARENA02']) {
      expect(parseLaunch(`?arena=${bad}`, KITS, ARENAS, false).arena, bad).toBe('arena01');
    }
  });

  it('reads the first id of a list that does not start with arena01', () => {
    expect(parseLaunch('', KITS, ['arena02', 'arena03'], false).arena).toBe('arena02');
    expect(parseLaunch('?arena=arena09', KITS, ['arena02', 'arena03'], false).arena).toBe('arena02');
  });

  it('starts the first offered arena for an address with no arena, an unknown one or a small one', () => {
    const offered = ['quarry', 'lockworks', 'meridian'];
    for (const search of ['', '?arena=yard', '?arena=arena01']) {
      expect(parseLaunch(search, KITS, offered, false).arena, search).toBe('quarry');
    }
  });

  it('opens a small arena by address when the dev build adds it, and still defaults to the first offered one', () => {
    const dev = ['quarry', 'lockworks', 'meridian', 'arena01'];
    expect(parseLaunch('?arena=arena01', KITS, dev, true).arena).toBe('arena01');
    expect(parseLaunch('', KITS, dev, true).arena).toBe('quarry');
    expect(parseLaunch('?arena=yard', KITS, dev, true).arena).toBe('quarry');
  });

  it('keeps arena01 in the sandbox whatever the address asks, because the walk spec and the probe stand on its coordinates', () => {
    expect(parseLaunch('?scene=sandbox&arena=arena02', KITS, ARENAS, true).arena).toBe('arena01');
    expect(parseLaunch('?scene=sandbox&arena=quarry', KITS, ['quarry', 'arena01'], true).arena).toBe('arena01');
  });

  it('keeps the arena next to the other parameters', () => {
    expect(parseLaunch('?champion=quillon&difficulty=hard&arena=arena02', KITS, ARENAS, false)).toEqual({
      scene: 'match',
      champion: 'quillon',
      opponent: 'hargrim',
      difficulty: 'hard',
      allyDifficulty: 'hard',
      arena: 'arena02',
      teamSize: 2,
    });
  });
});

describe('parseLaunch: the team size', () => {
  it('reads ?teamsize=1, 2 and 3 as these sizes', () => {
    for (const size of [1, 2, 3]) expect(parseLaunch(`?teamsize=${size}`, KITS, ARENAS, false).teamSize).toBe(size);
  });

  it('reads any other value as 2', () => {
    for (const bad of ['', '4', '0', '1v1', '01', '-1', '3v3', '03', '3.0', ' 3', 'constructor', '__proto__']) {
      expect(parseLaunch(`?teamsize=${bad}`, KITS, ARENAS, false).teamSize, bad).toBe(2);
    }
  });

  it('keeps the team size next to the other parameters', () => {
    expect(parseLaunch('?champion=quillon&difficulty=hard&arena=arena02&teamsize=3', KITS, ARENAS, false)).toEqual({
      scene: 'match',
      champion: 'quillon',
      opponent: 'hargrim',
      difficulty: 'hard',
      allyDifficulty: 'hard',
      arena: 'arena02',
      teamSize: 3,
    });
  });

  it('reads 2 in the sandbox whatever the address asks, because its roster is four champions', () => {
    for (const size of [1, 3]) expect(parseLaunch(`?scene=sandbox&teamsize=${size}`, KITS, ARENAS, true).teamSize).toBe(2);
  });
});

describe('parseLaunch: the opponent of a 1v1', () => {
  it('reads any loaded kit, the same one as the champion included', () => {
    expect(parseLaunch('?champion=hargrim&teamsize=1&opponent=quillon', KITS, ARENAS, false)).toMatchObject({ champion: 'hargrim', opponent: 'quillon', teamSize: 1 });
    expect(parseLaunch('?champion=quillon&teamsize=1&opponent=quillon', KITS, ARENAS, false)).toMatchObject({ champion: 'quillon', opponent: 'quillon' });
  });

  it('reads a missing or unknown one as the first kit of the roster, whatever the champion is', () => {
    for (const bad of ['', '&opponent=', '&opponent=lumeth', '&opponent=nobody', '&opponent=constructor', '&opponent=Quillon']) {
      expect(parseLaunch(`?champion=quillon&teamsize=1${bad}`, KITS, ARENAS, false).opponent, bad).toBe('hargrim');
    }
  });
});

describe('DIFFICULTIES', () => {
  it('lists the three tiers of the bots, and each one makes a bot', () => {
    expect(DIFFICULTIES).toEqual(['easy', 'normal', 'hard']);
    for (const difficulty of DIFFICULTIES) expect(() => createBot(1, difficulty, 1)).not.toThrow();
  });
});

describe('opensSelect', () => {
  it('opens on a bare address, a lone question mark and unrelated keys', () => {
    for (const search of ['', '?', '?foo=1', '?utm_source=x', '?server=', '?foo=1&bar=2']) {
      expect(opensSelect(search, []), search).toBe(true);
    }
  });

  it('skips the screen when any of the six keys is present, whatever the value', () => {
    for (const key of ['champion', 'difficulty', 'allydifficulty', 'arena', 'teamsize', 'opponent']) {
      for (const value of ['', 'hargrim', 'brutal', '4', 'constructor']) {
        expect(opensSelect(`?${key}=${value}`, []), `${key}=${value}`).toBe(false);
      }
      expect(opensSelect(`?foo=1&${key}=x`, []), key).toBe(false);
      expect(opensSelect(key, []), `${key} without a value`).toBe(false);
    }
  });

  it('reads a leading question mark like none, and the keys case-sensitively', () => {
    expect(opensSelect('champion=quillon', [])).toBe(false);
    expect(opensSelect('?Champion=x', [])).toBe(true);
    expect(opensSelect('?TEAMSIZE=3', [])).toBe(true);
  });

  it('counts the dev keys it is given and no others', () => {
    for (const search of ['?scene=sandbox', '?timescale=100', '?scene=', '?timescale=']) {
      expect(opensSelect(search, DEV_LAUNCH_KEYS), search).toBe(false);
      expect(opensSelect(search, []), search).toBe(true);
    }
    expect(opensSelect('?foo=1', DEV_LAUNCH_KEYS)).toBe(true);
    expect(opensSelect('', DEV_LAUNCH_KEYS)).toBe(true);
  });
});

describe('relaunch', () => {
  it('writes the whole setup, so the address reads back as the same launch and skips the menus', () => {
    for (const champion of KITS) {
      for (const difficulty of DIFFICULTIES) {
        for (const allyDifficulty of DIFFICULTIES) {
          for (const arena of ARENAS) {
            for (const [teamSize, opponent] of [[1, 'hargrim'], [1, 'quillon'], [2, 'hargrim'], [3, 'hargrim']] as const) {
              const setup = { champion, opponent, difficulty, allyDifficulty, arena, teamSize };
              const query = relaunch(setup);
              expect(query.startsWith('?'), query).toBe(true);
              expect(parseLaunch(query, KITS, ARENAS, false), query).toEqual({ scene: 'match', ...setup });
              expect(opensSelect(query, []), query).toBe(false);
              expect(opensSelect(query, DEV_LAUNCH_KEYS), query).toBe(false);
            }
          }
        }
      }
    }
  });

  it('writes the four keys in a fixed order', () => {
    expect(relaunch(SETUP)).toBe('?champion=hargrim&difficulty=normal&arena=arena01&teamsize=2');
  });

  it('writes the opponent for a 1v1 only', () => {
    expect(relaunch({ ...SETUP, teamSize: 1, opponent: 'quillon' })).toBe(
      '?champion=hargrim&difficulty=normal&arena=arena01&teamsize=1&opponent=quillon',
    );
    for (const teamSize of [2, 3] as const) {
      expect(relaunch({ ...SETUP, teamSize, opponent: 'quillon' })).toBe(relaunch({ ...SETUP, teamSize }));
    }
  });

  it('writes the ally difficulty only when it is not the enemy difficulty', () => {
    expect(relaunch({ ...SETUP, allyDifficulty: 'hard' })).toBe(
      '?champion=hargrim&difficulty=normal&allydifficulty=hard&arena=arena01&teamsize=2',
    );
    expect(relaunch({ ...SETUP, difficulty: 'hard', allyDifficulty: 'hard' })).toBe(
      '?champion=hargrim&difficulty=hard&arena=arena01&teamsize=2',
    );
  });
});

describe('the graphics setting', () => {
  it('is read for the exact value realistic only, and is absent otherwise', () => {
    expect(parseLaunch('?graphics=realistic', KITS, ARENAS, false).graphics).toBe('realistic');
    for (const search of ['', '?graphics=', '?graphics', '?graphics=Realistic', '?graphics=classic', '?Graphics=realistic']) {
      expect('graphics' in parseLaunch(search, KITS, ARENAS, false), search).toBe(false);
    }
  });

  it('is not a launch key, so the champion screen opens with it', () => {
    expect(opensSelect('?graphics=realistic', [])).toBe(true);
  });

  it('is written last by relaunch, and nothing is written without it', () => {
    expect(relaunch({ ...SETUP, graphics: 'realistic' })).toBe(
      '?champion=hargrim&difficulty=normal&arena=arena01&teamsize=2&graphics=realistic',
    );
    expect(relaunch(SETUP)).toBe(
      '?champion=hargrim&difficulty=normal&arena=arena01&teamsize=2',
    );
  });

  it('is all the champion screen takes from the address it opens on', () => {
    expect(selectLaunch('?graphics=realistic&utm=1', KITS, ARENAS)).toEqual({
      ...parseLaunch('', KITS, ARENAS, false),
      graphics: 'realistic',
    });
    expect(selectLaunch('?graphics=Realistic', KITS, ARENAS)).toEqual(parseLaunch('', KITS, ARENAS, false));
  });
});
