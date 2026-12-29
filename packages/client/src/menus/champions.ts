// The champion screen: the champion in the ring between the nine to choose from and the seven abilities, and below
// them everything a match is played with. It is built once and then only updated, so a pick never moves the focus.
import type { ArenaDef, KitDef } from '@claudeline/sim';
import type { Bindings } from '../bindings';
import { make } from '../hud-dom';
import { DIFFICULTIES, DIFFICULTY_LABELS, readTeamSize, relaunch, type Launch } from '../launch';
import { playableTeamSize } from '../match-setup';
import { ROSTER_IDS, championName } from '../roster';
import { LIST_TOP, RING, addAbilities, reading } from './abilities';
import { CHAMPION_TEXTS } from './champion-texts';
import { addChoices, addSetting } from './choices';
import { addNumbers } from './numbers';
import { NUDGE, addButton, addDisc, addFigure, addLayer, addMedal, addNeedle, addPicture, addPlinth, addRing } from './parts';
import { arenaPicture } from './pictures';
import type { Screen, Screens } from './screens';

/** A setup, or a place in a room. */
export type ChampionScreenOptions = { kits: readonly KitDef[]; bindings: Bindings } & (MatchSetup | RoomPlace);

interface MatchSetup {
  arenas: readonly Pick<ArenaDef, 'id' | 'name' | 'spawns'>[];
  /** The setup it opens with. */
  launch: Launch;
  /** Takes the first plain click on "Start match", after which the screen rests. Without it the link simply loads its address. */
  start?(launch: Launch): void;
  /** Runs when Back or Escape has closed the screen. */
  back?(launch: Launch): void;
}

interface RoomPlace {
  /** The champion of the place in the room. */
  champion: string;
  take(champion: string): void;
  /** Runs when Back or Escape has closed the screen. */
  back?(): void;
}

type Side = 'you' | 'opponent';

/** Where the column of texts at the right starts. The line from the ring ends before it. */
const COLUMN = 918;

