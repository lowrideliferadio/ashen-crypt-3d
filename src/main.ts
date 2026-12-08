import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import './style.css';
import { A, loadAll } from './assets';
import { buildTerrain, buildWorld, heightAt, resolve, WORLD, ZONES, TOWN, CRYPT, GRAVES, RUINS } from './world';
import { Actor, type Kind } from './actors';
import { Particles } from './fx';
import { Inventory, makeItem, makeUnique, QCOLOR, setUid, BASES, type Item, type Slot } from './items';
import { TREE, entry, NPC, type QuestState } from './dialogue';
import { UI } from './ui';

// ---------------- renderer / scene ----------------
const isTouch = matchMedia('(pointer: coarse)').matches;
const params = new URLSearchParams(location.search);
type Q = 'low' | 'medium' | 'high';
let quality: Q = (params.get('q') as Q) || (localStorage.getItem('ashen3d.q') as Q) || (isTouch ? 'medium' : 'high');
const canvas = document.createElement('canvas'); canvas.id = 'gl'; document.getElementById('app')!.appendChild(canvas);
const ui0 = document.createElement('div'); ui0.id = 'ui'; document.body.appendChild(ui0);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = quality !== 'low'; renderer.shadowMap.type = quality === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
const scene = new THREE.Scene();
const FOG = new THREE.Color(0x0b1120); scene.background = FOG; scene.fog = new THREE.FogExp2(FOG, 0.017);
const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 260);
const hemi = new THREE.HemisphereLight(0x5a70b0, 0x1c1610, 0.5); scene.add(hemi);
const moon = new THREE.DirectionalLight(0x9fb6ff, 1.6); moon.castShadow = true; moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.03;
const SH = 26; Object.assign(moon.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 120 }); scene.add(moon, moon.target);
const heroRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffc670, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false })); heroRing.renderOrder = 2; scene.add(heroRing);
const camFill = new THREE.DirectionalLight(0x8496d0, 0.55); scene.add(camFill, camFill.target);
const heroLight = new THREE.PointLight(0xffdcb0, 45, 14, 1.5); scene.add(heroLight);
const LIGHTS: THREE.PointLight[] = []; for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xff8a3a, 0, 16, 2); scene.add(l); LIGHTS.push(l); }
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.4, 0.92); composer.addPass(bloom);
composer.addPass(new OutputPass());
function applyQuality() {
  const dpr = Math.min(window.devicePixelRatio, quality === 'high' ? 1.5 : quality === 'medium' ? 1.25 : 1);
  renderer.setPixelRatio(dpr); composer.setPixelRatio(dpr);
  const want = quality !== 'low';
  if (renderer.shadowMap.enabled !== want) { renderer.shadowMap.enabled = want; scene.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => x.needsUpdate = true); }); }
  const ms = quality === 'high' ? 2048 : 1024; if (moon.shadow.mapSize.x !== ms) { moon.shadow.mapSize.set(ms, ms); moon.shadow.map?.dispose(); (moon.shadow as any).map = null; }
  bloom.enabled = quality !== 'low'; localStorage.setItem('ashen3d.q', quality); resize();
}
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); composer.setSize(w, h);
  bloom.resolution.set(w / 2, h / 2); camera.aspect = w / h; camera.fov = w < h ? 52 : 38; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

// ---------------- game state ----------------
const ui = new UI();
const inv = new Inventory();
const P = { lvl: 1, xp: 0, hp: 120, mhp: 120, mp: 60, mmp: 60, regenT: 0, potT: 0, dead: false };
const quest: QuestState = { stage: 0, kills: 0, need: 10, persuaded: false, sarcastic: 0, rewarded: false, bossDead: false };
let hero!: Actor, npc!: Actor, fx!: Particles, terrain!: THREE.Mesh;
const heroPos = new THREE.Vector3(); let heroYaw = 0;
type Enemy = { a: Actor; kind: Kind; name: string; hp: number; mhp: number; dmg: [number, number]; speed: number; range: number; aggro: number; xp: number; ranged?: boolean; boss?: boolean;
  pos: THREE.Vector3; home: THREE.Vector3; yaw: number; state: 'idle' | 'chase' | 'attack' | 'hit' | 'dead' | 'rise'; t: number; cd: number; hitDone: boolean; deadT: number; bar?: HTMLElement; wander: THREE.Vector3; radius: number };
const enemies: Enemy[] = [];
type Proj = { p: THREE.Vector3; v: THREE.Vector3; life: number; dmg: number; enemy: boolean; color: number; r: number };
const projs: Proj[] = [];
type Drop = { item?: Item; gold?: number; potion?: 'hp' | 'mp'; obj: THREE.Object3D; pos: THREE.Vector3; label: HTMLElement; beam?: THREE.Mesh };
const drops: Drop[] = [];
const STATS: Record<string, { name: string; hp: number; dmg: [number, number]; speed: number; range: number; aggro: number; xp: number; ranged?: boolean; boss?: boolean; radius: number }> = {
  thrall: { name: 'Bone Thrall', hp: 34, dmg: [4, 7], speed: 3.4, range: 1.9, aggro: 13, xp: 14, radius: 0.5 },
  brute: { name: 'Crypt Fiend', hp: 85, dmg: [9, 14], speed: 3.2, range: 2.1, aggro: 14, xp: 30, radius: 0.6 },
  husk: { name: 'Rotting Husk', hp: 52, dmg: [6, 10], speed: 1.9, range: 1.9, aggro: 12, xp: 20, radius: 0.55 },
  ashspawn: { name: 'Ashspawn', hp: 38, dmg: [7, 11], speed: 3.0, range: 9, aggro: 16, xp: 24, ranged: true, radius: 0.6 },
  warden: { name: 'Vharzul, the Bell-Warden', hp: 1100, dmg: [16, 26], speed: 3.0, range: 3.6, aggro: 20, xp: 450, boss: true, radius: 1.5 },
};
const PACKS: [Kind, number, number, number][] = [ // kind, x, z, count
  ['thrall', -66, 64, 3], ['thrall', -48, 46, 4], ['husk', -30, 26, 3], ['thrall', -58, 30, 3], ['brute', -20, 40, 1],
  ['husk', -92, -16, 4], ['brute', -106, -46, 2], ['thrall', -84, -34, 4], ['husk', -118, -62, 3],
  ['thrall', 6, -14, 4], ['brute', 24, 6, 1], ['thrall', 26, -10, 3],
  ['ashspawn', 66, 22, 2], ['thrall', 90, 16, 4], ['ashspawn', 112, 6, 3], ['brute', 128, -4, 2],
  ['husk', 40, -40, 3], ['thrall', 58, -66, 4], ['husk', 72, -80, 4], ['brute', 64, -84, 2], ['thrall', 80, -70, 3],
  ['ashspawn', 96, -104, 2], ['warden', 104, -112, 1],
];
type Spawn = { kind: Kind; x: number; z: number; n: number; spawned: boolean; id: number };
const spawns: Spawn[] = PACKS.map((p, i) => ({ kind: p[0], x: p[1], z: p[2], n: p[3], spawned: false, id: i }));

