import { Euler, PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { parseArenaDef } from '@claudeline/sim';
import { describe, expect, it } from 'vitest';
import quarryJson from '../../../data/arenas/quarry.json';
import arena01Json from '../../../data/test-arenas/arena01.json';
import {
  CAMERA_TILT_DEG,
  CAMERA_VERTICAL_FOV_DEG,
  CLOSE_DISTANCE,
  FIT_MARGIN,
  START_ZOOM,
  ZOOM_STEP,
  cameraPosition,
  createCameraRig,
  createCanvasRect,
  fitCamera,
  fitCameraDistance,
  fitCameraRig,
  followCamera,
  groundAimFromPointer,
  parseZoom,
  startZoom,
  refreshCanvasRect,
  simToThree,
  zoomAfterWheel,
  type CameraRig,
  type CanvasRect,
  type GroundAim,
} from './camera';

const HALF_WIDTH = 15;
const HALF_DEPTH = 10;

// Projects with three's own camera, so the test does not share the fit
// function's math.
function projectCorners(aspect: number): Vector3[] {
  const distance = fitCameraDistance({
    aspect,
    verticalFovDeg: CAMERA_VERTICAL_FOV_DEG,
    tiltDeg: CAMERA_TILT_DEG,
    halfWidth: HALF_WIDTH,
    halfDepth: HALF_DEPTH,
    margin: FIT_MARGIN,
  });
  const camera = new PerspectiveCamera(CAMERA_VERTICAL_FOV_DEG, aspect, 0.1, 500);
  camera.position.copy(cameraPosition(distance, CAMERA_TILT_DEG));
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  const corners: [number, number][] = [
    [-HALF_WIDTH, -HALF_DEPTH],
    [HALF_WIDTH, -HALF_DEPTH],
    [-HALF_WIDTH, HALF_DEPTH],
    [HALF_WIDTH, HALF_DEPTH],
  ];
  return corners.map(([x, y]) => simToThree(x, y).project(camera));
}

describe('simToThree', () => {
  it('maps sim (x, y) to three (x, 0, -y)', () => {
    const v = simToThree(3, 4);
    expect([v.x, v.y, v.z]).toEqual([3, 0, -4]);
  });
});

describe('camera framing', () => {
  const aspects = [
    ['16:9', 16 / 9],
    ['4:3', 4 / 3],
    ['21:9', 21 / 9],
  ] as const;

  it.each(aspects)('keeps all arena corners inside the viewport at %s', (_name, aspect) => {
    for (const p of projectCorners(aspect)) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(1);
    }
  });

  it.each(aspects)('fits tightly at %s', (_name, aspect) => {
    const maxNdc = Math.max(...projectCorners(aspect).flatMap((p) => [Math.abs(p.x), Math.abs(p.y)]));
    expect(maxNdc).toBeGreaterThan(0.9);
  });

  it('puts the sim north edge at the top of the screen and the south edge at the bottom', () => {
    const [southWest, southEast, northWest, northEast] = projectCorners(16 / 9);
    expect(southWest?.y).toBeLessThan(0);
    expect(southEast?.y).toBeLessThan(0);
    expect(northWest?.y).toBeGreaterThan(0);
    expect(northEast?.y).toBeGreaterThan(0);
  });
});

describe('champion facing convention', () => {
  // The champion glb faces +X. rotation.y = theta must turn it toward sim
  // direction (cos theta, sin theta), so team A (0) looks along +x and team B
  // (pi) along -x.
  const thetas = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

  it.each(thetas)('rotation.y = %f turns +X toward sim (cos, sin)', (theta) => {
    const facing = new Vector3(1, 0, 0).applyEuler(new Euler(0, theta, 0));
    const expected = simToThree(Math.cos(theta), Math.sin(theta));
    expect(facing.x).toBeCloseTo(expected.x, 12);
    expect(facing.y).toBeCloseTo(expected.y, 12);
    expect(facing.z).toBeCloseTo(expected.z, 12);
  });
});

