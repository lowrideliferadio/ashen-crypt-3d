import * as THREE from 'three';
import { A, tex } from './assets';
import { fbm, mulberry, smoothstep } from './noise';

export const HALF = 170; // map is 340m x 340m
const GRID = 200;        // terrain segments
export type Collider = { x: number; z: number; r: number };
export type Zone = { name: string; x: number; z: number; r: number; sub?: string };

// ---- layout (original names; flow inspired by classic act-1 maps) ----
export const TOWN = new THREE.Vector2(-112, 96);
export const RUINS = new THREE.Vector2(14, -4);
export const GRAVES = new THREE.Vector2(66, -74);
export const CRYPT = new THREE.Vector2(104, -122);
export const ROADS: number[][][] = [
  [[-112, 96], [-88, 92], [-70, 80], [-52, 58], [-38, 36], [-20, 18], [0, 8], [22, 0], [34, -20], [44, -44], [56, -60], [70, -64], [84, -84], [96, -104], [104, -114]],
  [[-38, 36], [-62, 18], [-86, -8], [-104, -40], [-116, -70]],           // west branch -> Weeping Hollow
  [[22, 0], [48, 12], [78, 20], [110, 14], [134, -6]],                    // east branch -> Withered Wood
  [[-112, 96], [-112, 120]],
];
export const ZONES: Zone[] = [
  { name: 'Cinderwatch Camp', sub: 'The last fire on the moor', x: TOWN.x, z: TOWN.y, r: 30 },
  { name: 'Mournfield', sub: 'Where the bells fell silent', x: -40, z: 40, r: 40 },
  { name: 'Ruins of Vael', sub: 'A chapel older than the kingdom', x: RUINS.x, z: RUINS.y, r: 26 },
  { name: 'Weeping Hollow', sub: 'Mist pools here at night', x: -100, z: -40, r: 40 },
  { name: 'Withered Wood', sub: 'Nothing green grows here', x: 100, z: 12, r: 40 },
  { name: 'Hollowmere Graves', sub: 'Do not read the names aloud', x: GRAVES.x, z: GRAVES.y, r: 28 },
  { name: 'Crypt of the Bell-King', sub: 'The door is warm to the touch', x: CRYPT.x, z: CRYPT.y + 6, r: 18 },
];

function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az; const l = dx * dx + dz * dz;
  let t = l ? ((px - ax) * dx + (pz - az) * dz) / l : 0; t = Math.max(0, Math.min(1, t));
  const x = ax + t * dx - px, z = az + t * dz - pz; return Math.sqrt(x * x + z * z);
}
export function roadDist(x: number, z: number) {
  let d = 1e9;
  for (const r of ROADS) for (let i = 0; i < r.length - 1; i++) d = Math.min(d, segDist(x, z, r[i][0], r[i][1], r[i + 1][0], r[i + 1][1]));
  // wobble the edge so roads don't look ruler-straight
  return d + fbm(x * 0.08, z * 0.08, 2) * 1.6;
}
function rawHeight(x: number, z: number) {
  let h = fbm(x * 0.012, z * 0.012, 4) * 5 + fbm(x * 0.05, z * 0.05, 2) * 0.6;
  const rd = roadDist(x, z); h *= 0.35 + 0.65 * smoothstep(3, 16, rd);
  const td = Math.hypot(x - TOWN.x, z - TOWN.y); h = h * smoothstep(18, 34, td) + 0.4 * (1 - smoothstep(18, 34, td));
  const gd = Math.hypot(x - GRAVES.x, z - GRAVES.y); h = h * (0.3 + 0.7 * smoothstep(10, 26, gd));
  const rr = Math.hypot(x - RUINS.x, z - RUINS.y); h = h * (0.3 + 0.7 * smoothstep(12, 24, rr));
  // crypt hill: rises behind (north of) the door
  const cx = x - CRYPT.x, cz = z - (CRYPT.y - 14);
  h += 11 * Math.exp(-(cx * cx) / 500 - (cz * cz) / 260);
  // rim hills at map edge
  const e = Math.max(Math.abs(x), Math.abs(z)); h += smoothstep(140, 170, e) * 14;
  return h;
}
const H = new Float32Array((GRID + 1) * (GRID + 1));
export function heightAt(x: number, z: number) {
  const fx = (x + HALF) / (2 * HALF) * GRID, fz = (z + HALF) / (2 * HALF) * GRID;
  const ix = Math.max(0, Math.min(GRID - 1, Math.floor(fx))), iz = Math.max(0, Math.min(GRID - 1, Math.floor(fz)));
  const tx = Math.min(1, Math.max(0, fx - ix)), tz = Math.min(1, Math.max(0, fz - iz));
  const a = H[iz * (GRID + 1) + ix], b = H[iz * (GRID + 1) + ix + 1], c = H[(iz + 1) * (GRID + 1) + ix], d = H[(iz + 1) * (GRID + 1) + ix + 1];
  return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
}

