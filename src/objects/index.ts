import * as THREE from 'three';
import type { ObjSpec } from '../core/data';
import { seededRandom } from '../world/random';
import type { Builder, BuildCtx, Frame } from './context';
import { displayShelf, islandShelf, pictureBookShelf, pocketRack, studyShelf, usedBookShelf, wallShelf } from './shelves';
import { bench, chair, sofa, wallBench } from './seating';
import { basket, counter, kitchen, menuBook, registerCounter, smallTable, table } from './tables';
import { aircon, clock, dinosaur, doorProp, floorMat, globeLight, nothing, pendantLight, plantLarge, speaker, wallFrame } from './decor';
import { poleSign, signAframe, usageGuide } from './signs';
import { bike, utilityPole } from './streetProps';

// type ごとの作り方（6章の表）。階段の壁に付けるもの（book_ledges など）は world/stairs.ts で作る
const BUILDERS: Record<string, Builder> = {
  wall_shelf: wallShelf,
  used_book_shelf: usedBookShelf,
  island_shelf: islandShelf,
  display_shelf: displayShelf,
  picture_book_shelf: pictureBookShelf,
  study_shelf: studyShelf,
  pocket_rack: pocketRack,
  pillar: (_o, f, ctx) => {
    f.group.add(boxAll(f, ctx.mats.get('wallWhite')));
  },
  sofa,
  chair,
  bench,
  wall_bench: wallBench,
  table,
  small_table: smallTable,
  counter,
  basket,
  menu_book: menuBook,
  register_counter: registerCounter,
  kitchen,
  staff_area: nothing,
  area: nothing,
  pendant_light: pendantLight,
  globe_light: globeLight,
  speaker,
  clock,
  wall_frame: wallFrame,
  aircon,
  door_prop: doorProp,
  floor_mat: floorMat,
  dinosaur,
  plant_large: plantLarge,
  usage_guide: usageGuide,
  sign_aframe: signAframe,
  pole_sign: poleSign,
  utility_pole: utilityPole,
  bike,
};

const unit = new THREE.BoxGeometry(1, 1, 1);
function boxAll(f: Frame, mat: THREE.Material) {
  const m = new THREE.Mesh(unit, mat);
  m.scale.set(f.W, f.H, f.D);
  m.position.y = f.H / 2;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

const DEG = Math.PI / 180;

/** facing（0=奥, 90=右, 180=手前, 270=左）を、+z を正面にした物の y 回転に直す */
export function facingToRotY(facing: number) {
  return (180 - facing) * DEG;
}

/** 壁に付ける物の、正面の向き（部屋の内側を向く） */
export const WALL_FACING: Record<string, number> = { north: 180, south: 0, east: 270, west: 90 };

/** type ごとの、facing がないときの向き */
const DEFAULT_FACING: Record<string, number> = { island_shelf: 90 };

export function hasBuilder(type: string) {
  return type in BUILDERS;
}

/**
 * layout.json のオブジェクトをひとつ作って parent に入れる。
 * x, z は物の中心、y は床からの高さ（壁に貼る板や時計は中心の高さ）
 */
export function buildObject(o: ObjSpec, ctx: BuildCtx, parent: THREE.Object3D, floorY = 0) {
  const builder = BUILDERS[o.type];
  if (!builder) {
    console.warn(`作り方のない type です：${o.type}（${o.id}）`);
    return;
  }
  const facing = o.facing ?? (o.wall ? WALL_FACING[o.wall] : undefined) ?? DEFAULT_FACING[o.type] ?? 180;
  const sideways = Math.round(facing / 90) % 2 === 1 && facing % 90 === 0;
  const w = o.w ?? 0;
  const d = o.d ?? 0;
  const group = new THREE.Group();
  group.name = o.id;
  group.position.set(o.x ?? 0, floorY + (o.y ?? 0), o.z ?? 0);
  group.rotation.y = facingToRotY(facing);
  parent.add(group);
  const f: Frame = {
    group,
    parent,
    W: sideways ? d : w,
    D: sideways ? w : d,
    H: o.h ?? 0,
    rng: seededRandom(o.id),
  };
  builder(o, f, ctx);
}

/** 座標をそのまま使う物（階段の壁の小物など）のための Frame */
export function rawFrame(o: ObjSpec, parent: THREE.Object3D): Frame {
  const group = new THREE.Group();
  group.name = o.id;
  parent.add(group);
  return { group, parent, W: 0, D: 0, H: 0, rng: seededRandom(o.id) };
}

/** 通れる物（当たり判定に入れない） */
const PASSABLE = new Set(['area', 'floor_mat', 'staff_area']);

/**
 * 家具の床に接する範囲（x, z, w, d の四角。8章）。床に接しない小物（y があるもの）や壁に付ける物は null。
 * 観葉植物は、階段の踊り場では y に踊り場の高さが入っているが、床に置く物なので入れる
 */
export function footprint(o: ObjSpec): { x: number; z: number; w: number; d: number } | null {
  if (PASSABLE.has(o.type) || o.wall) return null;
  if (o.y !== undefined && o.type !== 'plant_large') return null;
  if (o.type === 'utility_pole') {
    const r = o.radius ?? 0.15;
    return { x: o.x ?? 0, z: o.z ?? 0, w: 2 * r, d: 2 * r };
  }
  if (o.w === undefined || o.d === undefined) return null;
  return { x: o.x ?? 0, z: o.z ?? 0, w: o.w, d: o.d };
}