// The two functions that groundAimFromPointer replaced, as they were before the
// frame path went allocation-free (pointerToNdc and groundAimCm, verbatim except
// for the names and the private raycaster state). They are the oracle: the
// aim must stay exactly what it was, to the last bit of the cm integers.
interface OldNdc {
  x: number;
  y: number;
}

function oldPointerToNdc(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): OldNdc {
  return {
    x: 2 * ((clientX - rect.left) / rect.width) - 1,
    y: 1 - 2 * ((clientY - rect.top) / rect.height),
  };
}

const oldGroundPlane = new Plane(new Vector3(0, 1, 0), 0);
const oldRaycaster = new Raycaster();
const oldRayOrigin = new Vector2();
const oldHit = new Vector3();

function oldGroundAimCm(camera: PerspectiveCamera, ndcX: number, ndcY: number): { x: number; y: number } | null {
  oldRaycaster.setFromCamera(oldRayOrigin.set(ndcX, ndcY), camera);
  if (!oldRaycaster.ray.intersectPlane(oldGroundPlane, oldHit)) return null;
  // Three (x, 0, z) is sim (x, -z). `+ 0` turns -0 into 0, as the sim does for aim.
  return { x: Math.round(oldHit.x * 100) + 0, y: Math.round(-oldHit.z * 100) + 0 };
}