// ---------------- save / load ----------------
const SAVE = 'ashen3d.save.v1';
const openedChests = new Set<string>();
function save(silent = false) {
  const d = { v: 1, pos: [heroPos.x, heroPos.z], P: { lvl: P.lvl, xp: P.xp, hp: P.hp, mp: P.mp }, inv: { bag: inv.bag, eq: inv.eq, gold: inv.gold, hp: inv.hp, mp: inv.mp }, quest, chests: [...openedChests] };
  localStorage.setItem(SAVE, JSON.stringify(d)); if (!silent) ui.toast('Game saved');
}
function load(): boolean {
  const s = localStorage.getItem(SAVE); if (!s) return false;
  try {
    const d = JSON.parse(s); heroPos.set(d.pos[0], 0, d.pos[1]); Object.assign(P, d.P); P.mhp = 120 + (P.lvl - 1) * 20; P.mmp = 60 + (P.lvl - 1) * 8;
    inv.bag = d.inv.bag; inv.eq = d.inv.eq; inv.gold = d.inv.gold; inv.hp = d.inv.hp; inv.mp = d.inv.mp; Object.assign(quest, d.quest);
    let mx = 0; for (const it of [...inv.bag, ...Object.values(inv.eq)]) if (it) mx = Math.max(mx, it.uid); setUid(mx + 1);
    for (const c of d.chests || []) openedChests.add(c);
    return true;
  } catch { return false; }
}

// ---------------- derived stats ----------------
function weaponDmg(): [number, number] { const w = inv.eq.weapon; const b: [number, number] = w?.dmg ? [w.dmg[0], w.dmg[1]] : [4, 9]; const pct = 1 + inv.stat('dmgPct') / 100; return [Math.round((b[0] + P.lvl) * pct), Math.round((b[1] + P.lvl * 1.5 + inv.stat('dmgFlat')) * pct)]; }
function defense() { let d = 0; for (const it of Object.values(inv.eq)) if (it?.def) d += it.def; return Math.round(d * (1 + inv.stat('defPct') / 100)); }
function recalc() { P.mhp = 120 + (P.lvl - 1) * 20 + inv.stat('life'); P.mmp = 60 + (P.lvl - 1) * 8 + inv.stat('mana'); P.hp = Math.min(P.hp, P.mhp); P.mp = Math.min(P.mp, P.mmp); }
const xpNeed = (l: number) => Math.round(120 * Math.pow(1.55, l - 1));

// ---------------- icons rendered from the real 3D models ----------------
function renderIcons() {
  const rt = new THREE.WebGLRenderTarget(160, 160, { colorSpace: THREE.SRGBColorSpace } as any); const s = new THREE.Scene(); s.environment = A.env;
  s.add(new THREE.HemisphereLight(0xfff0dd, 0x202030, 1.6)); const k = new THREE.DirectionalLight(0xffffff, 3); k.position.set(2, 3, 4); s.add(k);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 100); const buf = new Uint8Array(160 * 160 * 4);
  const shoot = (obj: THREE.Object3D, key: string, yaw = 0.6, tilt = 0.25, focus?: (b: THREE.Box3) => THREE.Box3) => {
    s.add(obj); obj.rotation.y = yaw; obj.updateMatrixWorld(true);
    let b = new THREE.Box3().setFromObject(obj); if (focus) b = focus(b); const c = b.getCenter(new THREE.Vector3()); const sz = b.getSize(new THREE.Vector3()).length();
    cam.position.set(c.x, c.y + sz * tilt, c.z + sz * 1.55); cam.lookAt(c);
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; renderer.render(s, cam); renderer.toneMapping = tm;
    renderer.readRenderTargetPixels(rt, 0, 0, 160, 160, buf); renderer.setRenderTarget(null);
    const cv = document.createElement('canvas'); cv.width = cv.height = 160; const g = cv.getContext('2d')!; const id = g.createImageData(160, 160);
    for (let y = 0; y < 160; y++) id.data.set(buf.subarray((159 - y) * 640, (160 - y) * 640), y * 640);
    g.putImageData(id, 0, 0); ui.icons[key] = cv.toDataURL(); s.remove(obj);
  };
  shoot(A.gltf['antique_estoc'].scene.clone(), 'estoc', 0, 0, b => b); shoot(A.gltf['ornate_medieval_mace'].scene.clone(), 'mace', 0.3, 0); shoot(A.gltf['kite_shield'].scene.clone(), 'kite', 0.2, 0.1);
  const a1 = new Actor('hero'); a1.play('idle'); a1.update(0.01); shoot(a1.root, 'plate', 0.5, 0.05, b => { const sz = b.getSize(new THREE.Vector3()); return new THREE.Box3(new THREE.Vector3(b.min.x, b.min.y + sz.y * 0.42, b.min.z), new THREE.Vector3(b.max.x, b.min.y + sz.y * 0.82, b.max.z)); });
  shoot(a1.root, 'helm', 0.5, 0.05, b => { const sz = b.getSize(new THREE.Vector3()); return new THREE.Box3(new THREE.Vector3(b.min.x + sz.x * 0.3, b.min.y + sz.y * 0.8, b.min.z), new THREE.Vector3(b.max.x - sz.x * 0.3, b.max.y, b.max.z)); });
  const gem = (col: number) => { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 1), new THREE.MeshPhysicalMaterial({ color: col, metalness: 0, roughness: 0.05, transmission: 0.3, emissive: col, emissiveIntensity: 0.35, clearcoat: 1 })); const r = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 12, 40), new THREE.MeshStandardMaterial({ color: 0xd9b56b, metalness: 1, roughness: 0.25 })); r.rotation.x = 1.1; g.add(m, r); return g; };
  shoot(gem(0xb0202a), 'ring', 0, 0.2); shoot(gem(0x2a6aff), 'amulet', 0, 0.2);
  // home-screen icon
  const ic = ui.icons['mace']; if (ic) { /* runtime only */ }
}

// ---------------- spawning ----------------
function spawnPack(s: Spawn) {
  s.spawned = true;
  if (s.kind === 'warden' && quest.bossDead) return;
  for (let i = 0; i < s.n; i++) {
    const st = STATS[s.kind]; const a = new Actor(s.kind);
    const ang = i / s.n * 6.28 + Math.random(); const r = s.n > 1 ? 2 + Math.random() * 2.5 : 0;
    const pos = new THREE.Vector3(s.x + Math.cos(ang) * r, 0, s.z + Math.sin(ang) * r); resolve(pos, st.radius); pos.y = heightAt(pos.x, pos.z);
    const e: Enemy = { a, kind: s.kind, name: st.name, hp: st.hp * (1 + (P.lvl - 1) * 0.12), mhp: st.hp * (1 + (P.lvl - 1) * 0.12), dmg: st.dmg, speed: st.speed, range: st.range, aggro: st.aggro, xp: st.xp, ranged: st.ranged, boss: st.boss,
      pos, home: pos.clone(), yaw: Math.random() * 6.28, state: 'idle', t: 0, cd: 1 + Math.random(), hitDone: false, deadT: 0, wander: pos.clone(), radius: st.radius };
    a.root.position.copy(pos); a.root.rotation.y = e.yaw; a.play('idle'); a.mixer.setTime(Math.random() * 3); scene.add(a.root);
    if (!st.boss) { e.bar = document.createElement('div'); e.bar.className = 'hpbar'; e.bar.innerHTML = '<i></i>'; e.bar.style.display = 'none'; ui.el.labels.appendChild(e.bar); }
    if (st.boss) { e.state = 'idle'; }
    enemies.push(e);
  }
}

