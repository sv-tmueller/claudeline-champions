import type { RoomMessage, SeatInfo } from '@claudeline/protocol';
import type { KitDef, TeamId } from '@claudeline/sim';
import { make } from './hud-dom';
import { buildKitPanel } from './kit-panel';
import { DIFFICULTIES } from './launch';
import { copyText, friendLinks } from './lobby-link';
import {
  createOnlineFlow,
  type OnlineFlow,
  type OnlineFlowOptions,
  type OnlineMatch,
  type OnlineView,
} from './online-flow';
import { roomSentence, seatState } from './online-words';
import { DIFFICULTY_LABELS } from './result-dom';
import { championName } from './roster';

// The online screen under `#lobby`: it draws the flow's view and passes the clicks on. The panel is
// `data-lobby="panel"` with `data-step`, which decides in lobby.css whether the form or the room shows.
// Built once: a new view writes into what is there, so a `room` message moves no focus and loses no click,
// and the room shows what the server has, not what was clicked. Names and codes are written as text, never
// as HTML.

const TEAMS: readonly TeamId[] = ['A', 'B'];
const TEAM_SIZES: readonly (2 | 3)[] = [2, 3];
const COPY = 'Copy link';
/** How long the button says that it copied. */
const COPIED_MS = 2000;

/** Only on a change: a text written again is a new node under the pointer. */
function write(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

function button(parent: HTMLElement, attributes: Record<string, string>, text: string): HTMLButtonElement {
  return make(parent, 'button', { type: 'button', ...attributes }, text) as HTMLButtonElement;
}

function mark(element: Element, current: boolean): void {
  element.setAttribute('data-current', String(current));
}

/** The two team columns: the places of each and the button that moves this player there. */
function buildTeams(parent: HTMLElement): (room: RoomMessage, me: SeatInfo) => void {
  const teams = make(parent, 'div', { 'data-part': 'teams' });
  const columns = TEAMS.map((team) => {
    const column = make(teams, 'div', { 'data-team': team });
    make(column, 'div', { 'data-part': 'team-name' }, `Team ${team}`);
    const places = make(column, 'div', { 'data-part': 'places' });
    const join = button(column, { 'data-action': `join-${team.toLowerCase()}` }, 'Join this team');
    return { team, places, join };
  });

  return (room, me) => {
    const size = room.settings.teamSize;
    for (const { team, places, join } of columns) {
      if (places.children.length !== size) {
        places.replaceChildren();
        for (let i = 0; i < size; i++) {
          const place = make(places, 'div', { 'data-place': String(i) });
          for (const part of ['name', 'tags', 'champion', 'state']) make(place, 'span', { 'data-part': part });
        }
      }
      const humans = room.seats.filter((seat) => seat.kind === 'human' && seat.team === team);
      for (let i = 0; i < size; i++) {
        const place = places.children[i] as HTMLElement;
        const seat = humans[i];
        const [name, tags, champion, state] = [...place.children] as HTMLElement[];
        place.setAttribute('data-free', String(seat === undefined));
        write(name!, seat?.name ?? 'Bot');
        const you = seat?.seat === me.seat ? ['(you)'] : [];
        const host = seat?.seat === room.hostSeat ? ['(host)'] : [];
        write(tags!, [...you, ...host].join(' '));
        write(champion!, seat?.championId ? championName(seat.championId) : '');
        write(state!, seat === undefined ? '' : seatState(seat));
      }
      // Hidden, not removed: the column keeps its height.
      join.setAttribute('data-shown', String(me.team !== team && humans.length < size));
    }
  };
}

/** The arena, team size and difficulty: buttons for the host, the same entries as text for the others. */
function buildSettings(parent: HTMLElement): (view: OnlineView, room: RoomMessage) => void {
  const settings = make(parent, 'div', { 'data-part': 'settings' });
  let built = '';
  let entries: HTMLElement[] = [];

  return (view, room) => {
    const host = view.seat === room.hostSeat;
    const key = JSON.stringify([host, view.arenas]);
    if (key !== built) {
      built = key;
      entries = [];
      settings.replaceChildren();
      const row = (label: string, part: string): HTMLElement => {
        const block = make(settings, 'div');
        make(block, 'div', { 'data-part': 'select-label' }, label);
        return make(block, 'div', { 'data-part': part });
      };
      const entry = (to: HTMLElement, attribute: string, value: string, text: string): void => {
        const attributes = { [attribute]: value };
        entries.push(host ? button(to, attributes, text) : make(to, 'span', attributes, text));
      };
      const arenas = row('Arena', 'arena-select');
      for (const arena of view.arenas) entry(arenas, 'data-arena-id', arena.id, arena.name);
      const sizes = row('Teams', 'team-select');
      for (const size of TEAM_SIZES) entry(sizes, 'data-team-size', String(size), `${size}v${size}`);
      const tiers = row('Difficulty', 'difficulty-select');
      for (const tier of DIFFICULTIES) entry(tiers, 'data-difficulty', tier, DIFFICULTY_LABELS[tier]);
    }
    const { arenaId, teamSize, difficulty } = room.settings;
    const places = view.arenas.find((arena) => arena.id === arenaId)?.maxTeamSize ?? 3;
    for (const element of entries) {
      const size = element.getAttribute('data-team-size');
      mark(
        element,
        element.getAttribute('data-arena-id') === arenaId ||
          size === String(teamSize) ||
          element.getAttribute('data-difficulty') === difficulty,
      );
      if (size === null) continue;
      const available = Number(size) <= places;
      element.setAttribute('data-available', String(available));
      element.toggleAttribute('disabled', !available);
    }
  };
}

/**
 * A sentence over a match whose connection is gone, or whose seat went to another tab. The returned
 * function writes it.
 */
export function showLost(root: HTMLElement): (sentence: string) => void {
  const panel = make(root, 'div', { 'data-lobby': 'lost', role: 'status' });
  const message = make(panel, 'div', { 'data-part': 'message' });
  return (sentence) => write(message, sentence);
}

/**
 * The links to the room, each with its button. Rows are written over, not replaced, so the focus on a button
 * stays when the addresses arrive.
 */
function buildLinks(parent: HTMLElement): (links: readonly string[], note: string) => void {
  const block = make(parent, 'div', { 'data-part': 'links' });
  const list = make(block, 'div', { 'data-part': 'link-list' });
  const noted = make(block, 'div', { 'data-part': 'link-note' });

  return (links, note) => {
    while (list.children.length > links.length) list.lastElementChild!.remove();
    links.forEach((value, i) => {
      let row = list.children[i];
      if (row === undefined) {
        row = make(list, 'div', { 'data-part': 'link-row' });
        make(row as HTMLElement, 'input', { 'data-field': 'link', readonly: '', 'aria-label': 'Link to the room' });
        button(row as HTMLElement, { 'data-action': 'copy' }, COPY);
      }
      const field = row.firstElementChild as HTMLInputElement;
      if (field.value === value) return;
      field.value = value;
      write(row.lastElementChild as HTMLElement, COPY);
    });
    list.setAttribute('data-many', String(links.length > 1));
    write(noted, note);
  };
}

/**
 * Shows the online screen and runs its flow. It resolves once the server starts a match, with `root` empty:
 * the connection is the match's from there.
 */
export function runOnline(
  root: HTMLElement,
  kits: readonly KitDef[],
  options: Omit<OnlineFlowOptions, 'show' | 'started'>,
  /** Where the page is opened as this computer: the addresses a friend can open. */
  addresses?: () => Promise<string[]>,
): Promise<OnlineMatch> {
  const panel = make(root, 'div', { 'data-lobby': 'panel' });
  make(panel, 'div', { 'data-part': 'title' }, 'Play with friends');

  const form = make(panel, 'div', { 'data-part': 'form' });
  const nameRow = make(form, 'label', {}, 'Your name');
  const name = make(nameRow, 'input', { 'data-field': 'name', autocomplete: 'nickname' }) as HTMLInputElement;
  const create = button(form, { 'data-action': 'create' }, 'Create a room');
  const codeRow = make(form, 'label', {}, 'Room code');
  const code = make(codeRow, 'input', { 'data-field': 'code', autocomplete: 'off' }) as HTMLInputElement;
  const join = button(form, { 'data-action': 'join' }, 'Join');
  make(form, 'a', { 'data-action': 'back', href: '?' }, 'Back');

  const room = make(panel, 'div', { 'data-part': 'room' });
  const head = make(room, 'div', { 'data-part': 'head' });
  const roomCode = make(head, 'div', { 'data-part': 'code' });
  const renderLinks = buildLinks(head);
  const champions = make(room, 'div', { 'data-part': 'champions' });
  const tabs = make(room, 'div', { 'data-part': 'tabs' });
  const showMatch = button(tabs, { 'data-action': 'show-match' }, 'Match');
  const showAbilities = button(tabs, { 'data-action': 'show-abilities' }, 'Abilities');
  const middle = make(room, 'div', { 'data-part': 'middle' });
  const match = make(middle, 'div', { 'data-part': 'match' });
  const abilities = make(middle, 'div', { 'data-part': 'abilities' });
  const renderTeams = buildTeams(match);
  const renderSettings = buildSettings(match);

  const message = make(panel, 'div', { 'data-part': 'message', role: 'status' });
  const actions = make(panel, 'div', { 'data-part': 'actions' });
  const ready = button(actions, { 'data-action': 'ready' }, 'Ready');
  button(actions, { 'data-action': 'leave' }, 'Leave');

  // What the flow last wrote into the code field: what is typed there since stays.
  let written = '';
  let copiedTimer = 0;
  // What the champion buttons and the ability panel were last built for.
  let roster = '';
  let kit = '';
  let current: OnlineView | null = null;
  // The addresses of this computer, once they are read.
  let reached: string[] | null = null;

  const mine = (view: OnlineView): SeatInfo | undefined => view.room?.seats.find((seat) => seat.seat === view.seat);
  const champion = (id: string): HTMLElement | null => champions.querySelector(`[data-champion="${id}"]`);

  function showMiddle(abilitiesShown: boolean): void {
    middle.setAttribute('data-view', abilitiesShown ? 'abilities' : 'match');
    mark(showMatch, !abilitiesShown);
    mark(showAbilities, abilitiesShown);
  }

  function showLinks(code: string): void {
    const { links, note } = friendLinks(window.location, code, reached);
    renderLinks(links, note);
  }

  function showRoom(view: OnlineView, state: RoomMessage, me: SeatInfo, opened: boolean): void {
    if (roomCode.textContent !== state.roomCode) {
      roomCode.textContent = state.roomCode;
      window.clearTimeout(copiedTimer);
      showLinks(state.roomCode);
    }
    if (roster !== view.roster.join()) {
      roster = view.roster.join();
      champions.replaceChildren();
      for (const id of view.roster) button(champions, { 'data-champion': id }, championName(id));
    }
    const picked = me.championId ?? '';
    for (const entry of champions.children) mark(entry, entry.getAttribute('data-champion') === picked);
    if (kit !== picked) {
      kit = picked;
      abilities.replaceChildren();
      buildKitPanel(abilities, picked, kits);
    }
    // A join button that goes away under the focus hands it to the champion, not to the page.
    const focused = document.activeElement;
    renderTeams(state, me);
    if (focused?.getAttribute('data-shown') === 'false') champion(picked)?.focus();
    renderSettings(view, state);
    mark(ready, me.ready);
    const copy = head.querySelector<HTMLElement>('[data-action="copy"]');
    if (opened) (view.seat === state.hostSeat ? copy : champion(picked))?.focus();
  }

  function show(view: OnlineView): void {
    const opened = view.step === 'room' && current?.step !== 'room';
    current = view;
    panel.setAttribute('data-step', view.step);
    create.disabled = join.disabled = view.step === 'busy';
    if (view.code !== written) code.value = written = view.code;
    write(message, view.message || (view.room ? roomSentence(view.room, view.seat) : ''));
    if (opened) showMiddle(false);
    const me = mine(view);
    if (view.room && me) showRoom(view, view.room, me, opened);
    else roomCode.textContent = '';
  }

  let ticking = 0;
  let resolve: (match: OnlineMatch) => void;
  const outcome = new Promise<OnlineMatch>((done) => {
    resolve = done;
  });
  const flow: OnlineFlow = createOnlineFlow({
    ...options,
    show,
    started(next) {
      window.clearInterval(ticking);
      window.clearTimeout(copiedTimer);
      root.replaceChildren();
      resolve(next);
    },
  });

  /** A button of the room: each reads the room as the server last told it. */
  function clicked(pressed: Element): void {
    const action = pressed.getAttribute('data-action');
    if (action === 'leave') flow.leave();
    if (action === 'show-match') showMiddle(false);
    if (action === 'show-abilities') showMiddle(true);
    if (action === 'copy') {
      const copy = pressed as HTMLElement;
      const link = copy.previousElementSibling as HTMLInputElement;
      void copyText(link.value, link).then((copied) => {
        window.clearTimeout(copiedTimer);
        // Only one button says so at a time.
        for (const other of head.querySelectorAll<HTMLElement>('[data-action="copy"]')) write(other, COPY);
        write(copy, copied ? 'Copied' : 'Select and copy');
        // A copy from the field took the focus there; a failed one stays, to be copied by hand.
        if (!copied) return;
        copy.focus();
        copiedTimer = window.setTimeout(() => write(copy, COPY), COPIED_MS);
      });
    }
    const me = current && mine(current);
    if (!me) return;
    const championId = me.championId ?? '';
    if (action === 'ready') flow.ready(!me.ready);
    if (action === 'join-a') flow.pick('A', championId);
    if (action === 'join-b') flow.pick('B', championId);
    const picked = pressed.getAttribute('data-champion');
    if (picked !== null && me.team) flow.pick(me.team, picked);
    const arenaId = pressed.getAttribute('data-arena-id');
    if (arenaId !== null) flow.set({ arenaId });
    const size = pressed.getAttribute('data-team-size');
    if (size !== null) flow.set({ teamSize: size === '3' ? 3 : 2 });
    const difficulty = DIFFICULTIES.find((tier) => tier === pressed.getAttribute('data-difficulty'));
    if (difficulty !== undefined) flow.set({ difficulty });
  }

  panel.addEventListener('click', (event) => {
    const pressed = event.target instanceof Element ? event.target.closest('button') : null;
    // The form's own two buttons read its fields.
    if (pressed === create) flow.create(name.value);
    else if (pressed === join) flow.join(name.value, code.value);
    else if (pressed) clicked(pressed);
  });
  form.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return;
    if (code.value.trim() === '') flow.create(name.value);
    else flow.join(name.value, code.value);
  });
  void addresses?.().then((list) => {
    reached = list;
    if (current?.room) showLinks(current.room.roomCode);
  });
  if (options.code !== '') name.focus();
  // Often enough for the half second of the first try to get back.
  ticking = window.setInterval(() => flow.tick(), 250);
  return outcome;
}
