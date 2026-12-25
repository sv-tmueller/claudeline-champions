import type { ArenaDef } from '@claudeline/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildMenu } from './menu-dom';
import { buildResult } from './result-dom';
import { parseLaunch } from './launch';
import { HARGRIM_KIT, QUILLON_KIT } from './test-kits';

// The menu and the result panel of an online match (online design section 9, Menu): a Leave button where a
// local match has Restart, no pause title, and no select links, since a link starts a local match. Built over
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

describe('the online menu and result panel', () => {
  afterEach(() => vi.unstubAllGlobals());

  function root(): Built {
    vi.stubGlobal('document', { createElement: built, createElementNS: (_ns: string, tag: string) => built(tag) });
    return built('div');
  }
  const menu = (host: Built, online: boolean) =>
    buildMenu(host as unknown as HTMLElement, KIT_IDS, ARENAS, LAUNCH, [HARGRIM_KIT, QUILLON_KIT], online);

  it('keeps the local menu as it was: Paused, Restart, and the select button', () => {
    const host = root();
    menu(host, false);
    expect(find(host, 'data-part', 'title')[0]?.textContent).toBe('Paused');
    expect(find(host, 'data-action', 'restart')[0]?.textContent).toBe('Restart');
    expect(find(host, 'data-action', 'leave')).toEqual([]);
    expect(find(host, 'data-action', 'select')[0]?.attributes['hidden']).toBeUndefined();
  });

  it('builds the online menu with Leave in the place of Restart, no pause title and no select button', () => {
    const host = root();
    const { buttons } = menu(host, true);
    expect(find(host, 'data-part', 'title')[0]?.textContent).toBe('Menu');
    const leave = find(host, 'data-action', 'leave');
    expect(leave).toHaveLength(1);
    expect(leave[0]?.textContent).toBe('Leave');
    expect(find(host, 'data-action', 'restart')).toEqual([]);
    // The handle the menu clicks is the Leave button: `Menu.restart` is the action online.
    expect(buttons.restart).toBe(leave[0]);
    expect(find(host, 'data-action', 'select')[0]?.attributes['hidden']).toBe('');
  });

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
