import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { A, tex } from './assets';

export type Kind = 'hero' | 'npc' | 'thrall' | 'brute' | 'husk' | 'ashspawn' | 'warden';
type ClipMap = Record<string, string | [string, number, number]>; // logical -> clip name or [baseClip, startFrame, endFrame]
const CLIPS: Record<string, ClipMap> = {
  hero: { idle: 'Sword_Idle', walk: 'Walk_Loop', run: 'Jog_Fwd_Loop', attack: 'Sword_Attack', cast: 'Spell_Simple_Shoot', slam: 'Punch_Cross', hit: 'Hit_Chest', death: 'Death01', talk: 'Idle_Talking_Loop', rest: 'Idle_Loop' },
  fiend: { idle: 'Idle_Loop', walk: 'Walk_Loop', run: 'Jog_Fwd_Loop', attack: 'Sword_Attack', attack2: 'Punch_Cross', hit: 'Hit_Chest', death: 'Death01' },
  skeleton: { idle: ['BaseLayer', 190, 460], walk: ['BaseLayer', 1143, 1175], run: ['BaseLayer', 814, 831], attack: ['BaseLayer', 1013, 1103], attack2: ['BaseLayer', 1103, 1143], hit: ['BaseLayer', 56, 98], death: ['BaseLayer', 0, 48], rise: ['BaseLayer', 640, 814] },
  demon: { idle: 'Idle1', walk: 'Walk1', run: 'Run1', attack: 'Punch1', attack2: 'Punch2', cast: 'Shoot1', hit: 'Get-damage', death: 'Death', rise: 'Come-out1', taunt: 'Telepathic' },
};
const MODEL: Record<Kind, string> = { hero: 'hero', npc: 'hero', thrall: 'skeleton', brute: 'fiend', husk: 'fiend', ashspawn: 'demon', warden: 'demon' };
const SCALE: Record<Kind, number> = { hero: 1, npc: 1, thrall: 1.62, brute: 1.05, husk: 0.98, ashspawn: 0.36, warden: 0.62 };
const clipCache = new Map<string, Record<string, THREE.AnimationClip>>();
function clipsFor(model: string) {
  if (clipCache.has(model)) return clipCache.get(model)!;
  const g = A.gltf[model]; const map = CLIPS[model]; const out: Record<string, THREE.AnimationClip> = {};
  for (const k in map) {
    const v = map[k];
    if (typeof v === 'string') { const c = g.animations.find(a => a.name === v); if (c) out[k] = c; }
    else { const base = g.animations.find(a => a.name === v[0]); if (base) out[k] = THREE.AnimationUtils.subclip(base, k, v[1], v[2], 30); }
  }
  clipCache.set(model, out); return out;
}
// shared materials so all instances batch the same programs
let mats: Record<string, THREE.Material> | null = null;
function materials() {
  if (mats) return mats;
  // hero.glb ships without UVs, so its armour uses flat PBR values instead of tiled maps
  mats = {
    armor: new THREE.MeshStandardMaterial({ color: 0x8c9099, metalness: 0.7, roughness: 0.4, envMapIntensity: 2.2 }),
    armorDark: new THREE.MeshStandardMaterial({ color: 0x5a524a, metalness: 0.55, roughness: 0.45, envMapIntensity: 2 }),
    cloth: new THREE.MeshStandardMaterial({ color: 0x8e2016, roughness: 0.8, metalness: 0, emissive: 0x160302 }),
    npcArmor: new THREE.MeshStandardMaterial({ color: 0xc09a5a, metalness: 0.65, roughness: 0.38, envMapIntensity: 2.4 }),
    npcCloth: new THREE.MeshStandardMaterial({ color: 0x2c4a36, roughness: 0.85 }),
    demon: new THREE.MeshStandardMaterial({ color: 0x5a1a10, normalMap: tex('leather_red_03_nor'), roughnessMap: tex('leather_red_03_arm'), roughness: 0.75, metalness: 0.05, emissive: 0x2a0500, envMapIntensity: 0.8 }),
    ash: new THREE.MeshStandardMaterial({ color: 0x2a2624, normalMap: tex('leather_red_03_nor'), roughness: 0.8, emissive: 0x401000, envMapIntensity: 0.6 }),
  };
  return mats;
}
// Fresnel rim light injected into the standard shader so silhouettes read against the dark ground
const RIM: Record<Kind, [number, number]> = { hero: [0x9fb8ff, 0.9], npc: [0xffd08a, 0.6], thrall: [0xbfd0ff, 0.55], brute: [0xff6a3a, 0.6], husk: [0x9cff7a, 0.5], ashspawn: [0xff4a1a, 0.8], warden: [0xff3a10, 1.1] };
function addRim(mat: THREE.Material, color: number, k: number) {
  const m = mat as THREE.MeshStandardMaterial; if (m.userData.rim) return; m.userData.rim = true;
  const col = new THREE.Color(color).multiplyScalar(k);
  m.onBeforeCompile = sh => {
    sh.uniforms.rimColor = { value: col };
    sh.fragmentShader = 'uniform vec3 rimColor;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float rimF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6); totalEmissiveRadiance += rimColor * rimF; }`);
  };
  m.customProgramCacheKey = () => 'rim'; m.needsUpdate = true;
}
export class Actor {
  root = new THREE.Group(); model: THREE.Object3D; mixer: THREE.AnimationMixer; clips: Record<string, THREE.AnimationClip>;
  actions: Record<string, THREE.AnimationAction> = {}; cur = ''; lockUntil = 0; bones: Record<string, THREE.Bone> = {};
  constructor(public kind: Kind) {
    const mname = MODEL[kind]; const src = A.gltf[mname].scene;
    this.model = SkeletonUtils.clone(src); this.model.scale.setScalar(SCALE[kind]);
    const M = materials();
    this.model.traverse(o => {
      const m = o as THREE.SkinnedMesh; if ((o as any).isBone) this.bones[o.name] = o as THREE.Bone;
      if (!m.isMesh) return; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      const nm = ((m.material as THREE.Material).name || '').toLowerCase();
      if (mname === 'hero') {
        if (kind === 'npc') m.material = /^plane/.test(m.name.toLowerCase()) ? M.npcCloth : M.npcArmor;
        else { const mn = m.name.toLowerCase(); m.material = /^plane/.test(mn) ? M.cloth : /pm3d|sphere|cylinder|cone|extract2_/.test(mn) ? M.armorDark : M.armor; }
      } else if (mname === 'demon') {
        if (m.name.toLowerCase().includes('ball')) { m.visible = false; return; }
        m.material = kind === 'ashspawn' ? M.ash : M.demon;
      } else {
        const mm = (m.material as THREE.MeshStandardMaterial).clone(); mm.roughness = 0.78; mm.metalness = 0.0; mm.envMapIntensity = 0.7;
        if (kind === 'husk') { mm.color = new THREE.Color(0x8fa07a); }
        if (kind === 'thrall') { mm.color = new THREE.Color(0xd8ccb4); mm.roughness = 0.6; }
        m.material = mm;
      }
    });
    const [rc, rk] = RIM[kind]; const done = new Set<THREE.Material>();
    this.model.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const mats = Array.isArray(m.material) ? m.material : [m.material];
      m.material = Array.isArray(m.material) ? mats.map(x => { const c = x.userData.rimFor === kind ? x : (done.has(x) ? x : x.clone()); return c; }) : m.material;
      for (const x of (Array.isArray(m.material) ? m.material : [m.material])) { if (!x.userData.rim) { x.userData.rimFor = kind; addRim(x, rc, rk); } done.add(x); } });
    this.root.add(this.model);
    this.mixer = new THREE.AnimationMixer(this.model); this.clips = clipsFor(mname);
  }
  has(n: string) { return !!this.clips[n]; }
  play(name: string, o: { once?: boolean; fade?: number; speed?: number; lock?: number; now?: number } = {}) {
    const c = this.clips[name]; if (!c) return 0;
    if (this.cur === name && !o.once) { if (o.speed) this.actions[name].timeScale = o.speed; return c.duration; }
    let a = this.actions[name]; if (!a) a = this.actions[name] = this.mixer.clipAction(c);
    a.reset(); a.enabled = true; a.setEffectiveWeight(1); a.timeScale = o.speed ?? 1;
    a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = !!o.once;
    const prev = this.actions[this.cur]; if (prev && prev !== a) a.crossFadeFrom(prev, o.fade ?? 0.18, false);
    a.play(); this.cur = name; return c.duration / (o.speed ?? 1);
  }
  update(dt: number) { this.mixer.update(dt); }
}
export function attachProp(actor: Actor, model: string, bone: string, s: number, pos: [number, number, number], rot: [number, number, number]) {
  const b = actor.bones[bone]; if (!b) return null; const o = A.gltf[model].scene.clone(true);
  o.traverse(c => { const m = c as THREE.Mesh; if (m.isMesh) m.castShadow = true; });
  // bones may carry scale; compensate so props keep world size
  const ws = new THREE.Vector3(); b.updateWorldMatrix(true, false); b.getWorldScale(ws);
  o.scale.setScalar(s / ws.x); o.position.set(...pos).multiplyScalar(1 / ws.x); o.rotation.set(...rot); b.add(o); return o;
}
