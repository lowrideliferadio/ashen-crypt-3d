import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
const q = new URLSearchParams(location.search);
const r = new THREE.WebGLRenderer({ antialias: true }); r.setSize(innerWidth, innerHeight); document.body.appendChild(r.domElement);
const s = new THREE.Scene(); s.background = new THREE.Color(0x335);
s.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(3, 5, 4); s.add(d);
const cam = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 200);
const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder);
l.load('/assets/' + q.get('m') + '.glb', g => {
  const o = g.scene; s.add(o);
  const box = new THREE.Box3().setFromObject(o); const sz = box.getSize(new THREE.Vector3()); const c = box.getCenter(new THREE.Vector3());
  const yaw = +(q.get('yaw') || 0.6);
  const dist = Math.max(sz.x, sz.y, sz.z) * 2.2;
  cam.position.set(c.x + Math.sin(yaw) * dist, c.y + sz.y * 0.2, c.z + Math.cos(yaw) * dist); cam.lookAt(c);
  const names = g.animations.map(a => a.name + ':' + a.duration.toFixed(2));
  const info = document.createElement('div'); info.style.cssText = 'position:fixed;top:0;left:0;color:#fff;font:12px monospace'; info.textContent = names.join(' ') + ' size ' + sz.toArray().map(v => v.toFixed(2)); document.body.appendChild(info);
  const clip = g.animations.find(a => a.name === q.get('c'));
  if (clip) { const mx = new THREE.AnimationMixer(o); const a = mx.clipAction(clip); a.play(); mx.setTime(clip.duration * +(q.get('t') || 0.3)); }
  r.render(s, cam); (window as any).ready = true;
});