// ---------------- combat helpers ----------------
const tmp = new THREE.Vector3();
function damageEnemy(e: Enemy, dmg: number, crit: boolean, fire = 0) {
  if (e.state === 'dead') return;
  const total = Math.round(dmg + fire); e.hp -= total;
  ui.number(String(total), crit ? 'crit' : '', e.pos.x, e.pos.y + (e.boss ? 3.6 : 2.1), e.pos.z);
  const col = e.kind === 'thrall' ? 0xe8dcc0 : e.kind === 'ashspawn' || e.kind === 'warden' ? 0xff6a1a : 0x8a0a06;
  fx.burst(tmp.set(e.pos.x, e.pos.y + 1.2 * (e.boss ? 2 : 1), e.pos.z), crit ? 26 : 14, col, 4, 0.5, 0.22, 1.5, -12);
  if (fire) fx.burst(tmp, 10, 0xff8a2a, 2.5, 0.6, 0.4, 2, 2);
  const leech = inv.stat('leech'); if (leech) P.hp = Math.min(P.mhp, P.hp + total * leech / 100);
  if (e.state === 'idle') e.state = 'chase';
  if (e.hp <= 0) { kill(e); return; }
  if (!e.boss && e.state !== 'attack' && Math.random() < 0.6 && e.a.has('hit')) { e.state = 'hit'; e.t = e.a.play('hit', { once: true, speed: 1.6 }) * 0.8; }
}
function kill(e: Enemy) {
  e.state = 'dead'; e.deadT = 0; e.hp = 0; e.a.play('death', { once: true, fade: 0.1 });
  if (e.bar) e.bar.style.display = 'none';
  gainXp(e.xp);
  if (quest.stage === 1 || quest.stage === 2) { if (quest.stage === 1) { quest.kills++; if (quest.kills >= quest.need) { quest.stage = 2; ui.toast('The camp can breathe. Now find the crypt door.'); } } }
  if (e.boss) {
    quest.bossDead = true; ui.el.boss.style.display = 'none'; ui.banner('Vharzul Falls', 'Somewhere far above, a bell rings once.');
    if (quest.stage >= 1) quest.stage = Math.max(quest.stage, 3); else quest.stage = 3;
    for (let i = 0; i < 5; i++) dropItem(e.pos, makeItem(Math.max(4, P.lvl + 2), 150, i === 0 ? 'rare' : undefined));
    dropGold(e.pos, 120 + Math.floor(Math.random() * 80)); save(true);
  } else {
    const r = Math.random();
    if (r < 0.3) dropItem(e.pos, makeItem(P.lvl + (e.kind === 'brute' ? 2 : 0), inv.stat('mf')));
    else if (r < 0.55) dropGold(e.pos, 3 + Math.floor(Math.random() * 10 * P.lvl));
    else if (r < 0.68) dropPotion(e.pos, Math.random() < 0.65 ? 'hp' : 'mp');
  }
  updateQuestUI();
}
function gainXp(n: number) {
  P.xp += n; while (P.xp >= xpNeed(P.lvl)) { P.xp -= xpNeed(P.lvl); P.lvl++; recalc(); P.hp = P.mhp; P.mp = P.mmp; fx.ring(heroPos, 3, 0xffd27a, 80); fx.burst(tmp.set(heroPos.x, heroPos.y + 1, heroPos.z), 40, 0xffe0a0, 2, 1.2, 0.3, 3, -1); ui.banner(`Level ${P.lvl}`, 'You feel stronger.'); }
  ui.el.lvl.textContent = `Level ${P.lvl}`;
}
function hurtPlayer(d: number) {
  if (P.dead) return; const red = defense() / (defense() + 60); const dmg = Math.max(1, Math.round(d * (1 - red)));
  P.hp -= dmg; ui.number(String(dmg), 'hurt', heroPos.x, heroPos.y + 2.2, heroPos.z);
  fx.burst(tmp.set(heroPos.x, heroPos.y + 1.2, heroPos.z), 10, 0x8a0a06, 3, 0.4, 0.2, 1.2, -12);
  if (P.hp <= 0) { P.hp = 0; P.dead = true; hero.play('death', { once: true }); ui.banner('You Have Died', 'Tap to rise again at Cinderwatch Camp'); }
}

// ---------------- loot ----------------
function dropBase(pos: THREE.Vector3, obj: THREE.Object3D, text: string, color: string, extra: Partial<Drop>) {
  const p = pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2)); p.y = heightAt(p.x, p.z);
  obj.position.copy(p); scene.add(obj);
  const label = document.createElement('div'); label.className = 'lab pe'; label.style.color = color; label.textContent = text; ui.el.labels.appendChild(label);
  const d: Drop = { obj, pos: p, label, ...extra }; label.addEventListener('pointerdown', ev => { ev.stopPropagation(); moveTarget = null; pickTarget = d; });
  drops.push(d); return d;
}
function dropItem(pos: THREE.Vector3, it: Item) {
  const b = BASES.find(x => x.id === it.base)!; let obj: THREE.Object3D;
  if (b.model === 'hero' || b.model === 'gem') { const g = new THREE.Group(); const col = it.quality === 'unique' ? 0xc8a25a : it.quality === 'rare' ? 0xffd84a : it.quality === 'magic' ? 0x6a7cff : 0xcccccc;
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.8, metalness: 0.3, roughness: 0.2 })); m.position.y = 0.3; g.add(m); obj = g; }
  else { const o = A.gltf[b.model].scene.clone(); const sc = b.slot === 'shield' ? 0.8 : 1; o.scale.setScalar(sc); o.rotation.set(Math.PI / 2, 0, Math.random() * 6); o.position.y = 0.06; const g = new THREE.Group(); g.add(o); obj = g; }
  const color = QCOLOR[it.quality];
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.25, 6, 8, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: it.quality === 'normal' ? 0 : 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 3; obj.add(beam);
  if (it.quality !== 'normal') fx.burst(tmp.copy(pos).setY(pos.y + 1), 20, new THREE.Color(color).getHex(), 2, 0.8, 0.25, 2, -2);
  dropBase(pos, obj, it.name, color, { item: it, beam });
}
function dropGold(pos: THREE.Vector3, n: number) {
  const g = new THREE.Group(); const mat = new THREE.MeshStandardMaterial({ color: 0xffc94a, metalness: 1, roughness: 0.25, emissive: 0x3a2400 });
  for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.015, 12), mat); c.position.set((Math.random() - 0.5) * 0.3, 0.02 + i * 0.012, (Math.random() - 0.5) * 0.3); g.add(c); }
  dropBase(pos, g, `${n} Gold`, '#e8e2d4', { gold: n });
}
function dropPotion(pos: THREE.Vector3, k: 'hp' | 'mp') {
  const g = new THREE.Group(); const col = k === 'hp' ? 0xd1201a : 0x2a5aff;
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), new THREE.MeshPhysicalMaterial({ color: col, emissive: col, emissiveIntensity: 0.5, roughness: 0.1, clearcoat: 1 })); b.position.y = 0.12;
  const n = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.1, 8), new THREE.MeshStandardMaterial({ color: 0x8a6a3a })); n.position.y = 0.25; g.add(b, n);
  dropBase(pos, g, k === 'hp' ? 'Healing Potion' : 'Mana Potion', '#e8e2d4', { potion: k });
}
function pickUp(d: Drop) {
  if (d.item) { if (!inv.add(d.item)) { ui.toast('Your bag is full'); return; } ui.toast(`Picked up ${d.item.name}`); }
  if (d.gold) { inv.gold += d.gold; ui.number(`+${d.gold}g`, 'heal', d.pos.x, d.pos.y + 1, d.pos.z); }
  if (d.potion) { if (d.potion === 'hp') inv.hp++; else inv.mp++; }
  scene.remove(d.obj); d.label.remove(); drops.splice(drops.indexOf(d), 1); updatePotions();
}
function updatePotions() { ui.el.potCnt.textContent = String(inv.hp); }

