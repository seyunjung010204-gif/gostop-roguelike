// 도깨비 뽑기: Rapier 물리로 굴러다니는 인형들 + 집게
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Stage } from './stage';
import type { Prize } from '../core/run';
import { CONSUMABLES } from '../core/run';
import { talisman } from '../core/talismans';
import { talismanImage } from './textures';
import { sfx } from '../audio';

const BX = 1.6, BZ = 1.15, TOP = 2.6;
const CHUTE = { x0: 0.85, x1: BX, z0: 0.45, z1: BZ };
const HOME = new THREE.Vector3(-1.15, TOP - 0.3, -0.7);

let rapierReady: Promise<void> | null = null;
const initRapier = () => (rapierReady ??= RAPIER.init());

type Doll = { prize: number; body: RAPIER.RigidBody; mesh: THREE.Object3D; r: number };
type State = 'idle' | 'armed' | 'down' | 'grab' | 'up' | 'carry' | 'release';

export class ClawMachine {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 50);
  composer;
  world: RAPIER.World | null = null;
  dolls: Doll[] = [];
  claw = new THREE.Group();
  fingers: THREE.Mesh[] = [];
  cable: THREE.Mesh;
  state: State = 'idle';
  held: Doll | null = null;
  heldOffset = new THREE.Vector3();
  grip = 1;
  dirs = new Set<string>();
  onResult: ((idx: number | null) => void) | null = null;
  onChange: (() => void) | null = null;
  private timer = 0;
  private open = 1;
  private tex = new THREE.TextureLoader();
  private neon: THREE.PointLight[] = [];
  private flat: THREE.Object3D[] = [];
  private cabMat: THREE.MeshBasicMaterial | null = null;
  private lastPrizes: Prize[] | null = null;

  get busy() { return this.state !== 'idle'; }
  get armed() { return this.state === 'armed'; }

  constructor(private stage: Stage) {
    this.composer = stage.makeComposer(this.scene, this.camera, 1.1);
    const s = this.scene;
    s.background = new THREE.Color('#030202');
    s.fog = new THREE.FogExp2('#040202', 0.06);
    this.camera.position.set(0, 2.6, 5.4);
    this.camera.lookAt(0, 1.1, 0);

    s.add(new THREE.AmbientLight('#3a2418', 0.7));
    const key = new THREE.SpotLight('#ffc89a', 26, 12, 0.6, 0.6);
    key.position.set(0, 5, 2);
    key.target.position.set(0, 0, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    s.add(key, key.target);
    // 안쪽 위 등롱 두 개 (블렌더 장면의 등롱 자리와 같다)
    for (const x of [-1.15, 1.15]) {
      const l = new THREE.PointLight('#ff6a2a', 6, 4.5);
      l.position.set(x, TOP - 0.55, -0.75);
      s.add(l);
      this.neon.push(l);
    }

    // 상자: 바닥, 뒷벽, 옆벽, 유리
    const dark = new THREE.MeshStandardMaterial({ color: '#1a0c12', roughness: 0.8 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(BX * 2 + 0.3, 0.2, BZ * 2 + 0.3), new THREE.MeshStandardMaterial({ color: '#2a1020', roughness: 0.6 }));
    floor.position.y = -0.1;
    floor.receiveShadow = true;
    s.add(floor);
    this.flat.push(floor);
    const back = new THREE.Mesh(new THREE.BoxGeometry(BX * 2 + 0.3, TOP + 0.4, 0.1), dark);
    back.position.set(0, TOP / 2, -BZ - 0.1);
    s.add(back);
    this.flat.push(back);
    for (const x of [-BX - 0.1, BX + 0.1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.1, TOP + 0.4, BZ * 2 + 0.3), dark);
      side.position.set(x, TOP / 2, 0);
      s.add(side);
      this.flat.push(side);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(BX * 2 + 0.5, 0.3, BZ * 2 + 0.5), dark);
    roof.position.y = TOP + 0.25;
    s.add(roof);
    this.flat.push(roof);
    // 간판
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.52), new THREE.MeshBasicMaterial({ map: signTexture(), transparent: true, toneMapped: false }));
    sign.position.set(0, TOP + 0.66, BZ + 0.17);
    s.add(sign);
    // 네온 테두리
    const neonMat = new THREE.MeshBasicMaterial({ color: '#6a1a10' });
    for (const [w, hgt, x, y] of [[BX * 2 + 0.4, 0.03, 0, TOP + 0.1], [BX * 2 + 0.4, 0.03, 0, 0.02], [0.03, TOP, -BX - 0.18, TOP / 2], [0.03, TOP, BX + 0.18, TOP / 2]]) {
      const n = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, 0.03), neonMat);
      n.position.set(x, y, BZ + 0.16);
      s.add(n);
      this.flat.push(n);
    }
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(BX * 2 + 0.2, TOP), new THREE.MeshPhysicalMaterial({ color: '#a0c0ff', transparent: true, opacity: 0.06, roughness: 0.05, metalness: 0 }));
    glass.position.set(0, TOP / 2, BZ + 0.15);
    s.add(glass);
    // 출구 칸막이
    const chuteMat = new THREE.MeshStandardMaterial({ color: '#3a1a10', roughness: 0.5, emissive: '#200800' });
    const cw = CHUTE.x1 - CHUTE.x0, cd = CHUTE.z1 - CHUTE.z0;
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.6, cd), chuteMat);
    p1.position.set(CHUTE.x0, 0.3, (CHUTE.z0 + CHUTE.z1) / 2);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.6, 0.05), chuteMat);
    p2.position.set((CHUTE.x0 + CHUTE.x1) / 2, 0.3, CHUTE.z0);
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(cw - 0.05, cd - 0.05), new THREE.MeshBasicMaterial({ color: '#000' }));
    hole.rotation.x = -Math.PI / 2;
    hole.position.set((CHUTE.x0 + CHUTE.x1) / 2, 0.005, (CHUTE.z0 + CHUTE.z1) / 2);
    s.add(p1, p2, hole);
    this.flat.push(p1, p2, hole);
    this.loadCabinet();

    // 집게
    const metal = new THREE.MeshStandardMaterial({ color: '#9a7440', metalness: 0.85, roughness: 0.42 });
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.18, 16), metal);
    this.claw.add(hub);
    for (let i = 0; i < 3; i++) {
      const pivot = new THREE.Group();
      pivot.rotation.y = (i / 3) * Math.PI * 2;
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.06), metal);
      f.geometry.translate(0, -0.21, 0);
      f.position.set(0.12, -0.05, 0);
      f.castShadow = true;
      pivot.add(f);
      this.claw.add(pivot);
      this.fingers.push(f);
    }
    this.cable = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6), metal);
    s.add(this.claw, this.cable);
    this.claw.position.copy(HOME);
  }

  // 블렌더에서 빛을 구운 장(欌): 실패하면 단순한 상자 그대로
  private loadCabinet() {
    const base = import.meta.env.BASE_URL;
    const tex = new THREE.TextureLoader().load(`${base}claw/claw.webp`);
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    new GLTFLoader().load(`${base}claw/claw.glb`, (g) => {
      const mat = (this.cabMat = new THREE.MeshBasicMaterial({ map: tex }));
      g.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        if (m.geometry.attributes.uv1) m.geometry.setAttribute('uv', m.geometry.attributes.uv1); // 구운 UV는 두 번째 세트
        m.material = mat;
      });
      for (const o of this.flat) this.scene.remove(o);
      this.scene.add(g.scene);
      // 인형 그림자를 받는 투명 바닥
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(BX * 2, BZ * 2), new THREE.ShadowMaterial({ opacity: 0.55 }));
      sh.rotation.x = -Math.PI / 2;
      sh.position.y = 0.012;
      sh.receiveShadow = true;
      this.scene.add(sh);
    }, undefined, () => {});
  }

  async enter(prizes: Prize[], grip: number) {
    this.grip = grip;
    this.stage.override = { scene: this.scene, camera: this.camera, update: (t, dt) => this.update(t, dt) };
    this.stage.overrideComposer = this.composer;
    this.resize();
    await initRapier();
    if (prizes !== this.lastPrizes) { this.lastPrizes = prizes; this.reset(prizes); }
  }

  exit() {
    this.stage.override = null;
    this.stage.overrideComposer = null;
    sfx.motor(false);
    this.state = 'idle';
  }

  resize() {
    const w = this.stage.canvas.clientWidth || innerWidth, h = this.stage.canvas.clientHeight || innerHeight;
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1.2 ? 66 : 42;
    this.camera.updateProjectionMatrix();
    this.composer.setSize(w, h);
  }

  private reset(prizes: Prize[]) {
    for (const d of this.dolls) this.scene.remove(d.mesh);
    this.dolls = [];
    this.world?.free();
    const w = (this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }));
    const fixed = w.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const box = (hx: number, hy: number, hz: number, x: number, y: number, z: number) => w.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(0.9), fixed);
    box(BX + 0.5, 0.1, BZ + 0.5, 0, -0.1, 0);
    box(0.05, TOP, BZ + 0.5, -BX - 0.05, TOP, 0);
    box(0.05, TOP, BZ + 0.5, BX + 0.05, TOP, 0);
    box(BX + 0.5, TOP, 0.05, 0, TOP, -BZ - 0.05);
    box(BX + 0.5, TOP, 0.05, 0, TOP, BZ + 0.05);
    const cd = (CHUTE.z1 - CHUTE.z0) / 2, cw = (CHUTE.x1 - CHUTE.x0) / 2;
    box(0.025, 0.3, cd, CHUTE.x0, 0.3, CHUTE.z0 + cd);
    box(cw, 0.3, 0.025, CHUTE.x0 + cw, 0.3, CHUTE.z0);

    prizes.forEach((p, i) => {
      if ((p as any).taken) return;
      const r = 0.22 * p.size;
      // 출구 칸을 피해서 쌓기
      let x = 0, z = 0;
      do { x = (Math.random() * 2 - 1) * (BX - 0.3); z = (Math.random() * 2 - 1) * (BZ - 0.3); } while (x > CHUTE.x0 - 0.3 && z > CHUTE.z0 - 0.3);
      const body = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, 0.4 + i * 0.35, z).setLinearDamping(0.4).setAngularDamping(0.6));
      w.createCollider(RAPIER.ColliderDesc.ball(r).setFriction(0.8).setRestitution(0.15).setDensity(1), body);
      const mesh = this.dollMesh(p, r);
      this.scene.add(mesh);
      this.dolls.push({ prize: i, body, mesh, r });
    });
    // 잠깐 미리 굴려서 자리 잡기
    for (let i = 0; i < 240; i++) w.step();
    this.claw.position.copy(HOME);
    this.open = 1;
    this.state = 'idle';
  }

  private dollMesh(p: Prize, r: number) {
    const g = new THREE.Group();
    const col = p.kind === 'talisman' ? talisman(p.id).color : p.kind === 'consumable' ? CONSUMABLES[p.id].color : p.kind === 'coins' ? '#d9a441' : '#5a5560';
    // 도깨비 머리 모양 인형: 몸통 + 뿔 + 눈
    const body = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), new THREE.MeshStandardMaterial({ color: new THREE.Color(col).lerp(new THREE.Color('#6a5434'), 0.35), roughness: 1, emissive: new THREE.Color(col).multiplyScalar(0.05) }));
    body.castShadow = body.receiveShadow = true;
    g.add(body);
    const horn = new THREE.MeshStandardMaterial({ color: '#e8dcc0', roughness: 0.5 });
    for (const sx of p.kind === 'dud' ? [-1, 1] : [0]) {
      const h = new THREE.Mesh(new THREE.ConeGeometry(r * 0.22, r * 0.55, 10), horn);
      h.position.set(sx * r * 0.45, r * 0.95, 0);
      h.rotation.z = -sx * 0.3;
      g.add(h);
    }
    const eyeMat = new THREE.MeshBasicMaterial({ color: p.kind === 'dud' ? '#ff3030' : '#fff6c0', toneMapped: false });
    for (const sx of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(r * 0.12, 8, 8), eyeMat);
      e.position.set(sx * r * 0.35, r * 0.25, r * 0.9);
      g.add(e);
    }
    // 꿰맨 입: 검은 실 땀
    const thread = new THREE.MeshBasicMaterial({ color: '#120806' });
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(r * 0.9, r * 0.05, r * 0.05), thread);
    mouth.position.set(0, -r * 0.05, r * 0.97);
    g.add(mouth);
    for (let k = -2; k <= 2; k++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(r * 0.04, r * 0.22, r * 0.04), thread);
      st.position.set(k * r * 0.18, -r * 0.05, r * 0.98 - Math.abs(k) * r * 0.03);
      g.add(st);
    }
    // 이름표 부적
    const label = p.kind === 'talisman' ? talisman(p.id) : p.kind === 'consumable' ? CONSUMABLES[p.id] : null;
    const url = label ? talismanImage((label as any).glyph, label.color, label.name) : p.kind === 'coins' ? talismanImage('돈', '#d9a441', `엽전 ${p.amount}`) : talismanImage('꽝', '#5a5560', '꽝');
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(r * 0.75, r * 1.2), new THREE.MeshStandardMaterial({ map: this.tex.load(url), transparent: true, side: THREE.DoubleSide, roughness: 0.9 }));
    tag.position.set(0, -r * 0.2, r * 1.0);
    g.add(tag);
    return g;
  }

  hold(dx: number, dz: number, on: boolean) {
    const k = `${dx},${dz}`;
    if (on) this.dirs.add(k); else this.dirs.delete(k);
    const moving = this.state === 'armed' && this.dirs.size > 0;
    sfx.motor(moving);
  }

  arm() {
    if (this.state !== 'idle') return;
    this.state = 'armed';
    this.timer = 15;
    this.onChange?.();
  }

  drop() {
    if (this.state !== 'armed') return;
    this.dirs.clear();
    sfx.motor(true);
    this.state = 'down';
    this.onChange?.();
  }

  private update(_t: number, dt: number) {
    dt = Math.min(dt, 1 / 30);
    const w = this.world;
    const c = this.claw.position;
    const fl = 0.85 + Math.sin(_t * 7.3) * 0.06 + Math.sin(_t * 13.1 + 1) * 0.05;
    for (const [i, l] of this.neon.entries()) l.intensity = 6 * (fl + Math.sin(_t * 5 + i * 2) * 0.05);
    if (this.cabMat) this.cabMat.color.setScalar(3.0 + (fl - 0.85) * 2.6);
    if (this.state === 'armed') {
      const sp = 1.3 * dt;
      for (const k of this.dirs) { const [dx, dz] = k.split(',').map(Number); c.x += dx * sp; c.z += dz * sp; }
      c.x = THREE.MathUtils.clamp(c.x, -BX + 0.25, BX - 0.25);
      c.z = THREE.MathUtils.clamp(c.z, -BZ + 0.25, BZ - 0.25);
      this.timer -= dt;
      if (this.timer <= 0) this.drop();
    } else if (this.state === 'down') {
      this.open = Math.min(1.4, this.open + dt * 2);
      c.y -= dt * 1.1;
      // 인형 위에 닿으면 멈춤
      let floorY = 0.38;
      for (const d of this.dolls) {
        const p = d.body.translation();
        const hd = Math.hypot(p.x - c.x, p.z - c.z);
        if (hd < d.r + 0.1) floorY = Math.max(floorY, p.y + d.r + 0.18);
      }
      if (c.y <= floorY) { c.y = floorY; this.state = 'grab'; this.timer = 0.6; }
    } else if (this.state === 'grab') {
      this.open = Math.max(0.15, this.open - dt * 2.5);
      this.timer -= dt;
      if (this.timer <= 0) {
        this.tryGrab();
        this.state = 'up';
      }
    } else if (this.state === 'up') {
      c.y += dt * 0.9;
      if (c.y >= TOP - 0.3) { c.y = TOP - 0.3; this.state = 'carry'; }
      this.maybeSlip(dt * 0.6);
    } else if (this.state === 'carry') {
      const target = new THREE.Vector3((CHUTE.x0 + CHUTE.x1) / 2, c.y, (CHUTE.z0 + CHUTE.z1) / 2);
      const d = target.clone().sub(c);
      const step = dt * 1.1;
      if (d.length() <= step) { c.copy(target); this.state = 'release'; this.timer = 1.4; this.letGo(); }
      else c.add(d.normalize().multiplyScalar(step));
      this.maybeSlip(dt);
    } else if (this.state === 'release') {
      this.open = Math.min(1.4, this.open + dt * 2);
      this.timer -= dt;
      if (this.timer <= 0) this.settle();
    } else if (this.state === 'idle') {
      c.lerp(HOME, Math.min(1, dt * 2));
      this.open = Math.max(1, this.open - dt);
    }

    // 쥔 인형은 집게를 따라감
    if (this.held) {
      const p = c.clone().add(this.heldOffset);
      this.held.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
    }
    w?.step();
    for (const d of this.dolls) {
      const p = d.body.translation(), q = d.body.rotation();
      d.mesh.position.set(p.x, p.y, p.z);
      d.mesh.quaternion.set(q.x, q.y, q.z, q.w);
    }
    for (const f of this.fingers) f.rotation.z = this.open * 0.5;
    this.cable.position.set(c.x, (c.y + TOP + 0.2) / 2, c.z);
    this.cable.scale.y = TOP + 0.2 - c.y;
  }

  private tryGrab() {
    const c = this.claw.position;
    let best: Doll | null = null, bd = 1e9;
    for (const d of this.dolls) {
      const p = d.body.translation();
      const hd = Math.hypot(p.x - c.x, p.z - c.z);
      if (hd < bd && hd < 0.32 && p.y < c.y) { bd = hd; best = d; }
    }
    if (!best) { sfx.click(); return; }
    // 중심에 가까울수록, 집게가 셀수록, 인형이 작을수록 잘 잡힘
    const chance = Math.min(0.92, (0.62 - bd * 1.2) * this.grip * (0.25 / best.r));
    if (Math.random() > chance) {
      // 살짝 들썩이다 놓침
      best.body.applyImpulse({ x: (Math.random() - 0.5) * 0.3, y: 0.6, z: (Math.random() - 0.5) * 0.3 }, true);
      return;
    }
    this.held = best;
    best.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    const p = best.body.translation();
    this.heldOffset.set(p.x - c.x, -(best.r + 0.22), p.z - c.z).multiplyScalar(1);
    this.heldOffset.x *= 0.4;
    this.heldOffset.z *= 0.4;
    sfx.card(0.6);
  }

  private maybeSlip(dt: number) {
    if (!this.held) return;
    const slip = Math.max(0.02, 0.35 - this.grip * 0.25) * dt;
    if (Math.random() < slip) { sfx.laugh(); this.letGo(); }
  }

  private letGo() {
    if (!this.held) return;
    this.held.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    this.held.body.setLinvel({ x: 0, y: -0.5, z: 0 }, true);
    this.held = null;
  }

  private settle() {
    sfx.motor(false);
    let won: Doll | null = null;
    for (const d of this.dolls) {
      const p = d.body.translation();
      if (p.x > CHUTE.x0 && p.z > CHUTE.z0) { won = d; break; }
    }
    if (won) {
      this.scene.remove(won.mesh);
      this.world!.removeRigidBody(won.body);
      this.dolls = this.dolls.filter((d) => d !== won);
    }
    this.state = 'idle';
    this.onResult?.(won ? won.prize : null);
    this.onChange?.();
  }
}

function signTexture() {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 212;
  const g = cv.getContext('2d')!;

  g.font = '400 150px "Nanum Brush Script", serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,0.9)';
  g.shadowBlur = 6;
  g.shadowOffsetY = 4;
  g.fillStyle = '#b8862e';
  g.fillText('도깨비 뽑기', 512, 112);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
