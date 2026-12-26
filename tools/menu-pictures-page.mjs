// What `npm run pictures` runs in the browser: the champions from their realistic models, the arenas from above.
// tools/menu-pictures.mjs bundles this file and answers its requests, and calls `window.pictures`.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Animator } from '../packages/client/src/realistic/animator';
import { Rig } from '../packages/client/src/realistic/rig';
import { REALISTIC_PROFILES } from '../packages/client/src/realistic/roster';

const rad = (degrees) => (degrees * Math.PI) / 180;

function newRenderer() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

/** The scene drawn `ss` times as large and shrunk to w x h. */
function draw(renderer, scene, camera, w, h, ss = 2) {
  renderer.setSize(w * ss, h * ss, false);
  renderer.render(scene, camera);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const g = out.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(renderer.domElement, 0, 0, w, h);
  return out;
}

/** The canvas as webp, at the highest quality that stays under `maxKB`. */
function encode(canvas, maxKB) {
  let quality = 0.94;
  let url;
  do {
    url = canvas.toDataURL('image/webp', quality);
    quality -= 0.04;
  } while ((url.length - 23) * 0.75 > maxKB * 1000 && quality > 0.3);
  return url;
}

// ---------- champions ----------
const stage = newRenderer();
stage.toneMapping = THREE.ACESFilmicToneMapping;
const studio = new THREE.Scene();
studio.environment = new THREE.PMREMGenerator(stage).fromScene(new RoomEnvironment(), 0.04).texture;
studio.environmentIntensity = 0.75;
for (const [color, intensity, x, y, z] of [
  [0xfff0dd, 2.3, -4, 5, 4], // soft warm key, upper left
  [0xbcd2ff, 0.8, 5, 1.5, 3], // cool fill
  [0xffc07a, 3.2, 3.5, 3.5, -4], // warm rim, behind right
  [0xffd9b0, 1.4, -4, 2.5, -3.5],
]) {
  const light = new THREE.DirectionalLight(color, intensity);
  light.position.set(x, y, z);
  studio.add(light);
}

const loaded = new Map();
async function champion(id) {
  let found = loaded.get(id);
  if (!found) {
    const [gltf, manifest] = await Promise.all([
      new GLTFLoader().loadAsync(`/champ/${id}/${id}.glb`),
      fetch(`/champ/${id}/${id}.json`).then((response) => response.json()),
    ]);
    gltf.scene.traverse((node) => {
      node.frustumCulled = false;
      if (node.material?.map) node.material.map.anisotropy = 8;
    });
    found = { root: gltf.scene, rig: new Rig(gltf, manifest) };
    loaded.set(id, found);
  }
  return found;
}

/** The champion alone in the studio, `tick` ticks into `clip`, turned by `turn` degrees. */
async function pose(id, clip, tick, turn) {
  const { root, rig } = await champion(id);
  const profile = REALISTIC_PROFILES.find((one) => one.id === id);
  if (!profile) throw new Error(`${id}: no realistic profile`);
  const animator = new Animator(rig, profile);
  animator.update(0);
  if (clip !== 'Guard') {
    for (let i = 0; i < 4; i++) animator.update(1 / 60);
    animator.play(clip, clip.endsWith('EX'));
    animator.update(0);
  }
  for (let i = 0; i < tick; i++) animator.update(1 / 60);
  animator.write();
  root.position.set(0, 0, 0);
  root.rotation.y = rad(turn);
  root.updateMatrixWorld(true);
  for (const other of loaded.values()) studio.remove(other.root);
  studio.add(root);
  return root;
}

/** The pixels the posed champion covers in a square frame `frame` high, from the skinned vertices. */
function bounds(root, camera, frame) {
  const v = new THREE.Vector3();
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      mesh.getVertexPosition(i, v);
      v.applyMatrix4(mesh.matrixWorld).project(camera);
      const x = ((v.x + 1) / 2) * frame;
      const y = ((1 - v.y) / 2) * frame;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  });
  return { x0, y0, x1, y1 };
}

