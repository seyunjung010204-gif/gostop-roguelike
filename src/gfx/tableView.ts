// 화투패 48장을 3D로 배치하고, 판의 사건에 맞춰 움직인다
import * as THREE from 'three';
import { card, type Enhance } from '../core/cards';
import type { Match, MatchEvent, P } from '../core/match';
import { cardTexture, backTexture, veiledTexture } from './textures';
import { tween, ease, lerp, wait } from './tween';
import type { Stage } from './stage';
import { sfx } from '../audio';

export const CARD_W = 0.56, CARD_H = 0.875, CARD_T = 0.014;

interface Pose { x: number; y: number; z: number; rx: number; ry: number; rz: number; faceUp: boolean }

const edgeMat = new THREE.MeshStandardMaterial({ color: '#2a0a0c', roughness: 0.6 });

export class TableView {
  meshes = new Map<number, THREE.Mesh>();
  group = new THREE.Group();
  private ray = new THREE.Raycaster();
  private mouse = new THREE.Vector2(-9, -9);
  hovered: number | null = null;
  clickable = new Set<number>();
  highlighted = new Set<number>();
  onClick: ((id: number) => void) | null = null;
  onHover: ((id: number | null) => void) | null = null;
  slots = new Map<number, number>(); // 월 → 바닥 자리
  match: Match | null = null;
  enh: Record<number, Enhance> = {};
  hiddenField: number[] = [];
  hiddenHand: number[] = [];
  revealYokaiHand = false;
  revealSet = new Set<number>(); // 요괴 손패 중 보이는 패 (귀안·거울)
  peekTop = false; // 뒷패 맨 윗장 보기 (저승안)
  speed = 1;

  constructor(private stage: Stage) {
    stage.scene.add(this.group);
    const cv = stage.canvas;
    cv.addEventListener('pointermove', (e) => {
      const r = cv.getBoundingClientRect();
      this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    });
    cv.addEventListener('pointerleave', () => this.mouse.set(-9, -9));
    cv.addEventListener('pointerdown', (e) => {
      const r = cv.getBoundingClientRect();
      this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      const id = this.pick();
      if (id !== null && this.clickable.has(id)) this.onClick?.(id);
    });
    stage.onFrame.push((t) => this.frame(t));
  }

