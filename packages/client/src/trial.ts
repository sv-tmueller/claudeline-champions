/// <reference types="vite/client" />
// Throwaway (spike/balance-test, grown out of the arena size test). One arena, five versions of the rules, the start
// page, the switching, the countdown and the two words of feedback.
import { parseArenaDef, WARMUP_TICKS, type ArenaDef, type GameState } from '@claudeline/sim';
import { BoxGeometry, Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial, RingGeometry } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import arena01 from '../../../data/arenas/arena01.json';
import { CAMERA_TILT_DEG, CAMERA_VERTICAL_FOV_DEG, CLOSE_DISTANCE, FIT_MARGIN, START_ZOOM, fitCameraDistance } from './camera';
import { make } from './hud-dom';
import { championName, ROSTER_IDS } from './roster';
import { VERSIONS, listenFeedback, trialArena, versionById, type Version } from './trial-versions';
import './trial.css';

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
  const today = fit(parseArenaDef(arena01));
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
  if (url === `models/arenas/${trialArena.id}.glb`) return { scene: buildArena(trialArena), animations: [] } as unknown as GLTF;
  const data = MODELS[`../../../assets/${url}`];
  if (data === undefined) throw new Error(`no embedded model ${url}`);
  const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  return new GLTFLoader().parseAsync(bytes.buffer, '');
}

// --- Starting a match: the setup is kept for one reload, since a hosted page has no address of its own ----------

const KEY = 'balance-test';
const CHOICE = 'balance-test-choice';
let current = '';

function store(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // Without storage a restart lands on the start page.
  }
}

