// 3D 무대: 어두운 방, 담요 깔린 상, 촛불, 요괴. 후처리로 빛 번짐·비네트·필름 노이즈.
import * as THREE from 'three';
import { sfx } from '../audio';
import { playCutscene } from './cutscene';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { blanketTexture, woodTexture, paperDoorTexture, setAniso } from './textures';
import { type YokaiRig } from './yokai3d';
import { buildModelYokai } from './yokaiModel';
import { PlayerArms, stainTexture, sacrificeCine } from './player3d';
import { BloodSpray } from './flesh';
import type { Body, Part } from '../core/body';
import { tweenUpdate, tween, ease } from './tween';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Yokai } from '../core/yokai';

const FilmShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, vignette: { value: 1.05 }, grain: { value: 0.03 }, tint: { value: new THREE.Vector3(1.0, 0.92, 0.82) }, flash: { value: 0 }, flashColor: { value: new THREE.Vector3(1, 0.2, 0.1) }, res: { value: new THREE.Vector2(960, 540) }, glitch: { value: 0 }, pulse: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time; uniform float vignette; uniform float grain; uniform vec3 tint; uniform float flash; uniform vec3 flashColor; uniform vec2 res; uniform float glitch; uniform float pulse;
    varying vec2 vUv;
    float rand(vec2 co){ return fract(sin(dot(co, vec2(12.9898,78.233))) * 43758.5453); }
    float bayer(vec2 p){ vec2 q = mod(floor(p), 4.0); int i = int(q.x + q.y * 4.0);
      float m[16]; m[0]=0.;m[1]=8.;m[2]=2.;m[3]=10.;m[4]=12.;m[5]=4.;m[6]=14.;m[7]=6.;m[8]=3.;m[9]=11.;m[10]=1.;m[11]=9.;m[12]=15.;m[13]=7.;m[14]=13.;m[15]=5.;
      for (int k = 0; k < 16; k++) if (k == i) return m[k] / 16.0; return 0.0; }
    void main(){
      // 낡은 비디오테이프: 가끔 줄이 밀리고 화면이 떨린다
      vec2 uv = vUv;
      float band = step(0.985 - glitch * 0.2, rand(vec2(floor(uv.y * 60.0), floor(time * 14.0))));
      uv.x += band * (rand(vec2(time, uv.y)) - 0.5) * (0.02 + glitch * 0.06);
      uv.x += sin(uv.y * 300.0 + time * 40.0) * 0.0006 * (1.0 + glitch * 8.0);
      vec2 d = (uv - 0.5) * (0.003 + glitch * 0.01);
      vec3 col = vec3(texture2D(tDiffuse, uv + d).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - d).b);
      // 바랜 색: 채도를 빼고 누렇게
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(l), col, 0.8) * tint;
      // 어두운 곳은 더 깊게 (그림자 속에 무엇이 있는지 모르게)
      col = pow(col, vec3(1.06));
      float v = smoothstep(0.92, 0.18, length((vUv - 0.5) * vec2(1.25, 1.0)) * vignette);
      col *= mix(0.2, 1.0, v);
      // 체력이 낮으면 가장자리가 붉게 맥박친다
      col = mix(col, vec3(0.35, 0.0, 0.0), pulse * (1.0 - v) * 0.85);
      // 거친 입자와 주사선
      col += (rand(uv * (time + 1.0)) - 0.5) * grain;
      col *= 0.94 + 0.06 * sin(vUv.y * res.y * 3.14159);
      // 색 단계를 줄이고 디더링 (싸구려 플라스틱 질감을 지운다)
      float lv = 40.0;
      col = floor(col * lv + bayer(gl_FragCoord.xy / 2.0)) / lv;
      col = mix(col, flashColor, flash * (1.0 - v * 0.6));
      gl_FragColor = vec4(col, 1.0);
    }`,
};

const CAM = new THREE.Vector3(0, 6.3, 7.9);
const LOOK = new THREE.Vector3(0, 1.0, -0.6);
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
  rig: YokaiRig | null = null;
  look = new THREE.Vector3(0, 6.5, 7);
  private hitGlow = 0;
  private glowColor = new THREE.Color('#ff3020');
  rimLight!: THREE.SpotLight;
  underLight!: THREE.PointLight;
  faceLight!: THREE.SpotLight;
  arms = new PlayerArms();
  armsFollow: THREE.Object3D | null = null;
  blood = new BloodSpray(4000);
  bloodFloor = 0;
  camPose: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  private stains: THREE.Mesh[] = [];
  private stainN = 0;
  embers!: THREE.Points;
  onFrame: ((t: number, dt: number) => void)[] = [];
  private shake = 0;
  private last = 0;
  // 다른 장면(뽑기 기계, 불꽃)이 화면을 차지할 때 사용
  override: { scene: THREE.Scene; camera: THREE.Camera; update?: (t: number, dt: number) => void } | null = null;
  overrideComposer: EffectComposer | null = null;

  constructor(public canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    canvas.style.imageRendering = 'pixelated';
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    setAniso(this.renderer.capabilities.getMaxAnisotropy());

    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 100);
    this.camera.position.copy(CAM);
    this.camera.lookAt(LOOK);

    this.scene.background = new THREE.Color('#030202');
    this.scene.fog = new THREE.FogExp2('#040202', 0.045);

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

    // 뒤쪽 창호지 문 (달빛이 비침). 블렌더에서 구운 방이 오면 치운다
    const door = new THREE.Mesh(new THREE.PlaneGeometry(22, 11), new THREE.MeshStandardMaterial({ map: paperDoorTexture(), emissive: new THREE.Color('#3a2a18'), emissiveIntensity: 0.6, roughness: 1 }));
    door.position.set(0, 4, -9);
    s.add(door);
    this.loadRoom(door, floor);

    // 빛
    s.add(new THREE.HemisphereLight('#3a3450', '#080504', 0.25));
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
    s.add(this.arms.group, this.blood.points);
    (this.blood.points.material as THREE.PointsMaterial).size = 0.07;
    // 요괴 윤곽을 뒤에서 차갑게 긁는 빛, 아래에서 비추는 촛불 반사
    this.rimLight = new THREE.SpotLight('#5a7ab8', 45, 16, 0.6, 0.8, 1.5);
    this.rimLight.position.set(-2.5, 7, -9);
    this.rimLight.target.position.set(0, 2, -3.9);
    s.add(this.rimLight, this.rimLight.target);
    this.underLight = new THREE.PointLight('#ff7a3a', 14, 7, 1.4);
    this.underLight.position.set(0.8, 0.35, -1.2);
    s.add(this.underLight);
    // 얼굴을 아래에서 치켜 비추는 촛불빛 (괴담 조명)
    const face = new THREE.SpotLight('#ff9050', 26, 12, 0.4, 0.95, 1.3);
    face.position.set(1.6, 0.3, 1.4);
    face.target.position.set(0, 2.2, -3.4);
    s.add(face, face.target);
    this.faceLight = face;
  }

  // 블렌더로 짓고 빛을 구운 방 (창호지 문, 금줄, 핏자국, 바닥 초). 조명 계산 없이 구운 색을 그대로 쓴다
  private roomMat: THREE.MeshBasicMaterial | null = null;
  private roomFlames: THREE.Sprite[] = [];
  // 이무기가 뜯어낸 뒷벽 구멍 (셰이더로 벽을 도려낸다)
  private hole = { center: { value: new THREE.Vector2(0.4, 3.4) }, r: { value: 0 } };
  private debris: { m: THREE.Mesh; v: THREE.Vector3; w: THREE.Vector3; life: number }[] = [];
  private night: THREE.Mesh | null = null;
  private async loadRoom(door: THREE.Mesh, floor: THREE.Mesh) {
    const base = import.meta.env.BASE_URL;
    try {
      const [gltf, tex] = await Promise.all([
        new GLTFLoader().loadAsync(`${base}room/room.glb`),
        new THREE.TextureLoader().loadAsync(`${base}room/room.webp`),
      ]);
      tex.flipY = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const mat = new THREE.MeshBasicMaterial({ map: tex });
      const hole = this.hole;
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uHoleC = hole.center;
        sh.uniforms.uHoleR = hole.r;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; uniform vec2 uHoleC; uniform float uHoleR;`).replace('void main() {', `void main() {
  float tear = 1.0;
  if (uHoleR > 0.0 && vWP.z < -8.2 && vWP.z > -9.8 && vWP.y > -0.9) {
    vec2 d = (vWP.xy - uHoleC) * vec2(0.62, 1.0); float a = atan(d.y, d.x);
    float r = uHoleR * (0.82 + 0.16 * sin(a * 5.0 + 1.0) + 0.09 * sin(a * 13.0 + 2.0) + 0.05 * sin(a * 31.0));
    float L = length(d);
    if (L < r) discard;
    tear = mix(0.25, 1.0, smoothstep(r, r * 1.18, L)); // 찢긴 가장자리는 검게 그을림
  }`).replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb *= tear;');
      };
      this.roomMat = mat;
      gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = mat; });
      this.scene.add(gltf.scene);
      this.scene.remove(door);
      floor.position.y = -1.26;
      for (const [x, y, z, k] of [[-8.6, -0.5, -7.7, 1], [8.3, -0.25, -8.0, 1], [-6.9, -0.75, -8.3, 0.7]]) {
        const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
        f.position.set(x, y, z); f.scale.set(0.2 * k, 0.4 * k, 1);
        this.scene.add(f); this.roomFlames.push(f);
      }
    } catch (e) {
      console.warn('room load failed', e);
    }
  }

  setYokai(y: Yokai | null) {
    if (this.rig) { this.yokaiGroup.remove(this.rig.group); this.rig.dispose(); this.rig = null; }
    this.yokaiGroup.scale.setScalar(1);
    this.yokaiGroup.rotation.set(0, 0, 0);
    this.yokaiGroup.position.set(0, YOKAI_Y, -3.9);
    this.hitGlow = 0;
    if (!y) return;
    this.rig = buildModelYokai(y);
    this.yokaiGroup.add(this.rig.group);
    this.hole.r.value = 0;
    if (this.night) this.night.visible = false;
    if (y.shape === 'serpent') { this.wallBreak(); return; }
    // 등장: 어둠 속에서 천천히 몸을 일으킨다
    this.yokaiGroup.position.y = YOKAI_Y - 2.6;
    tween(2200, (k) => { this.yokaiGroup.position.y = YOKAI_Y - 2.6 + k * 2.6; }, ease.outCubic);
  }

  // 이무기 등장: 벽 너머에서 몇 번 들이받다가 창호지와 문살을 뜯고 들어온다
  private async wallBreak() {
    const g = this.yokaiGroup, rig = this.rig;
    const z0 = -3.9;
    g.position.z = -13;
    if (!this.night) {
      // 벽 너머: 번개가 비추는 먹구름 밤하늘
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
      const c = cv.getContext('2d')!;
      const gr = c.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#05070e'); gr.addColorStop(0.7, '#0c0e18'); gr.addColorStop(1, '#020203');
      c.fillStyle = gr; c.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(${20 + Math.random() * 30},${22 + Math.random() * 30},${40 + Math.random() * 40},0.25)`; c.beginPath(); c.ellipse(Math.random() * 256, Math.random() * 80, 10 + Math.random() * 40, 4 + Math.random() * 10, 0, 0, 7); c.fill(); }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
      this.night = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.6, roughness: 1, fog: false }));
      this.night.position.set(0, 4, -18);
      this.scene.add(this.night);
    }
    this.night.visible = true;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    for (let i = 0; i < 3; i++) {
      await sleep(i ? 650 : 400);
      if (this.rig !== rig) return;
      sfx.hit(true); this.shakeCam(0.35 + i * 0.15);
    }
    await sleep(500);
    if (this.rig !== rig) return;
    // 뜯겨 나간다
    sfx.crack(); sfx.hit(true); sfx.drum();
    this.flash('#ffffff', 0.8); this.shakeCam(1.1);
    tween(380, (k) => { this.hole.r.value = 4.2 * k; }, ease.outCubic);
    this.spawnDebris();
    await tween(1500, (k) => { g.position.z = -13 + (z0 + 13) * k; }, ease.outCubic);
    if (this.rig !== rig) return;
    sfx.lose(); this.shakeCam(0.5);
  }

  private spawnDebris() {
    const paper = new THREE.MeshStandardMaterial({ color: '#8c7a58', roughness: 1, side: THREE.DoubleSide });
    const wood = new THREE.MeshStandardMaterial({ color: '#2a1a10', roughness: 0.9 });
    for (let i = 0; i < 46; i++) {
      const isWood = i % 3 === 0;
      const geo = isWood ? new THREE.BoxGeometry(0.06, 0.6 + Math.random() * 0.9, 0.06) : new THREE.PlaneGeometry(0.25 + Math.random() * 0.5, 0.2 + Math.random() * 0.45);
      const m = new THREE.Mesh(geo, isWood ? wood : paper);
      const a = Math.random() * Math.PI * 2, r = Math.random() * 4;
      m.position.set(this.hole.center.value.x + Math.cos(a) * r, this.hole.center.value.y + Math.sin(a) * r, -8.8);
      m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      const v = new THREE.Vector3(Math.cos(a) * (1 + Math.random() * 3), Math.sin(a) * 2 + 1 + Math.random() * 3, 5 + Math.random() * 9);
      const w = new THREE.Vector3(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4);
      this.scene.add(m);
      this.debris.push({ m, v, w, life: 3 + Math.random() * 1.5 });
    }
  }

  private setGlow(color: string, amt: number) {
    this.glowColor.set(color);
    this.hitGlow = amt;
  }

  async yokaiHit(strength = 1) {
    this.shakeCam(0.18 * strength);
    this.flash('#ff2a1a', 0.35 * Math.min(1.5, strength));
    this.rig?.head.rotation.set(-0.35 * strength, 0, 0.4 * (Math.random() < 0.5 ? -1 : 1));
    await tween(500, (k) => this.setGlow('#ff3020', (1 - k) * 1.2), ease.outCubic);
    this.hitGlow = 0;
  }

  async yokaiLaugh() {
    this.rig?.laugh();
    const g = this.yokaiGroup;
    const y0 = g.position.y;
    await tween(700, (k) => { g.position.y = y0 + Math.sin(k * Math.PI * 6) * 0.12 * (1 - k); g.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.06); });
  }

  async yokaiDie() {
    const g = this.yokaiGroup;
    this.flash('#ffffff', 0.6);
    this.rig?.laugh();
    await tween(1800, (k) => {
      g.position.y = YOKAI_Y - k * 5;
      g.rotation.z = Math.sin(k * 30) * 0.05 * (1 - k) + k * 0.4;
      this.setGlow('#ffffff', 1.5 * Math.sin(k * Math.PI));
    }, ease.inOutCubic);
    this.hitGlow = 0;
  }

  // 처형 동작: 요괴마다 다르게 다가와 덮친다
  async execute(kind: string) {
    const g = this.yokaiGroup;
    const p0 = g.position.clone();
    this.rig?.laugh();
    const lunge = (ms: number, to: [number, number, number], scale: number, e = ease.inCubic) => {
      const from = g.position.clone(), s0 = g.scale.x;
      return tween(ms, (k) => { g.position.set(from.x + (to[0] - from.x) * k, from.y + (to[1] - from.y) * k, from.z + (to[2] - from.z) * k); g.scale.setScalar(s0 + (scale - s0) * k); }, e);
    };
    const glow = (color: string, ms: number, amt = 1.4) => tween(ms, (k) => this.setGlow(color, Math.sin(k * Math.PI) * amt));
    switch (kind) {
      case 'burn':
      case 'breath':
        glow(kind === 'burn' ? '#3fa0ff' : '#ff7a20', 2600, 2);
        for (let i = 0; i < 5; i++) { this.flash(kind === 'burn' ? '#2a6aff' : '#ff6a10', 0.5); this.shakeCam(0.15); await new Promise((r) => setTimeout(r, 320)); }
        await lunge(500, [0, 5.4, 3.2], 1.8);
        break;
      case 'dark':
        await lunge(2600, [0, 3.2, -1.5], 2.6, ease.inOutCubic);
        this.rig?.eyes.forEach((e) => e.scale.multiplyScalar(1.6));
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
    this.rig?.laugh();
    this.flash('#000000', 1);
    this.hitGlow = 0;
  }

  // 카메라를 옮긴다 (연출용)
  moveCam(pos: THREE.Vector3, look: THREE.Vector3, ms: number) {
    const p0 = (this.camPose?.pos ?? CAM).clone(), l0 = (this.camPose?.look ?? LOOK).clone();
    this.camPose = { pos: p0.clone(), look: l0.clone() };
    const cp = this.camPose;
    return tween(ms, (k) => { cp.pos.lerpVectors(p0, pos, k); cp.look.lerpVectors(l0, look, k); }, ease.inOutCubic);
  }
  async resetCam(ms: number) {
    await this.moveCam(CAM.clone(), LOOK.clone(), ms);
    this.camPose = null;
  }

  // 핏자국: 상이나 바닥에 남아 지워지지 않는다
  stain(x: number, z: number, r: number, y = 0.004) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshStandardMaterial({ map: stainTexture(this.stainN), transparent: true, depthWrite: false, roughness: 0.12, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.rotation.set(-Math.PI / 2, 0, Math.random() * 6.28);
    m.position.set(x, y + this.stainN * 0.0002, z);
    this.stainN++;
    m.scale.setScalar(0.2);
    tween(500, (k) => m.scale.setScalar(0.2 + 0.8 * k), ease.outCubic);
    this.scene.add(m);
    this.stains.push(m);
    if (this.stains.length > 60) { const o = this.stains.shift()!; this.scene.remove(o); o.geometry.dispose(); }
  }
  clearStains() { for (const m of this.stains) { this.scene.remove(m); m.geometry.dispose(); } this.stains = []; }

  yokaiMouth() {
    const h = this.rig?.head;
    if (!h) return new THREE.Vector3(0, 2.4, -3.2);
    return h.localToWorld(new THREE.Vector3(0, -0.35, 0.7));
  }

  setBody(b: Body) { this.arms.setBody(b); }

  // 제물 장면: 팔·다리를 자르고 눈을 파낸다
  async sacrifice(p: Part, b: Body) {
    this.arms.setBody(b);
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    // 미리 렌더한 컷신을 먼저 틀고, 안 되면 실시간 3D 연출
    if (await playCutscene(p)) { this.shakeCam(0.4); return; }
    await sacrificeCine({
      scene: this.scene, camera: this.camera, arms: this.arms, blood: this.blood,
      get bloodFloor() { return 0; }, set bloodFloor(v: number) { self.bloodFloor = v; },
      moveCam: (a, l, ms) => this.moveCam(a, l, ms), resetCam: (ms) => this.resetCam(ms),
      flash: (c, a) => this.flash(c, a), shakeCam: (a) => this.shakeCam(a),
      stain: (x, z, r, y) => this.stain(x, z, r, y), yokaiMouth: () => this.yokaiMouth(), yokaiLaugh: () => { this.rig?.laugh(); },
    }, p);
  }

  shakeCam(a: number) { this.shake = Math.max(this.shake, a); }

  flash(color: string, amount: number) {
    const c = new THREE.Color(color);
    this.film.uniforms.flashColor.value.set(c.r, c.g, c.b);
    tween(420, (k) => { this.film.uniforms.flash.value = amount * (1 - k); });
  }

  resize() {
    const cw = this.canvas.clientWidth || innerWidth, ch = this.canvas.clientHeight || innerHeight;
    // 낮은 해상도로 그려 크게 늘린다 (옛 공포 게임처럼). 패는 읽힐 만큼.
    const k = Math.min(1, 640 / ch);
    const w = Math.round(cw * k), h = Math.round(ch * k);
    this.renderer.setSize(w, h, false);
    this.film.uniforms.res.value.set(w, h);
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
    if (this.roomMat) this.roomMat.color.setScalar(1.35 + (f - 0.85) * 1.2);
    for (const d of this.debris) {
      d.v.y -= 9.8 * dt; d.life -= dt;
      d.m.position.addScaledVector(d.v, dt);
      if (d.m.position.y < -1.2) { d.m.position.y = -1.2; d.v.set(d.v.x * 0.3, 0, d.v.z * 0.3); d.w.multiplyScalar(0.3); }
      d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt; d.m.rotation.z += d.w.z * dt;
      if (d.life <= 0) { this.scene.remove(d.m); d.m.geometry.dispose(); }
    }
    this.debris = this.debris.filter((d) => d.life > 0);
    this.roomFlames.forEach((fl, i) => { const k = i === 2 ? 0.7 : 1; fl.scale.set(0.2 * k, (0.36 + Math.sin(t * 11 + i * 2) * 0.04 + Math.random() * 0.03) * k, 1); });
    // 불티
    const p = this.embers.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i) + dt * (0.15 + (i % 5) * 0.05);
      if (y > 6) y = 0;
      p.setY(i, y);
      p.setX(i, p.getX(i) + Math.sin(t + i) * dt * 0.1);
    }
    p.needsUpdate = true;
    // 요괴: 숨, 경련, 시선, 턱
    if (this.rig) {
      this.rig.update(t, dt, this.look);
      for (const m of this.rig.skins) {
        if (!m.emissive) continue;
        if (!m.userData.e0) m.userData.e0 = { c: m.emissive.clone(), i: m.emissiveIntensity };
        const e0 = m.userData.e0 as { c: THREE.Color; i: number };
        if (this.hitGlow > 0.01) { m.emissive.copy(this.glowColor); m.emissiveIntensity = this.hitGlow; }
        else { m.emissive.copy(e0.c); m.emissiveIntensity = e0.i; }
      }
      this.rimLight.intensity = 45 + Math.sin(t * 0.7) * 10;
      this.underLight.intensity = 14 * f;
      this.faceLight.intensity = 26 * f * f;
    }
    // 카메라 흔들림
    const sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;
    this.shake *= 0.9;
    const cp = this.camPose?.pos ?? CAM, cl = this.camPose?.look ?? LOOK;
    this.camera.position.set(cp.x + sx, cp.y + sy, cp.z);
    this.camera.lookAt(cl.x + sx * 0.3, cl.y, cl.z);
    this.arms.group.visible = this.armsFollow ? this.armsFollow.visible : false;
    this.arms.update(t);
    this.blood.update(dt, this.bloodFloor);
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
