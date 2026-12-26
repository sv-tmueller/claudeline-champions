// The room: the two teams beside a ring with one piece a place, the code and the link in its middle, and below them
// what the match is played with. A closed ring starts the match. It is built once and then only written into.
import type { RoomSettings, SeatInfo } from '@claudeline/protocol';
import type { TeamId } from '@claudeline/sim';
import { make } from '../hud-dom';
import { DIFFICULTIES, DIFFICULTY_LABELS } from '../launch';
import { copyText } from '../lobby-link';
import type { OnlineView } from '../online-flow';
import { roomSentence, seatState, seatTags } from '../online-words';
import { championName } from '../roster';
import { addChoices, addSetting, type Choices } from './choices';
import { addButton, addDisc, addLayer, addMedal, addPicture, addRing, svg } from './parts';
import { arenaPicture } from './pictures';
import type { Screen, Screens } from './screens';

const RING = { x: 640, y: 326, radius: 208 } as const;
/** Team A sits at the left of the ring, team B at the right. */
const SIDES: readonly (readonly [TeamId, 'west' | 'east', string])[] = [['A', 'west', 'West'], ['B', 'east', 'East']];
/** The most places a team has. */
const PLACES = 3;
/** The space left open at each end of a piece of the ring, in degrees. */
const GAP = 2.5;
const COPY = 'Copy link';
/** How long the button says that it copied. */
const COPIED_MS = 2000;

