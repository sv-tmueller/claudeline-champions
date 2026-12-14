import { Button, createMatch, parseArenaDef, step, type ChampionState, type GameState, type KitDef } from '@claudeline/sim';
import type { Mesh, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import arena01Json from '../../../data/arenas/arena01.json';
import hargrimJson from '../../../data/kits/hargrim.json';
import skerrowJson from '../../../data/kits/skerrow.json';
import { PROJECTILE_ALLY_COLOUR } from './entity-views';
import { ENEMY_BAR_COLOUR } from './health-bars';
import { arenaBlockTest, planKit } from './preview-plan';
import { createAimPreview, type AimPreview } from './preview';

// The wiring of the aim preview (docs/superpowers/specs/2026-12-07-aim-preview-and-icons-design.md, row V3,
// option 1 of section 6): the preview of the cast that is in its windup, from the pose and the aim of the
// frame. The casts are the real sim's: a button is held, a step starts the cast, and `champion.cast` is what
// the preview reads.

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
    expect(preview.update(hero, 500, 0)).toBe(0);
    expect(visible(preview)).toHaveLength(0);
  });

  it("draws Hargrim's M1 wedge from the pose along the aim for the nine ticks of its windup", () => {
    const state = matchOf(HARGRIM);
    const preview = previewOf(state, HARGRIM);
    const hero = caster(state);
    stepHolding(state, Button.M1, 0, 1000);
    expect(hero.cast?.slot).toBe('M1');
    const pose = { x: 1.5, y: -2, facing: 0 };
    expect(preview.update(pose, 150, 800)).toBe(1);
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
      expect(preview.update(hero, 0, 1000), `windupLeft ${hero.cast.windupLeft}`).toBe(1);
      drawn++;
      stepHolding(state, 0, 0, 1000);
    }
    // The cast was in its windup after the step that started it and after each step but the one that fired it.
    expect(drawn).toBe(windup);
    expect(preview.update(hero, 0, 1000)).toBe(0);
    expect(visible(preview)).toHaveLength(0);
  });

  it('draws the EX variant plan for an EX cast, and the base plan for the plain one', () => {
    const base = matchOf(HARGRIM);
    const basePreview = previewOf(base, HARGRIM);
    stepHolding(base, Button.M2, 1000, 0);
    expect(caster(base).cast?.ex).toBe(false);
    basePreview.update(caster(base), 1000, 0);
    const baseRadius = visible(basePreview).find((mesh) => mesh.name === 'preview-disc')?.scale.x;

    const ex = matchOf(HARGRIM);
    const exPreview = previewOf(ex, HARGRIM);
    caster(ex).energy = 100;
    stepHolding(ex, Button.M2 | Button.SHIFT, 1000, 0);
    expect(caster(ex).cast?.ex).toBe(true);
    exPreview.update(caster(ex), 1000, 0);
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
    expect(preview.update(hero, 0, 1000)).toBe(1);
    hero.alive = false;
    expect(preview.update(hero, 0, 1000)).toBe(0);
    expect(visible(preview)).toHaveLength(0);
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
    expect(preview.update(caster(state), 400, 0)).toBeGreaterThanOrEqual(2);
    const colours = markerColours(preview);
    // The ring and the line of the teleport both turn red; the wedge after it keeps the ready look.
    expect(colours.filter((colour) => colour === ENEMY_BAR_COLOUR)).toHaveLength(2);
  });

  it('is the clear marker when the sim would not block it: the same line at y = 4 clears the pillar', () => {
    const { state, preview } = windingUpF(-4, 4, 400, 400);
    expect(preview.update(caster(state), 400, 400)).toBeGreaterThanOrEqual(2);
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
      preview.update(hero, 400, y * 100);
      const red = markerColours(preview).includes(ENEMY_BAR_COLOUR);
      while (hero.cast !== null) stepHolding(state, 0, 400, y * 100);
      const event = state.events.find((e) => e.type === 'teleport');
      expect(event, `y ${y}`).toBeDefined();
      expect(event?.type === 'teleport' && event.blocked, `y ${y}`).toBe(blocked);
      expect(red, `y ${y}`).toBe(blocked);
    }
  });
});
