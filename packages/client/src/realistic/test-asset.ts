// Test helper: a reviewed export without its materials, since Node has no image decoder. The skin, the hierarchy and
// the binary animation tracks are exact.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function parseWithoutImages(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const size = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + size)));
  for (const primitive of json.meshes[0].primitives) delete primitive.material;
  const header = new TextEncoder().encode(JSON.stringify(json));
  const padded = Math.ceil(header.length / 4) * 4;
  const rest = bytes.subarray(20 + size);
  const glb = new Uint8Array(20 + padded + rest.length);
  glb.set(bytes.subarray(0, 20));
  glb.fill(32, 20, 20 + padded);
  glb.set(header, 20);
  glb.set(rest, 20 + padded);
  const out = new DataView(glb.buffer);
  out.setUint32(8, glb.length, true);
  out.setUint32(12, padded, true);
  return new GLTFLoader().parseAsync(glb.buffer, '');
}
