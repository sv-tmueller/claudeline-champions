// Throwaway (spike/balance-study): plays a batch of variants over 4 processes.
//   node --experimental-strip-types --import ./tools/balance/register.ts tools/balance/study/run.ts <batch.json> <out dir>
// A batch: { arenas, modes, seeds, metrics?, sample?, variants: [{ name, kits?, spike? }] }. `sample` keeps every n-th
// 3v3 fill, another set for each seed.
import { fork } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { configs } from '../harness.ts';
import { HARNESS_KITS } from '../inputs.ts';
import type { Job, Sums, Variant } from './worker.ts';

const [batchFile, outDir] = process.argv.slice(2) as [string, string];
interface Batch { arenas: string[]; modes: string[]; seeds: number[]; metrics?: boolean; sample?: number; tag?: string; variants: Variant[] }
const batch = JSON.parse(readFileSync(batchFile, 'utf8')) as Batch;
mkdirSync(outDir, { recursive: true });
const jobs: Job[] = [];
const all = configs(HARNESS_KITS);
const file = (v: Variant): string => `${outDir}/${batch.tag === undefined ? '' : batch.tag + '-'}${v.name}.json`;
const todo = batch.variants.filter((v) => !existsSync(file(v)));
const results = new Map<string, { job: Job; rows: unknown[]; sums: Sums | null }[]>();
for (const variant of todo) {
  results.set(variant.name, []);
  for (const mode of batch.modes) for (const arena of batch.arenas) for (const seed of batch.seeds) {
    const n = mode === '3v3' ? (batch.sample ?? 1) : 1;
    const list = all.filter((c) => c.mode === mode).filter((_, i) => (i + seed * 5) % n === 0);
    for (let i = 0; i < list.length; i += 21) jobs.push({ id: jobs.length, variant, arena, seed, configs: list.slice(i, i + 21), metrics: batch.metrics === true });
  }
}
const started = Date.now();
let next = 0, done = 0;
const worker = fileURLToPath(new URL('./worker.ts', import.meta.url));
for (let w = 0; w < Math.min(4, jobs.length); w++) {
  const child = fork(worker, [], { execArgv: process.execArgv });
  child.on('exit', (code) => { if (code !== 0 && code !== null) { console.error('worker failed', code); process.exit(1); } });
  const give = (): void => { const job = jobs[next++]; if (job) child.send(job); else child.disconnect(); };
  child.on('message', (m: 'ready' | { id: number; rows: unknown[]; sums: Sums | null }) => {
    if (m !== 'ready') {
      const job = jobs[m.id] as Job;
      results.get(job.variant.name)?.push({ job, rows: m.rows, sums: m.sums });
      if (++done === jobs.length) finish();
    }
    give();
  });
}
function finish(): void {
  for (const variant of todo) {
    const parts = (results.get(variant.name) ?? []).sort((a, b) => a.job.id - b.job.id);
    const sums: Sums = {};
    for (const p of parts) for (const [id, row] of Object.entries(p.sums ?? {})) for (const [k, n] of Object.entries(row)) {
      const into = (sums[id] ??= {}); into[k] = (into[k] ?? 0) + n;
    }
    const rows = parts.flatMap((p) => p.rows.map((r) => ({ arena: p.job.arena, ...(r as object) })));
    writeFileSync(file(variant), JSON.stringify({ variant, arenas: batch.arenas, modes: batch.modes, seeds: batch.seeds, rows, ...(batch.metrics === true ? { sums } : {}) }));
  }
  console.log(`${todo.length} variants, ${jobs.reduce((n, j) => n + j.configs.length, 0)} matches, ${Math.round((Date.now() - started) / 1000)} s`);
}