/** Only on a change: a text written again is a new node under the pointer. */
function write(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

/** One place of a team, written into. `size` is the team's size. */
function addPlace(list: HTMLElement, index: number) {
  const root = make(list, 'li', { 'data-place': String(index) });
  const badge = make(root, 'div', { class: 'badge' });
  const sign = svg(badge, 'svg', { class: 'sign', 'aria-hidden': 'true' });
  const circle = svg(sign, 'circle', {});
  const holder = make(badge, 'div', {});
  const text = make(root, 'div', { class: 'txt' });
  const name = make(text, 'h3', { 'data-part': 'name' });
  const champion = make(text, 'p', { class: 'c', 'data-part': 'champion' });
  const status = make(text, 'p', { class: 's' });
  const state = make(status, 'span', { 'data-part': 'state' });
  status.append(' ');
  const tags = make(status, 'span', { 'data-part': 'tags' });
  // What the medal was last built for.
  let built: string | undefined;

  return {
    root,
    text,
    update(seat: SeatInfo | undefined, size: number, you: boolean, host: boolean): void {
      const d = size === 3 ? 112 : 158;
      const reach = d / 2 + 12;
      badge.style.width = badge.style.height = `${d}px`;
      sign.setAttribute('width', String(2 * reach));
      sign.setAttribute('height', String(2 * reach));
      sign.setAttribute('viewBox', `${-reach} ${-reach} ${2 * reach} ${2 * reach}`);
      circle.setAttribute('r', String(d / 2 + 9));
      const picked = seat?.championId ?? '';
      if (built !== `${picked} ${d}`) {
        built = `${picked} ${d}`;
        holder.replaceChildren();
        if (seat) addMedal(holder, picked, d);
        else make(holder, 'span', { class: 'empty' });
      }
      root.setAttribute('data-free', String(seat === undefined));
      root.classList.toggle('away', seat !== undefined && !seat.connected);
      write(name, seat?.name ?? 'Free place');
      name.classList.toggle('long', (seat?.name.length ?? 0) > 10);
      write(champion, seat ? championName(picked) : 'A bot plays here');
      status.hidden = seat === undefined;
      write(state, seat ? seatState(seat) : '');
      state.classList.toggle('yes', seat?.connected === true && seat.ready);
      write(tags, seat ? seatTags(you, host) : '');
    },
  };
}

function addTeam(stage: HTMLElement, team: TeamId, side: string, called: string) {
  const root = make(stage, 'section', { class: `abs team ${side}`, 'data-team': team });
  const heading = make(root, 'h2', {});
  const mark = svg(heading, 'svg', { width: '18', height: '18', viewBox: '0 0 18 18', 'aria-hidden': 'true' });
  heading.append(called);
  const whose = make(heading, 'span', {});
  const list = make(root, 'ul', {});
  const places = Array.from({ length: PLACES }, (_, i) => addPlace(list, i));
  let own: boolean | undefined;

  return {
    places,
    /** The circle and the ally colour for the player's own team, the diamond and the enemy colour for the other. */
    side(isOwn: boolean, size: number): void {
      // Three places a team are lower.
      root.classList.toggle('n3', size === 3);
      if (own === isOwn) return;
      own = isOwn;
      root.classList.toggle('own', isOwn);
      root.classList.toggle('other', !isOwn);
      mark.replaceChildren();
      if (isOwn) svg(mark, 'circle', { cx: '9', cy: '9', r: '7' });
      else svg(mark, 'path', { d: 'M9 .5L17.5 9L9 17.5L.5 9Z' });
      write(whose, isOwn ? 'your team' : 'the other team');
    },
  };
}

/**
 * The link to the room with its button, or a button for each network the computer is in. The buttons are written
 * over, not replaced, so the focus stays on one when the addresses arrive.
 */
function addLinks(parent: HTMLElement) {
  // In the page, since copying without a clipboard needs a field that can be selected.
  const field = make(parent, 'input', { class: 'byhand', 'data-field': 'link', readonly: '', tabindex: '-1', 'aria-label': 'Link to the room' }) as HTMLInputElement;
  const pick = make(parent, 'p', { class: 'pick' });
  const list = make(parent, 'div', { class: 'links', 'data-group': '' });
  const note = make(parent, 'p', { class: 'note' });
  const buttons: HTMLButtonElement[] = [];
  let links: readonly string[] = [];
  /** True once copying has failed: the field is all that is left. */
  let byHand = false;
  let timer = 0;

  /** What a button says: with one link what it does, with several whose network it is. */
  const label = (link: string) => (links.length > 1 ? new URL(link).hostname : COPY);

  function show(): void {
    window.clearTimeout(timer);
    const many = links.length > 1;
    buttons.forEach((button, i) => {
      write(button, label(links[i]!));
      button.hidden = byHand && !many;
    });
    field.classList.toggle('shown', byHand);
    field.tabIndex = byHand ? 0 : -1;
    const sentence = byHand ? 'This browser blocks copying. Copy the link by hand.' : many ? 'Copy the link for your network' : '';
    write(pick, sentence);
    pick.hidden = sentence === '';
    fit();
  }

  /** With more in the middle than one button, it starts higher. */
  function fit(): void {
    parent.classList.toggle('many', links.length > 1 || byHand || note.textContent !== '');
  }

  function copy(at: number): void {
    const link = links[at]!;
    const button = buttons[at]!;
    field.value = link;
    void copyText(link, field).then((copied) => {
      byHand = !copied;
      show();
      // A copy from the field took the focus there; a failed one stays, to be copied by hand.
      if (!copied) return;
      if (document.activeElement === field) button.focus();
      write(button, 'Link copied');
      timer = window.setTimeout(() => write(button, label(link)), COPIED_MS);
    });
  }

  function addCopy(): void {
    const at = buttons.length;
    const button = addButton(list, 'copy', COPY, 'line');
    button.classList.add('small');
    button.addEventListener('click', () => copy(at));
    buttons.push(button);
  }
  addCopy();

  return (next: readonly string[], sentence: string): void => {
    write(note, sentence);
    // The same links: a button goes on saying that it copied.
    if (next.join() === links.join()) return fit();
    links = next;
    while (buttons.length > links.length) buttons.pop()!.remove();
    while (buttons.length < links.length) addCopy();
    byHand = false;
    field.value = links[0] ?? '';
    show();
    // The field goes out of sight, so its focus goes to the first button.
    if (document.activeElement === field) buttons[0]?.focus();
  };
}

/** A closed screen. Escape does nothing in a room. */
export function addRoom(
  screens: Screens,
  actions: {
    change(): void;
    switchTeam(): void;
    set(change: Partial<RoomSettings>): void;
    ready(on: boolean): void;
    leave(): void;
  },
): { screen: Screen; update(view: OnlineView): void; links(links: readonly string[], note: string): void } {
  const screen = screens.add('room');
  const { stage } = screen;
  addDisc(stage, RING.x, RING.y, RING.radius);
  const ring = addLayer(stage, RING.x, RING.y, RING.radius + 24);

  const head = make(stage, 'header', { class: 'abs head' });
  addButton(head, 'leave', 'Leave', 'quiet').addEventListener('click', () => actions.leave());

  const teams = SIDES.map(([team, side, called]) => ({ team, ...addTeam(stage, team, side, called) }));
  /** The two buttons of the player's own place, which go where the player goes. */
  const own = make(teams[0]!.places[0]!.text, 'p', { class: 'mine', 'data-group': '' });
  addButton(own, 'change', 'Change champion', 'link').addEventListener('click', () => actions.change());
  addButton(own, 'switch', 'Switch team', 'link').addEventListener('click', () => actions.switchTeam());

  const middle = make(stage, 'section', { class: 'abs room' });
  make(middle, 'p', {}, 'Room code');
  const code = make(middle, 'h1', { 'data-part': 'code' });
  const links = addLinks(middle);
  const says = make(middle, 'p', { class: 'wait', role: 'status', 'data-part': 'message' });

  const foot = make(stage, 'footer', { class: 'abs foot' });
  const sizes = addSetting(foot, 'Teams', 'data-team-size', [{ value: '2', label: '2v2' }, { value: '3', label: '3v3' }], (size) =>
    actions.set({ teamSize: size === '3' ? 3 : 2 }),
  );
  const bots = addSetting(
    foot,
    'Bots',
    'data-difficulty',
    DIFFICULTIES.map((tier) => ({ value: tier, label: DIFFICULTY_LABELS[tier] })),
    (tier) => actions.set({ difficulty: tier as RoomSettings['difficulty'] }),
  );
  const aside = make(foot, 'p', { class: 'aside' });
  const ready = addButton(foot, 'ready', 'Ready', 'go');
  let isReady = false;
  ready.addEventListener('click', () => actions.ready(!isReady));

  // Built with the arenas of the server, which are known with the first view of a room.
  let maps: Choices | undefined;
  let listed = '';
  // What the ring was last built for.
  let pieces: SVGGElement[] = [];

  function showRing(size: number, lit: (team: TeamId, index: number) => boolean): void {
    if (pieces.length !== 2 * size) {
      ring.replaceChildren();
      const step = 180 / size;
      // East clockwise from the top, West counter-clockwise, in the order of the places.
      pieces = SIDES.flatMap(([team, side]) =>
        Array.from({ length: size }, (_, i) => {
          const from = side === 'east' ? i * step : 360 - (i + 1) * step;
          const piece = addRing(ring, RING.radius, from + GAP, from + step - GAP);
          piece.setAttribute('data-seat', `${team}${i}`);
          return piece;
        }),
      );
    }
    for (const [team] of SIDES) {
      for (let i = 0; i < size; i++) {
        pieces[(team === 'A' ? 0 : size) + i]!.setAttribute('data-lit', String(lit(team, i)));
      }
    }
  }

  return {
    screen,
    links,
    update(view) {
      const { room, seat, arenas } = view;
      const me = room?.seats.find((other) => other.seat === seat);
      if (!room || !me) return;
      const { teamSize, arenaId, difficulty } = room.settings;
      const humans = (team: TeamId) => room.seats.filter((other) => other.kind === 'human' && other.team === team);
      write(code, room.roomCode);

      for (const { team, places, side } of teams) {
        side(team === me.team, teamSize);
        const seated = humans(team);
        places.forEach((place, i) => {
          place.root.hidden = i >= teamSize;
          const other = seated[i];
          place.update(other, teamSize, other?.seat === seat, other?.seat === room.hostSeat);
          if (other?.seat !== seat || own.parentElement === place.text) return;
          // A moved button loses the focus, so it is given back.
          const focused = own.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
          place.text.appendChild(own);
          focused?.focus();
        });
      }
      showRing(teamSize, (team, i) => {
        const other = humans(team)[i];
        return other === undefined || (other.connected && other.ready);
      });

      const host = seat === room.hostSeat;
      const key = JSON.stringify(arenas);
      if (key !== listed) {
        listed = key;
        maps?.root.remove();
        maps = addChoices(foot, {
          label: 'Arena',
          mark: 'data-arena-id',
          look: 'maps',
          entries: arenas.map((arena) => ({ value: arena.id, label: arena.name })),
          fill(button, entry) {
            addPicture(button, arenaPicture(entry.value));
            make(button, 'span', {}, entry.label);
          },
          pick: (arena) => actions.set({ arenaId: arena }),
        });
        foot.prepend(maps.root);
      }
      const places = arenas.find((arena) => arena.id === arenaId)?.maxTeamSize ?? PLACES;
      maps?.update(arenaId, () => host);
      sizes.update(String(teamSize), (size) => host && Number(size) <= places);
      bots.update(difficulty, () => host);
      foot.classList.toggle('locked', !host);
      aside.hidden = host;
      write(aside, `${room.seats.find((other) => other.seat === room.hostSeat)?.name ?? ''} chooses these.`);

      isReady = me.ready;
      ready.className = isReady ? 'line' : 'go';
      ready.setAttribute('aria-pressed', String(isReady));
      write(ready, isReady ? 'Not ready' : 'Ready');
      write(says, view.message || roomSentence(room, seat));
      says.classList.toggle('error', view.message !== '');
    },
  };
}
