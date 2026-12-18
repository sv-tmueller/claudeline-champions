import ts from 'typescript';

// The parser of `npm run trace` (#328): the lines of a hook-free Chromium trace in, the stints of
// the bots' functions out. No file reads, browser or clock. The runner
// (run.ts) reads the files, drives the match and passes the texts and the lines in. The method is
// bots.md's, "The drops of #303, measured (#318)", step 3.
//
// The log has two kinds of line. V8's start with `[`. The runner's marker lines start with `#`:
// `#window {"tick":T,"phase":P,"round":R}`, appended after each window's read of the canvas
// hooks. A V8 line takes the tick of the first marker after it.

export interface BotsNames {
  bots: ReadonlySet<string>;
  ambiguous: ReadonlySet<string>;
  candidates?: ReadonlyMap<string, readonly string[]>;
}

export interface Stint {
  name: string;
  owner?: string;
  candidates?: readonly string[];
  /** More than one source package could own this drop. */
  ambiguous: boolean;
  /** `deopt` is a bailout line, `marked` a "marking dependent code" line. */
  how: 'deopt' | 'marked';
  /** deopt-eager, deopt-lazy or deopt-soft; of the bailout line, so a mark that a lazy bailout follows has it too. */
  kind?: string;
  /** The bytecode offset of the bailout line. */
  offset?: number;
  reason: string;
  dropTick: number;
  /** The tick of the window of the first recompile line after the drop line; null when none follows. */
  backTick: number | null;
  backTarget?: 'MAGLEV' | 'TURBOFAN_JS';
  /** backTick - dropTick. */
  ticks: number | null;
  /** The drop begins after the warm-up end. */
  afterWarmUp: boolean;
}

export interface TraceReport {
  /** The first read of each round, in order. */
  roundStarts: { round: string; tick: number }[];
  warmUpEnd: number | null;
  matchEnd: number | null;
  stints: Stint[];
  /** The lines of bots functions after the last marker: printed, never dropped. */
  afterLastWindow: string[];
}

/** The warm-up of live-probe.spec.ts: the first round that begins after this tick ends it. */
export const WARM_UP_TICKS = 2100;

function declared(texts: readonly string[]): Set<string> {
  const names = new Set<string>();
  function visit(node: ts.Node): void {
    if ((ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isFunctionExpression(node))
        && node.body && node.name && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name))) {
      names.add(node.name.text);
    }
    if ((ts.isVariableDeclaration(node) || ts.isPropertyAssignment(node) || ts.isPropertyDeclaration(node))
        && node.initializer && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))
        && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name))) {
      names.add(node.name.text);
    }
    ts.forEachChild(node, visit);
  }
  for (const text of texts) visit(ts.createSourceFile('source.ts', text, ts.ScriptTarget.Latest));
  return names;
}

/** Implemented functions in bots source and names shared with other packages. */
export function botsNames(bots: readonly string[], sim: readonly string[], client: readonly string[] = []): BotsNames {
  const names = declared(bots);
  const simNames = declared(sim);
  const clientNames = declared(client);
  const candidates = new Map<string, string[]>();
  for (const name of names) {
    const packages = ['bots'];
    if (simNames.has(name)) packages.push('sim');
    if (clientNames.has(name)) packages.push('client');
    if (packages.length > 1) candidates.set(name, packages);
  }
  return { bots: names, ambiguous: new Set(candidates.keys()), candidates };
}