// ---------- splat terrain material ----------
function makeMask() {
  const N = 512; const img = { data: new Uint8Array(N * N * 4) };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) / N * 2 * HALF - HALF, z = (j + 0.5) / N * 2 * HALF - HALF;
    const rd = roadDist(x, z);
    let road = 1 - smoothstep(2.2, 4.6, rd);
    const td = Math.hypot(x - TOWN.x, z - TOWN.y);
    const cob = (1 - smoothstep(9, 13, td + fbm(x * 0.2, z * 0.2, 2) * 2.5));
    const gd = Math.hypot(x - GRAVES.x, z - GRAVES.y), cd = Math.hypot(x - CRYPT.x, z - CRYPT.y);
    let burn = Math.max(1 - smoothstep(14, 30, gd), 1 - smoothstep(8, 24, cd));
    burn = Math.max(burn, smoothstep(0.25, 0.6, fbm(x * 0.02 + 7, z * 0.02, 3))) * 0.95;
    const dirt = smoothstep(0.1, 0.55, fbm(x * 0.045 - 3, z * 0.045 + 9, 3)); // patchy mud in grass
    const k = (j * N + i) * 4;
    img.data[k] = Math.round(road * 255); img.data[k + 1] = Math.round(burn * 255); img.data[k + 2] = Math.round(cob * 255); img.data[k + 3] = Math.round(dirt * 255);
  }
  const t = new THREE.DataTexture(img.data, N, N, THREE.RGBAFormat); t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

function terrainMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: tex('forrest_ground_01_diff'), normalMap: tex('forrest_ground_01_nor'), roughnessMap: tex('forrest_ground_01_arm'), roughness: 1, metalness: 0, normalScale: new THREE.Vector2(1.4, 1.4), envMapIntensity: 0.35 });
  const mask = makeMask();
  const U = {
    uMask: { value: mask }, uRep: { value: 0.22 },
    dB: { value: tex('rocky_trail_diff') }, nB: { value: tex('rocky_trail_nor') }, rB: { value: tex('rocky_trail_arm') },
    dC: { value: tex('burned_ground_01_diff') }, nC: { value: tex('burned_ground_01_nor') }, rC: { value: tex('burned_ground_01_arm') },
    dD: { value: tex('cobblestone_floor_04_diff') }, nD: { value: tex('cobblestone_floor_04_nor') },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; uniform sampler2D uMask; uniform float uRep;
uniform sampler2D dB; uniform sampler2D nB; uniform sampler2D rB; uniform sampler2D dC; uniform sampler2D nC; uniform sampler2D rC; uniform sampler2D dD; uniform sampler2D nD;
vec4 W; vec2 tuv; vec2 tuv2;
float macro(vec2 p){ return 0.5+0.5*sin(p.x*0.031+sin(p.y*0.023))*cos(p.y*0.027+sin(p.x*0.019)); }
void calcW(){
  vec4 mk = texture2D(uMask, (vWP.xz + ${HALF.toFixed(1)}) / ${(2 * HALF).toFixed(1)});
  float road = mk.r, burn = mk.g, cob = mk.b, dirt = mk.a;
  tuv = vWP.xz * uRep; tuv2 = vWP.xz * uRep * 0.37 + 0.31;
  float wa = 1.0, wb = road + dirt*0.55*(1.0-burn), wc = burn, wd = cob*1.4;
  vec4 w = vec4(wa*(1.0-max(max(road,burn),cob)), wb, wc, wd); W = w / max(1e-3, w.x+w.y+w.z+w.w);
}`).replace('#include <map_fragment>', `calcW();
  vec4 cA = mix(texture2D(map, tuv), texture2D(map, tuv2), 0.35);
  vec4 cB = texture2D(dB, tuv*0.9); vec4 cC = mix(texture2D(dC, tuv), texture2D(dC, tuv2), 0.4); vec4 cD = texture2D(dD, tuv*1.6);
  vec4 sampledDiffuseColor = cA*W.x + cB*W.y + cC*W.z + cD*W.w;
  sampledDiffuseColor.rgb *= mix(0.72, 1.08, macro(vWP.xz));
  diffuseColor *= sampledDiffuseColor;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness;
  float rr = texture2D(roughnessMap, tuv).g*W.x + texture2D(rB, tuv*0.9).g*W.y + texture2D(rC, tuv).g*W.z + 0.8*W.w;
  roughnessFactor *= rr;`)
      .replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', `vec3 mapN = (texture2D(normalMap, tuv).xyz*W.x + texture2D(nB, tuv*0.9).xyz*W.y + texture2D(nC, tuv).xyz*W.z + texture2D(nD, tuv*1.6).xyz*W.w) * 2.0 - 1.0;`);
  };
  return m;
}

export function buildTerrain(scene: THREE.Scene) {
  const g = new THREE.PlaneGeometry(2 * HALF, 2 * HALF, GRID, GRID); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i); const h = rawHeight(x, z); p.setY(i, h);
    const ix = Math.round((x + HALF) / (2 * HALF) * GRID), iz = Math.round((z + HALF) / (2 * HALF) * GRID); H[iz * (GRID + 1) + ix] = h;
  }
  g.computeVertexNormals(); g.computeTangents?.();
  const mesh = new THREE.Mesh(g, terrainMaterial()); mesh.receiveShadow = true; mesh.name = 'terrain';
  scene.add(mesh); return mesh;
}

// ---------- instancing with per-chunk culling + distance LOD ----------
type Part = { geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[]; local: THREE.Matrix4 };
function partsOf(root: THREE.Object3D, filter?: (n: string) => boolean): Part[] {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(); const out: Part[] = [];
  root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && !(m as any).isSkinnedMesh && (!filter || filter(m.name) || filter(m.parent?.name || ''))) out.push({ geo: m.geometry, mat: m.material, local: inv.clone().multiply(m.matrixWorld) }); });
  return out;
}
export class Scatter {
  parts: Part[]; items: THREE.Matrix4[] = []; meshes: { m: THREE.InstancedMesh; c: THREE.Vector3 }[] = [];
  constructor(root: THREE.Object3D, public opts: { shadow?: boolean; receive?: boolean; maxDist?: number; chunk?: number; filter?: (n: string) => boolean } = {}) { this.parts = partsOf(root, opts.filter); }
  add(x: number, z: number, rotY: number, s: number, yOff = 0, tilt = 0) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) + yOff, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, rotY, tilt * 0.6)), new THREE.Vector3(s, s, s));
    this.items.push(m);
  }
  build(scene: THREE.Scene, all: Scatter[]) {
    const C = this.opts.chunk ?? 40; const buckets = new Map<string, THREE.Matrix4[]>();
    for (const m of this.items) { const x = m.elements[12], z = m.elements[14]; const k = Math.floor(x / C) + ',' + Math.floor(z / C); (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(m); }
    for (const [k, list] of buckets) {
      const [cx, cz] = k.split(',').map(Number);
      for (const p of this.parts) {
        const im = new THREE.InstancedMesh(p.geo, p.mat, list.length);
        list.forEach((m, i) => im.setMatrixAt(i, m.clone().multiply(p.local)));
        im.castShadow = !!this.opts.shadow; im.receiveShadow = this.opts.receive ?? true; im.computeBoundingSphere();
        scene.add(im); this.meshes.push({ m: im, c: new THREE.Vector3((cx + 0.5) * C, 0, (cz + 0.5) * C) });
      }
    }
    all.push(this);
  }
  cull(focus: THREE.Vector3, distScale: number) {
    const md = this.opts.maxDist; if (!md) return; const d2 = (md * distScale) ** 2;
    for (const e of this.meshes) { const dx = e.c.x - focus.x, dz = e.c.z - focus.z; e.m.visible = dx * dx + dz * dz < d2; }
  }
}

// ---------- world contents ----------
export type Torch = { pos: THREE.Vector3; color: number; power: number; flame?: boolean };
export type Chest = { obj: THREE.Object3D; x: number; z: number; opened: boolean; id: string };
export const WORLD = { colliders: [] as Collider[], torches: [] as Torch[], scatters: [] as Scatter[], chests: [] as Chest[], waypoint: new THREE.Vector3(), npcPos: new THREE.Vector3(), mistPlanes: [] as THREE.Mesh[] };

function place(name: string, x: number, z: number, rotY = 0, s = 1, yOff = 0, collide = 0) {
  const o = A.gltf[name].scene.clone(true); o.position.set(x, heightAt(x, z) + yOff, z); o.rotation.y = rotY; o.scale.setScalar(s);
  o.traverse(c => { const m = c as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  if (collide) WORLD.colliders.push({ x, z, r: collide });
  return o;
}
function sub(name: string, nodeName: string) { // extract a named child of a model as its own centred object
  const src = A.gltf[name].scene.getObjectByName(nodeName)!; const o = src.clone(true); o.position.set(0, 0, 0);
  const g = new THREE.Group(); g.add(o); return g;
}
function wallLine(scene: THREE.Scene, a: THREE.Vector2, b: THREE.Vector2, piece: () => THREE.Object3D, len: number, rad = 1.2, yOff = 0) {
  const d = b.clone().sub(a); const L = d.length(); const ang = Math.atan2(d.x, d.y);
  const probe = new THREE.Box3().setFromObject(piece()); const ex = probe.max.x - probe.min.x, ez = probe.max.z - probe.min.z; const rot = ex > ez ? Math.PI / 2 : 0;
  len = Math.max(ex, ez) * 0.97; const n = Math.max(1, Math.round(L / len));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n; const x = a.x + d.x * t, z = a.y + d.y * t;
    const o = piece(); o.position.set(x, heightAt(x, z) + yOff, z); o.rotation.y = ang + rot; o.scale.multiplyScalar(L / n / len * 0.97 > 1.15 ? 1.15 : Math.max(0.85, L / n / len * 0.97)); scene.add(o);
  }
  for (let s = 0; s <= L; s += rad * 1.4) WORLD.colliders.push({ x: a.x + d.x * s / L, z: a.y + d.y * s / L, r: rad });
}

export function buildWorld(scene: THREE.Scene) {
  const R = mulberry(1337);
  const add = (o: THREE.Object3D) => { scene.add(o); return o; };
  // ---------- Cinderwatch Camp ----------
  const T = TOWN;
  const fortPiece = (n: string, sc = 1) => () => { const g = sub('modular_fort_01', n); g.scale.setScalar(sc); g.traverse(c => { const m = c as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return g; };
  // measure the straight wall piece length
  const wallProbe = fortPiece('modular_fort_01_wall_thin_straight_01', 0.5)(); const bb = new THREE.Box3().setFromObject(wallProbe); const wl = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 0.98;
  const ring: THREE.Vector2[] = []; const RN = 14, RR = 24;
  for (let i = 0; i < RN; i++) { const a = i / RN * Math.PI * 2; ring.push(new THREE.Vector2(T.x + Math.cos(a) * RR, T.y + Math.sin(a) * RR * 0.9)); }
  for (let i = 0; i < RN; i++) {
    const a = ring[i], b = ring[(i + 1) % RN]; const mid = a.clone().add(b).multiplyScalar(0.5);
    const isGate = i === 0 || i === RN - 1; // east side opening
    const isSouth = i === 3;
    if (isGate || isSouth) continue;
    wallLine(scene, a, b, fortPiece('modular_fort_01_wall_thin_straight_01', 0.5), wl, 1.3, -0.2);
    if (i % 3 === 1) { const t = fortPiece('modular_fort_01_tower_round', 0.42)(); t.position.set(mid.x, heightAt(mid.x, mid.y) - 0.3, mid.y); scene.add(t); WORLD.colliders.push({ x: mid.x, z: mid.y, r: 2.6 }); }
  }
  // gate towers + torches
  for (const p of [ring[1], ring[RN - 1]]) { const t = fortPiece('modular_fort_01_tower_round', 0.42)(); t.position.set(p.x, heightAt(p.x, p.y) - 0.3, p.y); scene.add(t); WORLD.colliders.push({ x: p.x, z: p.y, r: 2.6 }); WORLD.torches.push({ pos: new THREE.Vector3(p.x - 2.5, heightAt(p.x, p.y) + 3.2, p.y), color: 0xff8a3a, power: 1, flame: true }); }
  // central fire
  add(place('stone_fire_pit', T.x, T.y, 0, 1.6, 0, 1.6));
  WORLD.torches.push({ pos: new THREE.Vector3(T.x, heightAt(T.x, T.y) + 0.8, T.y), color: 0xff7a2a, power: 2.2, flame: true });
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; const x = T.x + Math.cos(a) * 3.3, z = T.y + Math.sin(a) * 3.3; add(place('gy_Stone', x, z, a, 0.22, -0.05)); }
  add(place('wooden_barrels_01', T.x - 9, T.y - 11, 0.4, 1, 0, 2.2));
  add(place('wooden_crate_01', T.x + 7, T.y - 12, 1.2, 1.4, 0, 0.8)); add(place('wooden_crate_01', T.x + 8.1, T.y - 11.2, 0.3, 1.4, 0, 0.8)); add(place('wooden_crate_01', T.x + 7.5, T.y - 11.6, 0.8, 1.4, 0.55));
  add(place('Barrel_01', T.x + 10, T.y + 8, 0, 1.3, 0, 0.6)); add(place('Barrel_01', T.x + 10.8, T.y + 9, 1, 1.3, 0, 0.6)); add(place('wooden_bucket_01', T.x + 9.5, T.y + 9.6, 0, 1.2));
  add(place('wooden_picnic_table', T.x - 8, T.y + 7, 0.6, 1, 0, 1.6));
  add(place('Barrel_01', T.x - 14, T.y + 2, 0, 1.3, 0, 0.6)); add(place('wooden_barrels_01', T.x - 4, T.y + 15, 2.4, 1, 0, 2.2));
  // lantern posts
  for (const [dx, dz] of [[6, -6], [-6, 6], [14, 4], [-12, -8], [4, 14]]) {
    const x = T.x + dx, z = T.y + dz; const l = place('wooden_lantern_01', x, z, 0, 2.2, 0); scene.add(l);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.2, 6), new THREE.MeshStandardMaterial({ map: tex('fabric_leather_02_diff'), color: 0x3a2a1c, roughness: 0.9 }));
    post.position.set(x, heightAt(x, z) + 1.1, z); post.castShadow = true; scene.add(post); l.position.y += 2.1;
    WORLD.torches.push({ pos: new THREE.Vector3(x, heightAt(x, z) + 2.6, z), color: 0xffb060, power: 0.7 }); WORLD.colliders.push({ x, z, r: 0.3 });
  }
  // waypoint shrine (statue) & NPC spot
  WORLD.waypoint.set(T.x - 4, heightAt(T.x - 4, T.y - 6), T.y - 6);
  add(place('gothic_statue', T.x - 5, T.y - 7.5, 0.4, 1.3, 0, 1.2));
  WORLD.npcPos.set(T.x + 3.5, heightAt(T.x + 3.5, T.y - 2.2), T.y - 2.2);
  // ---------- Ruins of Vael ----------
  add(place('ruins', RUINS.x, RUINS.y, 0.5, 0.9, -0.25));
  { // colliders for colonnade: approximate rectangle outline
    const ang = 0.5, c = Math.cos(ang), s = Math.sin(ang);
    for (let i = -6; i <= 6; i++) for (const zz of [-3.6, 3.6]) { const lx = i * 2, lz = zz; WORLD.colliders.push({ x: RUINS.x + lx * c + lz * s, z: RUINS.y - lx * s + lz * c, r: 0.8 }); }
  }
  for (const [dx, dz] of [[-12, 8], [14, 10], [-14, -8]]) { const x = RUINS.x + dx, z = RUINS.y + dz; WORLD.torches.push({ pos: new THREE.Vector3(x, heightAt(x, z) + 1.0, z), color: 0x7aa0ff, power: 0.9, flame: true }); add(place('gy_Brick', x, z, R() * 3, 1.2)); }
  // ---------- Hollowmere Graves ----------
  const G = GRAVES; const gw = 17, gh = 13;
  const wallPiece = () => { const o = A.gltf['gy_StoneWall'].scene.clone(true); o.scale.setScalar(1.4); o.traverse(c => { const m = c as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); const g = new THREE.Group(); g.add(o); return g; };
  const corners = [new THREE.Vector2(G.x - gw, G.y - gh), new THREE.Vector2(G.x + gw, G.y - gh), new THREE.Vector2(G.x + gw, G.y + gh), new THREE.Vector2(G.x - gw, G.y + gh)];
  const wb = new THREE.Box3().setFromObject(wallPiece()); const wlen = (wb.max.z - wb.min.z) * 0.98;
  wallLine(scene, corners[0], corners[1], wallPiece, wlen, 0.9);
  wallLine(scene, corners[1], new THREE.Vector2(G.x + gw, G.y - 3), wallPiece, wlen, 0.9);
  wallLine(scene, new THREE.Vector2(G.x + gw, G.y + 4), corners[2], wallPiece, wlen, 0.9);
  wallLine(scene, corners[2], new THREE.Vector2(G.x + 4, G.y + gh), wallPiece, wlen, 0.9);
  wallLine(scene, new THREE.Vector2(G.x - 4, G.y + gh), corners[3], wallPiece, wlen, 0.9);
  wallLine(scene, corners[3], corners[0], wallPiece, wlen, 0.9);
  const gate = place('large_iron_gate', G.x, G.y + gh, 0, 1.2); scene.add(gate);
  gate.children.forEach((c, i) => { if (i % 2) c.rotation.y = -1.2; });
  WORLD.torches.push({ pos: new THREE.Vector3(G.x - 5, heightAt(G.x - 5, G.y + gh) + 2.2, G.y + gh + 0.6), color: 0x88ff9a, power: 0.9, flame: true });
  WORLD.torches.push({ pos: new THREE.Vector3(G.x + 5, heightAt(G.x + 5, G.y + gh) + 2.2, G.y + gh + 0.6), color: 0x88ff9a, power: 0.9, flame: true });
  const graveTypes = ['gy_GraveStone', 'gy_GraveStoneHalfCircle', 'gy_GraveMissingHalfCircle', 'gy_GravePyramid', 'gy_Cross', 'gy_GraveTop'];
  const graveSc: Record<string, Scatter> = {}; for (const t of graveTypes) graveSc[t] = new Scatter(A.gltf[t].scene, { shadow: true, maxDist: 90 });
  const moundSc = new Scatter(A.gltf['gy_Grave'].scene, { shadow: false, maxDist: 90 });
  for (let row = -2; row <= 2; row++) for (let col = -5; col <= 5; col++) {
    if (Math.abs(col) < 1 && row > -2) continue; // central path
    if (R() < 0.18) continue;
    const x = G.x + col * 2.8 + (R() - 0.5) * 0.6, z = G.y + row * 4.4 + (R() - 0.5) * 0.6;
    const t = graveTypes[Math.floor(R() * graveTypes.length)]; graveSc[t].add(x, z - 1.1, (R() - 0.5) * 0.35, 0.8 + R() * 0.25, -0.05, (R() - 0.5) * 0.15);
    moundSc.add(x, z + 0.2, (R() - 0.5) * 0.2, 0.9, -0.08);
    WORLD.colliders.push({ x, z: z - 1.1, r: 0.5 });
  }
  for (const t of graveTypes) graveSc[t].build(scene, WORLD.scatters); moundSc.build(scene, WORLD.scatters);
  for (let i = 0; i < 10; i++) add(place('gy_Skull', G.x + (R() - 0.5) * 30, G.y + (R() - 0.5) * 22, R() * 6, 0.35));
  add(place('gy_CowSkeleton', G.x - 10, G.y + 8, 1.2, 1.0));
  add(place('dead_tree_trunk_02', G.x - 13, G.y - 8, 0.3, 1.4, 0, 0)).rotation.set(-Math.PI / 2 + 0.15, 0.3, 0);
  add(place('dead_tree_trunk', G.x + 12, G.y - 6, 0.3, 1.8, 0, 0)).rotation.set(-Math.PI / 2 + 0.1, 0, 0.2);
  // ---------- Crypt of the Bell-King ----------
  const C = CRYPT;
  const door = place('large_castle_door', C.x, C.y, 0, 2.5, -0.3, 0); scene.add(door);
  for (let i = -9; i <= 9; i += 1.4) WORLD.colliders.push({ x: C.x + i, z: C.y - 1.2, r: 1.1 });
  for (const [dx, dz, s, r] of [[-4.5, -1.5, 1.2, 0.2], [4.5, -1.5, 1.2, 2.6], [-9, -2.5, 1.5, 1.4], [9, -2.4, 1.4, 4.1], [0, -5.5, 1.6, 0.9], [-6, -6, 1.7, 3.3], [6, -6, 1.6, 5.2]]) {
    const o = place('rock_moss_set_02', C.x + dx, C.y + dz, r, s, -0.4); scene.add(o);
  }
  for (const sx of [-3.4, 3.4]) {
    add(place('gothic_statue', C.x + sx, C.y + 2.5, sx > 0 ? -0.5 : 0.5, 1.4, 0, 1.0));
    WORLD.torches.push({ pos: new THREE.Vector3(C.x + sx * 0.7, heightAt(C.x, C.y) + 2.8, C.y + 0.8), color: 0xff4a1a, power: 1.6, flame: true });
  }
  // ---------- chests ----------
  for (const [id, x, z, r] of [['c_ruins', RUINS.x + 3, RUINS.y - 1, 0.5], ['c_wood', 120, 2, 2], ['c_hollow', -112, -66, 1], ['c_graves', G.x + 12, G.y - 9, 3.6]] as [string, number, number, number][]) {
    const o = place('treasure_chest', x, z, r, 1.3, 0, 0.8); scene.add(o); WORLD.chests.push({ obj: o, x, z, opened: false, id });
  }
  // ---------- nature scatter ----------
  const grass = ['grass_medium_01_tall_a_LOD0', 'grass_medium_01_tall_b_LOD0', 'grass_medium_01_tall_c_LOD0', 'grass_medium_01_small_b_LOD0'].map(n => new Scatter(sub('grass_medium_01', n), { shadow: false, receive: true, maxDist: 32, chunk: 16 }));
  const shrubs = [new Scatter(A.gltf['shrub_02'].scene, { shadow: true, maxDist: 70 }), new Scatter(A.gltf['dry_branches_medium_01'].scene, { shadow: false, maxDist: 50 })];
  const rocks = [new Scatter(A.gltf['boulder_01'].scene, { shadow: true, maxDist: 110 }), new Scatter(A.gltf['namaqualand_boulder_02'].scene, { shadow: true, maxDist: 110 })];
  const rockSet = ['rock01', 'rock02', 'rock04', 'rock05'].map(n => new Scatter(sub('rock_moss_set_01', 'rock_moss_set_01_' + n), { shadow: true, maxDist: 110 }));
  const deadTrees = [new Scatter(A.gltf['dead_tree_trunk_02'].scene, { shadow: true, maxDist: 130 }), new Scatter(A.gltf['dead_tree_trunk'].scene, { shadow: true, maxDist: 130 })];
  const snags = new Scatter(A.gltf['dead_tree_trunk_02'].scene, { shadow: true, maxDist: 130 });
  const stumps = [new Scatter(A.gltf['tree_stump_01'].scene, { shadow: true, maxDist: 90 }), new Scatter(A.gltf['root_cluster_01'].scene, { shadow: true, maxDist: 90 })];
  const blocked = (x: number, z: number, pad: number) => {
    if (roadDist(x, z) < 5 + pad) return true;
    if (Math.hypot(x - T.x, z - T.y) < 30) return true;
    if (Math.abs(x - G.x) < gw + 3 && Math.abs(z - G.y) < gh + 4) return true;
    if (Math.hypot(x - RUINS.x, z - RUINS.y) < 18) return true;
    if (Math.hypot(x - C.x, z - C.y - 6) < 14) return true;
    return false;
  };
  const grassMats = [A.tex['grass_rgba'], A.tex['grass_dry_rgba']].map((map, i) => new THREE.MeshStandardMaterial({ map, color: i ? new THREE.Color(0.95, 0.9, 0.8) : new THREE.Color(0.85, 0.9, 0.75), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, metalness: 0 }));
  grass.forEach((gs, gi) => { for (const p of gs.parts) {
    p.mat = grassMats[gi % 2 ? 1 : 0];
    const g = p.geo.clone(); const n = g.getAttribute('position').count; const up = new Float32Array(n * 3); for (let i = 0; i < n; i++) up[i * 3 + 1] = 1; g.setAttribute('normal', new THREE.BufferAttribute(up, 3)); p.geo = g;
  } });
  { const sm = new THREE.MeshStandardMaterial({ map: A.tex['shrub_rgba'], color: 0x9a9a88, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 }); for (const p of shrubs[0].parts) p.mat = sm; }
  for (let i = 0; i < 60000; i++) {
    const x = (R() * 2 - 1) * (HALF - 8), z = (R() * 2 - 1) * (HALF - 8);
    const dens = fbm(x * 0.03 + 11, z * 0.03, 3);
    if (blocked(x, z, -2.5) || dens < -0.15) continue;
    grass[i % 4].add(x, z, R() * 6.28, 8 + R() * 7, -0.02);
  }
  for (let i = 0; i < 900; i++) {
    const x = (R() * 2 - 1) * (HALF - 6), z = (R() * 2 - 1) * (HALF - 6); if (blocked(x, z, 0)) continue;
    const k = R();
    if (k < 0.35) shrubs[i % 2].add(x, z, R() * 6.28, 0.8 + R() * 0.7, 0);
    else if (k < 0.55) { const s = 0.6 + R() * 1.1; rocks[i % 2].add(x, z, R() * 6.28, s, -0.25 * s); WORLD.colliders.push({ x, z, r: 0.9 * s }); }
    else if (k < 0.72) { const s = 0.7 + R() * 0.9; rockSet[i % 4].add(x, z, R() * 6.28, s, -0.3 * s); WORLD.colliders.push({ x, z, r: 0.9 * s }); }
    else if (k < 0.8) { const s = 0.9 + R() * 0.6; deadTrees[i % 2].add(x, z, R() * 6.28, s, 0.05, 0); WORLD.colliders.push({ x, z, r: 0.6 }); }
    else if (k < 0.86) { const s = 0.8 + R() * 0.5; snags.add(x, z, R() * 6.28, s, -0.3, 0); WORLD.colliders.push({ x, z, r: 0.5 }); }
    else { const s = 0.9 + R() * 0.6; stumps[i % 2].add(x, z, R() * 6.28, s, -0.1); WORLD.colliders.push({ x, z, r: 0.7 * s }); }
  }
  // dead trees stand upright: their source models lie along X, so rotate the parts once
  for (const p of snags.parts) p.local.premultiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)).premultiply(new THREE.Matrix4().makeTranslation(0, 1.6, 0));
  for (const s of [...grass, ...shrubs, ...rocks, ...rockSet, ...deadTrees, ...stumps, snags]) s.build(scene, WORLD.scatters);
  // ---------- ground mist ----------
  const mt = mistTexture();
  for (let i = 0; i < 26; i++) {
    const x = (R() * 2 - 1) * 140, z = (R() * 2 - 1) * 140; if (Math.hypot(x - T.x, z - T.y) < 26) continue;
    const s = 18 + R() * 22; const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: mt, transparent: true, opacity: 0.16 + R() * 0.1, depthWrite: false, color: 0x8899bb, fog: true }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = R() * 6; m.position.set(x, heightAt(x, z) + 0.6 + R() * 0.6, z); m.renderOrder = 2; scene.add(m); WORLD.mistPlanes.push(m);
  }
}
function mistTexture() {
  const N = 256; const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d')!; const im = g.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N - 0.5, v = j / N - 0.5; const r = Math.sqrt(u * u + v * v) * 2; const n = fbm(i * 0.03, j * 0.03, 4) * 0.5 + 0.5;
    const a = Math.max(0, 1 - r) ** 1.5 * n; const k = (j * N + i) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = 255; im.data[k + 3] = Math.round(a * 255);
  }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// collision resolve (circle vs. static circles + map bounds)
const CELL = 8; let grid: Map<string, Collider[]> | null = null;
function buildGrid() { grid = new Map(); for (const c of WORLD.colliders) { const k = Math.floor(c.x / CELL) + ',' + Math.floor(c.z / CELL); (grid.get(k) ?? grid.set(k, []).get(k)!).push(c); } }
export function resolve(p: THREE.Vector3, r: number) {
  if (!grid) buildGrid();
  const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const l = grid!.get((cx + i) + ',' + (cz + j)); if (!l) continue;
    for (const c of l) { const dx = p.x - c.x, dz = p.z - c.z; const d = Math.hypot(dx, dz), m = r + c.r; if (d < m && d > 1e-4) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; } }
  }
  const lim = HALF - 12; p.x = Math.max(-lim, Math.min(lim, p.x)); p.z = Math.max(-lim, Math.min(lim, p.z));
}
export function blockedAt(x: number, z: number, r: number) {
  if (!grid) buildGrid(); const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = grid!.get((cx + i) + ',' + (cz + j)); if (l) for (const c of l) if (Math.hypot(x - c.x, z - c.z) < r + c.r) return true; }
  return false;
}