describe('mouse aim', () => {
  const arena = parseArenaDef(arena01Json);
  const WIDTH = 1280;
  const HEIGHT = 720;

  function fittedCamera(): PerspectiveCamera {
    const camera = new PerspectiveCamera(CAMERA_VERTICAL_FOV_DEG, 1, 0.1, 500);
    fitCamera(camera, WIDTH, HEIGHT, arena);
    return camera;
  }

  // Sim points to ground, given in meters. Includes the arena corners, the
  // champion 0 spawn, the origin and one point outside the arena.
  const points: [string, number, number][] = [
    ['south-west corner', -15, -10],
    ['south-east corner', 15, -10],
    ['north-west corner', -15, 10],
    ['north-east corner', 15, 10],
    ['champion 0 spawn', -12, 2],
    ['origin', 0, 0],
    ['outside the arena', 17.25, -6.5],
  ];

  // The pixel under a ground point, for a canvas filling `rect`.
  function pixelOf(camera: PerspectiveCamera, x: number, y: number, rect: CanvasRect): { clientX: number; clientY: number } {
    // Projects with three's own camera, so the test does not share the raycast.
    const ndc = simToThree(x, y).project(camera);
    return {
      clientX: rect.left + ((ndc.x + 1) / 2) * rect.width,
      clientY: rect.top + ((1 - ndc.y) / 2) * rect.height,
    };
  }

  const FULL: CanvasRect = { left: 0, top: 0, width: WIDTH, height: HEIGHT };

  it.each(points)('groundAimFromPointer returns the sim point for %s within 1 cm', (_name, x, y) => {
    const camera = fittedCamera();
    const out: GroundAim = { x: NaN, y: NaN };
    expect(groundAimFromPointer(camera, pixelOf(camera, x, y, FULL), FULL, out)).toBe(true);
    expect(Number.isInteger(out.x)).toBe(true);
    expect(Number.isInteger(out.y)).toBe(true);
    expect(Math.abs(out.x - x * 100)).toBeLessThanOrEqual(1);
    expect(Math.abs(out.y - y * 100)).toBeLessThanOrEqual(1);
  });

  it('never writes -0', () => {
    const camera = fittedCamera();
    const out: GroundAim = { x: NaN, y: NaN };
    expect(groundAimFromPointer(camera, { clientX: WIDTH / 2, clientY: HEIGHT / 2 }, FULL, out)).toBe(true);
    expect(Object.is(out.x, -0)).toBe(false);
    expect(Object.is(out.y, -0)).toBe(false);
  });

  function missCamera(): PerspectiveCamera {
    // The fitted camera looks down steeply enough that every pixel hits the
    // ground, so this one looks up: the ray points away from y = 0.
    const camera = new PerspectiveCamera(CAMERA_VERTICAL_FOV_DEG, 16 / 9, 0.1, 500);
    camera.position.set(0, 5, 10);
    camera.lookAt(0, 10, 0);
    camera.updateMatrixWorld();
    return camera;
  }

  it('reports a miss and leaves the out record alone when the ray misses the ground plane', () => {
    const out: GroundAim = { x: 7, y: -9 };
    expect(groundAimFromPointer(missCamera(), { clientX: WIDTH / 2, clientY: HEIGHT / 2 }, FULL, out)).toBe(false);
    expect(out).toEqual({ x: 7, y: -9 });
  });

  // The new path against the oracle above, over a grid of canvases, cameras and
  // pointers: the same hit or miss and the same two numbers, by Object.is, so a
  // changed operation order, a lost `+ 0` or a rounding change shows up.
  describe('against the old pointerToNdc and groundAimCm', () => {
    const canvases: [string, number, number, CanvasRect][] = [
      ['1280x720', 1280, 720, { left: 0, top: 0, width: 1280, height: 720 }],
      ['320x180', 320, 180, { left: 0, top: 0, width: 320, height: 180 }],
      ['a fractional offset', 1000, 563, { left: 12.5, top: 7.25, width: 1000.5, height: 562.75 }],
    ];
    const cameras: [string, (width: number, height: number) => PerspectiveCamera][] = [
      [
        'the fitted camera',
        (w, h) => {
          const camera = new PerspectiveCamera(CAMERA_VERTICAL_FOV_DEG, 1, 0.1, 500);
          fitCamera(camera, w, h, arena);
          return camera;
        },
      ],
      ['the camera that misses', () => missCamera()],
    ];

    it.each(canvases)('agrees on %s, with fractional pointers, inside and outside the canvas', (_name, w, h, rect) => {
      for (const [cameraName, make] of cameras) {
        const camera = make(w, h);
        const out: GroundAim = { x: NaN, y: NaN };
        let hits = 0;
        let misses = 0;
        for (let i = -2; i <= 12; i++) {
          for (let j = -2; j <= 12; j++) {
            const clientX = rect.left + (i / 10) * rect.width + 0.37 * (i % 3);
            const clientY = rect.top + (j / 10) * rect.height + 0.61 * (j % 4);
            const ndc = oldPointerToNdc(clientX, clientY, rect);
            const old = oldGroundAimCm(camera, ndc.x, ndc.y);
            out.x = NaN;
            out.y = NaN;
            const hit = groundAimFromPointer(camera, { clientX, clientY }, rect, out);
            const where = `${cameraName} at (${clientX}, ${clientY})`;
            expect(hit, where).toBe(old !== null);
            if (old === null) {
              misses += 1;
              continue;
            }
            hits += 1;
            expect(Object.is(out.x, old.x), `${where} x ${out.x} vs ${old.x}`).toBe(true);
            expect(Object.is(out.y, old.y), `${where} y ${out.y} vs ${old.y}`).toBe(true);
          }
        }
        // The grid exercises both outcomes, each on the camera that gives it.
        if (cameraName === 'the fitted camera') expect(hits).toBeGreaterThan(100);
        else expect(misses).toBeGreaterThan(0);
      }
    });
  });

  it('fitCamera sets the aspect and the world matrix', () => {
    const camera = fittedCamera();
    expect(camera.aspect).toBeCloseTo(16 / 9, 12);
    const centre = simToThree(0, 0).project(camera);
    expect(Math.hypot(centre.x, centre.y)).toBeCloseTo(0, 6);
  });
});

