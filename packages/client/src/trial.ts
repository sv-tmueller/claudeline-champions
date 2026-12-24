// Throwaway (branch spike/arena-size, design docs/superpowers/specs/2026-12-24-arena-size-test.md on
// design/arena-size-test). Four versions of Arena 1, their plain look, the start page and the countdown.
import { orbPointFor, parseArenaDef, setCountdownEveryRound, WARMUP_TICKS, type ArenaDef, type GameState } from '@claudeline/sim';
import { BoxGeometry, Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial, RingGeometry } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import arena01 from '../../../data/arenas/arena01.json';
import size36 from '../../../data/arenas/size36.json';
import size42 from '../../../data/arenas/size42.json';
import { CAMERA_TILT_DEG, CAMERA_VERTICAL_FOV_DEG, CLOSE_DISTANCE, FIT_MARGIN, START_ZOOM, fitCameraDistance } from './camera';
import { make } from './hud-dom';
import { championName, ROSTER_IDS } from './roster';
import './trial.css';

interface Version {
  id: string;
  /** The name in the arena row of the result panel and the menu. */
  name: string;
  title: string;
  note: string;
  countdown: boolean;
  data: unknown;
}

const VERSIONS: readonly Version[] = [
  { id: 'v1', name: '1 Today', title: 'Today', note: '30 × 20 m, no countdown from round 2 on', countdown: false, data: arena01 },
  { id: 'v2', name: '2 Countdown', title: 'Today + countdown', note: '30 × 20 m, countdown before every round', countdown: true, data: arena01 },
  { id: 'v3', name: '3 Medium', title: 'Medium', note: '36 × 24 m, countdown before every round', countdown: true, data: size36 },
  { id: 'v4', name: '4 Large', title: 'Large', note: '42 × 28 m, countdown before every round', countdown: true, data: size42 },
];

export const trialArenas: ArenaDef[] = VERSIONS.map((v) => {
  const def = { ...parseArenaDef(v.data), id: v.id, name: v.name };
  // The drawn height only, the sim ignores it: every shot-blocking block is 2 m in all four versions.
  def.obstacles = def.obstacles.map((o) => ({ ...o, height: o.blocksProjectiles ? 2 : 0.6 }));
  return def;
});

const ORBS = Object.fromEntries(VERSIONS.map((v) => [v.id, { x: 0, y: 2.5 }]));
export const trialOrb = (arena: ArenaDef) => orbPointFor(ORBS, arena);

/** The zoom that puts the camera as far away as today's default zoom does on today's arena, for this window. */
export function trialZoom(arena: ArenaDef, aspect: number): number {
  const fit = (a: ArenaDef): number =>
    fitCameraDistance({
      aspect,
      verticalFovDeg: CAMERA_VERTICAL_FOV_DEG,
      tiltDeg: CAMERA_TILT_DEG,
      halfWidth: a.size.width / 2,
      halfDepth: a.size.height / 2,
      margin: FIT_MARGIN,
    });
  const today = fit(trialArenas[0] as ArenaDef);
  return (START_ZOOM * (today - CLOSE_DISTANCE)) / (fit(arena) - CLOSE_DISTANCE);
}

// --- The look: the flat colours of the arena models, as plain blocks -------------------------------------------

const flat = (r: number, g: number, b: number) =>
  new MeshStandardMaterial({ color: new Color().setRGB(r, g, b), roughness: 1, metalness: 0 });

