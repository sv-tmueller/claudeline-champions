import type { ArenaDef } from '@claudeline/sim';
import { type PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';

export const CAMERA_TILT_DEG = 55;
export const CAMERA_VERTICAL_FOV_DEG = 40;
// The arena corners are pushed outward by this factor before fitting, which
// leaves an empty border around the ground plane.
export const FIT_MARGIN = 1.06;

// The follow camera's numbers (#336). They are starting values, for the owner to tune by eye.
/** Distance from the look-at point at zoom 0, in metres. */
export const CLOSE_DISTANCE = 12;
/** The zoom a match starts at on a large arena, about 25 m of ground across at 16:9. */
export const START_ZOOM = 0.24;
/** What one wheel step changes the zoom by. */
export const ZOOM_STEP = 0.1;

const DEG = Math.PI / 180;
// Computed as `cameraPosition` does, so the follow camera at zoom 1 is the fitted one to the last bit.
const SIN_TILT = Math.sin(CAMERA_TILT_DEG * DEG);
const COS_TILT = Math.cos(CAMERA_TILT_DEG * DEG);

/** Sim (x, y) on the ground maps to three (x, 0, -y), so screen-up is sim +y. */
export function simToThree(x: number, y: number): Vector3 {
  return new Vector3(x, 0, -y);
}

/** Camera on the sim-south side, tilted `tiltDeg` above the horizontal, looking at the origin. */
export function cameraPosition(distance: number, tiltDeg: number): Vector3 {
  const tilt = tiltDeg * DEG;
  return new Vector3(0, distance * Math.sin(tilt), distance * Math.cos(tilt));
}

export interface FitInput {
  aspect: number;
  verticalFovDeg: number;
  tiltDeg: number;
  halfWidth: number;
  halfDepth: number;
  margin: number;
}

/**
 * Smallest distance from the origin at which every margin-expanded arena
 * corner is inside the viewport.
 *
 * For a corner at ground offset (x, z), the camera-space depth is
 * `d - z cos(tilt)`. Its NDC is `x / (depth t a)` horizontally and
 * `-z sin(tilt) / (depth t)` vertically, with `t = tan(fov / 2)` and `a` the
 * aspect. Requiring |NDC| <= 1 gives a lower bound on d per corner and axis.
 * The answer is the largest bound.
 */
export function fitCameraDistance(input: FitInput): number {
  const tilt = input.tiltDeg * DEG;
  const t = Math.tan((input.verticalFovDeg * DEG) / 2);
  const halfWidth = input.halfWidth * input.margin;
  const halfDepth = input.halfDepth * input.margin;
  let distance = 0;
  for (const simY of [-halfDepth, halfDepth]) {
    const z = simToThree(0, simY).z;
    const nearShift = z * Math.cos(tilt);
    distance = Math.max(
      distance,
      halfWidth / (t * input.aspect) + nearShift,
      (Math.abs(z) * Math.sin(tilt)) / t + nearShift,
    );
  }
  return distance;
}

/** From this width on, an arena is a large one, which the stored zoom is meant for. */
const LARGE_ARENA_WIDTH = 42;
/** What a zoom of a large arena is of the zoom with the same view on a small one: 0.24 is 0.4 there. */
export const LARGE_ZOOM_SCALE = 0.6;

/**
 * The zoom a round starts on: the stored or default `zoom`, which is meant for an arena 42 m wide or wider,
 * and there it is `zoom` itself. A narrower one, which only tests play, needs `zoom / 0.6` for the same view,
 * rounded to two decimals and at most 1.
 */
export function startZoom(zoom: number, arenaWidth: number): number {
  if (arenaWidth >= LARGE_ARENA_WIDTH) return zoom;
  return Math.min(1, Math.round((zoom / LARGE_ZOOM_SCALE) * 100) / 100);
}

/** The distance at which the whole arena fits a viewport of this aspect: the view at zoom 1. */
function arenaFitDistance(aspect: number, arena: ArenaDef): number {
  return fitCameraDistance({
    aspect,
    verticalFovDeg: CAMERA_VERTICAL_FOV_DEG,
    tiltDeg: CAMERA_TILT_DEG,
    halfWidth: arena.size.width / 2,
    halfDepth: arena.size.height / 2,
    margin: FIT_MARGIN,
  });
}

/**
 * Frames the whole arena for a viewport of the given CSS size. The camera is
 * not in the scene, so its world matrix is updated here for the raycaster.
 */
export function fitCamera(
  camera: PerspectiveCamera,
  width: number,
  height: number,
  arena: ArenaDef,
): void {
  camera.aspect = width / height;
  const distance = arenaFitDistance(camera.aspect, arena);
  camera.position.copy(cameraPosition(distance, CAMERA_TILT_DEG));
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

/**
 * What the follow camera keeps between frames: the session zoom, from 0 (close) to 1
 * (the whole arena), and the whole-arena distance of the current viewport. Fields of an
 * object, so a frame passes the record and reads the doubles inside (client.md, Input).
 */
export interface CameraRig {
  zoom: number;
  fitDistance: number;
}

/** A rig at `zoom`. Its fit distance stays NaN until `fitCameraRig` runs for a viewport. */
export function createCameraRig(zoom: number): CameraRig {
  return { zoom, fitDistance: NaN };
}

/** `fitCamera` for the resize handler, which also keeps the whole-arena distance of this viewport in the rig. */
export function fitCameraRig(
  rig: CameraRig,
  camera: PerspectiveCamera,
  width: number,
  height: number,
  arena: ArenaDef,
): void {
  fitCamera(camera, width, height, arena);
  rig.fitDistance = arenaFitDistance(camera.aspect, arena);
}

/** A point on the ground in sim metres: a champion's drawn pose. */
export interface GroundPoint {
  readonly x: number;
  readonly y: number;
}

const lookAtPoint = new Vector3();

/**
 * Puts the camera on the champion. The look-at point is her position times (1 - zoom), so
 * zoom 1 looks at the arena centre, and the distance runs from `CLOSE_DISTANCE` at zoom 0
 * to the fitted one at zoom 1; the tilt and the field of view stay. While she is dead the
 * zoom is 1, whatever the session zoom, and `rig.zoom` is kept for her next round.
 *
 * It runs every frame and allocates nothing: `target` and `rig` are records whose fields
 * are read here, the look-at point is a module-level vector written in place and passed to
 * `lookAt` as a vector, so no raw double crosses a call. At zoom 1 each number is the one
 * `fitCamera` gives: the `+ 0` turns -0 into 0 and `a * 1 + b * 0` is `a` (camera.test.ts).
 * The aspect and the projection matrix are the resize's (`fitCameraRig`); only the pose moves.
 */
export function followCamera(camera: PerspectiveCamera, rig: CameraRig, target: GroundPoint, alive: boolean): void {
  const zoom = alive ? rig.zoom : 1;
  const keep = 1 - zoom;
  lookAtPoint.x = target.x * keep + 0;
  lookAtPoint.z = -target.y * keep + 0;
  const distance = rig.fitDistance * zoom + CLOSE_DISTANCE * keep;
  const position = camera.position;
  position.x = lookAtPoint.x;
  position.y = distance * SIN_TILT;
  position.z = lookAtPoint.z + distance * COS_TILT;
  camera.lookAt(lookAtPoint);
  camera.updateMatrixWorld();
}

/**
 * The zoom after one wheel event: a step toward the close view for a negative delta (wheel
 * up) and toward the whole arena for a positive one, clamped to 0 and 1. The size of the
 * delta does not count, since browsers and trackpads report it in different units. The
 * result is rounded to hundredths, so ten steps from 0 land on exactly 1.
 */
export function zoomAfterWheel(zoom: number, deltaY: number): number {
  if (!(deltaY > 0 || deltaY < 0)) return zoom;
  const next = Math.round((zoom + (deltaY > 0 ? ZOOM_STEP : -ZOOM_STEP)) * 100) / 100;
  return Math.min(1, Math.max(0, next));
}

// A plain decimal from 0 to 1: digits with an optional fraction, or a fraction alone.
const PLAIN_DECIMAL = /^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/;

/**
 * The start zoom of a match: `?zoom=<0 to 1>` when the address has one, else `stored`, the default zoom
 * of the settings (`START_ZOOM` when none is given). A value that is not a plain decimal in that range
 * reads as absent, as the dev launch reads its own parameter. The e2e specs that map pixels to ground
 * points pass `zoom=1`, where the view is the whole arena, whatever is stored.
 */
export function parseZoom(search: string, stored: number = START_ZOOM): number {
  const asked = new URLSearchParams(search).get('zoom') ?? '';
  if (!PLAIN_DECIMAL.test(asked)) return stored;
  const zoom = Number(asked);
  return zoom <= 1 ? zoom : stored;
}

/** The canvas's client rect, copied once per resize into fields, so a frame reads numbers and makes no DOMRect. */
export interface CanvasRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** A canvas rect with no size yet: every field is NaN until `refreshCanvasRect` fills it. */
export function createCanvasRect(): CanvasRect {
  return { left: NaN, top: NaN, width: NaN, height: NaN };
}

/** Where `groundAimFromPointer` writes a hit, integer sim centimeters. */
export interface GroundAim {
  x: number;
  y: number;
}

/**
 * Copies the element's current client rect into `out`. The canvas fills its
 * container, so only a resize moves it: `main.ts` calls this from its resize
 * handler, after `setSize`, and a layout change without a resize event would
 * leave the copy stale. `getBoundingClientRect` makes a new DOMRect on every
 * call, which is why a frame must not call it.
 */
export function refreshCanvasRect(out: CanvasRect, element: { getBoundingClientRect(): CanvasRect }): void {
  const rect = element.getBoundingClientRect();
  out.left = rect.left;
  out.top = rect.top;
  out.width = rect.width;
  out.height = rect.height;
}

const groundPlane = new Plane(new Vector3(0, 1, 0), 0);
const raycaster = new Raycaster();
const rayOrigin = new Vector2();
const hit = new Vector3();

/**
 * Casts the pointer's ray (client CSS pixels, through the cached canvas rect)
 * onto the ground and writes the ground point under it into `out` as integer sim
 * centimeters. Returns false, and leaves `out` alone, when the ray misses the
 * plane (cursor above the horizon). NDC y points up.
 *
 * It runs every frame while a pointer exists, so no raw double crosses a call
 * and nothing is returned or built: the NDC are locals with the same
 * expressions, in the same order, as the two functions this replaced, so the aim
 * is bit for bit the old one (camera.test.ts keeps them as the oracle). The
 * ray's own origin is a module-level Vector2 whose fields are written in place.
 */
export function groundAimFromPointer(
  camera: PerspectiveCamera,
  pointer: { clientX: number; clientY: number },
  rect: CanvasRect,
  out: GroundAim,
): boolean {
  const ndcX = 2 * ((pointer.clientX - rect.left) / rect.width) - 1;
  const ndcY = 1 - 2 * ((pointer.clientY - rect.top) / rect.height);
  rayOrigin.x = ndcX;
  rayOrigin.y = ndcY;
  raycaster.setFromCamera(rayOrigin, camera);
  if (!raycaster.ray.intersectPlane(groundPlane, hit)) return false;
  // Three (x, 0, z) is sim (x, -z). `+ 0` turns -0 into 0, as the sim does for aim.
  out.x = Math.round(hit.x * 100) + 0;
  out.y = Math.round(-hit.z * 100) + 0;
  return true;
}
