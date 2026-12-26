import type { ArenaDef } from '@claudeline/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildResult } from './result-dom';
import { parseLaunch } from './launch';

// The result panel of an online match (online design section 9, Menu): one button back to the lobby and no
// select links, since a link starts a local match. Built over
// a fake document, as scoreboard-dom.test.ts does, so node reads what was built.

interface Built {
  tag: string;
  attributes: Record<string, string>;
  textContent: string | null;
  children: Built[];
  setAttribute(name: string, value: string): void;
  appendChild(child: Built): void;
  addEventListener(): void;
}

function built(tag: string): Built {
  const element: Built = {
    tag,
    attributes: {},
    textContent: null,
    children: [],
    setAttribute(name, value) {
      element.attributes[name] = value;
    },
    appendChild(child) {
      element.children.push(child);
    },
    addEventListener() {},
  };
  return element;
}

function all(root: Built): Built[] {
  return [root, ...root.children.flatMap(all)];
}

function find(root: Built, name: string, value: string): Built[] {
  return all(root).filter((element) => element.attributes[name] === value);
}

const SPAWNS = { teamA: [[-12, 2], [-12, -2]], teamB: [[12, 2], [12, -2]] } as ArenaDef['spawns'];
const ARENAS = [{ id: 'arena01', name: 'Arena 1', spawns: SPAWNS }];
const KIT_IDS = ['hargrim', 'quillon'];
const LAUNCH = parseLaunch('', KIT_IDS, ['arena01'], false);

describe('the online result panel', () => {
  afterEach(() => vi.unstubAllGlobals());

  function root(): Built {
    vi.stubGlobal('document', { createElement: built, createElementNS: (_ns: string, tag: string) => built(tag) });
    return built('div');
  }
  it('builds the local result panel with its select links', () => {
    const host = root();
    buildResult(host as unknown as HTMLElement, KIT_IDS, ARENAS, LAUNCH, false);
    expect(find(host, 'data-champion', 'hargrim')).toHaveLength(1);
  });

  it('builds the online result panel with no select links and no button', () => {
    const host = root();
    buildResult(host as unknown as HTMLElement, KIT_IDS, ARENAS, LAUNCH, true);
    expect(find(host, 'data-action', 'leave')).toEqual([]);
    expect(find(host, 'data-champion', 'hargrim')).toEqual([]);
    expect(find(host, 'data-arena-id', 'arena01')).toEqual([]);
  });

  it('gives the online result one button, back to the lobby, and the local result none', () => {
    const online = root();
    buildResult(online as unknown as HTMLElement, KIT_IDS, ARENAS, LAUNCH, true);
    const [back] = find(online, 'data-action', 'lobby');
    expect(back?.textContent).toBe('Back to the lobby');
    // A link to the page's own address: it loads the page again.
    expect([back?.tag, back?.attributes['href']]).toEqual(['a', '']);
    expect(all(online).filter((element) => element.tag === 'a' || element.tag === 'button')).toHaveLength(1);
    const local = root();
    buildResult(local as unknown as HTMLElement, KIT_IDS, ARENAS, LAUNCH, false);
    expect(find(local, 'data-action', 'lobby')).toEqual([]);
  });
});