function buildArena(arena: ArenaDef): Group {
  const floor = flat(0.3, 0.32, 0.36);
  const trim = flat(0.5, 0.45, 0.3);
  const wall = flat(0.12, 0.13, 0.15);
  const blocking = flat(0.55, 0.28, 0.18);
  const open = flat(0.25, 0.5, 0.7);
  const { width: w, height: h } = arena.size;
  const group = new Group();
  /** A box by its footprint centre in sim metres, from `bottom` to `top`. */
  const box = (x: number, y: number, sx: number, sy: number, bottom: number, top: number, material: MeshStandardMaterial) => {
    const mesh = new Mesh(new BoxGeometry(sx, top - bottom, sy), material);
    mesh.position.set(x, (top + bottom) / 2, -y);
    group.add(mesh);
  };
  const disc = (x: number, y: number, r: number, bottom: number, top: number, material: MeshStandardMaterial) => {
    const mesh = new Mesh(new CylinderGeometry(r, r, top - bottom, 32), material);
    mesh.position.set(x, (top + bottom) / 2, -y);
    group.add(mesh);
  };
  box(0, 0, w - 2, h - 2, -0.2, 0, floor);
  for (const s of [-1, 1]) {
    box(0, s * (h / 2 - 0.5), w, 1, -0.2, 0, trim);
    box(s * (w / 2 - 0.5), 0, 1, h - 2, -0.2, 0, trim);
    box(0, s * (h / 2 + 0.25), w + 1, 0.5, 0, 0.9, wall);
    box(0, s * (h / 2 + 0.25), w + 1, 0.5, 0.9, 1, trim);
    box(s * (w / 2 + 0.25), 0, 0.5, h, 0, 0.9, wall);
    box(s * (w / 2 + 0.25), 0, 0.5, h, 0.9, 1, trim);
  }
  box(0, 0, 0.1, h - 2, 0, 0.008, trim);
  const ring = new Mesh(new RingGeometry(arena.ring.endRadius - 0.05, arena.ring.endRadius + 0.05, 64), trim);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.01;
  group.add(ring);
  disc(0, 2.5, 0.3, 0, 0.01, trim);
  for (const [x, y] of [...arena.spawns.teamA, ...arena.spawns.teamB]) disc(x, y, 0.6, 0, 0.01, trim);
  for (const o of arena.obstacles) {
    const material = o.blocksProjectiles ? blocking : open;
    if (o.type === 'circle') disc(o.x, o.y, o.r, 0, o.height, material);
    else box(o.x, o.y, o.w, o.h, 0, o.height, material);
  }
  return group;
}

// Every champion model is inside the page, so nothing is downloaded and the file opens without a server.
const MODELS = import.meta.glob('../../../assets/models/champions/*.glb', { eager: true, query: '?inline', import: 'default' }) as Record<string, string>;

/** The `load` of loadViews: the arena from its definition, a champion from the embedded file. */
export async function trialLoad(url: string): Promise<GLTF> {
  const arena = trialArenas.find((a) => url === `models/arenas/${a.id}.glb`);
  if (arena) return { scene: buildArena(arena), animations: [] } as unknown as GLTF;
  const data = MODELS[`../../../assets/${url}`];
  if (data === undefined) throw new Error(`no embedded model ${url}`);
  const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  return new GLTFLoader().parseAsync(bytes.buffer, '');
}

// --- Starting a match: the setup is kept for one reload, since a hosted page has no address of its own ----------

const KEY = 'arena-size-test';
let current = '';

function store(value: string): void {
  try {
    sessionStorage.setItem(KEY, value);
  } catch {
    // Without storage a restart lands on the start page.
  }
}

function take(): string {
  try {
    const value = sessionStorage.getItem(KEY) ?? '';
    sessionStorage.removeItem(KEY);
    return value;
  } catch {
    return '';
  }
}

export function restartTrial(search = current): void {
  store(search);
  location.reload();
}

/** The query of the chosen match: from the reload of a restart or a link, else from the start page. */
export async function chooseTrial(root: HTMLElement): Promise<string> {
  // The links of the result panel and the menu are query strings: read them here instead of navigating.
  document.addEventListener(
    'click',
    (event) => {
      const link = event.target instanceof Element ? event.target.closest('a[href^="?"]') : null;
      if (!link) return;
      event.preventDefault();
      event.stopPropagation();
      restartTrial(link.getAttribute('href') ?? '');
    },
    true,
  );
  current = take() || (await startPage(root));
  const arena = new URLSearchParams(current).get('arena');
  setCountdownEveryRound(VERSIONS.find((v) => v.id === arena)?.countdown ?? false);
  return current;
}

const SVG = 'http://www.w3.org/2000/svg';

/** The arena from above, one unit a metre, so the four drawings are to scale. */
function plan(arena: ArenaDef): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  const { width: w, height: h } = arena.size;
  svg.setAttribute('viewBox', `${-w / 2 - 0.5} ${-h / 2 - 0.5} ${w + 1} ${h + 1}`);
  svg.setAttribute('aria-hidden', 'true');
  const add = (name: string, attributes: Record<string, number | string>) => {
    const node = document.createElementNS(SVG, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
    svg.append(node);
  };
  add('rect', { x: -w / 2 - 0.5, y: -h / 2 - 0.5, width: w + 1, height: h + 1, class: 'wall' });
  add('rect', { x: -w / 2, y: -h / 2, width: w, height: h, class: 'floor' });
  for (const o of arena.obstacles) {
    const kind = o.blocksProjectiles ? 'high' : 'low';
    if (o.type === 'circle') add('circle', { cx: o.x, cy: -o.y, r: o.r, class: kind });
    else add('rect', { x: o.x - o.w / 2, y: -o.y - o.h / 2, width: o.w, height: o.h, class: kind });
  }
  for (const [x, y] of arena.spawns.teamA) add('circle', { cx: x, cy: -y, r: 0.6, class: 'mine' });
  for (const [x, y] of arena.spawns.teamB) add('circle', { cx: x, cy: -y, r: 0.6, class: 'theirs' });
  return svg;
}

