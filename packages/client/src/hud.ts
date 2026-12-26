import { EX_ENERGY_COST, MAX_ENERGY, SLOTS, ULTIMATE_ENERGY_COST, type MatchState, type TeamId } from '@claudeline/sim';
import { keyLabel, type Bindings } from './bindings';
import {
  SUDDEN_DEATH_TEXT,
  TIMER_TEXT,
  createRingView,
  createRoundView,
  createShieldView,
  createSlotViews,
  readRingView,
  readRoundView,
  readShieldView,
  readSlotViews,
  scoreIndex,
  scoreTexts,
  type RingSource,
  type RingView,
  type RoundView,
  type ShieldView,
  type SlotSource,
  type SlotView,
} from './hud-views';
import { dmText, intText } from './hook-text';
import { KILL_FEED_LINES, KILL_KIND_DEATH, KILL_KIND_ORB, type KillFeed } from './kill-feed';
import { championName } from './roster';

/**
 * The part of an element the HUD writes. `HTMLElement` satisfies it, and so does
 * a counting fake. State goes into `data-*` attributes through `setAttribute`
 * and not through `dataset`: in the heap probe (e2e/combat.spec.ts) a `dataset`
 * write allocated about 100 B per window in the counted code whenever a slot
 * changed, and `setAttribute` allocated none.
 */
export interface HudElement {
  textContent: string | null;
  style: { transform: string };
  setAttribute(name: string, value: string): void;
}

export interface HudHandles {
  healthText: HudElement;
  healthFill: HudElement;
  energyFill: HudElement;
  exMark: HudElement;
  ultimateMark: HudElement;
  /**
   * The shield segment inside the health track: the root carries the start (a translate), the
   * visibility and the absorb, the fill carries the width (a scale).
   */
  shield: { root: HudElement; fill: HudElement };
  /**
   * The recoverable band (rules.md section 5) inside the health track, drawn under the shield and
   * the same way: the root carries the start (a translate), the visibility and the width in whole
   * health (`data-recoverable`), the fill carries the width (a scale).
   */
  band: { root: HudElement; fill: HudElement };
  /**
   * The on-hit counter pips under the energy bar: the root carries `data-visible` and each
   * pip `data-filled` (rules.md section 2.6). Empty for a local champion whose kit has no
   * counter, which renders no pips at all.
   */
  pips: { root: HudElement; slots: readonly HudElement[] };
  /**
   * One per slot in `SLOTS` order: the box, its seconds, and its key label (`Hud.writeKeys` writes it).
   * `tipKey` is the key in the slot's tooltip and `exKey` the key of its EX line (`Shift + <key>`), which
   * `writeKeys` writes with the label; each is null when the champion has no tooltip or the slot no EX line.
   */
  slots: readonly {
    icon: HudElement;
    seconds: HudElement;
    key: HudElement;
    tipKey: HudElement | null;
    exKey: HudElement | null;
  }[];
  score: HudElement;
  timer: HudElement;
  /** The number of the countdown before a round, hidden outside it. */
  countdown: HudElement;
  /** The ring warning: its root carries the flags, the three spans carry the values. */
  ring: { root: HudElement; countdown: HudElement; radius: HudElement; distance: HudElement };
  /** `KILL_FEED_LINES` lines, the oldest first. */
  lines: readonly { line: HudElement; killer: HudElement; victim: HudElement }[];
}

/** What `update` reads from the game state. */
export interface HudState {
  tick: number;
  /** Absent in free play, which reads as 0 : 0 and a full round. */
  match?: MatchState;
  champions: readonly (SlotSource & RingSource & { health: number; maxHealth: number; recoverable: number })[];
}

const RING_NAME = 'Ring';
// The victim part of an orb pickup line: a label with its own side, `orb`, and the text of each kind
// for `data-kind` (indexed by `KILL_KIND_*`).
const ORB_NAME = 'Energy orb';
const SIDE_ORB = 'orb';
const KIND_TEXTS: readonly string[] = ['death', 'orb'];
// The victim cache value of a line that shows the orb label (a champion id is 0 or more).
const VICTIM_ORB = -3;
// The timer key of the sudden death text, past the 91 keys of the seconds.
const SUDDEN_KEY = 100;
const SIDE_ALLY = 'ally';
const SIDE_ENEMY = 'enemy';
const SIDE_RING = 'ring';
const TRUE = 'true';
const FALSE = 'false';