/** Opens the champion screen, with the focus on the chosen champion. */
export function openChampions(screens: Screens, options: ChampionScreenOptions): Screen {
  const { kits, bindings } = options;
  const playable = new Set(kits.map((kit) => kit.id));
  let champion = 'launch' in options ? options.launch.champion : options.champion;
  /** The bot's champion in a 1v1. The other team sizes and a room keep it and never read it. */
  let opponent = 'launch' in options ? options.launch.opponent : options.champion;
  /** Whose champion the screen shows and the gallery picks. Only a 1v1 has the choice. */
  let side: Side = 'you';
  /** True once a match loads: nothing changes any more. */
  let resting = false;

  const screen = screens.add('champions', { back });
  const numbers = addNumbers(screens, kits);
  const { stage } = screen;

  function back(): void {
    if (resting) return;
    screen.close();
    below.back();
  }

  addDisc(stage, RING.x, RING.y, RING.radius);
  const layer = addLayer(stage, RING.x, RING.y, 262);
  addRing(layer, RING.radius, 0, 360);
  const needle = addNeedle(layer, RING.radius);
  const line = make(stage, 'i', { class: 'abs reading' });
  addPlinth(stage, RING.x, 578, 146);

  // All nine are in the page, so a pick shows at once; the chosen one loads first.
  const figures = new Map<string, HTMLElement>();
  for (const id of [champion, ...ROSTER_IDS.filter((other) => other !== champion)]) {
    if (!playable.has(id)) continue;
    const figure = addFigure(stage, id, 'stand', RING.x - 8 + (NUDGE[id] ?? 0), 580, 0.556);
    figure.querySelector('img')?.setAttribute('fetchpriority', id === champion ? 'high' : 'low');
    figures.set(id, figure);
  }

  const head = make(stage, 'header', { class: 'abs head' });
  addButton(head, 'back', 'Back', 'quiet').addEventListener('click', back);
  const heading = make(head, 'h1', {});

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
    pick(picked) {
      if (side === 'you') champion = picked;
      else opponent = picked;
      show();
    },
  });

  const names = {} as Record<Side, HTMLElement>;
  const sides = make(stage, 'div', { class: 'abs sides' });
  sides.hidden = true;
  const whose = addChoices(sides, {
    label: 'Choose for',
    mark: 'data-side',
    look: 'scale',
    entries: [{ value: 'you', label: 'You:' }, { value: 'opponent', label: 'Opponent:' }],
    fill(button, entry) {
      make(button, 'span', {}, entry.label);
      button.append(' ');
      names[entry.value as Side] = make(button, 'b', {});
    },
    pick(value) {
      side = value as Side;
      show();
    },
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
      numbers.update(shown(), bindings);
      numbers.screen.open();
    },
  });

  const foot = make(stage, 'footer', { class: 'abs foot' });
  const below = 'launch' in options ? addMatch(options) : addTake(options);

  /** What the match is played with, and "Start match". */
  function addMatch(match: MatchSetup) {
    const { arenas } = match;
    let launch = match.launch;
    const setup = (): Launch => ({ ...launch, champion, opponent });
    const pick = (change: Partial<Launch>) => {
      launch = { ...launch, ...change };
      show();
    };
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
    const teams = addSetting(foot, 'Teams', 'data-team-size', [1, 2, 3].map((size) => ({ value: String(size), label: `${size}v${size}` })), (size) => {
      if (size !== '1') side = 'you';
      pick({ teamSize: readTeamSize(size) });
    });
    const tiers = DIFFICULTIES.map((tier) => ({ value: tier, label: DIFFICULTY_LABELS[tier] }));
    const allyBots = addSetting(foot, 'Ally bots', 'data-ally-difficulty', tiers, (tier) =>
      pick({ allyDifficulty: tier as Launch['allyDifficulty'] }),
    );
    const enemyBots = addSetting(foot, 'Enemy bots', 'data-difficulty', tiers, (tier) =>
      pick({ difficulty: tier as Launch['difficulty'] }),
    );
    const graphics = addSetting(
      foot,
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
      if (!match.start || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      resting = true;
      // The board rests, and the screen around it goes on catching every click.
      stage.inert = true;
      match.start(setup());
    });

    return {
      back: () => match.back?.(setup()),
      show(): void {
        const { teamSize } = launch;
        const arena = arenas.find((candidate) => candidate.id === launch.arena);
        if (!arena) throw new Error(`the arena "${launch.arena}" is not loaded`);
        maps.update(arena.id);
        // The size asked for is kept, so it comes back with an arena that can play it.
        teams.update(String(playableTeamSize(teamSize, arena)), (size) => String(playableTeamSize(readTeamSize(size), arena)) === size);
        sides.hidden = teamSize !== 1;
        // Nobody is on the player's side in a 1v1. Its tier is kept, so it comes back with a larger team.
        allyBots.update(launch.allyDifficulty, () => teamSize !== 1);
        enemyBots.update(launch.difficulty);
        graphics.update(launch.graphics ?? 'classic');
        start.setAttribute('href', relaunch(setup()));
      },
    };
  }

  /** In a room the host chooses the match, so only the champion is taken. */
  function addTake(place: RoomPlace) {
    make(foot, 'p', { class: 'aside' }, 'Your place in the room is kept. The match cannot start while you choose.');
    const take = make(foot, 'button', { type: 'button', class: 'go', 'data-action': 'take' });
    take.addEventListener('click', () => place.take(champion));
    return {
      back: () => place.back?.(),
      show(): void {
        take.textContent = `Take ${championName(champion)}`;
      },
    };
  }

  function shown(): string {
    return side === 'you' ? champion : opponent;
  }

  function show(): void {
    const id = shown();
    heading.textContent = side === 'you' ? 'Choose your champion' : 'Choose your opponent';
    whose.update(side);
    names.you.textContent = championName(champion);
    names.opponent.textContent = championName(opponent);
    champions.update(id, (other) => playable.has(other));
    for (const [other, figure] of figures) figure.hidden = other !== id;
    const about = CHAMPION_TEXTS[id];
    name.textContent = championName(id);
    title.textContent = about?.title ?? '';
    roleName.textContent = about?.role ?? '';
    health.textContent = `${kits.find((kit) => kit.id === id)?.maxHealth ?? ''} health`;
    plays.textContent = about?.plays ?? '';
    list.update(id, bindings);
    below.show();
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