describe('the canvas rect', () => {
  it('starts with no size, as NaN fields', () => {
    const rect = createCanvasRect();
    expect([rect.left, rect.top, rect.width, rect.height].every(Number.isNaN)).toBe(true);
  });

  it('refreshCanvasRect copies the element rect, and takes the new values on every call', () => {
    // A fake canvas whose layout changes, as a resize does. Each call returns a
    // new object, like getBoundingClientRect, so the copy cannot alias it.
    let layout = { left: 0, top: 0, width: 1280, height: 720 };
    let calls = 0;
    const element = {
      getBoundingClientRect: () => {
        calls += 1;
        return { ...layout };
      },
    };
    const rect = createCanvasRect();
    refreshCanvasRect(rect, element);
    expect(rect).toEqual({ left: 0, top: 0, width: 1280, height: 720 });
    layout = { left: 5.5, top: 2.25, width: 640.5, height: 360.75 };
    expect(rect.width, 'the copy does not follow the element by itself').toBe(1280);
    refreshCanvasRect(rect, element);
    expect(rect).toEqual({ left: 5.5, top: 2.25, width: 640.5, height: 360.75 });
    expect(calls).toBe(2);
  });

  it('reads the cached rect: the same pointer aims at another ground point when its fields change', () => {
    const arena = parseArenaDef(arena01Json);
    const camera = new PerspectiveCamera(CAMERA_VERTICAL_FOV_DEG, 1, 0.1, 500);
    const rect = createCanvasRect();
    const element = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 360 }) };
    fitCamera(camera, 640, 360, arena);
    refreshCanvasRect(rect, element);
    const pointer = { clientX: 160, clientY: 90 };
    const before: GroundAim = { x: NaN, y: NaN };
    expect(groundAimFromPointer(camera, pointer, rect, before)).toBe(true);
    rect.width = 1280;
    rect.height = 720;
    const after: GroundAim = { x: NaN, y: NaN };
    expect(groundAimFromPointer(camera, pointer, rect, after)).toBe(true);
    expect(after).not.toEqual(before);
  });
});