// The text of 0 to 99 seconds, made once. A ready slot shows nothing.
const SECONDS_TEXT: readonly string[] = Array.from({ length: 100 }, (_, seconds) =>
  seconds === 0 ? '' : String(seconds),
);

function healthFill(key: number, max: number): string {
  return `scaleX(${max > 0 ? Math.min(Math.max(key / max, 0), 1) : 0})`;
}

/** The start of the shield segment: `offset` of `max` health, as a share of the track. */
function shieldStartText(offset: number, max: number): string {
  return `translateX(${max > 0 ? (offset / max) * 100 : 0}%)`;
}

// The band's rounded-up width, whole health, in an Int32Array slot, like the absorb sum of `readShieldView`:
// the number is stored and read back as an integer, so no double crosses a call or a branch, which in V8's
// lower tiers is a heap number (the live probe read 64 B in `updateBand` with `Math.ceil(x) | 0`). A value
// that is not a number or is infinite stores 0, a negative one a negative whole number.
const BAND_TAKEN = new Int32Array(1);

function flag(value: boolean): string {
  return value ? TRUE : FALSE;
}

/**
 * Writes the local champion, the round and the kill feed into the HUD elements.
 * Every value is compared with the last one written, and the DOM is only
 * touched when it changed, so a steady frame writes and allocates nothing.
 * The cache holds integers only: a flag is 0 or 1 and -1 means not written yet.
 */
export class Hud {
  private readonly names: string[];
  // The texts of the local champion's health (a whole health from 0 to the maximum
  // it was built for), the energy fill (0 to MAX_ENERGY) and the score, made once.
  // A value past a table falls back to the template.
  private readonly tableMaxHealth: number;
  private readonly healthTexts: string[] = [];
  private readonly healthFills: string[] = [];
  // The shield's start, `translateX(k/max*100%)` for a whole k from 0 to the same maximum.
  private readonly shieldStarts: string[] = [];
  private readonly energyFills: string[] = [];
  private readonly scoreTable: string[];
  private readonly roundsToWin: number;
  private readonly sides: string[];
  private readonly slotViews: SlotView[] = createSlotViews();
  private readonly round: RoundView = createRoundView();
  private readonly ringView: RingView = createRingView();
  private readonly shieldView: ShieldView = createShieldView();

  private healthKey = -1;
  private maxHealth = -1;
  // The shield is built hidden at 0 absorb, so the first update writes nothing for it. The start
  // and the width stay at what they last were while it is hidden, and -1 means never written.
  private shieldAbsorb = 0;
  private shieldVisible = 0;
  private shieldStart = -1;
  private shieldWidth = -1;
  private shieldMax = -1;
  // The band is built hidden at 0, like the shield. `bandStart` and `bandWidth` are whole health and the
  // transforms come from the same tables as the shield's.
  private bandWidth = 0;
  // The last band read, with the health key and the maximum it was read at: -1 until the first update.
  private bandTaken = -1;
  private bandKey = -1;
  private bandSeenMax = -1;
  private bandVisible = 0;
  private bandStart = -1;
  private bandFill = -1;
  private bandMax = -1;
  private energyKey = -1;
  private exReady = -1;
  private ultimateReady = -1;
  // The score as shown, the local team's rounds first (`localIsB` says which of the sim's two is hers).
  private scoreLocal = -1;
  private scoreOther = -1;
  private readonly localIsB: boolean;
  // 0 to 90 for the seconds shown, SUDDEN_KEY for the sudden death text, -1 for not written yet.
  private timerKey = -1;
  private suddenFlag = -1;
  // The countdown number shown, 0 while it is hidden, as it is built.
  private countdown = 0;
  // The ring warning is built hidden, not counting and not outside, so each flag
  // starts at 0 and the first update writes nothing for it. The values start at -1.
  private ringVisible = 0;
  private ringCounting = 0;
  private ringOutside = 0;
  private ringCountdown = -1;
  private ringRadius = -1;
  private ringDistance = -1;
  // The counter pips: 0 or less means the local champion has no counter. The container is
  // built hidden, so its flag starts at 0 and the first update writes nothing for it; the
  // per-slot flags start at -1 (odd), so each slot is written once.
  private pipsVisible = 0;
  private readonly pipFilled: number[] = [];
  private readonly slotSeconds: number[] = [];
  private readonly slotReady: number[] = [];
  private readonly slotWindup: number[] = [];
  private readonly slotBlocked: number[] = [];
  private readonly slotSilenced: number[] = [];
  // The key label last written to each box, '' for none yet (`writeKeys`).
  private readonly slotKeys: string[] = [];
  private readonly lineShown: number[] = [];
  private readonly lineKiller: number[] = [];
  private readonly lineVictim: number[] = [];
  private readonly lineKind: number[] = [];
  private feedChanges = -1;

