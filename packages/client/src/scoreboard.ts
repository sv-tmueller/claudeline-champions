import type { MatchNumbers } from '@claudeline/sim';
import { intText, rateText, totalText } from './hook-text';
import type { HudElement } from './hud';

export interface ScoreboardRow {
  row: HudElement;
  state: HudElement;
  kills: HudElement;
  deaths: HudElement;
  damage: HudElement;
  healing: HudElement;
  hitRate: HudElement;
}

/** The elements the scoreboard writes. `HudElement` is what a counting fake also satisfies. */
export interface ScoreboardHandles {
  root: HudElement;
  /** One row per champion, indexed by champion id: the row root and the six cells that change. */
  rows: readonly ScoreboardRow[];
}

/**
 * What the scoreboard reads of the match's tally: `CombatFeedback`'s own fields. `tallyChanges`
 * counts the deaths that changed a count, so a steady frame does not read the arrays.
 */
export interface ScoreboardSource {
  readonly killCounts: ArrayLike<number>;
  readonly deathCounts: ArrayLike<number>;
  readonly tallyChanges: number;
}

/** What `update` reads from the game state. */
export interface ScoreboardState {
  readonly champions: readonly { readonly alive: boolean }[];
}

/**
 * Hits of the attempts in whole percent, a half rounded up, or -1 before the first attempt (and for an enemy
 * not told). It counts up in integers: a division makes a heap number each time, and it runs while a round is on.
 */
function hitRate(hits: number, attempts: number): number {
  if (attempts <= 0) return -1;
  let percent = 0;
  while ((2 * percent + 1) * attempts <= 200 * hits) percent++;
  return percent;
}

const TRUE = 'true';
const FALSE = 'false';
const ALIVE_TEXT = 'Alive';
const DEAD_TEXT = 'Dead';

/**
 * Writes every champion's state, kills, deaths, damage, healing and hit rate into the scoreboard
 * (rules.md section 6, Tab), and shows or hides it. Like the `Hud`, every value is compared with the last one written and the
 * DOM is touched only on a change, so a steady frame writes and allocates nothing. It writes while
 * hidden too, so showing it needs no catch-up. The DOM is built with the start values (alive, 0
 * and 0, and the numbers of `start`: `createMatchNumbers`), and the caches start at them, so the
 * first update writes nothing. The caches hold integers only.
 */
export class Scoreboard {
  private readonly alive: Int8Array;
  private readonly kills: Int32Array;
  private readonly deaths: Int32Array;
  private readonly damage: Int32Array;
  private readonly healing: Int32Array;
  private readonly hits: Int32Array;
  private readonly attempts: Int32Array;
  /** The percent each row shows. The DOM is built with no attempt anywhere. */
  private readonly rates: Int32Array;
  private tallyChanges = 0;
  private visible = 0;

  constructor(
    private readonly handles: ScoreboardHandles,
    private readonly source: ScoreboardSource,
    start: MatchNumbers,
  ) {
    this.alive = new Int8Array(handles.rows.length).fill(1);
    this.kills = new Int32Array(handles.rows.length);
    this.deaths = new Int32Array(handles.rows.length);
    this.damage = Int32Array.from(start.damage);
    this.healing = Int32Array.from(start.healing);
    this.hits = Int32Array.from(start.hits);
    this.attempts = Int32Array.from(start.attempts);
    this.rates = new Int32Array(handles.rows.length).fill(-1);
  }

  /** `numbers` is what the local team may know (`writeNumbersFor`), -1 where it may not. */
  update(state: ScoreboardState, numbers: MatchNumbers): void {
    const rows = this.handles.rows;
    const champions = state.champions;
    for (let i = 0; i < rows.length; i++) {
      const champion = champions[i];
      if (champion === undefined) continue;
      const alive = champion.alive ? 1 : 0;
      if (alive === this.alive[i]) continue;
      this.alive[i] = alive;
      const handle = rows[i] as ScoreboardRow;
      handle.row.setAttribute('data-alive', alive === 1 ? TRUE : FALSE);
      handle.state.textContent = alive === 1 ? ALIVE_TEXT : DEAD_TEXT;
    }
    this.updateNumbers(numbers);
    if (this.source.tallyChanges === this.tallyChanges) return;
    this.tallyChanges = this.source.tallyChanges;
    const killCounts = this.source.killCounts;
    const deathCounts = this.source.deathCounts;
    for (let i = 0; i < rows.length; i++) {
      const handle = rows[i] as ScoreboardRow;
      const kills = killCounts[i] ?? 0;
      if (kills !== this.kills[i]) {
        this.kills[i] = kills;
        handle.kills.textContent = intText(kills);
      }
      const deaths = deathCounts[i] ?? 0;
      if (deaths !== this.deaths[i]) {
        this.deaths[i] = deaths;
        handle.deaths.textContent = intText(deaths);
      }
    }
  }

  private updateNumbers(numbers: MatchNumbers): void {
    const rows = this.handles.rows;
    for (let i = 0; i < rows.length; i++) {
      const handle = rows[i] as ScoreboardRow;
      const damage = numbers.damage[i] as number;
      if (damage !== this.damage[i]) {
        this.damage[i] = damage;
        handle.damage.textContent = totalText(damage);
      }
      const healing = numbers.healing[i] as number;
      if (healing !== this.healing[i]) {
        this.healing[i] = healing;
        handle.healing.textContent = totalText(healing);
      }
      const hits = numbers.hits[i] as number;
      const attempts = numbers.attempts[i] as number;
      if (hits === this.hits[i] && attempts === this.attempts[i]) continue;
      this.hits[i] = hits;
      this.attempts[i] = attempts;
      const rate = hitRate(hits, attempts);
      if (rate === this.rates[i]) continue;
      this.rates[i] = rate;
      handle.hitRate.textContent = rateText(rate);
    }
  }

  /** Shows the scoreboard while Tab is held. Writes only on a change. */
  show(): void {
    if (this.visible === 1) return;
    this.visible = 1;
    this.handles.root.setAttribute('data-visible', TRUE);
  }

  hide(): void {
    if (this.visible === 0) return;
    this.visible = 0;
    this.handles.root.setAttribute('data-visible', FALSE);
  }
}
