// Throwaway (spike/balance-study): the switches of the balance study. Everything off is the shipped game.
export interface Spike {
  /** Hits from behind: bonus percent, and the cosine limit of the victim's view against the way the hit came. */
  backstab: { percent: number; cos: number; by: 'facing' | 'walk' } | null;
  /** Ticks after a cast fires in which its caster cannot start another. */
  gcd: number;
  /** `champion.slot` (base and EX) whose stun or root ends when the holder loses health to anything. */
  breaks: readonly string[];
  /** Damage inside this many ticks after such a control landed does not break it. */
  breakGrace: number;
  /** Bots hold single-target attacks at an enemy under a breaking control when another enemy is up. */
  botRespect: boolean;
  /** Bots of these champion ids ('*' for all) do not walk backwards from an enemy inside their minimum range. */
  noKite: readonly string[];
  /** Bots of these champion ids never choose the retreat. */
  noRetreat: readonly string[];
  /** Metres a target must be inside a melee arc's reach before a bot swings; 1 is the shipped margin of every ability. */
  meleeMargin: number;
  /** Slots a champion id's bot also presses while it engages a target from outside its reach up to 9 m away. */
  approach: Record<string, readonly string[]>;
  /** Bots rate an enemy a living ally already targets as this many metres farther: the team splits its fire. */
  spread: number;
  /** Bots rate this champion id as this many metres nearer when they pick a target. */
  focus: { id: string; metres: number } | null;
  /** The tier of a champion id's bots ('*' for all); normal when it is not listed. */
  tier: Record<string, 'easy' | 'normal' | 'hard'>;
}

export const SPIKE: Spike = {
  backstab: null,
  gcd: 0,
  breaks: [],
  breakGrace: 0,
  botRespect: false,
  noKite: [],
  noRetreat: [],
  meleeMargin: 1,
  approach: {},
  spread: 0,
  focus: null,
  tier: {},
};

/** The measuring hook: what is landing now, and who listens. Never read by a rule. */
export const TRACE: {
  label: string;
  damage: ((targetId: number, sourceId: number, removed: number, absorbed: number, label: string) => void) | null;
  backstab: ((bonus: number, sourceId: number, targetId: number) => void) | null;
  /** `holderId` set the control that the damage of `sourceId` ended. A killing blow is not reported. */
  broke: ((targetId: number, sourceId: number, left: number, holderId: number) => void) | null;
} = { label: '', damage: null, backstab: null, broke: null };

/** Remaining global cooldown by champion, outside the state so the checksum of the shipped game holds. */
export const GCD = new WeakMap<object, number>();
/** Breaking controls by status instance, with the tick they landed. */
export const BREAKING = new WeakMap<object, number>();

/** The target each bot chose last, by champion id; only `spread` reads it. */
export const CHOSEN: number[] = [];

export const listed = (list: readonly string[], id: string): boolean => list.includes('*') || list.includes(id);
