import { SLOTS } from '@claudeline/sim';
import type { KitDef } from '@claudeline/sim';
import { abilityGlyph } from './ability-glyphs';
import { buildGlyphSvg } from './glyph-svg';
import type { HudElement, HudHandles } from './hud';
import type { TooltipModel } from './hud-tooltip';
import { KILL_FEED_LINES } from './kill-feed';

export function make(parent: HTMLElement, tag: string, attributes: Record<string, string> = {}, text = ''): HTMLElement {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  if (text) element.textContent = text;
  parent.appendChild(element);
  return element;
}

/** What `buildHud` returns: the handles of `Hud`, and the elements of the tooltip hover. */
export interface HudDom extends HudHandles {
  /** The seven boxes (`[data-slot]`) whose rectangles the hover tests; empty without models. */
  boxes: readonly HTMLElement[];
  /** One tooltip per model, in the order of the boxes. */
  tooltips: readonly HTMLElement[];
}

/** The elements of one tooltip that name its slot's key, which `Hud.writeKeys` rewrites on a rebind. */
interface TooltipKeys {
  tip: HTMLElement;
  key: HTMLElement;
  /** Null for a slot with no EX variant. */
  exKey: HTMLElement | null;
}

/**
 * One tooltip: `data-tooltip` is the slot and `data-visible` starts false. The head holds the name
 * and the key (`tip-key`), then come the description, the stat rows (a label and a value each, in one grid)
 * and, for a slot with an EX variant, the EX line: its key (`tip-ex-key`, in a span of its own so that a
 * rebind rewrites only it) and cost, then what it changes. The keys start as the slot's name.
 */
function buildTooltip(root: HTMLElement, model: TooltipModel): TooltipKeys {
  const tip = make(root, 'div', { 'data-tooltip': model.slot, 'data-visible': 'false' });
  const head = make(tip, 'div', { 'data-part': 'tip-head' });
  make(head, 'span', { 'data-part': 'tip-name' }, model.name);
  const key = make(head, 'span', { 'data-part': 'tip-key' }, model.key);
  make(tip, 'p', { 'data-part': 'tip-text' }, model.text);
  const rows = make(tip, 'div', { 'data-part': 'tip-rows' });
  for (const row of model.rows) {
    make(rows, 'span', { 'data-part': 'tip-label' }, row.label);
    make(rows, 'span', { 'data-part': 'tip-value' }, row.value);
  }
  let exKey: HTMLElement | null = null;
  if (model.ex) {
    const ex = make(tip, 'p', { 'data-part': 'tip-ex' });
    make(ex, 'span', {}, 'EX (');
    exKey = make(ex, 'span', { 'data-part': 'tip-ex-key' }, model.ex.key);
    make(ex, 'span', {}, `, ${model.ex.cost}): ${model.ex.text}`);
  }
  return { tip, key, exKey };
}

