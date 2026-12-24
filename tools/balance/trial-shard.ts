// Throwaway (spike/arena-size): one arena and one seed of the 2v2 harness matches, as JSON.
import { writeFileSync } from 'node:fs';
import { configs, playMatch, xOnTeamA } from './harness.ts';
import { loadInputs } from './inputs.ts';

const [arenaId, seedText, out] = process.argv.slice(2) as [string, string, string];
const seed = Number(seedText);
const inputs = loadInputs(new URL('../../', import.meta.url));
const arena = inputs.arenas.find((a) => a.id === arenaId);
if (!arena) throw new Error(`no arena ${arenaId}`);
const rows = configs(inputs.kits.map((k) => k.id))
  .filter((c) => c.mode === '2v2')
  .map((c) => {
    const r = playMatch(c, arena, inputs.kits, seed, undefined, inputs.orbs.get(arena.id));
    const xTeam = xOnTeamA(seed) ? 'A' : 'B';
    return { x: c.x, y: c.y, fill: c.fill[0], seed, xWon: r.winner === null ? null : r.winner === xTeam, rounds: r.rounds };
  });
writeFileSync(out, JSON.stringify(rows));
const cpu = process.cpuUsage();
console.log(arenaId, seedText, rows.length, 'matches', Math.round((cpu.user + cpu.system) / 1e6), 'CPU s');