function startPage(root: HTMLElement): Promise<string> {
  const page = make(root, 'main', { 'data-trial': 'page' });
  make(page, 'h1', {}, 'Arena size test');
  make(page, 'p', {}, 'Pick a champion and a team size, then click an arena to play it. The drawings are to scale: blue dots are your team, orange dots the enemy, and you can shoot over the blue blocks.');

  const choice = { champion: 'hargrim', teamsize: '2' };
  const row = (legend: string, key: keyof typeof choice, options: readonly (readonly [string, string])[]) => {
    const set = make(page, 'fieldset', {});
    make(set, 'legend', {}, legend);
    for (const [value, text] of options) {
      const label = make(set, 'label', {});
      const radio = make(label, 'input', { type: 'radio', name: key, id: `${key}-${value}`, value }) as HTMLInputElement;
      radio.checked = choice[key] === value;
      radio.addEventListener('change', () => {
        choice[key] = value;
      });
      make(label, 'span', {}, text);
    }
  };
  row('Champion', 'champion', ROSTER_IDS.map((id) => [id, championName(id)] as const));
  row('Teams', 'teamsize', [['2', '2v2'], ['3', '3v3']]);

  const grid = make(page, 'div', { 'data-trial': 'versions' });
  const buttons = VERSIONS.map((version, i) => {
    const button = make(grid, 'button', { type: 'button', id: version.id });
    button.append(plan(trialArenas[i] as ArenaDef));
    make(button, 'strong', {}, `${i + 1}. ${version.title}`);
    make(button, 'span', {}, version.note);
    return { button, version };
  });

  const notes = make(page, 'div', { 'data-trial': 'notes' });
  const look = make(notes, 'section', {});
  make(look, 'h2', {}, 'What to compare');
  const list = make(look, 'ul', {});
  make(list, 'li', {}, 'Round start: do you have time to see where everyone is?');
  make(list, 'li', {}, 'In the fight: is there room to dodge and to use cover?');
  make(list, 'li', {}, 'Between fights: is the way to the enemy too long?');
  make(list, 'li', {}, 'Play a close-range champion (Hargrim) and a ranged one (Quillon).');
  const keys = make(notes, 'section', {});
  make(keys, 'h2', {}, 'Controls');
  const keyList = make(keys, 'ul', {});
  make(keyList, 'li', {}, 'W A S D to move, mouse to aim, wheel to zoom');
  make(keyList, 'li', {}, 'Left and right click, Space, Q, E, R and F for abilities, Shift for the stronger version');
  make(keyList, 'li', {}, 'Esc for the menu, where you can also switch to another arena');
  const full = make(keys, 'button', { type: 'button', id: 'fullscreen' }, 'Full screen');
  full.addEventListener('click', () => {
    document.documentElement.requestFullscreen?.().catch(() => {
      full.textContent = 'Full screen is not available here';
    });
  });

  return new Promise((resolve) => {
    for (const { button, version } of buttons) {
      button.addEventListener('click', () => {
        root.replaceChildren();
        resolve(`?champion=${choice.champion}&difficulty=normal&arena=${version.id}&teamsize=${choice.teamsize}`);
      });
    }
  });
}

// --- The countdown ----------------------------------------------------------------------------------------------

let number: HTMLElement | undefined;
let shown = '';

/** Large 3, 2, 1 while the champions wait at their spawns. Version 1 keeps today's silent wait before round 1. */
export function showCountdown(state: GameState): void {
  const match = state.match;
  const on = match?.phase === 'warmup' && state.arena.id !== 'v1';
  const text = on ? String(Math.ceil((WARMUP_TICKS - match.phaseTicks) / 60)) : '';
  if (text === shown) return;
  shown = text;
  number ??= make(document.body, 'div', { 'data-trial': 'countdown' });
  number.textContent = text;
}
