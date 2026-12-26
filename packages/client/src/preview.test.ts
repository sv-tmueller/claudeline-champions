import { Button, createMatch, parseArenaDef, step, type ChampionState, type GameState, type KitDef } from '@claudeline/sim';
import type { Mesh, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import arena01Json from '../../../data/test-arenas/arena01.json';
import brimwickJson from '../../../data/kits/brimwick.json';
import hargrimJson from '../../../data/kits/hargrim.json';
import skerrowJson from '../../../data/kits/skerrow.json';
import { PROJECTILE_ALLY_COLOUR } from './entity-views';
import { createInputCore } from './input';
import { ENEMY_BAR_COLOUR } from './health-bars';
import { arenaBlockTest, planKit } from './preview-plan';
import { createAimPreview, type AimPreview } from './preview';
import { NOT_READY_COLOUR } from './preview-views';

// The wiring of the aim preview (docs/superpowers/specs/2026-12-07-aim-preview-and-icons-design.md, row V3,
// option 1 of section 6): the preview of the cast that is in its windup, from the pose and the aim of the
// frame. The casts are the real sim's: a button is held, a step starts the cast, and `champion.cast` is what
// the preview reads.

const BRIMWICK = brimwickJson as unknown as KitDef;
const HARGRIM = hargrimJson as unknown as KitDef;
const SKERROW = skerrowJson as unknown as KitDef;

/** A match of the kit's champion as champion 0 on arena01, with the other three standing as free bodies. */
function matchOf(kit: KitDef): GameState {
  return createMatch(
    {
      teamSize: 2,
      players: [
        { championId: kit.id, team: 'A' },
        { championId: 'nobody', team: 'A' },
        { championId: 'nobody', team: 'B' },
        { championId: 'nobody', team: 'B' },
      ],
    },
    parseArenaDef(arena01Json),
    1,
    [kit],
  );
}

function caster(state: GameState): ChampionState {
  const found = state.champions[0];
  if (!found) throw new Error('no champion 0');
  return found;
}

/** One step with champion 0 holding `buttons` and aiming at (aimX, aimY) centimetres. */
function stepHolding(state: GameState, buttons: number, aimX: number, aimY: number): void {
  step(state, [{ moveX: 0, moveY: 0, aimX, aimY, buttons }, undefined, undefined, undefined]);
}

function visible(preview: AimPreview): Mesh[] {
  return (preview.group.children as Mesh[]).filter((mesh) => mesh.visible);
}

function colourOf(mesh: Mesh): string {
  return `#${(mesh.material as MeshBasicMaterial).color.getHexString()}`;
}

function previewOf(state: GameState, kit: KitDef): AimPreview {
  return createAimPreview(planKit(kit), caster(state), arenaBlockTest(state));
}

describe('the preview of a cast in its windup', () => {
  it('draws nothing while no cast is in its windup', () => {
    const state = matchOf(HARGRIM);
    const preview = previewOf(state, HARGRIM);
    const hero = caster(state);
    expect(preview.update(hero, 500, 0, 0)).toBe(0);
    expect(visible(preview)).toHaveLength(0);
  });

  it("draws Hargrim's M1 wedge from the pose along the aim for the nine ticks of its windup", () => {
    const state = matchOf(HARGRIM);
    const preview = previewOf(state, HARGRIM);
    const hero = caster(state);
    stepHolding(state, Button.M1, 0, 1000);
    expect(hero.cast?.slot).toBe('M1');
    const pose = { x: 1.5, y: -2, facing: 0 };
    expect(preview.update(pose, 150, 800, 0)).toBe(1);
    const shown = visible(preview);
    expect(shown.map((mesh) => mesh.name)).toEqual(['preview-wedge']);
    // The wedge is 2.5 m long (the radius of the arc), anchored on the pose, in the ready colour.
    expect(shown[0]?.scale.x).toBeCloseTo(2.5, 6);
    expect(shown[0]?.position.x).toBeCloseTo(1.5, 6);
    expect(shown[0]?.position.z).toBeCloseTo(2, 6);
    expect(colourOf(shown[0] as Mesh)).toBe(PROJECTILE_ALLY_COLOUR);
  });

  it('draws the preview on every tick of the windup and hides it once the cast has fired', () => {
    const state = matchOf(HARGRIM);
    const preview = previewOf(state, HARGRIM);
    const hero = caster(state);
    stepHolding(state, Button.M1, 0, 1000);
    const windup = hero.cast?.windupTicks ?? 0;
    expect(windup).toBe(9);
    let drawn = 0;
    while (hero.cast !== null) {
      expect(preview.update(hero, 0, 1000, 0), `windupLeft ${hero.cast.windupLeft}`).toBe(1);
      drawn++;
      stepHolding(state, 0, 0, 1000);
    }
    // The cast was in its windup after the step that started it and after each step but the one that fired it.
    expect(drawn).toBe(windup);
    expect(preview.update(hero, 0, 1000, 0)).toBe(0);
    expect(visible(preview)).toHaveLength(0);
  });

  it('draws the EX variant plan for an EX cast, and the base plan for the plain one', () => {
    const base = matchOf(HARGRIM);
    const basePreview = previewOf(base, HARGRIM);
    stepHolding(base, Button.M2, 1000, 0);
    expect(caster(base).cast?.ex).toBe(false);
    basePreview.update(caster(base), 1000, 0, 0);
    const baseRadius = visible(basePreview).find((mesh) => mesh.name === 'preview-disc')?.scale.x;

    const ex = matchOf(HARGRIM);
    const exPreview = previewOf(ex, HARGRIM);
    caster(ex).energy = 100;
    stepHolding(ex, Button.M2 | Button.SHIFT, 1000, 0);
    expect(caster(ex).cast?.ex).toBe(true);
    exPreview.update(caster(ex), 1000, 0, 0);
    const exRadius = visible(exPreview).find((mesh) => mesh.name === 'preview-disc')?.scale.x;

    const spec = HARGRIM.slots.M2;
    const radiusOf = (effects: KitDef['slots']['M2']['effects'] | undefined): number | undefined => {
      const area = effects?.[0];
      return area?.type === 'area' ? area.radius : undefined;
    };
    expect(baseRadius).toBeCloseTo(radiusOf(spec.effects) as number, 6);
    expect(exRadius).toBeCloseTo(radiusOf(spec.ex?.effects) as number, 6);
    expect(exRadius).not.toBe(baseRadius);
  });

  it('draws nothing for a dead champion', () => {
    const state = matchOf(HARGRIM);
    const preview = previewOf(state, HARGRIM);
    const hero = caster(state);
    stepHolding(state, Button.M1, 0, 1000);
    expect(preview.update(hero, 0, 1000, 0)).toBe(1);
    hero.alive = false;
    expect(preview.update(hero, 0, 1000, 0)).toBe(0);
    expect(visible(preview)).toHaveLength(0);
  });
});

// While the self-cast key is held the aim the sim is given is her own position, rounded to the centimetre (`toPlayerInput`
// in input.ts), a tick behind where she stands once she walks. Every shape whose place depends on the direction would
// then point along the walk or the rounding, which is no direction the cast takes (design section 7, "Where it runs"):
// the preview draws no shape for it but the self ring.
describe('the preview of a cast with the self-cast key held', () => {
  /**
   * A cast started with the self-cast key held, by a caster who walks east when the ability lets her (`walks`: a
   * `slowed` or `free` windup; a `locked` one keeps her standing); the pose is the one drawn between the two ticks.
   */
  function selfCast(kit: KitDef, buttons: number, energy: number, walks: boolean): { preview: AimPreview; hero: ChampionState; pose: { x: number; y: number; facing: number } } {
    const state = matchOf(kit);
    const preview = previewOf(state, kit);
    const hero = caster(state);
    hero.energy = energy;
    const beforeX = hero.x;
    // As `toPlayerInput` writes it: her own position before the step, in whole centimetres.
    step(state, [
      { moveX: walks ? 1 : 0, moveY: 0, aimX: Math.round(hero.x * 100) + 0, aimY: Math.round(hero.y * 100) + 0, buttons },
      undefined,
      undefined,
      undefined,
    ]);
    expect(hero.cast, 'the cast is in its windup').not.toBeNull();
    if (walks) {
      // She has walked: the aim is a tick behind her (the walk of a tick is about 9 cm).
      expect(hero.x - beforeX, 'she walks while the cast winds up').toBeGreaterThan(0.01);
      expect(hero.aimX / 100 - hero.x, 'the aim is behind her').toBeLessThan(-0.01);
    } else {
      expect(hero.x, 'she stands').toBe(beforeX);
    }
    return { preview, hero, pose: { x: (beforeX + hero.x) / 2, y: hero.y, facing: 0 } };
  }

  const names = (preview: AimPreview): string[] => visible(preview).map((mesh) => mesh.name);

  it("draws the self ring and no wedge for Hargrim's M1 held by a walking caster", () => {
    const { preview, hero, pose } = selfCast(HARGRIM, Button.M1, 0, true);
    expect(hero.cast?.slot).toBe('M1');
    expect(preview.update(pose, hero.aimX, hero.aimY, 1)).toBe(1);
    expect(names(preview)).toEqual(['preview-ring']);
    // The ring is at her feet, as drawn.
    expect(visible(preview)[0]?.position.x).toBeCloseTo(pose.x, 6);
    expect(visible(preview)[0]?.scale.x).toBeCloseTo(0.5, 6);
  });

  it("draws the self ring and no lane for Hargrim's E, no circle ahead for M2 and no dash for F", () => {
    for (const [button, slot, energy, walks] of [
      [Button.E, 'E', 0, false],
      [Button.M2, 'M2', 0, true],
      [Button.F, 'F', 100, false],
    ] as const) {
      const { preview, hero, pose } = selfCast(HARGRIM, button, energy, walks);
      expect(hero.cast?.slot).toBe(slot);
      expect(preview.update(pose, hero.aimX, hero.aimY, 1), slot).toBe(1);
      expect(names(preview), slot).toEqual(['preview-ring']);
    }
  });

  it("keeps the circle of an aim area at her feet: Brimwick's M2, with no ring beside it", () => {
    const { preview, hero, pose } = selfCast(BRIMWICK, Button.M2, 0, true);
    expect(hero.cast?.slot).toBe('M2');
    expect(preview.update(pose, hero.aimX, hero.aimY, 1)).toBe(1);
    expect(names(preview).sort()).toEqual(['preview-disc', 'preview-ring']);
    expect(visible(preview).every((mesh) => Math.abs(mesh.position.x - pose.x) < 0.1)).toBe(true);
  });

  it("keeps the ring of a teleport that is not fixed at her feet and drops the arc after it: Skerrow's F", () => {
    const { preview, hero, pose } = selfCast(SKERROW, Button.F, 100, false);
    expect(hero.cast?.slot).toBe('F');
    expect(preview.update(pose, hero.aimX, hero.aimY, 1)).toBe(1);
    expect(names(preview).filter((name) => name === 'preview-wedge')).toEqual([]);
    expect(names(preview)).toContain('preview-ring');
  });

  it('still draws the wedge for a cast aimed away from her: only the key makes the aim no direction', () => {
    const state = matchOf(HARGRIM);
    const preview = previewOf(state, HARGRIM);
    const hero = caster(state);
    stepHolding(state, Button.M1, 0, 1000);
    expect(preview.update(hero, 0, 1000, 0)).toBe(1);
    expect(visible(preview).map((mesh) => mesh.name)).toEqual(['preview-wedge']);
  });

  it('keeps the wedge toward a pointer 0.3 m north of her when the key is not held: the sim fires along that aim', () => {
    const state = matchOf(HARGRIM);
    const preview = previewOf(state, HARGRIM);
    const hero = caster(state);
    // The pointer 0.3 m north of her, inside her own circle (0.5 m), with no key: the sim swings the arc north.
    const aimX = Math.round(hero.x * 100);
    const aimY = Math.round((hero.y + 0.3) * 100);
    stepHolding(state, Button.M1, aimX, aimY);
    expect(hero.cast?.slot).toBe('M1');
    // Her drawn facing is east, as it is a frame before she turns, and so is the team's forward direction: only the
    // aim points north, so a wedge that follows either of them would not match.
    const pose = { x: hero.x, y: hero.y, facing: 0 };
    expect(preview.update(pose, hero.aimX, hero.aimY, 0)).toBe(1);
    const shown = visible(preview);
    expect(shown.map((mesh) => mesh.name)).toEqual(['preview-wedge']);
    // The wedge points north: its rotation is the direction the sim was given.
    expect(shown[0]?.rotation.y).toBeCloseTo(Math.PI / 2, 6);
  });
});

// Skerrow's F is the one teleport with a windup (18 ticks), so the one the marker shows for under option 1.
// The arena's pillar at its centre (0, 0, r 1.5) blocks the line along y = 0.
describe('the teleport marker of a cast in its windup', () => {
  function windingUpF(fromX: number, fromY: number, aimX: number, aimY: number): { state: GameState; preview: AimPreview } {
    const state = matchOf(SKERROW);
    const hero = caster(state);
    hero.x = fromX;
    hero.y = fromY;
    hero.energy = 100;
    const preview = previewOf(state, SKERROW);
    stepHolding(state, Button.F, aimX, aimY);
    expect(hero.cast?.slot).toBe('F');
    return { state, preview };
  }

  /** The marker's meshes: the thin line is a lane, the landing a ring. */
  function markerColours(preview: AimPreview): string[] {
    return visible(preview)
      .filter((mesh) => mesh.name === 'preview-ring' || mesh.name === 'preview-lane')
      .map(colourOf);
  }

  it('is red when the sim would block it: the landing lies across the pillar', () => {
    // Aimed 8 m east along y = 0: the line from (-4, 0) to (4, 0) crosses the pillar.
    const { state, preview } = windingUpF(-4, 0, 400, 0);
    expect(preview.update(caster(state), 400, 0, 0)).toBeGreaterThanOrEqual(2);
    const colours = markerColours(preview);
    // The ring and the line of the teleport both turn red; the wedge after it keeps the ready look.
    expect(colours.filter((colour) => colour === ENEMY_BAR_COLOUR)).toHaveLength(2);
  });

  it('draws the arc after a blocked teleport from where she stands, and after a clear one from the landing', () => {
    for (const [y, fromX] of [
      [0, -4],
      [4, 4],
    ] as const) {
      const { state, preview } = windingUpF(-4, y, 400, y * 100);
      preview.update(caster(state), 400, y * 100, 0);
      const wedge = visible(preview).find((mesh) => mesh.name === 'preview-wedge');
      expect(wedge?.position.x, `y ${y}`).toBeCloseTo(fromX, 6);
    }
  });

  it('is the clear marker when the sim would not block it: the same line at y = 4 clears the pillar', () => {
    const { state, preview } = windingUpF(-4, 4, 400, 400);
    expect(preview.update(caster(state), 400, 400, 0)).toBeGreaterThanOrEqual(2);
    const colours = markerColours(preview);
    expect(colours).toHaveLength(2);
    expect(colours).not.toContain(ENEMY_BAR_COLOUR);
  });

  it('agrees with what the sim does when the windup ends: blocked leaves her where she stood, clear moves her', () => {
    for (const [y, blocked] of [
      [0, true],
      [4, false],
    ] as const) {
      const { state, preview } = windingUpF(-4, y, 400, y * 100);
      const hero = caster(state);
      preview.update(hero, 400, y * 100, 0);
      const red = markerColours(preview).includes(ENEMY_BAR_COLOUR);
      while (hero.cast !== null) stepHolding(state, 0, 400, y * 100);
      const event = state.events.find((e) => e.type === 'teleport');
      expect(event, `y ${y}`).toBeDefined();
      expect(event?.type === 'teleport' && event.blocked, `y ${y}`).toBe(blocked);
      expect(red, `y ${y}`).toBe(blocked);
    }
  });
});

// The preview key (V4, option 2 of section 6): the slot the input core says is previewed is drawn before it is
// cast, with the live aim, in the ready look when a held button would start the cast and dimmed when it would not.
// The slot index is the one `InputCore.previewSlot` gives (the order of `SLOTS`), the EX flag its `previewEx`.
describe('the preview of a slot with the preview key held', () => {
  const M2 = 1;
  const SPACE = 2;
  const E = 4;
  const names = (preview: AimPreview): string[] => visible(preview).map((mesh) => mesh.name);

  it('draws the lane of the previewed slot with no cast in progress, in the ready look', () => {
    const state = matchOf(HARGRIM);
    const preview = previewOf(state, HARGRIM);
    expect(caster(state).cast).toBeNull();
    expect(preview.update(caster(state), 500, 0, 0, E, 0)).toBe(1);
    expect(names(preview)).toEqual(['preview-lane']);
    expect(colourOf(visible(preview)[0] as Mesh)).toBe(PROJECTILE_ALLY_COLOUR);
  });

  it('draws it dimmed while the slot is on cooldown, and in the ready look on the tick the cooldown is 1', () => {
    const state = matchOf(HARGRIM);
    const preview = previewOf(state, HARGRIM);
    const hero = caster(state);
    hero.cooldowns[E] = 200;
    expect(preview.update(hero, 500, 0, 0, E, 0)).toBe(1);
    expect(colourOf(visible(preview)[0] as Mesh)).toBe(NOT_READY_COLOUR);
    // `tickCooldowns` takes 1 off before `startCast` reads it, so a cooldown of 1 casts in the next step.
    hero.cooldowns[E] = 1;
    preview.update(hero, 500, 0, 0, E, 0);
    expect(colourOf(visible(preview)[0] as Mesh)).toBe(PROJECTILE_ALLY_COLOUR);
  });

  it('draws it dimmed outside the round, and when the champion is silenced or short of energy for the ultimate', () => {
    const state = matchOf(HARGRIM);
    const preview = previewOf(state, HARGRIM);
    const hero = caster(state);
    preview.update(hero, 500, 0, 0, E, 0, 'warmup');
    expect(colourOf(visible(preview)[0] as Mesh)).toBe(NOT_READY_COLOUR);
    preview.update(hero, 500, 0, 0, E, 0, 'round');
    expect(colourOf(visible(preview)[0] as Mesh)).toBe(PROJECTILE_ALLY_COLOUR);
    hero.statuses.push({ type: 'silence', ticksLeft: 60 } as never);
    preview.update(hero, 500, 0, 0, E, 0, 'round');
    expect(colourOf(visible(preview)[0] as Mesh)).toBe(NOT_READY_COLOUR);
    hero.statuses.length = 0;
    preview.update(hero, 500, 0, 0, 6, 0, 'round');
    expect(colourOf(visible(preview)[0] as Mesh)).toBe(NOT_READY_COLOUR);
    hero.energy = 100;
    preview.update(hero, 500, 0, 0, 6, 0, 'round');
    expect(colourOf(visible(preview)[0] as Mesh)).toBe(PROJECTILE_ALLY_COLOUR);
  });

  it('previews the EX variant with Shift when the slot has one, ready only with the energy for it', () => {
    const state = matchOf(HARGRIM);
    const preview = previewOf(state, HARGRIM);
    const hero = caster(state);
    preview.update(hero, 1000, 0, 0, M2, 0);
    const baseRadius = visible(preview).find((mesh) => mesh.name === 'preview-disc')?.scale.x;
    preview.update(hero, 1000, 0, 0, M2, 1);
    const exRadius = visible(preview).find((mesh) => mesh.name === 'preview-disc')?.scale.x;
    expect(exRadius).not.toBe(baseRadius);
    expect(exRadius).toBeCloseTo((HARGRIM.slots.M2.ex?.effects[0] as { radius: number }).radius, 6);
    expect(colourOf(visible(preview)[0] as Mesh), 'no energy for the EX variant').toBe(NOT_READY_COLOUR);
    hero.energy = 25;
    preview.update(hero, 1000, 0, 0, M2, 1);
    expect(colourOf(visible(preview)[0] as Mesh)).toBe(PROJECTILE_ALLY_COLOUR);
  });

  it('previews the plain ability when Shift is held on a slot with no EX variant', () => {
    const state = matchOf(HARGRIM);
    const preview = previewOf(state, HARGRIM);
    preview.update(caster(state), 500, 0, 0, E, 0);
    const plain = visible(preview).map((mesh) => mesh.scale.x);
    preview.update(caster(state), 500, 0, 0, E, 1);
    expect(visible(preview).map((mesh) => mesh.scale.x)).toEqual(plain);
  });

  it('draws the slot of the key and not the cast in its windup, which it replaces while the key is held', () => {
    const state = matchOf(HARGRIM);
    const preview = previewOf(state, HARGRIM);
    stepHolding(state, Button.M1, 1000, 0);
    expect(caster(state).cast?.slot).toBe('M1');
    expect(preview.update(caster(state), 1000, 0, 0, E, 0)).toBe(1);
    expect(names(preview)).toEqual(['preview-lane']);
    // No slot previewed again: the windup shows.
    expect(preview.update(caster(state), 1000, 0, 0, -1, 0)).toBe(1);
    expect(names(preview)).toEqual(['preview-wedge']);
  });

  it('hides the preview when the key is let go, and draws nothing for a dead champion', () => {
    const state = matchOf(HARGRIM);
    const preview = previewOf(state, HARGRIM);
    const hero = caster(state);
    expect(preview.update(hero, 500, 0, 0, E, 0)).toBe(1);
    expect(preview.update(hero, 500, 0, 0, -1, 0)).toBe(0);
    expect(visible(preview)).toHaveLength(0);
    expect(preview.update(hero, 500, 0, 0, E, 0)).toBe(1);
    hero.alive = false;
    expect(preview.update(hero, 500, 0, 0, E, 0)).toBe(0);
    expect(visible(preview)).toHaveLength(0);
  });

  it('follows the live aim: the lane turns with the pointer', () => {
    const state = matchOf(HARGRIM);
    const preview = previewOf(state, HARGRIM);
    preview.update(caster(state), 500, 0, 0, E, 0);
    const east = (visible(preview)[0] as Mesh).rotation.y;
    preview.update(caster(state), 0, 500, 0, E, 0);
    expect((visible(preview)[0] as Mesh).rotation.y).not.toBeCloseTo(east, 3);
  });

  it('draws the self ring and no lane when the self-cast key is held with it', () => {
    const state = matchOf(HARGRIM);
    const preview = previewOf(state, HARGRIM);
    const hero = caster(state);
    expect(preview.update(hero, Math.round(hero.x * 100), Math.round(hero.y * 100), 1, E, 0)).toBe(1);
    expect(names(preview)).toEqual(['preview-ring']);
  });

  // A teleport with no windup (Brimwick's SPACE) shows its marker under the key only, which is why the key is
  // the preview of a slot before it is cast. The arena's pillar at (0, 0), r 1.5, blocks the line along y = 0.
  describe("the marker of a teleport slot, Brimwick's SPACE", () => {
    function at(x: number, y: number): { state: GameState; preview: AimPreview } {
      const state = matchOf(BRIMWICK);
      caster(state).x = x;
      caster(state).y = y;
      return { state, preview: previewOf(state, BRIMWICK) };
    }
    const colours = (preview: AimPreview): string[] =>
      visible(preview)
        .filter((mesh) => mesh.name === 'preview-ring' || mesh.name === 'preview-lane')
        .map(colourOf);

    it('is red when the sim would block it', () => {
      const { state, preview } = at(-4, 0);
      // One shape, drawn as a ring and a thin line.
      expect(preview.update(caster(state), 400, 0, 0, SPACE, 0)).toBe(1);
      expect(colours(preview).filter((colour) => colour === ENEMY_BAR_COLOUR)).toHaveLength(2);
    });

    it('is the clear marker when the sim would not block it', () => {
      const { state, preview } = at(-4, 4);
      expect(preview.update(caster(state), 400, 400, 0, SPACE, 0)).toBe(1);
      expect(colours(preview)).toHaveLength(2);
      expect(colours(preview)).not.toContain(ENEMY_BAR_COLOUR);
    });
  });
});

// The acceptance criterion of #436 on the real input core and the real sim: holding the key casts nothing, and the
// slot the sim would have tried is the one the core previews; letting go restores casting.
describe('the preview key on the real input core and sim', () => {
  const NO_MODS = { ctrlKey: false, metaKey: false, altKey: false };

  it('casts nothing while V is held, previews the slot, and casts again once V is released', () => {
    const state = matchOf(HARGRIM);
    const core = createInputCore();
    const hero = caster(state);
    const preview = previewOf(state, HARGRIM);
    core.keyDown('KeyV', NO_MODS);
    core.keyDown('KeyE', NO_MODS);
    core.mouseDown(0);
    for (let tick = 0; tick < 5; tick++) {
      step(state, [{ ...core.toPlayerInput(500, 0) }, undefined, undefined, undefined]);
      expect(hero.cast, `tick ${tick}`).toBeNull();
      expect(hero.cooldowns.every((left) => left === 0), `tick ${tick}`).toBe(true);
      expect(state.events.some((event) => event.type === 'castStarted')).toBe(false);
      // E is tried before M1 in the order of 2.3, so the lane is drawn, not the wedge.
      expect(preview.update(hero, 500, 0, 0, core.previewSlot, core.previewEx)).toBe(1);
      expect(visible(preview).map((mesh) => mesh.name)).toEqual(['preview-lane']);
    }
    core.keyUp('KeyV', NO_MODS);
    step(state, [{ ...core.toPlayerInput(500, 0) }, undefined, undefined, undefined]);
    expect(hero.cast?.slot).toBe('E');
    expect(core.previewSlot).toBe(-1);
  });
});
