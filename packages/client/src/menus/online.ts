// "Play with friends" and the room: it runs the online flow and passes its view to the two screens. They are built
// once and only written over, so a message of the room moves no focus and loses no click. Names and codes are written
// as text, never as HTML.
import type { KitDef } from '@claudeline/sim';
import { friendLinks } from '../lobby-link';
import {
  createOnlineFlow,
  type OnlineFlow,
  type OnlineFlowOptions,
  type OnlineMatch,
  type OnlineView,
} from '../online-flow';
import { backToRoom } from '../online-words';
import type { PlayerSettings } from '../player-settings';
import { openChampions } from './champions';
import { addFriends } from './friends';
import { addRoom } from './room';
import type { Screen, Screens } from './screens';

export interface OnlineScreensOptions extends Omit<OnlineFlowOptions, 'show' | 'started'> {
  kits: readonly KitDef[];
  settings: PlayerSettings;
  /** The figure beside the form. */
  champion: string;
  /** Where the page is opened as this computer: the addresses a friend can open. */
  addresses?: () => Promise<string[]>;
  /** Back from the form. */
  back(): void;
}

const mine = (view: OnlineView) => view.room?.seats.find((seat) => seat.seat === view.seat);

const within = (screen: Screen, selector: string) => screen.root.querySelector<HTMLElement>(selector) ?? undefined;

/**
 * Resolves once the server starts a match: the connection is the match's from there. The screens stay, resting,
 * until `remove`.
 */
export function runOnline(screens: Screens, options: OnlineScreensOptions): Promise<{ match: OnlineMatch; remove(): void }> {
  const { champion, addresses, back, kits, settings } = options;
  /** The champion screen, while it is open over the room. */
  let champions: Screen | undefined;
  let current: OnlineView | undefined;
  // The addresses of this computer, once they are read.
  let reached: string[] | null = null;
  /** True once a match loads: nothing changes any more. */
  let resting = false;

  const friends = addFriends(screens, champion, {
    create: (name) => flow.create(name),
    join: (name, code) => flow.join(name, code),
    back: () => {
      if (!resting) back();
    },
  });
  const room = addRoom(screens, {
    change,
    switchTeam() {
      const me = current && mine(current);
      if (me?.team) flow.pick(me.team === 'A' ? 'B' : 'A', me.championId ?? '');
    },
    set: (change) => flow.set(change),
    ready: (on) => flow.ready(on),
    leave: () => flow.leave(),
  });

  function closeChampions(): void {
    champions?.remove();
    champions = undefined;
  }

  /** The champion screen over the room. */
  function change(): void {
    const me = current && mine(current);
    if (!current || !me?.championId) return;
    const { roster } = current;
    // The match waits. Sent in any case: a Ready the server has not answered yet is taken back too.
    flow.ready(false);
    const leave = () => {
      closeChampions();
      within(room.screen, '[data-action="change"]')?.focus();
    };
    champions = openChampions(screens, {
      kits: kits.filter((kit) => roster.includes(kit.id)),
      bindings: settings.bindings,
      champion: me.championId,
      take(id) {
        const now = current && mine(current);
        if (now?.team) flow.pick(now.team, id);
        leave();
      },
      back: leave,
    });
  }

  function showLinks(code: string): void {
    const { links, note } = friendLinks(window.location, code, reached);
    room.links(links, note);
  }

  function show(view: OnlineView): void {
    current = view;
    if (view.room?.phase === 'match' && !room.screen.isOpen) {
      // Back in a running match the room has nothing to ask: the form says where the page goes until it shows.
      friends.update({ ...view, step: 'busy', message: backToRoom(view.room.roomCode) });
      return;
    }
    friends.update(view);
    if (view.step === 'room' && view.room && mine(view)) {
      room.update(view);
      showLinks(view.room.roomCode);
      if (room.screen.isOpen) return;
      // The host is here to send the link, a guest to choose.
      room.screen.open(within(room.screen, view.seat === view.room.hostSeat ? '[data-action="copy"]' : '[data-action="change"]'));
      friends.screen.close();
    } else {
      // The room is left behind, or the connection to it broke.
      closeChampions();
      if (friends.screen.isOpen) return;
      friends.screen.open(within(friends.screen, '[data-field="name"]'));
      room.screen.close();
    }
  }

  let ticking = 0;
  let resolve: (outcome: { match: OnlineMatch; remove(): void }) => void;
  const outcome = new Promise<{ match: OnlineMatch; remove(): void }>((done) => {
    resolve = done;
  });
  // It shows its first view before it returns, so nothing in `show` reaches for it.
  const flow: OnlineFlow = createOnlineFlow({
    ...options,
    show,
    started(match) {
      resting = true;
      window.clearInterval(ticking);
      closeChampions();
      // The screens rest, and go on catching every click.
      friends.screen.stage.inert = true;
      room.screen.stage.inert = true;
      resolve({
        match,
        remove() {
          room.screen.remove();
          friends.screen.remove();
        },
      });
    },
  });
  void addresses?.().then((list) => {
    reached = list;
    if (current?.room) showLinks(current.room.roomCode);
  });
  // Often enough for the half second of the first try to get back.
  ticking = window.setInterval(() => flow.tick(), 250);
  return outcome;
}
