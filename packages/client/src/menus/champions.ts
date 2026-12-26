// The champion screen: the champion in the ring between the nine to choose from and the seven abilities, and below
// them everything a match is played with. It is built once and then only updated, so a pick never moves the focus.
import type { ArenaDef, KitDef } from '@claudeline/sim';
import type { Bindings } from '../bindings';
import { make } from '../hud-dom';
import { DIFFICULTIES, relaunch, type Launch } from '../launch';
import { playableTeamSize } from '../match-setup';
import { DIFFICULTY_LABELS } from '../result-dom';
import { ROSTER_IDS, championName } from '../roster';
import { LIST_TOP, RING, addAbilities, reading } from './abilities';
import { CHAMPION_TEXTS } from './champion-texts';
import { addChoices, type ChoiceEntry } from './choices';
import { addNumbers } from './numbers';
import { addButton, addDisc, addFigure, addLayer, addMedal, addNeedle, addPicture, addPlinth, addRing } from './parts';
import { arenaPicture } from './pictures';
import type { Screen, Screens } from './screens';

export interface ChampionScreenOptions {
  kits: readonly KitDef[];
  arenas: readonly Pick<ArenaDef, 'id' | 'name' | 'spawns'>[];
  bindings: Bindings;
  /** The setup it opens with. */
  launch: Launch;
  /** Takes the first plain click on "Start match", after which the screen rests. Without it the link simply loads its address. */
  start?(launch: Launch): void;
  /** Runs when Back or Escape has closed the screen. */
  back?(launch: Launch): void;
}

/** How far each figure stands from the middle of the plinth, so that it looks centred. */
const NUDGE: Readonly<Record<string, number>> = { hargrim: 18, lumeth: -10, durnhal: -26, wrenna: 6 };
/** Where the column of texts at the right starts. The line from the ring ends before it. */
const COLUMN = 918;