function read(key: string): string {
  try {
    return sessionStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

export function restartTrial(search = current): void {
  store(KEY, search);
  location.reload();
}

export interface Setup {
  search: string;
  version: Version;
  /** You, your partner, enemy 1, enemy 2. */
  lineup: string[];
}

interface Choice {
  lineup: string[];
  difficulty: string;
}

const START: Choice = { lineup: ['hargrim', 'quillon', 'wrenna', 'lumeth'], difficulty: 'normal' };

function query(versionId: string, choice: Choice): string {
  const params = new URLSearchParams({
    champion: choice.lineup[0] as string,
    difficulty: choice.difficulty,
    arena: trialArena.id,
    teamsize: '2',
    v: versionId,
    lineup: choice.lineup.join(','),
  });
  return `?${params.toString()}`;
}

function setupOf(search: string): Setup {
  const params = new URLSearchParams(search);
  return { search, version: versionById(params.get('v')), lineup: (params.get('lineup') ?? '').split(',') };
}

/** The chosen match: from the reload of a restart or a link, else from the start page. */
export async function chooseTrial(root: HTMLElement): Promise<Setup> {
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
  const kept = read(KEY);
  store(KEY, '');
  current = kept.includes('lineup=') ? kept : await startPage(root);
  return setupOf(current);
}

/** The version row of the menu and the result panel, and the way back to the start page. */
export function buildVersionSwitch(parent: HTMLElement): void {
  const { version, lineup } = setupOf(current);
  const difficulty = new URLSearchParams(current).get('difficulty') ?? 'normal';
  make(parent, 'div', { 'data-part': 'select-label' }, 'Play a version with the same champions');
  const row = make(parent, 'div', { 'data-part': 'arena-select' });
  VERSIONS.forEach((v, i) => {
    make(
      row,
      'a',
      { 'data-arena-id': v.id, 'data-current': v.id === version.id ? 'true' : 'false', href: query(v.id, { lineup, difficulty }) },
      `${i + 1} ${v.title}`,
    );
  });
  const back = make(parent, 'div', { 'data-part': 'team-select' });
  make(back, 'a', { 'data-team-size': 'start', 'data-current': 'false', href: '?start' }, 'Change champions');
}

function startPage(root: HTMLElement): Promise<string> {
  const page = make(root, 'main', { 'data-trial': 'page' });
  make(page, 'h1', {}, 'Balance test');
  make(page, 'p', {}, 'Pick the champions and the bots, then click a version to play it. All matches are 2v2 on the large arena.');

  const stored = read(CHOICE);
  const choice: Choice = stored ? (JSON.parse(stored) as Choice) : { lineup: [...START.lineup], difficulty: START.difficulty };

  const picks = make(page, 'div', { 'data-trial': 'picks' });
  const radios: HTMLInputElement[][] = [];
  const row = (legend: string, name: string, options: readonly (readonly [string, string])[], value: string, pick: (value: string) => void) => {
    const set = make(picks, 'fieldset', {});
    make(set, 'legend', {}, legend);
    return options.map(([option, text]) => {
      const label = make(set, 'label', {});
      const radio = make(label, 'input', { type: 'radio', name, id: `${name}-${option}`, value: option }) as HTMLInputElement;
      radio.checked = option === value;
      radio.addEventListener('change', () => pick(option));
      make(label, 'span', {}, text);
      return radio;
    });
  };
  const champions = ROSTER_IDS.map((id) => [id, championName(id)] as const);
  ['You', 'Your partner', 'Enemy 1', 'Enemy 2'].forEach((legend, seat) => {
    radios.push(
      row(legend, `seat${seat}`, champions, choice.lineup[seat] as string, (id) => {
        // Seats 0 and 1 are one team, 2 and 3 the other: a champion the teammate has swaps the two.
        const mate = seat ^ 1;
        if (choice.lineup[mate] === id) {
          choice.lineup[mate] = choice.lineup[seat] as string;
          for (const radio of radios[mate] as HTMLInputElement[]) radio.checked = radio.value === choice.lineup[mate];
        }
        choice.lineup[seat] = id;
      }),
    );
  });
  row('Bots', 'bots', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], choice.difficulty, (tier) => {
    choice.difficulty = tier;
  });

  const columns = make(page, 'div', { 'data-trial': 'columns' });
  const versions = make(columns, 'div', { 'data-trial': 'versions' });
  const buttons = VERSIONS.map((version, i) => {
    const button = make(versions, 'button', { type: 'button', id: version.id });
    make(button, 'strong', {}, `${i + 1}. ${version.title}`);
    make(button, 'span', {}, version.note);
    return { button, version };
  });

  const notes = make(columns, 'div', { 'data-trial': 'notes' });
  make(notes, 'h2', {}, 'What to look for');
  const list = make(notes, 'ul', {});
  make(list, 'li', {}, 'Play Hargrim, Durnhal and Skerrow in versions 1 and 2: too weak, right, or too strong?');
  make(list, 'li', {}, 'Version 2: play a ranged champion against two close-range enemies. Can you still get away?');
  make(list, 'li', {}, 'Version 3: try to get behind someone.');
  make(list, 'li', {}, 'Version 4: hold one enemy and fight the other.');
  make(list, 'li', {}, 'Version 5: does it feel calmer, or sluggish?');
  make(notes, 'h2', {}, 'Controls');
  const keys = make(notes, 'ul', {});
  make(keys, 'li', {}, 'W A S D to move, mouse to aim, wheel to zoom');
  make(keys, 'li', {}, 'Left and right click, Space, Q, E, R and F for abilities, Shift for the stronger version');
  make(keys, 'li', {}, 'Esc for the menu, where you can also switch the version');
  const full = make(notes, 'button', { type: 'button', id: 'fullscreen' }, 'Full screen');
  full.addEventListener('click', () => {
    document.documentElement.requestFullscreen?.().catch(() => {
      full.textContent = 'Full screen is not available here';
    });
  });

  return new Promise((resolve) => {
    for (const { button, version } of buttons) {
      button.addEventListener('click', () => {
        store(CHOICE, JSON.stringify(choice));
        root.replaceChildren();
        resolve(query(version.id, choice));
      });
    }
  });
}

// --- In the match -----------------------------------------------------------------------------------------------

/** The version's name in a corner, and the place below the timer for what cannot be seen. */
export function showVersion(hud: HTMLElement, version: Version): void {
  make(document.body, 'div', { 'data-trial': 'version' }, `${VERSIONS.indexOf(version) + 1}. ${version.title}`);
  const word = make(hud, 'div', { 'data-trial': 'feedback' });
  listenFeedback(0, (text) => {
    word.textContent = text;
    word.animate([{ opacity: 1 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], { duration: 800 });
  });
}

let number: HTMLElement | undefined;
let shown = '';

/** Large 3, 2, 1 while the champions wait at their spawns. */
export function showCountdown(state: GameState): void {
  const match = state.match;
  const text = match?.phase === 'warmup' ? String(Math.ceil((WARMUP_TICKS - match.phaseTicks) / 60)) : '';
  if (text === shown) return;
  shown = text;
  number ??= make(document.body, 'div', { 'data-trial': 'countdown' });
  number.textContent = text;
}