  constructor(
    private readonly handles: HudHandles,
    champions: readonly { championId: string; team: TeamId; maxHealth: number }[],
    private readonly localId: number,
    private readonly killFeed: KillFeed,
    roundsToWin: number,
    private readonly counterCap = 0,
  ) {
    const localTeam = champions[localId]?.team;
    this.localIsB = localTeam === 'B';
    this.tableMaxHealth = champions[localId]?.maxHealth ?? 0;
    for (let key = 0; key <= this.tableMaxHealth; key++) {
      this.healthTexts.push(`${key} / ${this.tableMaxHealth}`);
      this.healthFills.push(healthFill(key, this.tableMaxHealth));
      this.shieldStarts.push(shieldStartText(key, this.tableMaxHealth));
    }
    for (let key = 0; key <= MAX_ENERGY; key++) this.energyFills.push(`scaleX(${key / MAX_ENERGY})`);
    this.roundsToWin = roundsToWin;
    this.scoreTable = scoreTexts(roundsToWin);
    this.names = champions.map((champion) => championName(champion.championId));
    this.sides = champions.map((champion) => (champion.team === localTeam ? SIDE_ALLY : SIDE_ENEMY));
    for (let i = 0; i < this.counterCap; i++) this.pipFilled.push(-1);
    for (let i = 0; i < this.slotViews.length; i++) {
      this.slotSeconds.push(-1);
      this.slotReady.push(-1);
      this.slotWindup.push(-1);
      this.slotBlocked.push(-1);
      this.slotSilenced.push(-1);
      this.slotKeys.push('');
    }
    for (let i = 0; i < KILL_FEED_LINES; i++) {
      this.lineShown.push(-1);
      this.lineKiller.push(-2);
      this.lineVictim.push(-2);
      // A line is built with the kind death, so a death line writes no kind.
      this.lineKind.push(KILL_KIND_DEATH);
    }
  }

  /**
   * Writes the key label of each box that follows a binding (SPACE, Q, E, R and F; `M1` and `M2` are
   * the mouse buttons and stay as built), and the same key into the tooltip of the slot and its EX line,
   * and only the labels that differ from the ones last written.
   * Event code: `main.ts` calls it once after it applies the saved bindings and the menu calls it when a
   * key is rebound or reset (`MenuActions.bindingsChanged`). A frame never calls it.
   */
  writeKeys(bindings: Bindings): void {
    for (let i = 0; i < SLOTS.length; i++) {
      const slot = SLOTS[i] as (typeof SLOTS)[number];
      if (slot === 'M1' || slot === 'M2') continue;
      const text = keyLabel(bindings[slot]);
      if (text === this.slotKeys[i]) continue;
      this.slotKeys[i] = text;
      const view = this.handles.slots[i] as HudHandles['slots'][number];
      view.key.textContent = text;
      if (view.tipKey) view.tipKey.textContent = text;
      if (view.exKey) view.exKey.textContent = `Shift + ${text}`;
    }
  }

  update(state: HudState): void {
    const champion = state.champions[this.localId];
    if (champion) {
      this.updateHealth(champion);
      this.updateBand(champion);
      this.updateShield(champion);
      this.updateEnergy(champion.energy);
      this.updateCounter(champion);
      this.updateSlots(champion);
    }
    this.updateRound(state);
    this.updateRing(state);
    this.updateKillFeed(state.tick);
  }

  private updateHealth(champion: { health: number; maxHealth: number }): void {
    const key = Math.ceil(champion.health);
    const max = champion.maxHealth;
    if (key === this.healthKey && max === this.maxHealth) return;
    this.healthKey = key;
    this.maxHealth = max;
    // The tables hold a whole health of the maximum the HUD was built for; any other
    // health or maximum builds its text.
    const tabled = max === this.tableMaxHealth ? this.healthTexts[key] : undefined;
    this.handles.healthText.textContent = tabled ?? `${key} / ${max}`;
    this.handles.healthFill.style.transform =
      tabled !== undefined ? (this.healthFills[key] as string) : healthFill(key, max);
  }