/**
 * Builds the HUD under `root`, once at startup, and returns the elements the
 * `Hud` writes. The eight `data-hud` elements built here carry the names of
 * rules.md section 8 (the ninth, the scoreboard, is built by scoreboard-dom.ts).
 * States are data attributes that the e2e specs read: `data-ready`,
 * `data-windup`, `data-blocked` and `data-silenced` on a slot (the silence is
 * the same for all seven), `data-ready` on an energy mark,
 * `data-visible` and `data-kind` (death or orb) on a kill-feed line and `data-team` on its names.
 * The shield segment sits inside the health track: `data-part="shield"` carries
 * `data-visible` and `data-absorb`, and its `shield-fill` child the width. The recoverable band
 * (rules.md section 5) sits in the same track, before the shield: `data-part="band"` carries `data-visible`
 * and `data-recoverable`, and its `band-fill` child the width.
 * The timer also carries `data-sudden`, true while it shows the sudden death
 * text. The countdown carries `data-visible` and the number as its text. The ring warning carries `data-visible`, `data-counting` (the countdown
 * before the ring) and `data-outside` (the red edge). The counter pips sit under
 * the energy bar: `data-part="pips"` carries `data-visible` and each pip
 * `data-filled` (rules.md section 2.6). `roundsToWin` is the "first to N" of the
 * score, and `counterCap` is the number of pip slots the local champion's kit
 * declares, 0 for a kit with none, which builds no pips at all.
 *
 * `models` are the tooltips of the local champion's kit (`tooltipModels`), one per slot in
 * `SLOTS` order, or none. Each slot's name goes under its box (`data-part="ability-name"`), and each
 * model builds a tooltip under the root, hidden (`data-tooltip` the slot, `data-visible`). The
 * result also holds the seven boxes and the tooltips for `HudTooltips`; with no models both are empty.
 *
 * `kit` is the local champion's kit file, fixed for the match, or none. Each box gets the glyph of its
 * ability (`abilityGlyph` and `buildGlyphSvg`, a direct `<svg data-glyph>` child of the box) and, on the
 * two slots of the kit's `ex`, an EX pip (`data-part="ex"`, static: an EX variant has no picture of its
 * own, ability icons design section 10). Everything here is built once and never rewritten by a frame; the
 * key label of a box and the keys of its tooltip (`tip-key`, and `tip-ex-key` in the EX line), which
 * `Hud.writeKeys` rewrites when a key is rebound, start as the slot's name.
 */