/** Cuts the empty border away, but for `pad` pixels. */
function trim(canvas, pad) {
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  let x0 = canvas.width;
  let y0 = canvas.height;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < canvas.height; y++)
    for (let x = 0; x < canvas.width; x++)
      if (data[(y * canvas.width + x) * 4 + 3] > 8) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1 + pad * 2;
  out.height = y1 - y0 + 1 + pad * 2;
  out.getContext('2d').drawImage(canvas, x0 - pad, y0 - pad, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

/** Where the figure stands in the finished picture: its lowest row, and how far its lowest tenth reaches. */
async function footing(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const { width: w, height: h } = image;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  g.drawImage(image, 0, 0);
  const { data } = g.getImageData(0, 0, w, h);
  const solid = (x, y) => data[(y * w + x) * 4 + 3] > 60;
  let top = h;
  let base = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (solid(x, y)) {
        top = Math.min(top, y);
        base = Math.max(base, y);
      }
  let left = w;
  let right = 0;
  for (let y = Math.round(base - (base - top) * 0.1); y <= base; y++)
    for (let x = 0; x < w; x++)
      if (solid(x, y)) {
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
  return { w, h, feet: [left, right], base };
}

/** The frame height in pixels for every whole figure, so that one new figure never resizes the others. */
const FRAME = 1930;

async function full(id, [clip, tick, turn]) {
  const root = await pose(id, clip, tick, turn);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
  camera.position.set(0, 1.5, 7);
  camera.rotation.x = rad(-5);
  camera.updateMatrixWorld(true);
  const box = bounds(root, camera, FRAME);
  const x = Math.floor(box.x0) - 20;
  const y = Math.floor(box.y0) - 20;
  const w = Math.ceil(box.x1) + 20 - x;
  const h = Math.ceil(box.y1) + 20 - y;
  camera.setViewOffset(FRAME, FRAME, x, y, w, h);
  const url = encode(trim(draw(stage, studio, camera, w, h), 8), 260);
  return { url, ...(await footing(url)) };
}

/** The upper body: the head joint lands at (0.5 + dx, 0.4) of a square 1.3 m high. */
async function bust(id, [clip, tick, turn, { dx = 0 } = {}]) {
  const root = await pose(id, clip, tick, turn);
  const head = new THREE.Vector3();
  root.getObjectByName('head').getWorldPosition(head);
  const height = 1.3;
  const fov = 20;
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 60);
  camera.position.set(head.x - dx * height, head.y - 0.1 * height, head.z + height / (2 * Math.tan(rad(fov / 2))));
  return { url: encode(draw(stage, studio, camera, 480, 480), 90), w: 480, h: 480 };
}

// ---------- arenas ----------
let table;
/** The arena from above. `width` is the arena's own, in metres. */
async function arena(id, width) {
  if (!table) {
    table = newRenderer();
    table.shadowMap.enabled = true;
    table.shadowMap.type = THREE.PCFShadowMap;
  }
  const w = 600;
  const h = 400;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#17233B');
  scene.add(new THREE.HemisphereLight(0xffffff, 0x808080, 1.7));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.1);
  sun.position.set(-9, 20, 9);
  sun.castShadow = true;
  const reach = (20 * width) / 30;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, far: 60 });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 5;
  scene.add(sun);
  const gltf = await new GLTFLoader().loadAsync(`/arena/${id}.glb`);
  gltf.scene.traverse((mesh) => {
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });
  scene.add(gltf.scene);
  // A little wider than the arena, so that its walls are whole.
  const half = (width * 32) / 30 / 2;
  const camera = new THREE.OrthographicCamera(-half, half, (half * h) / w, (-half * h) / w, 0.1, 100);
  camera.position.set(0, 50, 0);
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, 0);
  return { url: draw(table, scene, camera, w, h).toDataURL('image/webp', 0.9), w, h };
}

window.pictures = { full, bust, arena };