  /**
   * The recoverable band: a segment that starts where the health ends (rounded up, like the text) and is
   * `recoverable` wide, rounded up and cut at the end of the track. A dead champion shows none; a redacted
   * one holds 0 with its health, which is the same as none. Hidden at 0, it keeps its last transforms, and
   * every value is written only when it changes, from the tables of the health and the shield.
   * Run after `updateHealth`, which sets the key. This is the part that runs in every frame, and it is
   * kept as small as `updateHealth`: it only reads the band and compares it with the last one, the writes
   * are in `writeBand`. A function with all of it tiered up after about 1000 frames, and in the lower tiers
   * every double load is boxed: the fog probe's hide windows (tick 931 to 1051) read 312 to 432 B in it.
   * A steady frame allocates nothing. A change of the band, the health key or the maximum is event code:
   * `writeBand` read 32 to 64 B in the live probe's windows where the health changes, as `updateHealth`
   * reads 32 B there (client.md, the HUD health bar).
   */
  private updateBand(champion: { alive: boolean; recoverable: number }): void {
    BAND_TAKEN[0] = champion.alive ? Math.ceil(champion.recoverable) : 0;
    const taken = BAND_TAKEN[0] as number;
    if (taken === this.bandTaken && this.healthKey === this.bandKey && this.maxHealth === this.bandSeenMax) return;
    this.bandTaken = taken;
    this.bandKey = this.healthKey;
    this.bandSeenMax = this.maxHealth;
    this.writeBand(taken);
  }

  /** Writes what a change of the band, the health key or the maximum changes. Event code of a frame. */
  private writeBand(taken: number): void {
    const band = this.handles.band;
    const max = this.maxHealth;
    const start = Math.max(0, Math.min(this.healthKey, max));
    const width = taken > 0 ? Math.min(taken, max - start) : 0;
    if (width !== this.bandWidth) {
      this.bandWidth = width;
      band.root.setAttribute('data-recoverable', intText(width));
    }
    const visible = width > 0 ? 1 : 0;
    if (visible !== this.bandVisible) {
      this.bandVisible = visible;
      band.root.setAttribute('data-visible', flag(visible === 1));
    }
    if (visible === 0) return;
    // A new maximum rewrites both, since the texts are shares of it.
    const rewrite = max !== this.bandMax;
    this.bandMax = max;
    const tabled = max === this.tableMaxHealth;
    if (rewrite || start !== this.bandStart) {
      this.bandStart = start;
      band.root.style.transform = (tabled ? this.shieldStarts[start] : undefined) ?? shieldStartText(start, max);
    }
    if (rewrite || width !== this.bandFill) {
      this.bandFill = width;
      band.fill.style.transform = (tabled ? this.healthFills[width] : undefined) ?? healthFill(width, max);
    }
  }

  /**
   * The segment starts where the health ends and slides back over its end when health plus shield
   * pass the maximum. Hidden at 0 absorb, it keeps its last transforms.
   */
  private updateShield(source: SlotSource): void {
    const view = this.shieldView;
    const shield = this.handles.shield;
    readShieldView(source, view);
    const absorb = view.absorb | 0;
    if (absorb !== this.shieldAbsorb) {
      this.shieldAbsorb = absorb;
      shield.root.setAttribute('data-absorb', intText(absorb));
    }
    const visible = absorb > 0 ? 1 : 0;
    if (visible !== this.shieldVisible) {
      this.shieldVisible = visible;
      shield.root.setAttribute('data-visible', flag(visible === 1));
    }
    if (visible === 0) return;
    const max = this.maxHealth;
    const width = Math.min(absorb, max);
    const start = Math.max(0, Math.min(this.healthKey, max - width));
    // A new maximum rewrites both, since the texts are shares of it.
    const rewrite = max !== this.shieldMax;
    this.shieldMax = max;
    const tabled = max === this.tableMaxHealth;
    if (rewrite || start !== this.shieldStart) {
      this.shieldStart = start;
      shield.root.style.transform = (tabled ? this.shieldStarts[start] : undefined) ?? shieldStartText(start, max);
    }
    if (rewrite || width !== this.shieldWidth) {
      this.shieldWidth = width;
      shield.fill.style.transform = (tabled ? this.healthFills[width] : undefined) ?? healthFill(width, max);
    }
  }

