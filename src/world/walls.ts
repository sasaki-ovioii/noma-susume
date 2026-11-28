import * as THREE from 'three';
import { box } from './shapes';
import type { Diorama } from './diorama';

/** 壁の厚さ（5章） */
export const WALL_T = 0.12;
/** 床の板の厚さ（見た目だけ） */
export const SLAB = 0.1;
/** 座標が「同じ」とみなす差（layout.json は 0.005m ずれていることがある） */
export const TOL = 0.02;

/**
 * 壁が立つ線。axis が 'x' なら x 方向に伸びる線（z = line）、'z' なら z 方向（x = line）。
 * sign は外向きの向き（+1 か -1）。壁は外側に厚みを持たせる（5章）
 */
export interface WallLine {
  axis: 'x' | 'z';
  line: number;
  sign: 1 | -1;
  a: number;
  b: number;
}

export function lineNormal(l: WallLine) {
  return l.axis === 'x' ? new THREE.Vector3(0, 0, l.sign) : new THREE.Vector3(l.sign, 0, 0);
}

/** 線の a〜b の区間に、y0〜y1 の高さの壁の箱を作る */
export function wallBox(mat: THREE.Material, l: WallLine, a: number, b: number, y0: number, y1: number) {
  const len = b - a;
  const mid = (a + b) / 2;
  const off = l.line + (l.sign * WALL_T) / 2;
  if (l.axis === 'x') return box(mat, len, y1 - y0, WALL_T, mid, y0, off);
  return box(mat, WALL_T, y1 - y0, len, off, y0, mid);
}

/** 壁の箱が床の上で占める四角（当たり判定に使う） */
export function wallRect(l: WallLine, a: number, b: number) {
  const o0 = l.line;
  const o1 = l.line + l.sign * WALL_T;
  return l.axis === 'x'
    ? { x0: a, x1: b, z0: Math.min(o0, o1), z1: Math.max(o0, o1) }
    : { x0: Math.min(o0, o1), x1: Math.max(o0, o1), z0: a, z1: b };
}

export type Interval = [number, number];

/** 区間の集まりから、cut の区間を取り除く */
export function subtract(list: Interval[], cut: Interval): Interval[] {
  const out: Interval[] = [];
  for (const [a, b] of list) {
    const c0 = Math.max(a, cut[0]);
    const c1 = Math.min(b, cut[1]);
    if (c1 <= c0) {
      out.push([a, b]);
      continue;
    }
    if (c0 - a > 0) out.push([a, c0]);
    if (b - c1 > 0) out.push([c1, b]);
  }
  return out;
}

/** 短すぎる区間（ずれから生まれたもの）を捨てる */
export function dropTiny(list: Interval[], min = 0.05): Interval[] {
  return list.filter(([a, b]) => b - a >= min);
}

/** プレイヤーの頭より下から立っている壁だけ、当たり判定に入れる（窓の上の壁などは入れない） */
const BLOCK_BELOW = 1.6;

/** 壁の箱を作って g に入れ、当たり判定にも足す */
export function solid(dio: Diorama, g: THREE.Group, mat: THREE.Material, l: WallLine, a: number, b: number, y0: number, y1: number) {
  g.add(wallBox(mat, l, a, b, y0, y1));
  if (y0 < BLOCK_BELOW) dio.collision.addBlock(`wall:${g.name}`, wallRect(l, a, b));
}