// The follow camera (#336). `fitCameraRig` is the resize path: it fits the camera as `fitCamera` does and keeps the
// whole-arena distance; `followCamera` is the frame path.
describe('the follow camera', () => {
  const arena = parseArenaDef(arena01Json);
  const viewports: [string, number, number][] = [
    ['16:9', 1280, 720],
    ['4:3', 800, 600],
    ['21:9', 2100, 900],
  ];
  const poses: [string, number, number][] = [
    ['the centre', 0, 0],
    ['a negative corner', -12.3, -7.7],
    ['a positive corner', 14.9, 9.9],
  ];

  function rigged(width: number, height: number, zoom: number): { camera: PerspectiveCamera; rig: CameraRig } {
    const camera = new PerspectiveCamera(CAMERA_VERTICAL_FOV_DEG, 1, 0.1, 500);
    const rig = createCameraRig(zoom);
    fitCameraRig(rig, camera, width, height, arena);
    return { camera, rig };
  }

  function sameBits(a: ArrayLike<number>, b: ArrayLike<number>, what: string): void {
    expect(a.length, what).toBe(b.length);
    for (let i = 0; i < a.length; i++) expect(Object.is(a[i], b[i]), `${what}[${i}] ${a[i]} vs ${b[i]}`).toBe(true);
  }

  function expectSameCamera(actual: PerspectiveCamera, expected: PerspectiveCamera): void {
    sameBits(actual.position.toArray(), expected.position.toArray(), 'position');
    sameBits(actual.quaternion.toArray(), expected.quaternion.toArray(), 'quaternion');
    sameBits(actual.matrixWorld.elements, expected.matrixWorld.elements, 'matrixWorld');
    sameBits(actual.matrixWorldInverse.elements, expected.matrixWorldInverse.elements, 'matrixWorldInverse');
    sameBits(actual.projectionMatrix.elements, expected.projectionMatrix.elements, 'projectionMatrix');
    expect(Object.is(actual.aspect, expected.aspect)).toBe(true);
  }

  // Leaves the camera somewhere else: followed at zoom 0.4 on a pose that no oracle below uses. `fitCameraRig` leaves
  // the camera fitted already, so without this a `followCamera` that wrote nothing would still pass them.
  function moveAway(camera: PerspectiveCamera, rig: CameraRig): void {
    followCamera(camera, { zoom: 0.4, fitDistance: rig.fitDistance }, { x: 7, y: -5 }, true);
  }

  it.each(viewports)('at zoom 1 the camera is exactly the fitted one at %s, wherever the champion is', (_name, w, h) => {
    const fitted = new PerspectiveCamera(CAMERA_VERTICAL_FOV_DEG, 1, 0.1, 500);
    fitCamera(fitted, w, h, arena);
    for (const [, x, y] of poses) {
      const { camera, rig } = rigged(w, h, 1);
      moveAway(camera, rig);
      followCamera(camera, rig, { x, y }, true);
      expectSameCamera(camera, fitted);
    }
  });

  it('keeps the pointer aim of the fitted camera at zoom 1, bit for bit, whatever the champion does', () => {
    const fitted = new PerspectiveCamera(CAMERA_VERTICAL_FOV_DEG, 1, 0.1, 500);
    fitCamera(fitted, 1280, 720, arena);
    const { camera, rig } = rigged(1280, 720, 1);
    const rect: CanvasRect = { left: 0, top: 0, width: 1280, height: 720 };
    const want: GroundAim = { x: NaN, y: NaN };
    const got: GroundAim = { x: NaN, y: NaN };
    for (const [, x, y] of poses) {
      moveAway(camera, rig);
      followCamera(camera, rig, { x, y }, true);
      for (let px = 0; px <= 1280; px += 160) {
        for (let py = 0; py <= 720; py += 90) {
          const pointer = { clientX: px + 0.37, clientY: py + 0.61 };
          const hit = groundAimFromPointer(fitted, pointer, rect, want);
          expect(groundAimFromPointer(camera, pointer, rect, got)).toBe(hit);
          if (hit) {
            expect(Object.is(got.x, want.x)).toBe(true);
            expect(Object.is(got.y, want.y)).toBe(true);
          }
        }
      }
    }
  });

  it('at zoom 0 the camera is 12 m from the champion and looks at her', () => {
    const { camera, rig } = rigged(1280, 720, 0);
    followCamera(camera, rig, { x: -6, y: 4 }, true);
    expect(CLOSE_DISTANCE).toBe(12);
    expect(camera.position.distanceTo(simToThree(-6, 4))).toBeCloseTo(12, 9);
    const ndc = simToThree(-6, 4).project(camera);
    expect(Math.hypot(ndc.x, ndc.y)).toBeCloseTo(0, 9);
  });

  it('keeps the tilt and the field of view at every zoom', () => {
    for (const zoom of [0, 0.3, 0.4, 0.75, 1]) {
      const { camera, rig } = rigged(1280, 720, zoom);
      followCamera(camera, rig, { x: 5, y: -3 }, true);
      const offset = camera.position.clone().sub(simToThree(5 * (1 - zoom), -3 * (1 - zoom)));
      const tiltDeg = (Math.atan2(offset.y, Math.hypot(offset.x, offset.z)) * 180) / Math.PI;
      expect(tiltDeg, `tilt at ${zoom}`).toBeCloseTo(CAMERA_TILT_DEG, 9);
      expect(camera.fov).toBe(CAMERA_VERTICAL_FOV_DEG);
    }
  });

  it('looks at the champion times (1 - zoom)', () => {
    const { camera, rig } = rigged(1280, 720, 0.25);
    followCamera(camera, rig, { x: 8, y: -4 }, true);
    const ndc = simToThree(8 * 0.75, -4 * 0.75).project(camera);
    expect(Math.hypot(ndc.x, ndc.y)).toBeCloseTo(0, 9);
  });

  // The ground under a pixel of a 1280 x 720 canvas, for the camera as it is after the follow update.
  function aimAt(camera: PerspectiveCamera, clientX: number, clientY: number): GroundAim {
    const out: GroundAim = { x: NaN, y: NaN };
    const rect: CanvasRect = { left: 0, top: 0, width: 1280, height: 720 };
    expect(groundAimFromPointer(camera, { clientX, clientY }, rect, out)).toBe(true);
    return out;
  }

  it('the start zoom of a small arena shows about 20 m of ground across at 16:9', () => {
    const { camera, rig } = rigged(1280, 720, startZoom(START_ZOOM, arena.size.width));
    followCamera(camera, rig, { x: 0, y: 0 }, true);
    const across = (aimAt(camera, 1280, 360).x - aimAt(camera, 0, 360).x) / 100;
    expect(across).toBeGreaterThan(19);
    expect(across).toBeLessThan(21);
  });

  it('the view moves with the champion, so a resting pointer aims at the ground of that frame', () => {
    const { camera, rig } = rigged(1280, 720, 0.4);
    followCamera(camera, rig, { x: -3, y: 1 }, true);
    const before = aimAt(camera, 400, 250);
    // The champion walks 2.5 m east and 1.5 m north; the pointer does not move.
    followCamera(camera, rig, { x: -0.5, y: 2.5 }, true);
    const after = aimAt(camera, 400, 250);
    // The camera moves by (1 - zoom) of that, and the ground under the pixel with it.
    expect(Math.abs(after.x - before.x - 2.5 * 0.6 * 100)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.y - before.y - 1.5 * 0.6 * 100)).toBeLessThanOrEqual(1);
    // The centred pixel is the look-at point.
    const centre = aimAt(camera, 640, 360);
    expect(Math.abs(centre.x - -0.5 * 0.6 * 100)).toBeLessThanOrEqual(1);
    expect(Math.abs(centre.y - 2.5 * 0.6 * 100)).toBeLessThanOrEqual(1);
  });

  it('shows the whole arena while the champion is dead, at any zoom, and returns to the zoom when she is alive', () => {
    const fitted = new PerspectiveCamera(CAMERA_VERTICAL_FOV_DEG, 1, 0.1, 500);
    fitCamera(fitted, 1280, 720, arena);
    const { camera, rig } = rigged(1280, 720, 0.2);
    moveAway(camera, rig);
    followCamera(camera, rig, { x: -9, y: 5 }, false);
    expectSameCamera(camera, fitted);
    expect(rig.zoom, 'the session zoom is kept').toBe(0.2);
    followCamera(camera, rig, { x: -9, y: 5 }, true);
    const want = 0.2 * rig.fitDistance + 0.8 * 12;
    expect(camera.position.distanceTo(simToThree(-9 * 0.8, 5 * 0.8))).toBeCloseTo(want, 9);
  });

  it('refits on a resize and keeps the zoom', () => {
    const { camera, rig } = rigged(1280, 720, 0.4);
    const wide = rig.fitDistance;
    fitCameraRig(rig, camera, 800, 600, arena);
    expect(rig.fitDistance).toBeGreaterThan(wide);
    expect(rig.zoom).toBe(0.4);
    expect(camera.aspect).toBeCloseTo(800 / 600, 12);
  });
});