/** Opens the champion screen, with the focus on the chosen champion. */
export function openChampions(screens: Screens, options: ChampionScreenOptions): Screen {
  const { kits, arenas, bindings } = options;
  const playable = new Set(kits.map((kit) => kit.id));
  let launch = options.launch;
  /** True once a match loads: nothing changes any more. */
  let resting = false;

  const screen = screens.add('champions', { back });
  const numbers = addNumbers(screens, kits);
  const { stage } = screen;

  function back(): void {
    if (resting) return;
    screen.close();
    options.back?.(launch);
  }

  function pick(change: Partial<Launch>): void {
    launch = { ...launch, ...change };
    show();
  }

  addDisc(stage, RING.x, RING.y, RING.radius);
  const layer = addLayer(stage, RING.x, RING.y, 262);
  addRing(layer, RING.radius, 0, 360);
  const needle = addNeedle(layer, RING.radius);
  const line = make(stage, 'i', { class: 'abs reading' });
  addPlinth(stage, RING.x, 578, 146);

  // All nine are in the page, so a pick shows at once; the chosen one loads first.
  const figures = new Map<string, HTMLElement>();
  for (const id of [launch.champion, ...ROSTER_IDS.filter((other) => other !== launch.champion)]) {
    if (!playable.has(id)) continue;
    const figure = addFigure(stage, id, 'stand', RING.x - 8 + (NUDGE[id] ?? 0), 580, 0.556);
    figure.querySelector('img')?.setAttribute('fetchpriority', id === launch.champion ? 'high' : 'low');
    figures.set(id, figure);
  }

  const head = make(stage, 'header', { class: 'abs head' });
  addButton(head, 'back', 'Back', 'quiet').addEventListener('click', back);
  make(head, 'h1', {}, 'Choose your champion');

  const champions = addChoices(stage, {
    label: 'Champion',
    mark: 'data-champion',
    look: 'gallery',
    columns: 3,
    entries: ROSTER_IDS.map((id) => ({ value: id, label: championName(id) })),
    fill(button, entry) {
      addMedal(button, entry.value, 96);
      make(button, 'span', { class: 'n' }, entry.label);
    },
    pick: (champion) => pick({ champion }),
  });

  const who = make(stage, 'section', { class: 'abs who' });
  const name = make(who, 'h2', {});
  const title = make(who, 'p', { class: 'title' });
  const role = make(who, 'p', { class: 'role' });
  const roleName = make(role, 'span', {});
  const health = make(role, 'span', {});
  const plays = make(who, 'p', { class: 'plays' });

  const list = addAbilities(stage, {
    kits,
    top: LIST_TOP,
    opened(index) {
      const { degrees, x, y } = reading(index);
      needle.style.transform = `rotate(${degrees}deg)`;
      line.style.top = `${y}px`;
      line.style.left = `${x + 8}px`;
      line.style.width = `${COLUMN - 12 - x - 8}px`;
    },
    numbers() {
      numbers.update(launch.champion, bindings);
      numbers.screen.open();
    },
  });

  const foot = make(stage, 'footer', { class: 'abs foot' });
  const maps = addChoices(foot, {
    label: 'Arena',
    mark: 'data-arena-id',
    look: 'maps',
    entries: arenas.map((arena) => ({ value: arena.id, label: arena.name })),
    fill(button, entry) {
      addPicture(button, arenaPicture(entry.value));
      make(button, 'span', {}, entry.label);
    },
    pick: (arena) => pick({ arena }),
  });
  const scale = (label: string, mark: string, entries: ChoiceEntry[], picked: (value: string) => void) => {
    const setting = make(foot, 'div', { class: 'setting' });
    make(setting, 'span', {}, label);
    return addChoices(setting, { label, mark, look: 'scale', entries, pick: picked });
  };
  const teams = scale('Teams', 'data-team-size', [{ value: '2', label: '2v2' }, { value: '3', label: '3v3' }], (size) =>
    pick({ teamSize: size === '3' ? 3 : 2 }),
  );
  const bots = scale(
    'Bots',
    'data-difficulty',
    DIFFICULTIES.map((tier) => ({ value: tier, label: DIFFICULTY_LABELS[tier] })),
    (tier) => pick({ difficulty: tier as Launch['difficulty'] }),
  );
  const graphics = scale(
    'Graphics',
    'data-graphics',
    [{ value: 'classic', label: 'Classic' }, { value: 'realistic', label: 'Realistic' }],
    (value) => {
      // A classic launch has no graphics at all.
      launch = { ...launch };
      if (value === 'realistic') launch.graphics = 'realistic';
      else delete launch.graphics;
      show();
    },
  );

  // A link, so a setup can be copied or opened in a new tab. Safari reaches a link with Tab only with the index.
  const start = make(foot, 'a', { class: 'go', 'data-action': 'start', tabindex: '0' }, 'Start match') as HTMLAnchorElement;
  start.addEventListener('click', (event) => {
    // A modified click belongs to the browser.
    if (!options.start || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    resting = true;
    // The board rests, and the screen around it goes on catching every click.
    stage.inert = true;
    options.start(launch);
  });

  function show(): void {
    const { champion, difficulty, teamSize } = launch;
    const arena = arenas.find((candidate) => candidate.id === launch.arena);
    if (!arena) throw new Error(`the arena "${launch.arena}" is not loaded`);
    champions.update(champion, (id) => playable.has(id));
    for (const [id, figure] of figures) figure.hidden = id !== champion;
    const about = CHAMPION_TEXTS[champion];
    name.textContent = championName(champion);
    title.textContent = about?.title ?? '';
    roleName.textContent = about?.role ?? '';
    health.textContent = `${kits.find((kit) => kit.id === champion)?.maxHealth ?? ''} health`;
    plays.textContent = about?.plays ?? '';
    list.update(champion, bindings);
    maps.update(arena.id);
    // The size asked for is kept, so it comes back with an arena that can play it.
    teams.update(String(playableTeamSize(teamSize, arena)), (size) => String(playableTeamSize(size === '3' ? 3 : 2, arena)) === size);
    bots.update(difficulty);
    graphics.update(launch.graphics ?? 'classic');
    start.setAttribute('href', relaunch(champion, difficulty, arena.id, teamSize, launch.graphics));
  }

  show();
  screen.open(champions.root.querySelector<HTMLElement>('[aria-checked="true"]') ?? undefined);

  return {
    root: screen.root,
    stage: screen.stage,
    open: screen.open,
    close: screen.close,
    get isOpen() {
      return screen.isOpen;
    },
    remove() {
      numbers.screen.remove();
      screen.remove();
    },
  };
}
