import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

export const MODELS = ['hero', 'fiend', 'skeleton', 'demon', 'ruins', 'modular_fort_01', 'grass_medium_01', 'shrub_01', 'shrub_02', 'rock_moss_set_01', 'rock_moss_set_02',
  'boulder_01', 'namaqualand_boulder_02', 'dead_tree_trunk', 'dead_tree_trunk_02', 'tree_stump_01', 'root_cluster_01', 'dry_branches_medium_01', 'stone_fire_pit',
  'wooden_barrels_01', 'Barrel_01', 'wooden_crate_01', 'treasure_chest', 'wooden_lantern_01', 'large_iron_gate', 'gothic_statue', 'kite_shield', 'antique_estoc',
  'ornate_medieval_mace', 'wooden_bucket_01', 'large_castle_door', 'wooden_picnic_table', 'Lantern_01',
  'gy_GraveStone', 'gy_GraveStoneHalfCircle', 'gy_GraveMissingHalfCircle', 'gy_GravePyramid', 'gy_Cross', 'gy_GraveTop', 'gy_Grave', 'gy_StoneWall', 'gy_Skull', 'gy_CowSkeleton', 'gy_Stone', 'gy_Brick'];

const TEX_KEYS = ['forrest_ground_01_diff', 'forrest_ground_01_nor', 'forrest_ground_01_arm', 'rocky_trail_diff', 'rocky_trail_nor', 'rocky_trail_arm', 'burned_ground_01_diff', 'burned_ground_01_nor', 'burned_ground_01_arm',
  'cobblestone_floor_04_diff', 'cobblestone_floor_04_nor', 'fabric_leather_02_diff', 'leather_red_03_nor', 'leather_red_03_arm'];

import { BK } from './bundle.gen';

// One packed, AES-256-CTR obfuscated bundle holds every model and texture (see CREDITS.md).
type Bundle = (name: string) => ArrayBuffer;
async function loadBundle(onBytes: (f: number) => void): Promise<Bundle> {
  const r = await fetch('./assets/pack.bin'); if (!r.ok || !r.body) throw new Error('asset bundle ' + r.status);
  const total = +(r.headers.get('content-length') || 0); const parts: Uint8Array[] = []; let got = 0;
  const rd = r.body.getReader();
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; if (total) onBytes(got / total); }
  const all = new Uint8Array(got); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
  const key = await crypto.subtle.importKey('raw', new Uint8Array(BK), { name: 'AES-CTR' }, false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CTR', counter: all.subarray(4, 20), length: 128 }, key, all.subarray(20)));
  const il = new DataView(plain.buffer, plain.byteOffset).getUint32(4, true);
  const idx: { files: { name: string; offset: number; size: number }[] } = JSON.parse(new TextDecoder().decode(plain.subarray(12, 12 + il)));
  const ds = 12 + il; const map = new Map(idx.files.map(f => [f.name, f]));
  return name => { const f = map.get(name); if (!f) throw new Error('missing asset ' + name); return plain.buffer.slice(plain.byteOffset + ds + f.offset, plain.byteOffset + ds + f.offset + f.size) as ArrayBuffer; };
}
const bundleUrl = (buf: ArrayBuffer, type: string) => URL.createObjectURL(new Blob([buf], { type }));

export const A = {
  gltf: {} as Record<string, GLTF>,
  tex: {} as Record<string, THREE.Texture>,
  env: null as THREE.Texture | null,
};

export async function loadAll(renderer: THREE.WebGLRenderer, onProgress: (f: number, label: string) => void) {
  const mgr = new THREE.LoadingManager();
  const gl = new GLTFLoader(mgr); gl.setMeshoptDecoder(MeshoptDecoder);
  const tl = new THREE.TextureLoader(mgr);
  const RGBA = ['grass_rgba', 'grass_dry_rgba', 'shrub_rgba'];
  let done = 0; const total = MODELS.length + TEX_KEYS.length + RGBA.length + 1;
  const tick = (l: string) => { done++; onProgress(done / total, l); };
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const jobs: Promise<any>[] = [];
  const bundle = await loadBundle(f => onProgress(f * 0.6, 'pack'));
  for (const m of MODELS) jobs.push(new Promise<void>((res, rej) => gl.parse(bundle(m + '.glb'), '', g => { A.gltf[m] = g; tick(m); res(); }, e => rej(e))));
  for (const key of TEX_KEYS) {
    const k = key.slice(key.lastIndexOf('_') + 1);
    jobs.push(tl.loadAsync(bundleUrl(bundle(key + '.webp'), 'image/webp')).then(tx => {
      tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.anisotropy = aniso;
      if (k === 'diff') tx.colorSpace = THREE.SRGBColorSpace;
      A.tex[key] = tx; tick(key);
    }).catch(() => tick(key)));
  }
  for (const key of RGBA) jobs.push(tl.loadAsync(bundleUrl(bundle(key + '.webp'), 'image/webp')).then(tx => { tx.flipY = false; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = aniso; A.tex[key] = tx; tick(key); }).catch(() => tick(key)));
  jobs.push(new RGBELoader(mgr).loadAsync(bundleUrl(bundle('sky.hdr'), 'application/octet-stream')).then(h => {
    h.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(renderer); A.env = pm.fromEquirectangular(h).texture; h.dispose(); pm.dispose(); tick('sky');
  }));
  await Promise.all(jobs);
}

export function tex(name: string, rep = 1): THREE.Texture | null {
  const t = A.tex[name]; if (!t) return null;
  if (rep === 1) return t;
  const c = t.clone(); c.repeat.set(rep, rep); c.needsUpdate = true; return c;
}