describe('the wheel', () => {
  it('a wheel up zooms in by one step and a wheel down zooms out by one step', () => {
    expect(ZOOM_STEP).toBe(0.1);
    expect(zoomAfterWheel(0.4, -100)).toBe(0.3);
    expect(zoomAfterWheel(0.4, 100)).toBe(0.5);
  });

  it('is one step whatever the size of the delta', () => {
    expect(zoomAfterWheel(0.4, 1)).toBe(0.5);
    expect(zoomAfterWheel(0.4, 4000)).toBe(0.5);
    expect(zoomAfterWheel(0.4, -0.5)).toBe(0.3);
  });

  it('clamps to 0 and 1', () => {
    expect(zoomAfterWheel(0, -100)).toBe(0);
    expect(zoomAfterWheel(1, 100)).toBe(1);
    expect(zoomAfterWheel(0.05, -100)).toBe(0);
    expect(zoomAfterWheel(0.95, 100)).toBe(1);
  });

  it('reaches exactly 1 and exactly 0 by steps, with no rounding drift', () => {
    let zoom = 0.4;
    for (let i = 0; i < 6; i++) zoom = zoomAfterWheel(zoom, 100);
    expect(zoom).toBe(1);
    for (let i = 0; i < 10; i++) zoom = zoomAfterWheel(zoom, -100);
    expect(zoom).toBe(0);
    zoom = 0.7;
    for (let i = 0; i < 3; i++) zoom = zoomAfterWheel(zoom, 100);
    expect(zoom).toBe(1);
  });

  it('leaves the zoom alone for a delta of 0 or no number', () => {
    expect(zoomAfterWheel(0.4, 0)).toBe(0.4);
    expect(zoomAfterWheel(0.4, NaN)).toBe(0.4);
  });
});