// ---------------- skills ----------------
let attackT = 0, attackHitAt = 0, attackHit = false, castKind: '' | 'atk' | 'bolt' | 'slam' = '', boltCd = 0, slamCd = 0;
let target: Enemy | null = null; let moveTarget: THREE.Vector3 | null = null; let pickTarget: Drop | null = null; let talkTarget = false;
function nearestEnemy(range: number) { let best: Enemy | null = null, bd = range; for (const e of enemies) { if (e.state === 'dead') continue; const d = e.pos.distanceTo(heroPos); if (d < bd) { bd = d; best = e; } } return best; }
function faceTo(p: THREE.Vector3) { heroYaw = Math.atan2(p.x - heroPos.x, p.z - heroPos.z); }
function doAttack() {
  if (P.dead || attackT > 0) return; const e = target && target.state !== 'dead' ? target : nearestEnemy(3.2); if (e) faceTo(e.pos);
  const spd = 1.55 * (1 + inv.stat('speed') / 100); const dur = hero.play('attack', { once: true, speed: spd, fade: 0.08 }); attackT = dur * 0.85; attackHitAt = dur * 0.42; attackHit = false; castKind = 'atk';
}
function doBolt() {
  if (P.dead || attackT > 0 || boltCd > 0) return; if (P.mp < 8) { ui.toast('Not enough mana'); return; }
  P.mp -= 8; boltCd = 0.6; const e = target && target.state !== 'dead' ? target : nearestEnemy(18); if (e) faceTo(e.pos);
  const dur = hero.play('cast', { once: true, speed: 1.1, fade: 0.08 }); attackT = dur; attackHitAt = dur * 0.45; attackHit = false; castKind = 'bolt';
}
function doSlam() {
  if (P.dead || attackT > 0 || slamCd > 0) return; if (P.mp < 14) { ui.toast('Not enough mana'); return; }
  P.mp -= 14; slamCd = 4; const dur = hero.play('attack', { once: true, speed: 1.25, fade: 0.08 }); attackT = dur * 0.9; attackHitAt = dur * 0.45; attackHit = false; castKind = 'slam';
}
function usePotion() { if (inv.hp <= 0 || P.dead) return; inv.hp--; P.potT = 2.2; updatePotions(); fx.burst(tmp.set(heroPos.x, heroPos.y + 1, heroPos.z), 24, 0xff3a2a, 1.5, 0.8, 0.25, 2, -1); }
function resolveSkillHit() {
  const [mn, mx] = weaponDmg(); const roll = () => mn + Math.random() * (mx - mn); const fire = inv.stat('fire');
  const fwd = new THREE.Vector3(Math.sin(heroYaw), 0, Math.cos(heroYaw));
  if (castKind === 'atk') {
    let hit = false;
    for (const e of enemies) { if (e.state === 'dead') continue; tmp.subVectors(e.pos, heroPos); tmp.y = 0; const d = tmp.length(); if (d > 2.6 + e.radius) continue; if (d > 0.5 && tmp.normalize().dot(fwd) < 0.2) continue; const c = Math.random() < 0.12; damageEnemy(e, roll() * (c ? 2 : 1), c, fire); hit = true; }
    fx.burst(tmp.copy(heroPos).addScaledVector(fwd, 1.4).setY(heroPos.y + 1.1), hit ? 12 : 5, 0xfff0c0, 3, 0.25, 0.15, 1, -6);
  } else if (castKind === 'bolt') {
    const start = heroPos.clone().addScaledVector(fwd, 0.9); start.y += 1.4; let dir = fwd.clone();
    const t = target && target.state !== 'dead' ? target : nearestEnemy(18); if (t) dir = new THREE.Vector3(t.pos.x - start.x, t.pos.y + 1.1 - start.y, t.pos.z - start.z).normalize();
    projs.push({ p: start, v: dir.multiplyScalar(17), life: 1.4, dmg: roll() * 1.35 + 6 + fire, enemy: false, color: 0xff7a1a, r: 0.6 });
  } else if (castKind === 'slam') {
    fx.ring(heroPos, 3.2, 0xffb35a, 90); fx.burst(tmp.set(heroPos.x, heroPos.y + 0.2, heroPos.z), 40, 0xc8b090, 6, 0.7, 0.35, 1.5, -9); shake = 0.35; flash = { p: heroPos.clone().setY(heroPos.y + 1), t: 0.25, c: 0xffb35a };
    for (const e of enemies) { if (e.state === 'dead') continue; const d = e.pos.distanceTo(heroPos); if (d < 5.2 + e.radius) { damageEnemy(e, roll() * 1.7, false, fire); if (!e.boss && e.hp > 0) { tmp.subVectors(e.pos, heroPos).setY(0).normalize(); e.pos.addScaledVector(tmp, 1.6); } } }
  }
}
let shake = 0; let flash: { p: THREE.Vector3; t: number; c: number } | null = null;

// ---------------- dialogue ----------------
let dlgNode = '';
function openDialogue() { if (P.dead) return; dlgNode = entry(quest); showNode(); npc.play('talk', { fade: 0.3 }); }
function showNode() {
  const n = TREE[dlgNode]; const text = typeof n.text === 'function' ? n.text(quest) : n.text; const choices = n.choices.filter(c => !c.if || c.if(quest));
  ui.dialogue(NPC.name, NPC.title, text, choices, i => {
    const c = choices[i];
    if (c.check) { const ok = Math.random() * 100 < c.check + quest.sarcastic * 5; if (!ok) { dlgNode = 'persuade_fail'; showNode(); return; } }
    c.act?.(quest, api);
    if (c.end) { ui.show('dlg', false); npc.play('rest', { fade: 0.4 }); updateQuestUI(); return; }
    if (c.next) { dlgNode = c.next; showNode(); }
  });
}
const api = {
  giveGold: (n: number) => { inv.gold += n; ui.toast(`+${n} gold`); },
  giveItem: (k: 'unique' | 'rare' | 'potions') => { if (k === 'potions') { inv.hp += 3; inv.mp += 2; updatePotions(); ui.toast('Received 3 healing and 2 mana potions'); } else { const it = k === 'unique' ? makeUnique('bellbreaker') : makeItem(P.lvl + 2, 0, 'rare'); inv.add(it); ui.toast(`Received ${it.name}`); } },
  heal: () => { P.hp = P.mhp; P.mp = P.mmp; },
  toast: (t: string) => ui.toast(t), save: () => save(true),
};
function updateQuestUI() {
  const s = quest.stage;
  const line = s === 0 ? 'Speak with Ysolde by the fire in Cinderwatch Camp.' : s === 1 ? `Slay the restless dead: ${quest.kills}/${quest.need}${quest.bossDead ? '' : ' · then find the crypt door'}` : s === 2 ? (quest.bossDead ? 'Return to Ysolde.' : 'Defeat the warden at the Crypt of the Bell-King.') : s === 3 ? 'Return to Ysolde in Cinderwatch Camp.' : 'Quest complete. The bells ring again.';
  if (s === 2 && quest.bossDead) quest.stage = 3;
  ui.quest('The Silent Bells', line);
}

