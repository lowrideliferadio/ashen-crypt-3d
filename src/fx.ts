import * as THREE from 'three';
// CPU particle pool rendered as one additive THREE.Points draw call
const MAX = 2400;
export class Particles {
  geo = new THREE.BufferGeometry(); pts: THREE.Points;
  pos = new Float32Array(MAX * 3); col = new Float32Array(MAX * 3); size = new Float32Array(MAX); alpha = new Float32Array(MAX);
  vel = new Float32Array(MAX * 3); life = new Float32Array(MAX); maxLife = new Float32Array(MAX); grow = new Float32Array(MAX); grav = new Float32Array(MAX); baseSize = new Float32Array(MAX);
  next = 0;
  constructor(scene: THREE.Scene) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float uScale;
        void main(){ vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize = size*uScale/(-mv.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 p=gl_PointCoord-0.5; float d=length(p)*2.0; float a=smoothstep(1.0,0.0,d); a*=a; gl_FragColor=vec4(vC*a*vA*1.6, 1.0); }`,
    });
    this.pts = new THREE.Points(this.geo, mat); this.pts.frustumCulled = false; this.pts.renderOrder = 5; scene.add(this.pts);
    for (let i = 0; i < MAX; i++) this.life[i] = 0;
  }
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, c: THREE.Color, grow = 0, grav = 0) {
    const i = this.next; this.next = (this.next + 1) % MAX;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.maxLife[i] = life; this.baseSize[i] = size; this.grow[i] = grow; this.grav[i] = grav;
    this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b;
  }
  burst(p: THREE.Vector3, n: number, color: number, speed = 4, life = 0.5, size = 0.35, up = 2, grav = -9) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) { const a = Math.random() * 6.283, s = speed * (0.3 + Math.random()); this.emit(p.x, p.y, p.z, Math.cos(a) * s, up * Math.random() * 2, Math.sin(a) * s, life * (0.5 + Math.random()), size, c, -0.5, grav); }
  }
  flame(p: THREE.Vector3, color: number, scale = 1) {
    const c = new THREE.Color(color); const h = new THREE.Color(0xffd27a);
    this.emit(p.x + (Math.random() - 0.5) * 0.15 * scale, p.y, p.z + (Math.random() - 0.5) * 0.15 * scale, (Math.random() - 0.5) * 0.3, 1.2 + Math.random() * 0.8, (Math.random() - 0.5) * 0.3, 0.45 + Math.random() * 0.3, 0.55 * scale, Math.random() < 0.4 ? h : c, -0.9, 0.6);
    if (Math.random() < 0.08) this.emit(p.x, p.y + 0.3, p.z, (Math.random() - 0.5) * 0.6, 1.5 + Math.random() * 1.5, (Math.random() - 0.5) * 0.6, 1.6, 0.08, h, 0, 0.3); // ember
  }
  ring(p: THREE.Vector3, radius: number, color: number, n = 60) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) { const a = k / n * 6.283; this.emit(p.x + Math.cos(a) * 0.4, p.y + 0.2, p.z + Math.sin(a) * 0.4, Math.cos(a) * radius * 2.2, 0.6, Math.sin(a) * radius * 2.2, 0.45, 0.6, c, 0.5, 0); }
  }
  update(dt: number) {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; this.size[i] = 0; continue; }
      this.life[i] -= dt; const t = 1 - this.life[i] / this.maxLife[i];
      this.vel[i * 3 + 1] += this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.alpha[i] = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85; this.size[i] = Math.max(0.01, this.baseSize[i] * (1 + this.grow[i] * t));
    }
    (this.geo.attributes.position as any).needsUpdate = true; (this.geo.attributes.color as any).needsUpdate = true; (this.geo.attributes.size as any).needsUpdate = true; (this.geo.attributes.alpha as any).needsUpdate = true;
  }
}
