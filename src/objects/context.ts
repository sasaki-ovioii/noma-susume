import * as THREE from 'three';
import type { Config, ObjSpec, Palette } from '../core/data';
import type { Materials } from '../world/materials';
import type { BookBatch } from '../world/books';
import { pick, type Rng } from '../world/random';

/** オブジェクトを作るときに共通で使うもの */
export interface BuildCtx {
  mats: Materials;
  books: BookBatch;
  palette: Palette;
  config: Config;
  /** 階段など、場所によって床の高さが変わる箱庭で、その位置の歩く面の高さ */
  surfaceY?: (x: number, z: number) => number;
}

/**
 * オブジェクトひとつ分の座標。
 * group の中では、正面（facing）が +z、W が正面から見た横幅（x方向）、D が奥行き（z方向）、
 * 原点は床に接する面の中心。
 */
export interface Frame {
  group: THREE.Group;
  /** group の親（箱庭、または消える壁） */
  parent: THREE.Object3D;
  W: number;
  D: number;
  H: number;
  rng: Rng;
}

export type Builder = (o: ObjSpec, f: Frame, ctx: BuildCtx) => void;

/** 本を1冊足す（frame の中の座標で） */
export function addBook(
  f: Frame,
  ctx: BuildCtx,
  pos: THREE.Vector3Like,
  size: THREE.Vector3Like,
  color: string,
  rot?: { x?: number; y?: number; z?: number },
) {
  f.group.updateMatrix();
  ctx.books.add(f.parent, f.group.matrix, pos, size, color, rot);
}

export function bookColor(f: Frame, ctx: BuildCtx) {
  return pick(f.rng, ctx.palette.books);
}

/** 古本らしく、本の色を少しくすませる（彩度を下げる。10章） */
export function mutedBookColor(f: Frame, ctx: BuildCtx) {
  const c = new THREE.Color(bookColor(f, ctx));
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s * 0.5, hsl.l * 0.9 + 0.03);
  return `#${c.getHexString()}`;
}

const _m = new THREE.Matrix4();
const _b = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

/**
 * 表紙を前に向けた本を1冊足す。表紙には、本の色の上に別の色の帯を1本入れて「表紙らしく」見せる（10章）。
 * pos は本の中心、size は (幅, 高さ, 厚さ)、rot は本の傾き
 */
export function addCoverBook(
  f: Frame,
  ctx: BuildCtx,
  pos: THREE.Vector3Like,
  size: THREE.Vector3Like,
  rot: { x?: number; y?: number; z?: number },
) {
  const color = bookColor(f, ctx);
  let band = bookColor(f, ctx);
  for (let i = 0; i < 4 && band === color; i++) band = bookColor(f, ctx);
  addBook(f, ctx, pos, size, color, rot);
  // 帯：表紙の面のすぐ前に、薄い板を重ねる
  f.group.updateMatrix();
  _e.set(rot.x ?? 0, rot.y ?? 0, rot.z ?? 0, 'YXZ');
  _q.setFromEuler(_e);
  _m.compose(new THREE.Vector3(pos.x, pos.y, pos.z), _q, new THREE.Vector3(1, 1, 1));
  const bh = size.y * (0.12 + f.rng() * 0.1);
  const by = size.y * (-0.3 + f.rng() * 0.45);
  _b.compose(new THREE.Vector3(0, by, size.z / 2 + 0.0015), new THREE.Quaternion(), new THREE.Vector3(size.x * 1.002, bh, 0.002));
  ctx.books.addMatrix(f.parent, f.group.matrix.clone().multiply(_m).multiply(_b), band);
}
