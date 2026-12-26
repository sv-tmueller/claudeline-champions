import { offeredArenas, parseArenaDef, type ArenaDef } from '@claudeline/sim';
import arenaOrder from '../../../data/arena-order.json';

/**
 * The arenas of the page, for the match, the champion screen and the online screen: the ones
 * data/arena-order.json lists, in its order. `files` is every parsed file of
 * data/arenas, each validated by parseArenaDef, so a bad file is a page error, and so
 * is a wrong list. An arena that is not listed cannot be reached.
 */
export function pageArenas(files: readonly unknown[]): ArenaDef[] {
  return offeredArenas(files.map((json) => parseArenaDef(json)), arenaOrder);
}

/**
 * The small arenas of data/test-arenas, sorted by id. Only a dev build loads them: its address opens
 * one for the browser tests, and no list offers them.
 */
export function testArenas(files: readonly unknown[]): ArenaDef[] {
  return offeredArenas(files.map((json) => parseArenaDef(json)), undefined);
}

/**
 * The arena with the id. The launch only ever names an id from the loaded list,
 * so a missing one is a defect and throws, as the kit lookup of match-setup does.
 */
export function arenaById(arenas: readonly ArenaDef[], id: string): ArenaDef {
  const arena = arenas.find((candidate) => candidate.id === id);
  if (!arena) throw new Error(`the arena "${id}" is not loaded`);
  return arena;
}