  private makeMesh(id: number) {
    const front = new THREE.MeshStandardMaterial({ map: cardTexture(id, this.enh[id] ?? null), roughness: 0.42, metalness: 0.05, emissive: new THREE.Color('#000'), emissiveIntensity: 0 });
    const back = new THREE.MeshStandardMaterial({ map: backTexture(), roughness: 0.5 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(CARD_W, CARD_T, CARD_H), [edgeMat, edgeMat, front, back, edgeMat, edgeMat]);
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.id = id;
    return m;
  }

  setMatch(m: Match, enh: Record<number, Enhance>, hiddenField: number[], hiddenHand: number[]) {
    this.match = m;
    this.enh = enh;
    this.hiddenField = hiddenField;
    this.hiddenHand = hiddenHand;
    for (const mesh of this.meshes.values()) this.group.remove(mesh);
    this.meshes.clear();
    this.slots.clear();
    for (let id = 0; id < 48; id++) {
      const mesh = this.makeMesh(id);
      this.meshes.set(id, mesh);
      this.group.add(mesh);
      // 처음엔 모두 뒷패 더미에
      this.apply(mesh, this.pilePose(0));
    }
    this.assignSlots();
  }

  refreshFaces() {
    for (const [id, mesh] of this.meshes) {
      const mats = mesh.material as THREE.MeshStandardMaterial[];
      const veiled = this.hiddenField.includes(id) || this.hiddenHand.includes(id);
      mats[2].map = veiled ? veiledTexture() : cardTexture(id, this.enh[id] ?? null);
      mats[2].needsUpdate = true;
    }
  }

  // ── 배치 계산 ──
  private assignSlots() {
    const m = this.match!;
    const months = new Set(m.field.map((id) => card(id).month));
    for (const [mo] of this.slots) if (!months.has(mo)) this.slots.delete(mo);
    for (const mo of months) {
      if (this.slots.has(mo)) continue;
      const used = new Set(this.slots.values());
      let s = 0;
      while (used.has(s)) s++;
      this.slots.set(mo, s);
    }
  }

  slotPos(s: number) {
    const col = s % 6, row = Math.floor(s / 6);
    return { x: -1.75 + col * 0.82, z: -0.5 + row * 1.0 };
  }

  pilePose(i: number): Pose {
    return { x: -3.55, y: 0.01 + i * CARD_T, z: 0.0, rx: 0, ry: 0.08, rz: Math.PI, faceUp: false };
  }

  private handPose(p: P, i: number, n: number): Pose {
    if (p === 0) {
      const spread = Math.min(0.64, 6.0 / Math.max(n, 1));
      const x = (i - (n - 1) / 2) * spread;
      return { x, y: 0.35 + Math.abs(x) * 0.02, z: 2.55 + Math.abs(x) * 0.03, rx: 0.95, ry: 0, rz: -x * 0.03, faceUp: true };
    }
    const spread = Math.min(0.42, 4.2 / Math.max(n, 1));
    const x = (i - (n - 1) / 2) * spread;
    return { x, y: 0.02 + i * 0.002, z: -2.4, rx: 0, ry: 0, rz: this.revealYokaiHand ? 0 : Math.PI, faceUp: this.revealYokaiHand };
  }

  private capturedPose(p: P, kindIdx: number, i: number): Pose {
    const baseX = [-3.55, -1.65, 0.45, 2.35][kindIdx];
    const z = p === 0 ? 1.5 : -1.45;
    return { x: baseX + i * 0.17, y: 0.01 + i * 0.004, z, rx: 0, ry: 0, rz: 0, faceUp: true };
  }

  private fieldPose(id: number, idxInMonth: number): Pose {
    const s = this.slots.get(card(id).month) ?? 0;
    const p = this.slotPos(s);
    return { x: p.x + idxInMonth * 0.12, y: 0.01 + idxInMonth * 0.016, z: p.z + idxInMonth * 0.06, rx: 0, ry: (idxInMonth - 1) * 0.05, rz: 0, faceUp: true };
  }

  targetPoses(): Map<number, Pose> {
    const m = this.match!;
    const out = new Map<number, Pose>();
    m.pile.forEach((id, i) => { const ps = this.pilePose(m.pile.length - 1 - i); if (i === 0 && this.peekTop) { ps.rz = 0; ps.faceUp = true; ps.y += 0.02; ps.x += 0.25; } out.set(id, ps); });
    for (const p of [0, 1] as P[]) {
      m.hands[p].forEach((id, i) => { const ps = this.handPose(p, i, m.hands[p].length); if (p === 1 && this.revealSet.has(id)) { ps.rz = 0; ps.faceUp = true; } out.set(id, ps); });
      const groups: Record<string, number[]> = { gwang: [], yeol: [], tti: [], pi: [] };
      for (const id of m.captured[p]) groups[card(id).kind].push(id);
      (['gwang', 'yeol', 'tti', 'pi'] as const).forEach((k, ki) => groups[k].forEach((id, i) => out.set(id, this.capturedPose(p, ki, i))));
    }
    this.assignSlots();
    const byMonth = new Map<number, number[]>();
    for (const id of m.field) { const mo = card(id).month; byMonth.set(mo, [...(byMonth.get(mo) ?? []), id]); }
    for (const ids of byMonth.values()) ids.forEach((id, i) => out.set(id, this.fieldPose(id, i)));
    return out;
  }

  private apply(mesh: THREE.Mesh, p: Pose) {
    mesh.position.set(p.x, p.y, p.z);
    mesh.rotation.set(p.rx, p.ry, p.rz);
  }

  private moveTo(mesh: THREE.Mesh, p: Pose, dur: number, arc = 0.6, delay = 0) {
    const from = { x: mesh.position.x, y: mesh.position.y, z: mesh.position.z, rx: mesh.rotation.x, ry: mesh.rotation.y, rz: mesh.rotation.z };
    // 회전은 가까운 쪽으로
    let rz = p.rz;
    while (rz - from.rz > Math.PI) rz -= Math.PI * 2;
    while (from.rz - rz > Math.PI) rz += Math.PI * 2;
    return tween(dur / this.speed, (k) => {
      mesh.position.set(lerp(from.x, p.x, k), lerp(from.y, p.y, k) + Math.sin(k * Math.PI) * arc, lerp(from.z, p.z, k));
      mesh.rotation.set(lerp(from.rx, p.rx, k), lerp(from.ry, p.ry, k), lerp(from.rz, rz, k));
    }, ease.inOutCubic, delay / this.speed);
  }

  // 현재 상태로 모든 카드 이동
  async layoutAll(dur = 420) {
    const poses = this.targetPoses();
    const jobs: Promise<void>[] = [];
    let n = 0;
    for (const [id, p] of poses) {
      const mesh = this.meshes.get(id)!;
      const d = mesh.position.distanceTo(new THREE.Vector3(p.x, p.y, p.z));
      if (d < 0.001 && Math.abs(mesh.rotation.z - p.rz) < 0.01) continue;
      jobs.push(this.moveTo(mesh, p, dur, Math.min(0.5, d * 0.15), n++ * 12));
    }
    await Promise.all(jobs);
  }

  async dealAnimation() {
    const poses = this.targetPoses();
    const m = this.match!;
    const order = [...m.field, ...m.hands[0], ...m.hands[1]];
    for (const [i, id] of order.entries()) {
      const mesh = this.meshes.get(id)!;
      this.moveTo(mesh, poses.get(id)!, 380, 0.8, i * 45);
      if (i % 3 === 0) setTimeout(() => sfx.card(0.4), (i * 45) / this.speed);
    }
    for (const id of m.pile) this.apply(this.meshes.get(id)!, poses.get(id)!);
    await wait((order.length * 45 + 420) / this.speed);
  }

  // 사건 재생: 낸 패/뒤집은 패를 바닥 자리로 먼저 보내고 마지막에 전체 정리
  async playEvents(evs: MatchEvent[], onSpecial: (e: MatchEvent) => Promise<void>) {
    const m = this.match!;
    for (const e of evs) {
      if (e.t === 'play' || e.t === 'flip') {
        const mesh = this.meshes.get(e.card)!;
        const mo = card(e.card).month;
        if (e.t === 'flip') {
          // 뒷패에서 뒤집기
          await this.moveTo(mesh, { ...this.pilePose(0), y: 0.6, rz: 0, faceUp: true }, 260, 0.3);
        }
        // 같은 월이 바닥에 있으면 그 위로, 없으면 빈자리
        let slot = this.slots.get(mo);
        if (slot === undefined) {
          const used = new Set(this.slots.values());
          slot = 0;
          while (used.has(slot)) slot++;
          this.slots.set(mo, slot);
        }
        const sp = this.slotPos(slot);
        const onTop = m.field.filter((x) => card(x).month === mo && x !== e.card).length;
        await this.moveTo(mesh, { x: sp.x + 0.14 + onTop * 0.06, y: 0.06 + onTop * 0.02, z: sp.z + 0.12, rx: 0, ry: 0.12, rz: 0, faceUp: true }, e.t === 'play' ? 300 : 260, 0.7);
        sfx.card(1);
        this.stage.shakeCam(0.02);
      } else if (e.t === 'special' || e.t === 'go') {
        await onSpecial(e);
      } else if (e.t === 'capture') {
        sfx.capture(e.cards.length);
      } else if (e.t === 'steal') {
        sfx.steal();
      }
    }
    await wait(120);
    await this.layoutAll(380);
  }

  // ── 상호작용 ──
  private pick(): number | null {
    this.ray.setFromCamera(this.mouse, this.stage.camera);
    const hits = this.ray.intersectObjects([...this.clickable].map((id) => this.meshes.get(id)!).filter(Boolean), false);
    return hits.length ? (hits[0].object.userData.id as number) : null;
  }

  private frame(t: number) {
    if (!this.match) return;
    const id = this.clickable.size ? this.pick() : null;
    if (id !== this.hovered) {
      this.hovered = id;
      this.onHover?.(id);
      this.stage.canvas.style.cursor = id !== null ? 'pointer' : 'default';
    }
    // 손패 들어올리기 + 같은 월 바닥 패 빛나기
    const handPoses = new Map<number, Pose>();
    this.match.hands[0].forEach((h, i) => handPoses.set(h, this.handPose(0, i, this.match!.hands[0].length)));
    for (const [cid, mesh] of this.meshes) {
      const mat = (mesh.material as THREE.MeshStandardMaterial[])[2];
      const hp = handPoses.get(cid);
      if (hp && this.clickable.has(cid)) {
        const lift = cid === this.hovered ? 0.35 : 0;
        mesh.position.y += (hp.y + lift - mesh.position.y) * 0.25;
        mesh.position.z += (hp.z - lift * 0.4 - mesh.position.z) * 0.25;
      }
      const glow = this.highlighted.has(cid) ? 0.55 + Math.sin(t * 6) * 0.25 : cid === this.hovered ? 0.25 : 0;
      mat.emissive.set(this.highlighted.has(cid) ? '#ffb040' : '#ffffff');
      mat.emissiveIntensity += (glow - mat.emissiveIntensity) * 0.2;
    }
  }

  worldOf(id: number) {
    return this.meshes.get(id)?.position.clone() ?? new THREE.Vector3();
  }
}