// ---------------- input ----------------
const joy = { on: false, id: -1, sx: 0, sy: 0, x: 0, y: 0 };
const keys = new Set<string>();
const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
function screenOf(p: THREE.Vector3) { tmp.copy(p).project(camera); return [(tmp.x + 1) / 2 * innerWidth, (1 - tmp.y) / 2 * innerHeight, tmp.z < 1] as [number, number, boolean]; }
function tapWorld(x: number, y: number) {
  if (P.dead) { respawn(); return; }
  // enemies first (screen-space pick, generous on touch)
  let best: Enemy | null = null, bd = isTouch ? 60 : 40;
  for (const e of enemies) { if (e.state === 'dead') continue; const [sx, sy, v] = screenOf(tmp.set(e.pos.x, e.pos.y + (e.boss ? 1.8 : 1), e.pos.z)); if (!v) continue; const d = Math.hypot(sx - x, sy - y); if (d < bd) { bd = d; best = e; } }
  if (best) { target = best; moveTarget = null; pickTarget = null; talkTarget = false; return; }
  const [nx, ny] = screenOf(tmp.set(npc.root.position.x, npc.root.position.y + 1, npc.root.position.z)); if (Math.hypot(nx - x, ny - y) < 60) { talkTarget = true; target = null; moveTarget = null; return; }
  for (const c of WORLD.chests) { if (c.opened) continue; const [cx, cy] = screenOf(tmp.set(c.x, heightAt(c.x, c.z) + 0.4, c.z)); if (Math.hypot(cx - x, cy - y) < 50) { moveTarget = new THREE.Vector3(c.x, 0, c.z); target = null; chestTarget = c; return; } }
  ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObject(terrain, false)[0]; if (hit) { moveTarget = hit.point.clone(); target = null; pickTarget = null; talkTarget = false; fx.burst(tmp.copy(hit.point).setY(hit.point.y + 0.1), 8, 0xf0d79a, 1.5, 0.3, 0.15, 0.3, 0); }
}
let chestTarget: (typeof WORLD.chests)[number] | null = null;
function setupInput() {
  const downAt = new Map<number, { x: number; y: number; t: number; joy: boolean }>();
  canvas.addEventListener('pointerdown', e => {
    if (ui.isOpen('dlg') || ui.isOpen('inv') || ui.isOpen('menu')) { return; }
    const useJoy = e.pointerType === 'touch' && e.clientX < innerWidth * 0.5 && e.clientY > innerHeight * 0.3 && !joy.on;
    downAt.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), joy: useJoy });
    if (useJoy) { joy.on = true; joy.id = e.pointerId; joy.sx = e.clientX; joy.sy = e.clientY; joy.x = 0; joy.y = 0; Object.assign(ui.el.joy.style, { display: 'block', left: e.clientX + 'px', top: e.clientY + 'px' }); }
    else if (e.pointerType === 'mouse') tapWorld(e.clientX, e.clientY);
  });
  addEventListener('pointermove', e => {
    if (joy.on && e.pointerId === joy.id) { let dx = e.clientX - joy.sx, dy = e.clientY - joy.sy; const l = Math.hypot(dx, dy), m = 50; if (l > m) { dx *= m / l; dy *= m / l; } joy.x = dx / m; joy.y = dy / m; (ui.el.joy.firstElementChild as HTMLElement).style.transform = `translate(${dx}px,${dy}px)`; if (l > 8) { moveTarget = null; target = null; talkTarget = false; } }
    else if (e.pointerType === 'mouse' && (e.buttons & 1) && !ui.isOpen('dlg')) { const hit = (() => { ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); return ray.intersectObject(terrain, false)[0]; })(); if (hit && !target) moveTarget = hit.point.clone(); }
  });
  const up = (e: PointerEvent) => {
    const d = downAt.get(e.pointerId); downAt.delete(e.pointerId);
    if (joy.on && e.pointerId === joy.id) { joy.on = false; joy.x = joy.y = 0; ui.el.joy.style.display = 'none'; (ui.el.joy.firstElementChild as HTMLElement).style.transform = ''; if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 10 && performance.now() - d.t < 300) tapWorld(e.clientX, e.clientY); return; }
    if (d && e.pointerType !== 'mouse' && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 14) tapWorld(e.clientX, e.clientY);
  };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { zoom = Math.min(1.45, Math.max(0.55, zoom * (e.deltaY > 0 ? 1.08 : 0.92))); }, { passive: true });
  // pinch zoom (two fingers on the right side)
  let pinch = 0; canvas.addEventListener('touchmove', e => { if (e.touches.length === 2 && !joy.on) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (pinch) zoom = Math.min(1.45, Math.max(0.55, zoom * pinch / d)); pinch = d; } }, { passive: true }); canvas.addEventListener('touchend', () => pinch = 0);
  const btn = (el: HTMLElement, f: () => void) => el.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); f(); });
  btn(ui.el.sAtk, () => { if (nearNpc()) { openDialogue(); return; } doAttack(); }); btn(ui.el.sBolt, doBolt); btn(ui.el.sSlam, doSlam); btn(ui.el.sPot, usePotion);
  btn(ui.el.bInv, () => toggleInv()); btn(ui.el.bMenu, () => { ui.show('menu', !ui.isOpen('menu')); ui.el.mQual.textContent = 'Quality: ' + quality; });
  ui.el.mSave.onclick = () => { save(); ui.show('menu', false); }; ui.el.mLoad.onclick = () => { if (load()) { recalc(); placeHero(); ui.toast('Game loaded'); updateQuestUI(); updatePotions(); } else ui.toast('No save found'); ui.show('menu', false); };
  ui.el.mTown.onclick = () => { heroPos.set(TOWN.x + 6, 0, TOWN.y + 4); placeHero(); ui.show('menu', false); };
  ui.el.mQual.onclick = () => { quality = quality === 'high' ? 'low' : quality === 'low' ? 'medium' : 'high'; applyQuality(); ui.el.mQual.textContent = 'Quality: ' + quality; };
  ui.el.mFull.onclick = () => { const d = document.documentElement as any; (d.requestFullscreen || d.webkitRequestFullscreen)?.call(d)?.catch?.(() => ui.toast('On iPhone: Share ▸ Add to Home Screen for fullscreen')); if (!(d.requestFullscreen || d.webkitRequestFullscreen)) ui.toast('On iPhone: Share ▸ Add to Home Screen for fullscreen'); };
  ui.el.mNew.onclick = () => { if (confirm('Start a new game? Your save will be erased.')) { localStorage.removeItem(SAVE); location.reload(); } };
  addEventListener('keydown', e => {
    const k = e.key.toLowerCase(); keys.add(k);
    if (ui.isOpen('dlg')) { const m: Record<string, string> = { w: 'up', a: 'left', d: 'right', s: 'down', '1': 'up', '2': 'left', '3': 'right', '4': 'down' }; const dir = m[k]; if (dir) (ui.el.dlg.querySelector('.wheel .' + dir) as HTMLButtonElement)?.click(); return; }
    if (k === '1') doBolt(); if (k === '2') doSlam(); if (k === 'q') usePotion(); if (k === 'i') toggleInv(); if (k === ' ') doAttack(); if (k === 'e' && nearNpc()) openDialogue(); if (k === 'escape') { ui.show('inv', false); ui.show('menu', false); }
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
}
function toggleInv() { const on = !ui.isOpen('inv'); ui.show('inv', on); if (on) renderInv(); }
function renderInv() {
  const [mn, mx] = weaponDmg();
  ui.renderInv(inv, `<span>Damage <b>${mn}-${mx}</b></span><span>Defense <b>${defense()}</b></span><span>Life <b>${P.mhp}</b></span><span>Mana <b>${P.mmp}</b></span><span>Gold <b>${inv.gold}</b></span>`, {
    equip: i => { inv.equip(i); recalc(); }, unequip: s => { inv.unequip(s as Slot); recalc(); },
    drop: i => { const it = inv.bag[i]; if (it) { inv.bag[i] = null; dropItem(heroPos, it); } }, rerender: () => renderInv(),
  });
}
const nearNpc = () => npc && npc.root.position.distanceTo(heroPos) < 3.6;
function respawn() { P.dead = false; P.hp = P.mhp; P.mp = P.mmp; heroPos.set(TOWN.x + 6, 0, TOWN.y + 4); placeHero(); hero.play('idle'); ui.banner('Cinderwatch Camp', 'The fire still burns.'); }
function placeHero() { heroPos.y = heightAt(heroPos.x, heroPos.z); hero.root.position.copy(heroPos); camPos.copy(heroPos); }

// ---------------- main loop ----------------
let zoom = 0.7; const camPos = new THREE.Vector3(); let curZone = ''; let saveT = 0; const clock = new THREE.Clock(); let time = 0;
const lightCands: { p: THREE.Vector3; c: number; power: number; flick: number }[] = [];
function frame() {
  const dt = Math.min(0.05, clock.getDelta()); time += dt;
  // ---- hero movement ----
  let mv = new THREE.Vector3(); const camYaw = 0.5;
  if (!P.dead && !ui.isOpen('dlg')) {
    let ix = joy.x, iy = joy.y; if (keys.has('w') || keys.has('arrowup')) iy -= 1; if (keys.has('s') || keys.has('arrowdown')) iy += 1; if (keys.has('a') || keys.has('arrowleft')) ix -= 1; if (keys.has('d') || keys.has('arrowright')) ix += 1;
    if (ix || iy) { mv.set(ix, 0, iy); if (mv.length() > 1) mv.normalize(); mv.applyAxisAngle(new THREE.Vector3(0, 1, 0), camYaw); }
    else if (target && target.state !== 'dead') { const d = target.pos.distanceTo(heroPos); if (d > 2.2 + target.radius) mv.subVectors(target.pos, heroPos).setY(0).normalize(); else { faceTo(target.pos); doAttack(); } }
    else if (talkTarget) { if (nearNpc()) { talkTarget = false; openDialogue(); } else mv.subVectors(npc.root.position, heroPos).setY(0).normalize(); }
    else if (pickTarget) { if (!drops.includes(pickTarget)) pickTarget = null; else if (pickTarget.pos.distanceTo(heroPos) < 1.4) { pickUp(pickTarget); pickTarget = null; } else mv.subVectors(pickTarget.pos, heroPos).setY(0).normalize(); }
    else if (moveTarget) { tmp.subVectors(moveTarget, heroPos).setY(0); if (tmp.length() < 0.4) { moveTarget = null; if (chestTarget) chestTarget = null; } else mv.copy(tmp.normalize()); }
  }
  if (target && target.state === 'dead') target = null;
  attackT -= dt; boltCd -= dt; slamCd -= dt;
  if (attackT > 0) { if (!attackHit && (attackHitAt -= dt) <= 0) { attackHit = true; resolveSkillHit(); } mv.set(0, 0, 0); }
  else if (castKind) { castKind = ''; }
  const speed = 5.4; const moving = mv.lengthSq() > 0.01;
  if (moving) { heroPos.addScaledVector(mv, speed * dt * Math.min(1, mv.length() * 1.3)); heroYaw = THREE.MathUtils.lerp(heroYaw, heroYaw + angleDiff(heroYaw, Math.atan2(mv.x, mv.z)), Math.min(1, dt * 14)); }
  resolve(heroPos, 0.45); for (const e of enemies) if (e.state !== 'dead') { tmp.subVectors(heroPos, e.pos).setY(0); const d = tmp.length(), m = 0.45 + e.radius; if (d < m && d > 1e-3) heroPos.addScaledVector(tmp.normalize(), m - d); }
  heroPos.y = heightAt(heroPos.x, heroPos.z); hero.root.position.copy(heroPos); hero.root.rotation.y = heroYaw;
  if (!P.dead && attackT <= 0) hero.play(moving ? 'run' : 'idle', { speed: moving ? 1.25 : 1, fade: 0.2 });
  hero.update(dt); heroRing.position.set(heroPos.x, heroPos.y + 0.06, heroPos.z); (heroRing.material as THREE.MeshBasicMaterial).opacity = 0.28 + Math.sin(time * 3) * 0.06; heroLight.position.set(heroPos.x + 1.2, heroPos.y + 3.2, heroPos.z + 2.2);
  // chests
  for (const c of WORLD.chests) if (!c.opened && Math.hypot(c.x - heroPos.x, c.z - heroPos.z) < 2.0 && (chestTarget === c || true)) openChest(c);
  // auto pickup of gold/potions when walking over them
  for (const d of [...drops]) if (!d.item && d.pos.distanceTo(heroPos) < 1.1) pickUp(d);
  // regen / potions
  P.regenT += dt; if (P.regenT > 1) { P.regenT = 0; if (!P.dead) { P.mp = Math.min(P.mmp, P.mp + 1.2 + P.lvl * 0.2); P.hp = Math.min(P.mhp, P.hp + inv.stat('regen') + (Math.hypot(heroPos.x - TOWN.x, heroPos.z - TOWN.y) < 26 ? 6 : 0)); } }
  if (P.potT > 0) { P.potT -= dt; P.hp = Math.min(P.mhp, P.hp + P.mhp * 0.45 * dt / 2.2); }
  // ---- enemies ----
  for (const s of spawns) if (!s.spawned && Math.hypot(s.x - heroPos.x, s.z - heroPos.z) < 58) spawnPack(s);
  for (const e of [...enemies]) updateEnemy(e, dt);
  // ---- projectiles ----
  for (const p of [...projs]) {
    p.life -= dt; p.p.addScaledVector(p.v, dt); fx.flame(p.p, p.color, 1.1); if (Math.random() < 0.5) fx.emit(p.p.x, p.p.y, p.p.z, 0, 0, 0, 0.25, 0.9, new THREE.Color(0xffd27a), -1, 0);
    let hit = p.life <= 0 || p.p.y < heightAt(p.p.x, p.p.z) + 0.1;
    if (!p.enemy) for (const e of enemies) { if (e.state === 'dead') continue; if (Math.hypot(e.pos.x - p.p.x, e.pos.z - p.p.z) < e.radius + 0.6 && p.p.y < e.pos.y + (e.boss ? 4 : 2.2)) { damageEnemy(e, p.dmg, false, 0); hit = true; break; } }
    else if (Math.hypot(heroPos.x - p.p.x, heroPos.z - p.p.z) < 0.8 && p.p.y < heroPos.y + 2.2) { hurtPlayer(p.dmg); hit = true; }
    if (hit) { fx.burst(p.p, 30, p.color, 4, 0.5, 0.35, 2, -4); flash = { p: p.p.clone(), t: 0.2, c: p.color }; projs.splice(projs.indexOf(p), 1); }
  }
  // ---- drops bob ----
  for (const d of drops) { if (d.beam) (d.beam.material as THREE.MeshBasicMaterial).opacity = (d.item?.quality === 'normal' ? 0 : 0.25 + Math.sin(time * 3) * 0.08); }
  // ---- NPC ----
  if (npc) { npc.update(dt); const dn = npc.root.position.distanceTo(heroPos); if (dn < 9) npc.root.rotation.y = THREE.MathUtils.lerp(npc.root.rotation.y, npc.root.rotation.y + angleDiff(npc.root.rotation.y, Math.atan2(heroPos.x - npc.root.position.x, heroPos.z - npc.root.position.z)), dt * 3); }
  // ---- zones ----
  let z = ''; for (const zz of ZONES) if (Math.hypot(heroPos.x - zz.x, heroPos.z - zz.z) < zz.r) { z = zz.name; ui.el.banner.dataset.sub = zz.sub || ''; break; }
  if (z && z !== curZone) { curZone = z; const zz = ZONES.find(q => q.name === z)!; ui.banner(z, zz.sub); }
  // ---- camera ----
  camPos.lerp(heroPos, Math.min(1, dt * 6));
  const portrait = innerWidth < innerHeight; const dist = (portrait ? 21 : 18) * zoom; const pitch = portrait ? 0.9 : 0.8; const wantFov = portrait ? 46 : 50; if (camera.fov !== wantFov) { camera.fov = wantFov; camera.updateProjectionMatrix(); }
  const off = new THREE.Vector3(Math.sin(camYaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(camYaw) * Math.cos(pitch)).multiplyScalar(dist);
  camera.position.copy(camPos).add(off); if (shake > 0) { shake -= dt; camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; }
  camera.lookAt(camPos.x - Math.sin(camYaw) * 1.5, camPos.y + 1.0, camPos.z - Math.cos(camYaw) * 1.5);
  camFill.position.copy(camera.position); camFill.target.position.copy(camPos); moon.position.set(camPos.x - 22, camPos.y + 40, camPos.z - 14); moon.target.position.copy(camPos);
  // ---- lights: assign the pool to the nearest/brightest sources ----
  lightCands.length = 0;
  for (const t of WORLD.torches) { const d = Math.hypot(t.pos.x - camPos.x, t.pos.z - camPos.z); if (d < 40) lightCands.push({ p: t.pos, c: t.color, power: t.power / (1 + d * 0.06), flick: t.flame ? 1 : 0.3 }); if (t.flame && d < 45 && Math.random() < (quality === 'low' ? 0.35 : 0.8)) fx.flame(t.pos, t.color, t.power > 1.5 ? 1.8 : 1); }
  for (const p of projs) lightCands.push({ p: p.p, c: p.color, power: 3, flick: 0.5 });
  if (flash) { flash.t -= dt; if (flash.t > 0) lightCands.push({ p: flash.p, c: flash.c, power: 6, flick: 0 }); else flash = null; }
  lightCands.sort((a, b) => b.power - a.power);
  LIGHTS.forEach((l, i) => { const c = lightCands[i]; if (!c) { l.intensity = 0; return; } l.position.copy(c.p); l.color.setHex(c.c); const base = 22 * Math.min(3, c.power * (1 + 0.06 * 20)); l.intensity = base * (1 + c.flick * (Math.sin(time * 13 + i * 3) * 0.08 + Math.sin(time * 7.3 + i) * 0.06 + (Math.random() - 0.5) * 0.06)); });
  // ---- culling / LOD ----
  const ds = quality === 'high' ? 1 : quality === 'medium' ? 0.8 : 0.55; for (const s of WORLD.scatters) s.cull(camPos, ds);
  for (const m of WORLD.mistPlanes) m.material && ((m.material as THREE.MeshBasicMaterial).map!.offset.x = time * 0.004);
  // ---- particles, UI ----
  fx.update(dt);
  ui.orbs(P.hp, P.mhp, P.mp, P.mmp); (ui.el.xpFill as HTMLElement).style.width = (P.xp / xpNeed(P.lvl) * 100) + '%';
  ui.cd('sBolt', Math.max(0, boltCd / 0.6)); ui.cd('sSlam', Math.max(0, slamCd / 4)); ui.el.sBolt.classList.toggle('dim', P.mp < 8); ui.el.sSlam.classList.toggle('dim', P.mp < 14);
  ui.updateNumbers(dt, (x, y, zz) => screenOf(tmp.set(x, y, zz)));
  for (const d of drops) { const [sx, sy, v] = screenOf(tmp.set(d.pos.x, d.pos.y + 0.7, d.pos.z)); const near = d.pos.distanceTo(heroPos) < 22; d.label.style.display = v && near ? 'block' : 'none'; d.label.style.left = sx + 'px'; d.label.style.top = sy + 'px'; }
  for (const e of enemies) if (e.bar) { const show = e.state !== 'dead' && e.hp < e.mhp && e.pos.distanceTo(heroPos) < 25; e.bar.style.display = show ? 'block' : 'none'; if (show) { const [sx, sy] = screenOf(tmp.set(e.pos.x, e.pos.y + 2.3, e.pos.z)); e.bar.style.left = sx + 'px'; e.bar.style.top = sy + 'px'; (e.bar.firstElementChild as HTMLElement).style.width = (e.hp / e.mhp * 100) + '%'; } }
  npcLabel(); 
  saveT += dt; if (saveT > 20) { saveT = 0; save(true); }
  composer.render(dt);
  requestAnimationFrame(frame);
}
const angleDiff = (a: number, b: number) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
let npcLab: HTMLElement | null = null, npcPrompt: HTMLElement | null = null;
function npcLabel() {
  if (!npcLab) { npcLab = document.createElement('div'); npcLab.className = 'lab npcl'; npcLab.textContent = 'Ysolde'; ui.el.labels.appendChild(npcLab); npcPrompt = document.createElement('div'); npcPrompt.className = 'prompt pe'; npcPrompt.textContent = 'Talk'; npcPrompt.addEventListener('pointerdown', e => { e.stopPropagation(); openDialogue(); }); ui.el.labels.appendChild(npcPrompt); }
  const p = npc.root.position; const [sx, sy, v] = screenOf(tmp.set(p.x, p.y + 2.25, p.z)); const d = p.distanceTo(heroPos);
  npcLab.style.display = v && d < 30 ? 'block' : 'none'; npcLab.style.left = sx + 'px'; npcLab.style.top = sy + 'px';
  const near = d < 3.6 && !ui.isOpen('dlg'); npcPrompt!.style.display = near ? 'block' : 'none'; npcPrompt!.style.left = sx + 'px'; npcPrompt!.style.top = (sy - 26) + 'px';
  const q = quest.stage === 0 || (quest.stage === 3 && !quest.rewarded); npcLab.textContent = q ? 'Ysolde  !' : 'Ysolde';
}
function openChest(c: (typeof WORLD.chests)[number]) {
  c.opened = true; openedChests.add(c.id); const lid = c.obj.getObjectByName('treasure_chest_lid') || c.obj.children[0]?.children.find(o => /lid|top/i.test(o.name));
  if (lid) lid.rotation.x = -1.1; fx.burst(tmp.set(c.x, heightAt(c.x, c.z) + 0.8, c.z), 40, 0xffd27a, 2, 1, 0.25, 3, -3);
  const p = new THREE.Vector3(c.x, 0, c.z); for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) dropItem(p, makeItem(P.lvl + 1, 60)); dropGold(p, 20 + Math.floor(Math.random() * 40 * P.lvl)); save(true);
}
function updateEnemy(e: Enemy, dt: number) {
  const st = e; e.a.update(dt);
  if (e.state === 'dead') { e.deadT += dt; if (e.deadT > 4) { e.a.root.position.y -= dt * 0.6; } if (e.deadT > 6.5) { scene.remove(e.a.root); e.bar?.remove(); enemies.splice(enemies.indexOf(e), 1); } return; }
  const d = Math.hypot(heroPos.x - e.pos.x, heroPos.z - e.pos.z);
  if (d > 75 && !e.boss) return; // asleep far away
  e.cd -= dt; e.t -= dt;
  if (e.boss) { ui.el.boss.style.display = d < 26 ? 'block' : 'none'; ui.el.bossName.textContent = e.name; (ui.el.bossFill as HTMLElement).style.width = (e.hp / e.mhp * 100) + '%'; }
  if (e.state === 'hit') { if (e.t <= 0) e.state = 'chase'; return; }
  if (e.state === 'attack') {
    if (!e.hitDone && e.t < e.cd) {
      e.hitDone = true;
      if (e.ranged || (e.boss && e.cd < 0 && false)) { /* handled at launch */ }
      else if (d < e.range + 0.9) { hurtPlayer(e.dmg[0] + Math.random() * (e.dmg[1] - e.dmg[0])); if (e.boss) { fx.ring(e.pos, 2.5, 0xff6a1a, 60); shake = 0.3; } }
    }
    if (e.t <= 0) { e.state = 'chase'; e.cd = e.boss ? 1.4 : 1.1 + Math.random() * 0.6; }
    return;
  }
  if (e.state === 'idle') {
    if (d < e.aggro && !P.dead) { e.state = 'chase'; if (e.boss) { e.state = 'rise'; e.t = e.a.play('rise', { once: true }); ui.banner(e.name, 'Warden of the silent bells'); } return; }
    // wander near home
    if (Math.random() < dt * 0.15) e.wander.set(e.home.x + (Math.random() - 0.5) * 8, 0, e.home.z + (Math.random() - 0.5) * 8);
    tmp.subVectors(e.wander, e.pos).setY(0); if (tmp.length() > 0.5) { tmp.normalize(); e.pos.addScaledVector(tmp, e.speed * 0.35 * dt); e.yaw += angleDiff(e.yaw, Math.atan2(tmp.x, tmp.z)) * Math.min(1, dt * 5); e.a.play('walk', { speed: 0.9 }); } else e.a.play('idle');
  } else if (e.state === 'rise') { if (e.t <= 0) e.state = 'chase'; return; }
  else if (e.state === 'chase') {
    if (P.dead || d > e.aggro * 2.2) { e.state = 'idle'; e.wander.copy(e.home); return; }
    const want = e.ranged ? Math.min(e.range, 8) : e.range;
    e.yaw += angleDiff(e.yaw, Math.atan2(heroPos.x - e.pos.x, heroPos.z - e.pos.z)) * Math.min(1, dt * 8);
    if (d > want) { tmp.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)); e.pos.addScaledVector(tmp, e.speed * dt); e.a.play(e.speed > 2.5 && e.a.has('run') && e.kind !== 'husk' ? 'run' : 'walk', { speed: e.kind === 'husk' ? 0.8 : 1 }); }
    else if (e.cd <= 0) {
      // attack
      e.state = 'attack'; e.hitDone = false;
      if (e.ranged) { const dur = e.a.play('cast', { once: true, speed: 1.4 }); e.t = dur; e.cd = dur * 0.5; launchEnemyBolt(e, 0); e.hitDone = true; }
      else if (e.boss && Math.random() < 0.35) { const dur = e.a.play('cast', { once: true, speed: 1.2 }); e.t = dur; e.cd = dur * 0.5; for (let k = -2; k <= 2; k++) launchEnemyBolt(e, k * 0.22); e.hitDone = true; }
      else { const anim = e.a.has('attack2') && Math.random() < 0.4 ? 'attack2' : 'attack'; const dur = e.a.play(anim, { once: true, speed: e.boss ? 1.1 : 1.5 }); e.t = dur; e.cd = dur * 0.55; }
    } else e.a.play('idle');
  }
  // separation
  for (const o of enemies) { if (o === e || o.state === 'dead') continue; tmp.subVectors(e.pos, o.pos).setY(0); const dd = tmp.length(), m = e.radius + o.radius; if (dd < m && dd > 1e-3) e.pos.addScaledVector(tmp.normalize(), (m - dd) * 0.5); }
  resolve(e.pos, e.radius); e.pos.y = heightAt(e.pos.x, e.pos.z); e.a.root.position.copy(e.pos); e.a.root.rotation.y = e.yaw; void st;
}
function launchEnemyBolt(e: Enemy, spread: number) {
  const s = e.pos.clone(); s.y += e.boss ? 2.6 : 1.1; const dir = new THREE.Vector3(heroPos.x - s.x, heroPos.y + 1.1 - s.y, heroPos.z - s.z).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), spread);
  setTimeout(() => projs.push({ p: s, v: dir.multiplyScalar(e.boss ? 11 : 10), life: 2, dmg: e.dmg[0] + Math.random() * (e.dmg[1] - e.dmg[0]), enemy: true, color: e.boss ? 0xff3a0a : 0x9a4aff, r: 0.5 }), 350);
}