export function buildHud(
  root: HTMLElement,
  roundsToWin: number,
  counterCap = 0,
  models: readonly TooltipModel[] = [],
  kit?: KitDef,
): HudDom {
  const health = make(root, 'div', { 'data-hud': 'health-bar' });
  const healthTrack = make(health, 'div', { 'data-part': 'track' });
  const healthFill = make(healthTrack, 'div', { 'data-part': 'fill' });
  // The recoverable band comes before the shield, so that the shield draws over it. Built hidden at 0, which
  // `Hud` starts from, so the first update writes nothing for it.
  const band = make(healthTrack, 'div', { 'data-part': 'band', 'data-visible': 'false', 'data-recoverable': '0' });
  const bandFill = make(band, 'div', { 'data-part': 'band-fill' });
  // Built hidden at 0 absorb, which `Hud` starts from, so the first update writes nothing for it.
  const shield = make(healthTrack, 'div', { 'data-part': 'shield', 'data-visible': 'false', 'data-absorb': '0' });
  const shieldFill = make(shield, 'div', { 'data-part': 'shield-fill' });
  const healthText = make(health, 'span', { 'data-part': 'health-text' });

  const energy = make(root, 'div', { 'data-hud': 'energy-bar' });
  const energyTrack = make(energy, 'div', { 'data-part': 'track' });
  const energyFill = make(energyTrack, 'div', { 'data-part': 'fill' });
  const exMark = make(energyTrack, 'div', { 'data-mark': 'ex' });
  const ultimateMark = make(energyTrack, 'div', { 'data-mark': 'ultimate' });

  // The counter pips, one per slot of the cap, under the energy bar. The container is
  // built hidden and the pips empty, which `Hud` starts from, so the first update of a
  // champion with no counter writes nothing for it. A kit with no counter builds none.
  const pips = make(energy, 'div', { 'data-part': 'pips', 'data-visible': 'false' });
  const pipSlots: HudElement[] = [];
  for (let i = 0; i < counterCap; i++) {
    pipSlots.push(make(pips, 'div', { 'data-pip': String(i), 'data-filled': 'false' }) as HudElement);
  }

  // Each box sits in a cell with the ability's name under it. A champion with no models has no names, and one
  // with no kit has no glyphs and no EX pips.
  const icons = make(root, 'div', { 'data-hud': 'cooldown-icons' });
  const boxes: HTMLElement[] = [];
  const slots: HudHandles['slots'][number][] = SLOTS.map((slot, i) => {
    const cell = make(icons, 'div', { 'data-part': 'cell' });
    const icon = make(cell, 'div', { 'data-slot': slot });
    boxes.push(icon);
    const key = make(icon, 'span', { 'data-part': 'key' }, slot);
    if (kit) buildGlyphSvg(icon, abilityGlyph(kit.slots[slot]));
    if (kit?.ex.includes(slot)) make(icon, 'span', { 'data-part': 'ex' }, 'EX');
    const seconds = make(icon, 'span', { 'data-part': 'seconds' });
    const model = models[i];
    if (model) make(cell, 'span', { 'data-part': 'ability-name' }, model.name);
    // Every record has all five fields from the start, so that the per-frame readers see one map: the
    // tooltip keys are filled in below, once the tooltips exist, and stay null where there is none.
    return { icon: icon as HudElement, seconds: seconds as HudElement, key: key as HudElement, tipKey: null, exKey: null };
  });

  const score = make(root, 'div', { 'data-hud': 'round-score' });
  const scoreText = make(score, 'span', { 'data-part': 'score' });
  make(score, 'span', { 'data-part': 'goal' }, `first to ${roundsToWin}`);
  const timer = make(root, 'div', { 'data-hud': 'round-timer' });
  // Built hidden, which `Hud` starts from, so the first update of a running round writes nothing for it.
  const countdownNumber = make(root, 'div', { 'data-hud': 'countdown', 'data-visible': 'false' });

  // The warning's root covers the viewport so that it can draw the red edge. Its text
  // sits on a panel of its own. Built hidden, not counting and not outside.
  const warning = make(root, 'div', {
    'data-hud': 'ring-warning',
    'data-visible': 'false',
    'data-counting': 'false',
    'data-outside': 'false',
  });
  const warningPanel = make(warning, 'div', { 'data-part': 'ring-panel' });
  const count = make(warningPanel, 'div', { 'data-part': 'ring-count' });
  make(count, 'span', {}, 'Sudden death in');
  const countdown = make(count, 'span', { 'data-part': 'ring-countdown' });
  const size = make(warningPanel, 'div', { 'data-part': 'ring-size' });
  make(size, 'span', {}, 'Ring');
  const radius = make(size, 'span', { 'data-part': 'ring-radius' });
  const away = make(size, 'span', { 'data-part': 'ring-away' });
  const distance = make(away, 'span', { 'data-part': 'ring-distance' });
  make(away, 'span', {}, 'outside');

  const feed = make(root, 'div', { 'data-hud': 'kill-feed' });
  const lines: HudHandles['lines'][number][] = [];
  for (let i = 0; i < KILL_FEED_LINES; i++) {
    const line = make(feed, 'div', { 'data-line': String(i), 'data-kind': 'death' });
    const killer = make(line, 'span', { 'data-part': 'killer' });
    make(line, 'span', { 'data-part': 'arrow' }, '>');
    const victim = make(line, 'span', { 'data-part': 'victim' });
    lines.push({ line, killer, victim });
  }

  // Last, so that a tooltip draws over every other HUD element. Built hidden, which `HudTooltips`
  // starts from, so the first update writes nothing for it.
  const built = models.map((model) => buildTooltip(root, model));
  const tooltips = built.map((entry) => entry.tip);
  // The models are in `SLOTS` order, so a tooltip's keys belong to the slot of the same index.
  built.forEach((entry, i) => {
    const slot = slots[i];
    if (!slot) return;
    slot.tipKey = entry.key as HudElement;
    slot.exKey = entry.exKey as HudElement | null;
  });

  return {
    healthText,
    healthFill,
    energyFill,
    exMark,
    ultimateMark,
    shield: { root: shield as HudElement, fill: shieldFill as HudElement },
    band: { root: band as HudElement, fill: bandFill as HudElement },
    pips: { root: pips as HudElement, slots: pipSlots },
    slots,
    score: scoreText,
    timer,
    countdown: countdownNumber as HudElement,
    ring: {
      root: warning as HudElement,
      countdown: countdown as HudElement,
      radius: radius as HudElement,
      distance: distance as HudElement,
    },
    lines,
    boxes: models.length > 0 ? boxes : [],
    tooltips,
  };
}