const BAILOUT = /^\[bailout \(kind: ([\w-]+), reason: (.*?)\): begin\..*?<JSFunction (\S+)[^>]*>/;
const OFFSET = /bytecode offset (\d+)/;
const MARKING = /^\[marking dependent code .*?<SharedFunctionInfo (\S+?)>.*reason: (.*?)\](?:\s+(?:(?:https?|file):\/\/\S+|bytecode (?:size|length)[:= ]+\d+))*\s*$/i;
const COMPILED = /^\[completed compiling .*?<JSFunction (\S+)(?: <[^>]*>)?[^>]*> \(target (MAGLEV|TURBOFAN_JS)\)(.*)$/;
const WINDOW_MARKER = /^#window (\{.*\})\s*$/;

type Event =
  | { type: 'bailout'; name: string; kind: string; reason: string; offset: number | undefined; line: string }
  | { type: 'marking'; name: string; reason: string; line: string }
  | { type: 'compiled'; name: string; target: 'MAGLEV' | 'TURBOFAN_JS'; line: string };

function readEvent(line: string, names: ReadonlySet<string>): Event | null {
  if (!line.startsWith('[')) return null;
  const bailout = BAILOUT.exec(line);
  if (bailout) {
    const name = bailout[3] as string;
    if (!names.has(name)) return null;
    const offset = OFFSET.exec(line);
    return {
      type: 'bailout',
      name,
      kind: bailout[1] as string,
      reason: bailout[2] as string,
      offset: offset ? Number(offset[1]) : undefined,
      line,
    };
  }
  const marking = MARKING.exec(line);
  if (marking) {
    const name = marking[1] as string;
    return names.has(name) ? { type: 'marking', name, reason: marking[2] as string, line } : null;
  }
  const compiled = COMPILED.exec(line);
  if (compiled) {
    const name = compiled[1] as string;
    // An on-stack replacement compile is no recompile of the function for its next call.
    if (!names.has(name) || /\bOSR\b/.test(compiled[3] as string)) return null;
    return { type: 'compiled', name, target: compiled[2] as 'MAGLEV' | 'TURBOFAN_JS', line };
  }
  return null;
}

// Keep evidence local to this trace. Several SFIs can describe one package's function.
function ownership(lines: readonly string[], names: BotsNames) {
  interface Evidence {
    name: string;
    packages: Set<string>;
    sizes: Set<string>;
  }
  const bySfi = new Map<string, Evidence>();
  const byLine = new Map<string, Evidence>();
  let header: Evidence | undefined;
  for (const line of lines) {
    const length = /^Bytecode length: (\d+)/.exec(line);
    if (header && length) header.sizes.add(length[1] as string);
    header = undefined;
    const js = /<JSFunction ([^\s>]+)(?: <[^>]*>)?(?: \(sfi = (0x[\da-f]+)\))?[^>]*>/.exec(line);
    const shared = /(0x[\da-f]+) <SharedFunctionInfo ([^>]+)>/.exec(line);
    const name = js?.[1] ?? shared?.[2];
    if (!name || !names.ambiguous.has(name)) continue;
    const address = js?.[2] ?? shared?.[1];
    const key = name + ':' + address;
    const evidence = (address && bySfi.get(key)) || { name, packages: new Set<string>(), sizes: new Set<string>() };
    if (address) bySfi.set(key, evidence);
    byLine.set(line, evidence);
    for (const match of line.matchAll(/(?:https?:\/\/[^\s/?#]+|file:\/\/)[^\s?#]*?\/packages\/(bots|sim|client)\/src\//g)) {
      evidence.packages.add(match[1] as string);
    }
    const size = /bytecode (?:size|length)[:= ]+(\d+)/i.exec(line);
    if (size) evidence.sizes.add(size[1] as string);
    if (line.startsWith('[generated bytecode for function:')) header = evidence;
  }
  const bySize = new Map<string, Set<string>>();
  for (const evidence of byLine.values()) {
    for (const size of evidence.sizes) {
      const key = evidence.name + ':' + size;
      const packages = bySize.get(key) ?? new Set<string>();
      for (const pkg of evidence.packages) packages.add(pkg);
      bySize.set(key, packages);
    }
  }
  return (line: string): string | undefined => {
    const evidence = byLine.get(line);
    if (!evidence) return;
    let packages = evidence.packages;
    if (!packages.size && evidence.sizes.size === 1) {
      const [size] = evidence.sizes;
      packages = bySize.get(evidence.name + ':' + size) ?? packages;
    }
    const [pkg] = packages;
    if (pkg && packages.size === 1 && names.candidates?.get(evidence.name)?.includes(pkg)) return pkg;
  };
}

interface Read {
  tick: number;
  phase: string;
  round: string;
}

function readMarker(line: string): Read | null {
  const match = WINDOW_MARKER.exec(line);
  if (!match) return null;
  const value = JSON.parse(match[1] as string) as { tick: number; phase: string; round: string };
  return { tick: Number(value.tick), phase: String(value.phase), round: String(value.round) };
}

export function parseTrace(
  lines: readonly string[],
  names: BotsNames,
  warmUpTicks: number = WARM_UP_TICKS,
): TraceReport {
  const ownerOf = ownership(lines, names);
  const reads: Read[] = [];
  for (const line of lines) {
    const read = readMarker(line);
    if (read) reads.push(read);
  }
  const roundStarts: { round: string; tick: number }[] = [];
  let warmUpEnd: number | null = null;
  let matchEnd: number | null = null;
  reads.forEach((read, i) => {
    const before = reads[i - 1];
    if (!before || before.round !== read.round) roundStarts.push({ round: read.round, tick: read.tick });
    // live-probe.spec.ts's condition: a round phase read at or after the warm-up ticks that is not
    // the same round as the read before.
    if (warmUpEnd === null && read.tick >= warmUpTicks && read.phase === 'round' && (!before || before.phase !== 'round' || before.round !== read.round)) {
      warmUpEnd = read.tick;
    }
    if (matchEnd === null && read.phase === 'matchEnd') matchEnd = read.tick;
  });

  const stints: Stint[] = [];
  const open = new Map<string, Stint>();
  const afterLastWindow: string[] = [];
  let pending: Event[] = [];

  const apply = (event: Event, tick: number): void => {
    const owner = ownerOf(event.line);
    const key = event.name + ':' + (owner ?? '');
    const current = open.get(key);
    if (event.type === 'compiled') {
      if (!current) return;
      current.backTick = tick;
      current.backTarget = event.target;
      current.ticks = tick - current.dropTick;
      open.delete(key);
      return;
    }
    if (current) {
      // A mark that a lazy bailout of the same function follows is one stint, dated at the mark. An
      // eager bailout is no part of the mark: it is a deopt of its own, which the open stint absorbs.
      if (event.type === 'bailout' && event.kind === 'deopt-lazy' && current.how === 'marked' && current.kind === undefined) {
        current.kind = event.kind;
        if (event.offset !== undefined) current.offset = event.offset;
      }
      return;
    }
    const stint: Stint = {
      name: event.name,
      owner,
      candidates: names.candidates?.get(event.name),
      ambiguous: !owner && names.ambiguous.has(event.name),
      how: event.type === 'bailout' ? 'deopt' : 'marked',
      reason: event.reason,
      dropTick: tick,
      backTick: null,
      ticks: null,
      afterWarmUp: warmUpEnd !== null && tick > warmUpEnd,
    };
    if (event.type === 'bailout') {
      stint.kind = event.kind;
      if (event.offset !== undefined) stint.offset = event.offset;
    }
    stints.push(stint);
    open.set(key, stint);
  };

  for (const line of lines) {
    const read = readMarker(line);
    if (read) {
      for (const event of pending) apply(event, read.tick);
      pending = [];
      continue;
    }
    const event = readEvent(line, names.bots);
    if (event) pending.push(event);
  }
  for (const event of pending) afterLastWindow.push(event.line);

  return { roundStarts, warmUpEnd, matchEnd, stints, afterLastWindow };
}

function label(stint: Stint): string {
  const kind = stint.how === 'marked' ? `marked${stint.kind ? ` ${stint.kind}` : ''}` : (stint.kind ?? 'deopt');
  return stint.offset === undefined ? kind : `${kind} @${stint.offset}`;
}

function stintLine(stint: Stint, matchEnd: number | null): string {
  const head = `  ${label(stint)} ${stint.reason}: drop ${stint.dropTick}, `;
  if (stint.backTick !== null) return `${head}back ${stint.backTick} in ${stint.backTarget} (${stint.ticks} ticks)`;
  if (matchEnd === null) return `${head}open (no match end was read)`;
  return `${head}open to the match end at ${matchEnd} (${matchEnd - stint.dropTick} ticks)`;
}

function displayName(stint: Stint): string {
  if (stint.owner) return `${stint.name} [${stint.owner}]`;
  return stint.name + (stint.ambiguous ? '*' : '');
}

export function formatReport(report: TraceReport): string {
  const out: string[] = [];
  out.push(`Rounds: ${report.roundStarts.map((r) => `${r.round} at ${r.tick}`).join(', ') || 'none'}`);
  out.push(`Warm-up end ${report.warmUpEnd ?? 'not reached'}, match end ${report.matchEnd ?? 'not reached'}`);
  out.push('');
  const groups = new Map<string, Stint[]>();
  for (const stint of report.stints) {
    const name = displayName(stint);
    const group = groups.get(name);
    if (group) group.push(stint);
    else groups.set(name, [stint]);
  }
  for (const [name, stints] of groups) {
    out.push(name);
    for (const stint of stints) out.push(stintLine(stint, report.matchEnd));
  }
  if (groups.size === 0) out.push('No drop of a bots function.');
  out.push('');
  for (const [name, stints] of groups) {
    const first = stints[0];
    if (first?.ambiguous && first.candidates) out.push(`${name} = ${first.candidates.join(' or ')}`);
  }
  out.push('"open" means no compile line of the function\'s own after the drop; it may be inlined into its caller.');
  out.push('A tick is that of the window whose read follows the line: 29, 59, ... , 30k + 29.');
  if (report.afterLastWindow.length > 0) {
    out.push('');
    out.push(`Lines of bots functions after the last window (${report.afterLastWindow.length}):`);
    for (const line of report.afterLastWindow) out.push(`  ${line}`);
  }
  out.push('');
  const late = report.stints.filter((s) => s.afterWarmUp);
  const summary = late.map((s) => `${displayName(s)}${s.offset === undefined ? '' : ` @${s.offset}`} at ${s.dropTick}`);
  out.push(`Drops after the warm-up end ${report.warmUpEnd ?? '(not reached)'}: ${summary.length > 0 ? summary.join(', ') : 'none'}`);
  return `${out.join('\n')}\n`;
}
