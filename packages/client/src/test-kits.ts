// The kit files the client unit tests load, one export each. main.ts reads the whole
// data/kits folder with import.meta.glob instead, which tsconfig.tools.json
// (types: node) would reject in any module a test imports. A test-only module:
// main.ts never imports it, so it is not in the bundle.
import type { KitDef } from '@claudeline/sim';
import brimwickJson from '../../../data/kits/brimwick.json';
import durnhalJson from '../../../data/kits/durnhal.json';
import hargrimJson from '../../../data/kits/hargrim.json';
import lumethJson from '../../../data/kits/lumeth.json';
import ondrelJson from '../../../data/kits/ondrel.json';
import quillonJson from '../../../data/kits/quillon.json';
import skerrowJson from '../../../data/kits/skerrow.json';
import wrennaJson from '../../../data/kits/wrenna.json';
import ysmeerJson from '../../../data/kits/ysmeer.json';

// createMatch validates a kit, so the cast needs no check of its own.
export const HARGRIM_KIT = hargrimJson as unknown as KitDef;
export const QUILLON_KIT = quillonJson as unknown as KitDef;
// Not in TEST_KITS, so the 2v2 tests keep their kits: only the 3v3 roster has a Lumeth. A test that
// plays that roster passes `[...TEST_KITS, LUMETH_KIT]`, since createMatch accepts a champion with
// no kit and a missing one would quietly play a Lumeth with no abilities.
export const LUMETH_KIT = lumethJson as unknown as KitDef;
// Not in TEST_KITS either: the only champion with a silence (Quiet Dart, Q). hud-scene.test.ts plays
// the roster with a Skerrow that has her kit, so the local champion can be silenced.
export const SKERROW_KIT = skerrowJson as unknown as KitDef;
// Not in TEST_KITS: Ondrel is the first champion whose areas last past the tick that casts them
// (Mire, Reed Step, Reed Fence, Reed Screen, Drowned Ground), so the first to reach an area view in a
// match. entity-views-lingering.test.ts plays them; the 2v2 tests keep their kits.
export const ONDREL_KIT = ondrelJson as unknown as KitDef;
// Not in TEST_KITS either: every area of Brimwick lasts one tick, so none ever reaches a view.
export const BRIMWICK_KIT = brimwickJson as unknown as KitDef;
// Not in TEST_KITS: no test but the 1v1 of match-setup.test.ts plays him.
export const DURNHAL_KIT = durnhalJson as unknown as KitDef;
// Not in TEST_KITS: the first champion with an on-hit counter (Longbow builds it, Heartseeker and Fade
// Step spend it), so the first whose HUD shows pips. match-setup.test.ts plays her on every arena.
export const WRENNA_KIT = wrennaJson as unknown as KitDef;
// Not in TEST_KITS: the first champion with a fused area (Falling Star, Supernova) and a projectile
// that leaves an area where it ends (Gravity Well, Comet EX). match-setup.test.ts plays her on every arena.
export const YSMEER_KIT = ysmeerJson as unknown as KitDef;
export const TEST_KITS: readonly KitDef[] = [HARGRIM_KIT, QUILLON_KIT];