  private updateEnergy(energy: number): void {
    const key = Math.floor(Math.min(Math.max(energy, 0), MAX_ENERGY));
    if (key !== this.energyKey) {
      this.energyKey = key;
      this.handles.energyFill.style.transform = this.energyFills[key] ?? `scaleX(${key / MAX_ENERGY})`;
    }
    const ex = energy >= EX_ENERGY_COST ? 1 : 0;
    if (ex !== this.exReady) {
      this.exReady = ex;
      this.handles.exMark.setAttribute('data-ready', flag(ex === 1));
    }
    const ultimate = energy >= ULTIMATE_ENERGY_COST ? 1 : 0;
    if (ultimate !== this.ultimateReady) {
      this.ultimateReady = ultimate;
      this.handles.ultimateMark.setAttribute('data-ready', flag(ultimate === 1));
    }
  }

  /**
   * The on-hit counter pips under the energy bar (rules.md section 2.6). A local champion
   * whose kit declares no counter (`counterCap` 0 or less) has no slots and is left alone.
   * The container shows for a champion that has a counter and is alive; the count fills the
   * slots from the left. The view holds only integers, compared with the last write, so a
   * steady frame touches nothing. The count is read from the state; no event carries it.
   */
  private updateCounter(source: SlotSource): void {
    if (this.counterCap <= 0) return;
    const pips = this.handles.pips;
    const counter = source.counter;
    const shown = counter === undefined ? 0 : 1;
    if (shown !== this.pipsVisible) {
      this.pipsVisible = shown;
      pips.root.setAttribute('data-visible', flag(shown === 1));
    }
    const count = Math.max(0, Math.min(counter?.count ?? 0, this.counterCap));
    for (let i = 0; i < this.pipFilled.length; i++) {
      const filled = i < count ? 1 : 0;
      if (filled === this.pipFilled[i]) continue;
      this.pipFilled[i] = filled;
      const slot = pips.slots[i];
      if (slot !== undefined) slot.setAttribute('data-filled', flag(filled === 1));
    }
  }

  private updateSlots(source: SlotSource): void {
    readSlotViews(source, this.slotViews);
    for (let i = 0; i < this.slotViews.length; i++) {
      const view = this.slotViews[i] as SlotView;
      const handle = this.handles.slots[i];
      if (!handle) continue;
      if (view.seconds !== this.slotSeconds[i]) {
        this.slotSeconds[i] = view.seconds;
        handle.seconds.textContent = SECONDS_TEXT[view.seconds] ?? String(view.seconds);
      }
      const ready = view.seconds === 0 ? 1 : 0;
      if (ready !== this.slotReady[i]) {
        this.slotReady[i] = ready;
        handle.icon.setAttribute('data-ready', flag(ready === 1));
      }
      const windup = view.windup ? 1 : 0;
      if (windup !== this.slotWindup[i]) {
        this.slotWindup[i] = windup;
        handle.icon.setAttribute('data-windup', flag(windup === 1));
      }
      const blocked = view.blocked ? 1 : 0;
      if (blocked !== this.slotBlocked[i]) {
        this.slotBlocked[i] = blocked;
        handle.icon.setAttribute('data-blocked', flag(blocked === 1));
      }
      const silenced = view.silenced ? 1 : 0;
      if (silenced !== this.slotSilenced[i]) {
        this.slotSilenced[i] = silenced;
        handle.icon.setAttribute('data-silenced', flag(silenced === 1));
      }
    }
  }

  private updateRound(state: HudState): void {
    const round = this.round;
    readRoundView(state, round);
    // The local team first, as the result screen reads it: online she can be on team B.
    const scoreLocal = this.localIsB ? round.scoreB : round.scoreA;
    const scoreOther = this.localIsB ? round.scoreA : round.scoreB;
    if (scoreLocal !== this.scoreLocal || scoreOther !== this.scoreOther) {
      this.scoreLocal = scoreLocal;
      this.scoreOther = scoreOther;
      this.handles.score.textContent =
        this.scoreTable[scoreIndex(this.roundsToWin, scoreLocal, scoreOther)] ?? `${scoreLocal} : ${scoreOther}`;
    }
    if (round.countdown !== this.countdown) {
      const shown = this.countdown !== 0;
      this.countdown = round.countdown;
      // Hidden, it keeps the last number.
      if (round.countdown !== 0) this.handles.countdown.textContent = SECONDS_TEXT[round.countdown] ?? '';
      if (shown !== (round.countdown !== 0)) this.handles.countdown.setAttribute('data-visible', flag(round.countdown !== 0));
    }
    // Outside the round phases the timer keeps what it shows.
    if (!round.live) return;
    const key = round.suddenDeath ? SUDDEN_KEY : round.secondsLeft;
    if (key !== this.timerKey) {
      this.timerKey = key;
      this.handles.timer.textContent = round.suddenDeath ? SUDDEN_DEATH_TEXT : (TIMER_TEXT[round.secondsLeft] ?? '');
    }
    const sudden = round.suddenDeath ? 1 : 0;
    if (sudden !== this.suddenFlag) {
      this.suddenFlag = sudden;
      this.handles.timer.setAttribute('data-sudden', flag(sudden === 1));
    }
  }

