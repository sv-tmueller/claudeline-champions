// The graphics setting lives in the address, so every link of the select, the menu and the result panel must carry it.
import type { ArenaDef, KitDef } from '@claudeline/sim';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseLaunch, type Launch } from './launch';
import { buildMenu } from './menu-dom';
import { buildResult } from './result-dom';
import { runSelect } from './select-dom';

/** Only what the three builders ask of an element. */
class FakeElement {
  readonly attributes: Record<string, string> = {};
  readonly children: FakeElement[] = [];
  textContent = '';
  setAttribute(name: string, value: string) {
    this.attributes[name] = value;
  }
  appendChild(child: FakeElement) {
    this.children.push(child);
  }
  replaceChildren() {
    this.children.length = 0;
  }
  addEventListener() {}
}

const hrefs = (element: FakeElement): string[] => [
  ...(element.attributes['href'] === undefined ? [] : [element.attributes['href']]),
  ...element.children.flatMap(hrefs),
];

const kits = ['hargrim', 'quillon'].map(
  (id) => JSON.parse(readFileSync(new URL(`../../../data/kits/${id}.json`, import.meta.url), 'utf8')) as KitDef,
);
const KIT_IDS = kits.map((kit) => kit.id);
const spawns = { teamA: [[0, 0], [0, 1], [0, 2]], teamB: [[1, 0], [1, 1], [1, 2]] } as ArenaDef['spawns'];
const ARENAS = ['arena01', 'arena02'].map((id) => ({ id, name: id, spawns }));
const launchOf = (search: string): Launch => parseLaunch(search, KIT_IDS, ['arena01', 'arena02'], false);

const panels = {
  select(launch: Launch) {
    const root = new FakeElement();
    void runSelect(root as unknown as HTMLElement, KIT_IDS, ARENAS, launch, kits);
    return root;
  },
  menu(launch: Launch) {
    const root = new FakeElement();
    buildMenu(root as unknown as HTMLElement, KIT_IDS, ARENAS, launch, kits);
    return root;
  },
  result(launch: Launch) {
    const root = new FakeElement();
    buildResult(root as unknown as HTMLElement, KIT_IDS, ARENAS, launch);
    return root;
  },
};

beforeEach(() => vi.stubGlobal('document', { createElement: () => new FakeElement(), createElementNS: () => new FakeElement() }));
afterEach(() => vi.unstubAllGlobals());

describe('the graphics setting in the links', () => {
  for (const [name, build] of Object.entries(panels)) {
    it(`every link of the ${name} keeps it`, () => {
      const links = hrefs(build(launchOf('?graphics=realistic&teamsize=3')));
      expect(links.length).toBeGreaterThan(8);
      for (const link of links) expect(new URLSearchParams(link).get('graphics'), link).toBe('realistic');
    });

    it(`no link of the ${name} adds it`, () => {
      const links = hrefs(build(launchOf('?teamsize=3')));
      expect(links.length).toBeGreaterThan(8);
      for (const link of links) expect(new URLSearchParams(link).has('graphics'), link).toBe(false);
    });
  }
});

describe('a match on an arena that the lists do not offer', () => {
  // A dev build opens a small arena by address. The menu and the result list only the offered ones.
  const offered = [
    { id: 'quarry', name: 'Quarry Court', spawns: spawns },
    { id: 'lockworks', name: 'The Lockworks', spawns: spawns },
  ];
  const launch = parseLaunch('?arena=arena01', KIT_IDS, ['quarry', 'lockworks', 'arena01'], true);

  it('builds the menu and the result, with no arena current and links that keep the played one', () => {
    expect(launch.arena).toBe('arena01');
    for (const build of [
      (root: HTMLElement) => buildMenu(root, KIT_IDS, offered, launch, kits),
      (root: HTMLElement) => buildResult(root, KIT_IDS, offered, launch),
    ]) {
      const root = new FakeElement();
      build(root as unknown as HTMLElement);
      const all = (element: FakeElement): FakeElement[] => [element, ...element.children.flatMap(all)];
      const arenas = all(root).filter((element) => element.attributes['data-arena-id'] !== undefined);
      expect(arenas.map((element) => element.attributes['data-arena-id'])).toEqual(['quarry', 'lockworks']);
      expect(arenas.map((element) => element.attributes['data-current'])).toEqual(['false', 'false']);
      const teams = all(root).filter((element) => element.attributes['data-team-size'] !== undefined);
      expect(teams.map((element) => element.attributes['href'])).toEqual([
        expect.stringContaining('arena=arena01&teamsize=2'),
        expect.stringContaining('arena=arena01&teamsize=3'),
      ]);
    }
  });
});
