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