// ---------------- boot ----------------
async function boot() {
  const L = document.createElement('div'); L.id = 'loading'; L.innerHTML = `<div class="t"><h1>ASHEN CRYPT</h1><p>A vertical slice · 3D demo</p><div class="bar"><i></i></div><small id="lt">Loading…</small><div><button class="btn go" id="go">Enter the Moor</button></div></div>`; document.body.appendChild(L);
  resize(); applyQuality();
  await loadAll(renderer, (f, l) => { (L.querySelector('.bar i') as HTMLElement).style.width = (f * 100) + '%'; (L.querySelector('#lt') as HTMLElement).textContent = 'Loading ' + l; });
  scene.environment = A.env; (scene as any).environmentIntensity = 0.3;
  (L.querySelector('#lt') as HTMLElement).textContent = 'Raising the dead…'; await new Promise(r => setTimeout(r, 30));
  terrain = buildTerrain(scene); buildWorld(scene); fx = new Particles(scene);
  hero = new Actor('hero'); scene.add(hero.root); hero.play('idle');
  npc = new Actor('npc'); npc.root.position.copy(WORLD.npcPos); npc.root.rotation.y = -1.2; scene.add(npc.root); npc.play('rest');
  renderIcons();
  heroPos.set(TOWN.x + 8, 0, TOWN.y + 3); heroYaw = -1.6;
  if (!params.has('fresh') && load()) ui.toast('Welcome back');
  else { inv.add(makeItem(1, 0, 'normal', 'estoc')); inv.add(makeItem(1, 0, 'magic', 'ring')); inv.eq.armor = makeItem(1, 0, 'normal', 'plate'); }
  for (const c of WORLD.chests) if (openedChests.has(c.id)) { c.opened = true; }
  recalc(); placeHero(); updateQuestUI(); updatePotions(); setupInput();
  if (params.has('debug')) (window as any).G = { heroPos, P, quest, inv, enemies, spawns, tapWorld, openDialogue, toggleInv, ui, camera, zoom: (z: number) => zoom = z, doAttack, doBolt, doSlam, placeHero, setYaw: (y: number) => heroYaw = y, spawnPack, dropItem, makeItem, THREE_Box: THREE.Box3, get hero() { return hero; }, setQ: (q: Q) => { quality = q; applyQuality(); }, scene, renderer };
  // warm up shaders
  renderer.compile(scene, camera);
  (L.querySelector('#lt') as HTMLElement).textContent = ''; const go = L.querySelector('#go') as HTMLElement; go.style.display = 'inline-block';
  const start = () => { L.style.opacity = '0'; setTimeout(() => L.remove(), 800); (window as any).started = true; };
  go.onclick = start; if (params.has('autostart')) start();
  requestAnimationFrame(frame);
  (window as any).ready = true;
}
boot().catch(e => { console.error(e); const l = document.getElementById('lt'); if (l) l.textContent = 'Error: ' + e.message; });
