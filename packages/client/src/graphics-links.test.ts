// The graphics setting lives in the address, so every link of the result panel must carry it.
import type { ArenaDef } from '@claudeline/sim';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseLaunch, type Launch } from './launch';
import { buildResult } from './result-dom';

/** Only what the builder asks of an element. */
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

const KIT_IDS = ['hargrim', 'quillon'];
const spawns = { teamA: [[0, 0], [0, 1], [0, 2]], teamB: [[1, 0], [1, 1], [1, 2]] } as ArenaDef['spawns'];
const ARENAS = ['arena01', 'arena02'].map((id) => ({ id, name: id, spawns }));
const launchOf = (search: string): Launch => parseLaunch(search, KIT_IDS, ['arena01', 'arena02'], false);

const panels = {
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
