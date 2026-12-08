// 마지막 불꽃 연쇄: 클릭으로 불씨를 붙이면 가까운 불꽃으로 옮겨붙는다
import * as THREE from 'three';
import type { Stage } from './stage';
import type { Firework } from '../core/run';
import { sfx } from '../audio';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const W = 16, H = 9;
type Bomb = { f: Firework; pos: THREE.Vector3; orb: THREE.Sprite; lit: boolean; depth: number };
type Burst = { pts: THREE.Points; vel: Float32Array; age: number; life: number };

export class Fireworks {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 100);
  composer;
  goal = 100;
  private bombs: Bomb[] = [];
  private bursts: Burst[] = [];
  private doors: THREE.Object3D[] = [];
  private gateMat: THREE.MeshBasicMaterial | null = null;
  private flashK = 0;
  private gateLight!: THREE.Mesh;
  private glowTex = glowTexture();
  private score = 0;
  private open = 0;
  private pending = 0;
  private handler: ((e: PointerEvent) => void) | null = null;

  constructor(private stage: Stage) {
    this.composer = stage.makeComposer(this.scene, this.camera, 1.4);
    const s = this.scene;
    s.background = new THREE.Color('#02030a');
    this.camera.position.set(0, 0, 11);
    // 별
    const n = 600, sp = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) sp.set([(Math.random() - 0.5) * 40, (Math.random() - 0.3) * 24, -10 - Math.random() * 10], i * 3);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    s.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: '#8090c0', size: 0.06, transparent: true, opacity: 0.6 })));
    // 달
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: '#ffe8c0', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    moon.scale.set(3, 3, 1);
    moon.position.set(6, 4.6, -8);
    s.add(moon);
    // 궁궐 문 실루엣
    const dark = new THREE.MeshBasicMaterial({ color: '#06030a' });
    const roof = new THREE.Shape();
    roof.moveTo(-6, 0); roof.quadraticCurveTo(-3, 0.6, -2.6, 1.3); roof.lineTo(2.6, 1.3); roof.quadraticCurveTo(3, 0.6, 6, 0); roof.lineTo(-6, 0);
    const r = new THREE.Mesh(new THREE.ShapeGeometry(roof), dark);
    r.position.set(0, -1.6, -1);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 3.2), dark);
    wall.position.set(0, -3.3, -1.1);
    s.add(r, wall);
    const flatGate: THREE.Object3D[] = [r, wall];
    // 문틈 빛 + 문짝
    const light = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ color: '#000000', toneMapped: false }));
    light.position.set(0, -3.2, -1.05);
    s.add(light);
    this.gateLight = light;
    // 처마 윤곽과 붉은 등롱
    const edge = new THREE.Line(new THREE.BufferGeometry().setFromPoints(roof.getPoints(40).map((v) => new THREE.Vector3(v.x, v.y - 1.6, -0.98))), new THREE.LineBasicMaterial({ color: '#5a2418' }));
    s.add(edge);
    flatGate.push(edge);
    for (const x of [-4.2, -2.2, 2.2, 4.2]) {
      const lan = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: '#ff4020', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      lan.scale.set(0.7, 0.9, 1);
      lan.position.set(x * (x > 3 || x < -3 ? 1.1 : 1.18), -2.05, -0.1);
      s.add(lan);
    }
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * 1.5, -3.2, -1);
      const d = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3), new THREE.MeshBasicMaterial({ color: '#2a0c08', side: THREE.DoubleSide }));
      d.position.x = -sx * 0.75;
      pivot.add(d);
      s.add(pivot);
      this.doors.push(pivot);
      flatGate.push(pivot);
    }
    this.loadGate(flatGate);
  }

  // 블렌더로 짓고 빛을 구운 궁궐 문. 문짝 두 개는 경첩이 원점이다
  private async loadGate(flat: THREE.Object3D[]) {
    const base = import.meta.env.BASE_URL;
    try {
      const [gltf, tex] = await Promise.all([
        new GLTFLoader().loadAsync(`${base}gate/gate.glb`),
        new THREE.TextureLoader().loadAsync(`${base}gate/gate.webp`),
      ]);
      tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const mat = new THREE.MeshBasicMaterial({ map: tex });
      this.gateMat = mat;
      gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = mat; });
      const L = gltf.scene.getObjectByName('doorL'), R = gltf.scene.getObjectByName('doorR');
      if (!L || !R) throw new Error('gate doors missing');
      for (const o of flat) this.scene.remove(o);
      this.doors = [L, R];
      this.gateLight.position.set(0, -3.06, -1.4);
      this.gateLight.scale.set(1.1, 1.0, 1);
      this.scene.add(gltf.scene);
    } catch (e) {
      console.warn('gate load failed', e);
    }
  }

  private toWorld(f: Firework) { return new THREE.Vector3((f.x - 0.5) * W, (0.5 - f.y) * H + 1.2, 0); }

  play(list: Firework[], sparks: number, onUpdate: (score: number, left: number, chain: number) => void): Promise<{ score: number; maxChain: number }> {
    this.stage.override = { scene: this.scene, camera: this.camera, update: (t, dt) => this.update(t, dt) };
    this.stage.overrideComposer = this.composer;
    const w = this.stage.canvas.clientWidth || innerWidth, h = this.stage.canvas.clientHeight || innerHeight;
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1.2 ? 80 : 50;
    this.camera.updateProjectionMatrix();
    this.composer.setSize(w, h);

    const total = list.reduce((s, f) => s + f.value, 0);
    this.goal = Math.round(total * 1.6);
    for (const f of list) {
      const orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: f.color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      const pos = this.toWorld(f);
      orb.position.copy(pos);
      const sc = f.size === 'big' ? 0.9 : f.size === 'mid' ? 0.65 : 0.45;
      orb.scale.set(sc, sc, 1);
      this.scene.add(orb);
      // 터지는 범위 안내 고리
      const ring = new THREE.Mesh(new THREE.RingGeometry(f.radius * W * 0.98, f.radius * W, 48), new THREE.MeshBasicMaterial({ color: f.color, transparent: true, opacity: 0.05 }));
      ring.position.copy(pos);
      orb.userData.ring = ring;
      this.scene.add(ring);
      this.bombs.push({ f, pos, orb, lit: false, depth: 0 });
    }

    let left = sparks, maxChain = 0, chainNow = 0;
    onUpdate(0, left, 0);
    return new Promise((resolve) => {
      const finishCheck = () => {
        if (this.pending > 0) return;
        maxChain = Math.max(maxChain, chainNow);
        onUpdate(this.score, left, chainNow);
        if (left <= 0 || this.bombs.every((b) => b.lit)) {
          this.stage.canvas.removeEventListener('pointerdown', this.handler!);
          setTimeout(() => resolve({ score: this.score, maxChain }), 2600);
        }
      };
      const ignite = (b: Bomb, depth: number) => {
        if (b.lit) return;
        b.lit = true;
        b.depth = depth;
        chainNow = Math.max(chainNow, depth + 1);
        this.pending++;
        b.orb.scale.multiplyScalar(1.6);
        setTimeout(() => {
          this.scene.remove(b.orb, b.orb.userData.ring);
          const gain = Math.round(b.f.value * (1 + depth * 0.5));
          this.score += gain;
          this.burst(b.pos, b.f.color, b.f.size === 'big' ? 260 : b.f.size === 'mid' ? 160 : 90, b.f.radius * W);
          sfx.firework(0);
          if (depth >= 3) this.stage.flash('#fff0c0', 0.08);
          onUpdate(this.score, left, chainNow);
          this.label(b.pos, `+${gain}`, b.f.label);
          // 이웃으로 옮겨붙기
          for (const o of this.bombs) if (!o.lit && o.pos.distanceTo(b.pos) <= b.f.radius * W + 0.3) setTimeout(() => ignite(o, depth + 1), 220 + Math.random() * 200);
          setTimeout(() => { this.pending--; finishCheck(); }, 700);
        }, 450);
      };
      this.handler = (e: PointerEvent) => {
        if (left <= 0 || this.pending > 0) return;
        const rect = this.stage.canvas.getBoundingClientRect();
        const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
        const ray = new THREE.Raycaster();
        ray.setFromCamera(ndc, this.camera);
        const hit = new THREE.Vector3();
        ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit);
        left--;
        chainNow = 0;
        sfx.firework(0);
        // 불씨 자체도 작게 터지며 반경 1.6 안을 붙임
        this.burst(hit, '#ffd8a0', 60, 1.6);
        const near = this.bombs.filter((b) => !b.lit && b.pos.distanceTo(hit) < 1.6);
        if (!near.length) { this.pending++; setTimeout(() => { this.pending--; finishCheck(); }, 600); }
        for (const b of near) ignite(b, 0);
        onUpdate(this.score, left, 0);
      };
      this.stage.canvas.addEventListener('pointerdown', this.handler);
    });
  }

  private label(pos: THREE.Vector3, big: string, small: string) {
    const v = pos.clone().project(this.camera);
    const el = document.createElement('div');
    el.className = 'fw-label';
    el.innerHTML = `<b>${big}</b><small>${small}</small>`;
    el.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`;
    el.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
    document.getElementById('ui')!.append(el);
    setTimeout(() => el.remove(), 1400);
  }

  private burst(at: THREE.Vector3, color: string, n: number, radius: number) {
    const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const base = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      pos.set([at.x, at.y, at.z], i * 3);
      // 구 표면 방향
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      const sp = radius * (1.6 + Math.random() * 0.5);
      vel.set([s * Math.cos(th) * sp, u * sp, s * Math.sin(th) * sp * 0.4], i * 3);
      const c = base.clone().lerp(new THREE.Color('#ffffff'), Math.random() * 0.4);
      col.set([c.r * 2, c.g * 2, c.b * 2], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.16, map: this.glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.scene.add(pts);
    this.bursts.push({ pts, vel, age: 0, life: 1.8 });
    this.flashK = Math.min(1.2, this.flashK + n / 400);
  }

  private update(t: number, dt: number) {
    dt = Math.min(dt, 1 / 30);
    for (const b of this.bombs) if (!b.lit) { const k = 1 + Math.sin(t * 3 + b.pos.x) * 0.08; b.orb.material.opacity = 0.7 + Math.sin(t * 5 + b.pos.y) * 0.2; b.orb.position.y = b.pos.y + Math.sin(t + b.pos.x) * 0.05 * k; }
    for (const b of [...this.bursts]) {
      b.age += dt;
      const p = b.pts.geometry.attributes.position as THREE.BufferAttribute;
      const drag = Math.exp(-dt * 2.2);
      for (let i = 0; i < p.count; i++) {
        b.vel[i * 3] *= drag; b.vel[i * 3 + 1] = b.vel[i * 3 + 1] * drag - dt * 1.6; b.vel[i * 3 + 2] *= drag;
        p.setXYZ(i, p.getX(i) + b.vel[i * 3] * dt, p.getY(i) + b.vel[i * 3 + 1] * dt, p.getZ(i) + b.vel[i * 3 + 2] * dt);
      }
      p.needsUpdate = true;
      (b.pts.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - b.age / b.life);
      if (b.age > b.life) { this.scene.remove(b.pts); b.pts.geometry.dispose(); this.bursts.splice(this.bursts.indexOf(b), 1); }
    }
    // 점수만큼 문이 열림
    const target = Math.min(1, this.score / this.goal);
    this.open += (target - this.open) * Math.min(1, dt * 2);
    (this.gateLight.material as THREE.MeshBasicMaterial).color.setRGB(1.6 * this.open, 1.4 * this.open, 0.9 * this.open);
    this.doors.forEach((d, i) => { d.rotation.y = (i ? -1 : 1) * this.open * 1.4; });
    // 불꽃이 터지면 문과 담이 잠깐 밝아진다
    this.flashK *= Math.exp(-dt * 3);
    if (this.gateMat) this.gateMat.color.setScalar(3.2 + this.flashK * 2);
  }

  dispose() {
    if (this.handler) this.stage.canvas.removeEventListener('pointerdown', this.handler);
    this.stage.override = null;
    this.stage.overrideComposer = null;
    this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); });
  }
}

function glowTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.6)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}
