import * as THREE from 'three';
import type { Diorama } from '../world/diorama';

// デバッグ表示（11章）：C キーで、当たり判定と切り替え場所（triggers）の範囲を線で表示する。
// 赤＝ぶつかる物、水色＝ドアが閉まっているときだけぶつかる物、緑＝歩ける床、黄色＝切り替え場所

function rectLines(points: number[], x0: number, x1: number, z0: number, z1: number, y: number) {
  points.push(x0, y, z0, x1, y, z0, x1, y, z0, x1, y, z1, x1, y, z1, x0, y, z1, x0, y, z1, x0, y, z0);
}

function lines(points: number[], color: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, depthTest: false }));
  m.renderOrder = 999;
  return m;
}

export function buildCollisionLines(dio: Diorama) {
  const group = new THREE.Group();
  group.name = 'collisionLines';
  const c = dio.collision;
  const y = 0.03;
  const walk: number[] = [];
  for (const a of c.walk) {
    const h = typeof a.y === 'number' ? a.y : a.y((a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2);
    rectLines(walk, a.x0, a.x1, a.z0, a.z1, h + y);
  }
  const block: number[] = [];
  const doorBlock: number[] = [];
  for (const b of c.blocks) {
    const gy = c.groundY((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2) ?? 0;
    rectLines(b.door ? doorBlock : block, b.x0, b.x1, b.z0, b.z1, gy + y + 0.01);
  }
  const trig: number[] = [];
  for (const t of dio.triggers) {
    const gy = c.groundY(t.x, t.z) ?? 0;
    rectLines(trig, t.x - t.w / 2, t.x + t.w / 2, t.z - t.d / 2, t.z + t.d / 2, gy + y + 0.02);
  }
  group.add(lines(walk, 0x33cc66), lines(block, 0xff3344), lines(doorBlock, 0x33aaff), lines(trig, 0xffcc00));
  group.visible = false;
  dio.root.add(group);
  return group;
}
