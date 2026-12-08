// 3D 무대: 어두운 방, 담요 깔린 상, 촛불, 요괴. 후처리로 빛 번짐·비네트·필름 노이즈.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { blanketTexture, woodTexture, paperDoorTexture, setAniso } from './textures';
import { drawYokai, drawEye, YW, YH } from './yokaiArt';
import { tweenUpdate, tween, ease } from './tween';
import type { Yokai } from '../core/yokai';

const FilmShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, vignette: { value: 1.05 }, grain: { value: 0.035 }, tint: { value: new THREE.Vector3(1.0, 0.94, 0.86) }, flash: { value: 0 }, flashColor: { value: new THREE.Vector3(1, 0.2, 0.1) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time; uniform float vignette; uniform float grain; uniform vec3 tint; uniform float flash; uniform vec3 flashColor;
    varying vec2 vUv;
    float rand(vec2 co){ return fract(sin(dot(co, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv;
      // 약한 색수차
      vec2 d = (uv - 0.5) * 0.0025;
      vec3 col = vec3(texture2D(tDiffuse, uv + d).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - d).b);
      col *= tint;
      float v = smoothstep(0.95, 0.25, length(uv - 0.5) * vignette);
      col *= mix(0.25, 1.0, v);
      col += (rand(uv * (time + 1.0)) - 0.5) * grain;
      col = mix(col, flashColor, flash * (1.0 - v * 0.6));
      gl_FragColor = vec4(col, 1.0);
    }`,
};

const CAM = new THREE.Vector3(0, 7.0, 7.2);
const LOOK = new THREE.Vector3(0, 0.6, -0.4);
const YOKAI_Y = 1.9;

export class Stage {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  composer: EffectComposer;
  film: ShaderPass;
  bloom: UnrealBloomPass;
  candle!: THREE.PointLight;
  flame!: THREE.Sprite;
  yokaiGroup = new THREE.Group();
  yokaiMesh: THREE.Mesh | null = null;
  yokaiEyes: THREE.Sprite[] = [];
  embers!: THREE.Points;
  onFrame: ((t: number, dt: number) => void)[] = [];
  private shake = 0;
  private last = 0;
  // 다른 장면(뽑기 기계, 불꽃)이 화면을 차지할 때 사용
  override: { scene: THREE.Scene; camera: THREE.Camera; update?: (t: number, dt: number) => void } | null = null;
  overrideComposer: EffectComposer | null = null;

  constructor(public canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    setAniso(this.renderer.capabilities.getMaxAnisotropy());

    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 100);
    this.camera.position.copy(CAM);
    this.camera.lookAt(LOOK);

    this.scene.background = new THREE.Color('#030202');
    this.scene.fog = new THREE.FogExp2('#050302', 0.055);

    this.buildRoom();

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1024, 576), 0.75, 0.55, 0.72);
    this.composer.addPass(this.bloom);
    this.film = new ShaderPass(FilmShader);
    this.composer.addPass(this.film);
    this.composer.addPass(new OutputPass());

    addEventListener('resize', () => this.resize());
    this.resize();
    this.renderer.setAnimationLoop((t) => this.frame(t));
  }

  private buildRoom() {
    const s = this.scene;
    // 바닥 (마루)
    const wood = woodTexture();
    wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
    wood.repeat.set(4, 4);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.8, color: '#6a5040' }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.2;
    floor.receiveShadow = true;
    s.add(floor);

    // 상 (나무) + 담요
    const tableWood = woodTexture();
    const table = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.2, 6.6), new THREE.MeshStandardMaterial({ map: tableWood, roughness: 0.55, color: '#7a4a30' }));
    table.position.y = -0.62;
    table.receiveShadow = true;
    table.castShadow = true;
    s.add(table);
    const blanket = new THREE.Mesh(new THREE.PlaneGeometry(9.0, 6.0), new THREE.MeshStandardMaterial({ map: blanketTexture(), roughness: 1, color: '#c8d0c0' }));
    blanket.rotation.x = -Math.PI / 2;
    blanket.position.y = -0.015;
    blanket.receiveShadow = true;
    s.add(blanket);

    // 뒤쪽 창호지 문 (달빛이 비침)
    const door = new THREE.Mesh(new THREE.PlaneGeometry(22, 11), new THREE.MeshStandardMaterial({ map: paperDoorTexture(), emissive: new THREE.Color('#3a2a18'), emissiveIntensity: 0.6, roughness: 1 }));
    door.position.set(0, 4, -9);
    s.add(door);

    // 빛
    s.add(new THREE.HemisphereLight('#3a3050', '#0a0604', 0.35));
    // 손패를 읽을 수 있게 비추는 약한 보조광 (그림자 없음)
    const fill = new THREE.PointLight('#ffd6a0', 14, 7, 1.6);
    fill.position.set(-0.6, 3.2, 4.2);
    s.add(fill);
    const moon = new THREE.DirectionalLight('#6a7ab0', 0.55);
    moon.position.set(-6, 9, -8);
    s.add(moon);
    this.candle = new THREE.PointLight('#ff9a4a', 60, 22, 1.6);
    this.candle.position.set(3.9, 2.0, -1.6);
    this.candle.castShadow = true;
    this.candle.shadow.mapSize.set(1024, 1024);
    this.candle.shadow.bias = -0.002;
    s.add(this.candle);
    const key = new THREE.SpotLight('#ffcf9a', 40, 20, 0.6, 0.7, 1.4);
    key.position.set(0, 9, 3);
    key.target.position.set(0, 0, 0.6);
    s.add(key, key.target);

    // 촛대와 초
    const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.18, 24), new THREE.MeshStandardMaterial({ color: '#6a4a20', metalness: 0.8, roughness: 0.35 }));
    holder.position.set(3.9, 0.08, -1.6);
    s.add(holder);
    const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 1.5, 20), new THREE.MeshStandardMaterial({ color: '#e8dcc8', roughness: 0.6, emissive: '#5a3010', emissiveIntensity: 0.4 }));
    wax.position.set(3.9, 0.9, -1.6);
    wax.castShadow = true;
    s.add(wax);
    this.flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTexture(), color: '#ffffff', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.flame.scale.set(0.36, 0.7, 1);
    this.flame.position.set(3.9, 1.95, -1.6);
    s.add(this.flame);

    // 떠다니는 불티
    const N = 160;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 14; pos[i * 3 + 1] = Math.random() * 6; pos[i * 3 + 2] = (Math.random() - 0.5) * 10 - 2; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.embers = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ff8a3a', size: 0.05, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.add(this.embers);

    this.yokaiGroup.position.set(0, YOKAI_Y, -3.9);
    s.add(this.yokaiGroup);
  }

  setYokai(y: Yokai | null) {
    if (this.yokaiMesh) { this.yokaiGroup.remove(this.yokaiMesh); (this.yokaiMesh.material as THREE.Material).dispose(); }
    for (const e of this.yokaiEyes) this.yokaiGroup.remove(e);
    this.yokaiEyes = [];
    this.yokaiMesh = null;
    this.yokaiGroup.scale.setScalar(1);
    this.yokaiGroup.rotation.set(0, 0, 0);
    this.yokaiGroup.position.set(0, YOKAI_Y, -3.9);
    if (!y) return;
    const cv = document.createElement('canvas');
    cv.width = YW; cv.height = YH;
    const d = drawYokai(cv.getContext('2d')!, y);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const h = 7.4, w = (h * YW) / YH;
    this.yokaiMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.02, roughness: 1, emissive: new THREE.Color(y.body), emissiveIntensity: 0.08, side: THREE.DoubleSide }));
    this.yokaiGroup.add(this.yokaiMesh);
    // 눈: 빛 번짐이 걸리도록 별도 스프라이트
    for (const e of d.eyes) {
      const ecv = document.createElement('canvas');
      ecv.width = ecv.height = 128;
      drawEye(ecv.getContext('2d')!, 64, 64, 22, y.eye);
      const et = new THREE.CanvasTexture(ecv);
      et.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: et, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      const sz = (e.r / 22) * 0.75;
      sp.scale.set(sz, sz, 1);
      sp.position.set((e.x - 0.5) * w, (0.5 - e.y) * h, 0.05);
      this.yokaiGroup.add(sp);
      this.yokaiEyes.push(sp);
    }
    // 등장: 어둠에서 떠오름
    this.yokaiGroup.position.y = -2;
    tween(1400, (k) => { this.yokaiGroup.position.y = -2 + k * (YOKAI_Y + 2); }, ease.outCubic);
  }

  async yokaiHit(strength = 1) {
    this.shakeCam(0.18 * strength);
    this.flash('#ff2a1a', 0.35 * Math.min(1.5, strength));
    const m = this.yokaiMesh?.material as THREE.MeshStandardMaterial | undefined;
    if (m) await tween(500, (k) => { m.emissiveIntensity = 0.08 + (1 - k) * 1.2; m.emissive.set('#ff3020'); }, ease.outCubic);
    if (m && this.yokaiMesh) m.emissive.set('#000');
  }

  async yokaiLaugh() {
    const g = this.yokaiGroup;
    const y0 = g.position.y;
    await tween(700, (k) => { g.position.y = y0 + Math.sin(k * Math.PI * 6) * 0.12 * (1 - k); g.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.06); });
  }

  async yokaiDie() {
    const g = this.yokaiGroup;
    this.flash('#ffffff', 0.6);
    const m = this.yokaiMesh?.material as THREE.MeshStandardMaterial | undefined;
    await tween(1600, (k) => {
      g.position.y = YOKAI_Y - k * 5;
      g.rotation.z = Math.sin(k * 30) * 0.05 * (1 - k);
      if (m) { m.opacity = 1 - k; m.emissiveIntensity = 1.5 * (1 - k); m.emissive.set('#ffffff'); }
      for (const e of this.yokaiEyes) (e.material as THREE.SpriteMaterial).opacity = 1 - k;
    }, ease.inOutCubic);
  }

  // 처형 동작: 요괴마다 다르게 다가와 덮친다
  async execute(kind: string) {
    const g = this.yokaiGroup;
    const m = this.yokaiMesh?.material as THREE.MeshStandardMaterial | undefined;
    const p0 = g.position.clone();
    const lunge = (ms: number, to: [number, number, number], scale: number, e = ease.inCubic) => {
      const from = g.position.clone(), s0 = g.scale.x;
      return tween(ms, (k) => { g.position.set(from.x + (to[0] - from.x) * k, from.y + (to[1] - from.y) * k, from.z + (to[2] - from.z) * k); g.scale.setScalar(s0 + (scale - s0) * k); }, e);
    };
    const glow = (color: string, ms: number, amt = 1.4) => m && tween(ms, (k) => { m.emissive.set(color); m.emissiveIntensity = Math.sin(k * Math.PI) * amt; });
    switch (kind) {
      case 'burn':
      case 'breath':
        glow(kind === 'burn' ? '#3fa0ff' : '#ff7a20', 2600, 2);
        for (let i = 0; i < 5; i++) { this.flash(kind === 'burn' ? '#2a6aff' : '#ff6a10', 0.5); this.shakeCam(0.15); await new Promise((r) => setTimeout(r, 320)); }
        await lunge(500, [0, 5.4, 3.2], 1.8);
        break;
      case 'dark':
        await lunge(2600, [0, 3.2, -1.5], 2.6, ease.inOutCubic);
        for (const e of this.yokaiEyes) e.scale.multiplyScalar(1.6);
        await lunge(400, [0, 5.6, 3.6], 3.4);
        break;
      case 'crush':
        await lunge(700, [0, 9, -2.5], 1.3, ease.outCubic);
        await new Promise((r) => setTimeout(r, 500));
        await lunge(180, [0, 4.6, 2.6], 2.2, ease.inCubic);
        this.shakeCam(0.9);
        this.flash('#ff0000', 0.9);
        break;
      case 'loom': {
        const s0 = g.scale.y;
        await tween(2200, (k) => { g.scale.y = s0 * (1 + k * 1.8); g.position.y = p0.y + k * 3.2; }, ease.inOutCubic);
        await new Promise((r) => setTimeout(r, 400));
        await lunge(260, [0, 5.4, 3.4], 2.4);
        this.shakeCam(0.6);
        break;
      }
      case 'pounce':
        await this.yokaiLaugh();
        await lunge(140, [0, 5.4, 3.8], 2.4);
        this.shakeCam(0.7);
        this.flash('#ffffff', 0.7);
        break;
      case 'tails':
        glow('#ff3a7a', 2000, 1.2);
        await tween(1800, (k) => { g.rotation.z = Math.sin(k * 14) * 0.08 * k; g.scale.setScalar(1 + k * 0.4); });
        await lunge(300, [0, 5.2, 3.4], 2.4);
        this.flash('#ff0030', 0.8);
        break;
      case 'drown':
        await lunge(2400, [0, 2.2, 1.4], 1.7, ease.inOutCubic);
        await lunge(300, [0, 5.2, 3.6], 2.6);
        break;
      case 'swallow':
      default:
        await tween(900, (k) => { g.position.y = p0.y - Math.sin(k * Math.PI) * 0.8; }, ease.inOutCubic);
        await lunge(240, [0, 5.0, 4.2], 3.6);
        this.shakeCam(0.8);
        break;
    }
    this.flash('#000000', 1);
  }

  shakeCam(a: number) { this.shake = Math.max(this.shake, a); }

  flash(color: string, amount: number) {
    const c = new THREE.Color(color);
    this.film.uniforms.flashColor.value.set(c.r, c.g, c.b);
    tween(420, (k) => { this.film.uniforms.flash.value = amount * (1 - k); });
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // 세로 화면이면 더 멀리서 본다
    this.camera.fov = w / h < 1.2 ? 66 : 44;
    this.camera.updateProjectionMatrix();
    this.composer.setSize(w, h);
    this.overrideComposer?.setSize(w, h);
    this.bloom.resolution.set(w, h);
  }

  private frame(tms: number) {
    const t = tms / 1000;
    const dt = Math.min(0.05, t - this.last || 0.016);
    this.last = t;
    tweenUpdate(tms);
    // 촛불 흔들림
    const f = 0.85 + Math.sin(t * 9) * 0.05 + Math.sin(t * 23.7) * 0.04 + (Math.random() - 0.5) * 0.05;
    this.candle.intensity = 60 * f;
    this.flame.scale.set(0.34 + Math.sin(t * 13) * 0.02, 0.68 * f + 0.05, 1);
    // 불티
    const p = this.embers.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i) + dt * (0.15 + (i % 5) * 0.05);
      if (y > 6) y = 0;
      p.setY(i, y);
      p.setX(i, p.getX(i) + Math.sin(t + i) * dt * 0.1);
    }
    p.needsUpdate = true;
    // 요괴 숨쉬기
    if (this.yokaiMesh) {
      this.yokaiMesh.scale.set(1 + Math.sin(t * 1.3) * 0.012, 1 + Math.sin(t * 1.3 + 0.5) * 0.018, 1);
      this.yokaiGroup.rotation.y = Math.sin(t * 0.4) * 0.04;
      for (const [i, e] of this.yokaiEyes.entries()) {
        // 가끔 눈을 깜빡임
        const blink = (t + i * 0.13) % 5.3 < 0.12 ? 0.1 : 1;
        e.scale.y = e.scale.x * blink;
      }
    }
    // 카메라 흔들림
    const sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;
    this.shake *= 0.9;
    this.camera.position.set(CAM.x + sx, CAM.y + sy, CAM.z);
    this.camera.lookAt(LOOK.x + sx * 0.3, LOOK.y, LOOK.z);
    for (const fn of this.onFrame) fn(t, dt);
    this.film.uniforms.time.value = t;
    if (this.override) {
      this.override.update?.(t, dt);
      if (this.overrideComposer) {
        const fp = this.overrideComposer.passes.find((x) => x instanceof ShaderPass) as ShaderPass | undefined;
        if (fp) fp.uniforms.time.value = t;
        this.overrideComposer.render();
      } else this.renderer.render(this.override.scene, this.override.camera);
    } else this.composer.render();
  }

  // 다른 장면도 같은 후처리 사용
  makeComposer(scene: THREE.Scene, camera: THREE.Camera, bloom = 0.9) {
    const c = new EffectComposer(this.renderer);
    c.addPass(new RenderPass(scene, camera));
    c.addPass(new UnrealBloomPass(new THREE.Vector2(1024, 576), bloom, 0.6, 0.6));
    c.addPass(new ShaderPass(FilmShader));
    c.addPass(new OutputPass());
    c.setSize(this.canvas.clientWidth || innerWidth, this.canvas.clientHeight || innerHeight);
    return c;
  }

  // 3D 좌표 → 화면 좌표 (HTML 글자 띄우기용)
  toScreen(v: THREE.Vector3) {
    const p = v.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.canvas.clientWidth, y: (-p.y * 0.5 + 0.5) * this.canvas.clientHeight };
  }
}

function flameTexture() {
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 128;
  const g = cv.getContext('2d')!;
  const grd = g.createRadialGradient(32, 90, 2, 32, 80, 60);
  grd.addColorStop(0, 'rgba(255,255,230,1)');
  grd.addColorStop(0.2, 'rgba(255,200,90,0.95)');
  grd.addColorStop(0.5, 'rgba(255,110,30,0.5)');
  grd.addColorStop(1, 'rgba(255,60,0,0)');
  g.fillStyle = grd;
  g.beginPath();
  g.moveTo(32, 4);
  g.bezierCurveTo(60, 60, 58, 120, 32, 124);
  g.bezierCurveTo(6, 120, 4, 60, 32, 4);
  g.fill();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