  private updateRing(state: HudState): void {
    const view = this.ringView;
    const ring = this.handles.ring;
    readRingView(state, this.localId, view);
    const visible = view.visible ? 1 : 0;
    if (visible !== this.ringVisible) {
      this.ringVisible = visible;
      ring.root.setAttribute('data-visible', flag(visible === 1));
    }
    // Hidden: keep the last values, the next round writes only what differs.
    if (visible === 0) return;
    const counting = view.countdown > 0 ? 1 : 0;
    if (counting !== this.ringCounting) {
      this.ringCounting = counting;
      ring.root.setAttribute('data-counting', flag(counting === 1));
    }
    // Written in the countdown too (never outside then), so a flag left over from the
    // last round clears in the update that shows the warning again.
    const outside = view.outside ? 1 : 0;
    if (outside !== this.ringOutside) {
      this.ringOutside = outside;
      ring.root.setAttribute('data-outside', flag(outside === 1));
    }
    if (counting === 1) {
      if (view.countdown !== this.ringCountdown) {
        this.ringCountdown = view.countdown;
        ring.countdown.textContent = intText(view.countdown);
      }
      return;
    }
    if (view.radiusDm !== this.ringRadius) {
      this.ringRadius = view.radiusDm;
      ring.radius.textContent = dmText(view.radiusDm);
    }
    // The distance shows only outside the ring, so inside it is not written.
    if (outside === 1 && view.distanceDm !== this.ringDistance) {
      this.ringDistance = view.distanceDm;
      ring.distance.textContent = dmText(view.distanceDm);
    }
  }

  private updateKillFeed(tick: number): void {
    const feed = this.killFeed;
    feed.expire(tick);
    if (feed.changes === this.feedChanges) return;
    this.feedChanges = feed.changes;
    for (let i = 0; i < KILL_FEED_LINES; i++) {
      const handle = this.handles.lines[i];
      if (!handle) continue;
      const shown = i < feed.count ? 1 : 0;
      if (shown !== this.lineShown[i]) {
        this.lineShown[i] = shown;
        handle.line.setAttribute('data-visible', flag(shown === 1));
      }
      if (shown === 0) continue;
      const entry = feed.line(i);
      if (entry.kind !== this.lineKind[i]) {
        this.lineKind[i] = entry.kind;
        handle.line.setAttribute('data-kind', KIND_TEXTS[entry.kind] ?? KIND_TEXTS[KILL_KIND_DEATH] as string);
        // The other kind wrote the names with other meaning, so both are written again.
        this.lineKiller[i] = -2;
        this.lineVictim[i] = -2;
      }
      if (entry.killerId !== this.lineKiller[i]) {
        this.lineKiller[i] = entry.killerId;
        handle.killer.textContent = this.names[entry.killerId] ?? RING_NAME;
        handle.killer.setAttribute('data-team', this.sides[entry.killerId] ?? SIDE_RING);
      }
      if (entry.kind === KILL_KIND_ORB) {
        if (this.lineVictim[i] !== VICTIM_ORB) {
          this.lineVictim[i] = VICTIM_ORB;
          handle.victim.textContent = ORB_NAME;
          handle.victim.setAttribute('data-team', SIDE_ORB);
        }
      } else if (entry.victimId !== this.lineVictim[i]) {
        this.lineVictim[i] = entry.victimId;
        handle.victim.textContent = this.names[entry.victimId] ?? RING_NAME;
        handle.victim.setAttribute('data-team', this.sides[entry.victimId] ?? SIDE_RING);
      }
    }
  }
}