describe('startZoom', () => {
  it('starts a match at 0.12 on an arena 42 m wide or wider, and leaves a stored zoom as it is there', () => {
    expect(START_ZOOM).toBe(0.12);
    for (const width of [42, 60]) {
      for (const zoom of [0, START_ZOOM, 0.42, 0.9, 1]) expect(startZoom(zoom, width), `${zoom} on ${width}`).toBe(zoom);
    }
  });

  it.each([
    [0.24, 0.4],
    [0, 0],
    [0.12, 0.2],
    [0.42, 0.7],
    [0.25, 0.42],
    [0.6, 1],
    [0.9, 1],
    [1, 1],
  ])('divides the zoom %j by 0.6 on a narrower arena, to two decimals and at most 1: %j', (zoom, narrow) => {
    expect(startZoom(zoom, 30)).toBe(narrow);
    expect(startZoom(zoom, 41)).toBe(narrow);
  });

  // The same view as before the larger arenas (design): the camera distance at the start on 42 x 28 m is the
  // one 30 x 20 m had, for the default of then (0.4) and for a zoom saved then, which reads as 0.6 of it now.
  it.each([
    ['16:9', 1600, 900],
    ['16:10', 1440, 900],
    ['21:9', 2100, 900],
  ])('keeps the camera distance of 30 x 20 m on 42 x 28 m within 2 percent at %s', (_name, width, height) => {
    const small = parseArenaDef(arena01Json);
    const distance = (def: typeof small, zoom: number): number => {
      const camera = new PerspectiveCamera(CAMERA_VERTICAL_FOV_DEG, 1, 0.1, 500);
      const rig = createCameraRig(zoom);
      fitCameraRig(rig, camera, width, height, def);
      followCamera(camera, rig, { x: 0, y: 0 }, true);
      return camera.position.length();
    };
    const large = parseArenaDef(quarryJson);
    expect([large.size.width, large.size.height]).toEqual([42, 28]);
    expect([small.size.width, small.size.height]).toEqual([30, 20]);
    for (const [before, now] of [[0.4, 0.24], [0.2, START_ZOOM], [0.5, 0.3], [0.7, 0.42], [0.9, 0.54]] as const) {
      const ratio = distance(large, now) / distance(small, before);
      expect(Math.abs(ratio - 1), `a zoom of ${before}, now ${now}: ratio ${ratio}`).toBeLessThanOrEqual(0.02);
    }
  });
});

describe('parseZoom', () => {
  it('reads the zoom parameter from 0 to 1', () => {
    expect(parseZoom('?zoom=1')).toBe(1);
    expect(parseZoom('?champion=hargrim&zoom=0')).toBe(0);
    expect(parseZoom('zoom=0.25')).toBe(0.25);
    expect(parseZoom('?zoom=1.0')).toBe(1);
    expect(parseZoom('?zoom=.5')).toBe(0.5);
  });

  const unusable = ['', '?', '?zoom=', '?zoom=2', '?zoom=-0.5', '?zoom=abc', '?zoom=1e0', '?zoom=0.5x', '?zoom=Infinity', '?zoom=%201'];

  it('starts at 0.12 without a usable value and without a stored zoom', () => {
    for (const search of unusable) expect(parseZoom(search), search).toBe(START_ZOOM);
  });

  it('starts at the stored zoom without a usable value', () => {
    for (const search of unusable) expect(parseZoom(search, 0.7), search).toBe(0.7);
    expect(parseZoom('?champion=hargrim', 0)).toBe(0);
  });

  it('lets a usable parameter override the stored zoom, whatever it is', () => {
    expect(parseZoom('?zoom=1', 0.2)).toBe(1);
    expect(parseZoom('?zoom=0', 0.9)).toBe(0);
    expect(parseZoom('?zoom=0.25', 0.9)).toBe(0.25);
  });
});
