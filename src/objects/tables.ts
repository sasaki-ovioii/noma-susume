import * as THREE from 'three';
import type { ObjSpec } from '../core/data';
import { bar, box, cyl } from '../world/shapes';
import type { BuildCtx, Frame } from './context';

// 台の仲間（table, small_table, counter, register_counter, kitchen, basket, menu_book）

/** テーブルの天板の厚さ（6章の表） */
const TOP = 0.04;
/** メニューブックの大きさ（6章の表：0.30×0.21×0.02m） */
const MENU = { w: 0.3, d: 0.21, t: 0.02 };
/** テーブルの下に置くかごの大きさ（窓際のかご f2_basket と同じ） */
const BASKET = { w: 0.3, d: 0.26, h: 0.26 };

export function table(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const mat = ctx.mats.get('oak');
  const { W, D, H, group } = f;
  group.add(box(mat, W, TOP, D, 0, H - TOP, 0));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) group.add(box(mat, 0.04, H - TOP, 0.04, sx * (W / 2 - 0.05), 0, sz * (D / 2 - 0.05)));
  }
  if (o.basketUnder) basketMesh(f, ctx, BASKET.w, BASKET.d, BASKET.h, 0, 0);
}

/** ソファー席の小テーブルの寸法（6章の表。参考画像は ref/sofa-tables/） */
const SMALL = {
  /** 木：板の厚さ、中に収めるかご（幅×奥行×高さ） */
  board: 0.02,
  woodBasket: { w: 0.3, d: 0.3, h: 0.24 },
  /** 黒：丸い天板の直径と厚さ、脚の太さ、脚の付け根と床での中心からの距離、脚のあいだのかご（直径×高さ） */
  topD: 0.36,
  topT: 0.02,
  leg: 0.015,
  legTopR: 0.14,
  legFloorR: 0.2,
  blackBasket: { d: 0.22, h: 0.14 },
};

/**
 * ソファー席の小テーブル。正面（facing）をソファーに向けて置く。
 * wood：oak の板3枚の「コ」の字を縦に立てた形。開いている側（+z）がソファー側で、背板は -z 側。中にかご。
 * black：ironBlack の丸い天板と、下に向かって少し開く細い脚3本。脚のあいだの床に小さなかご
 */
export function smallTable(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const { W, D, H, group } = f;
  const t = SMALL.board;
  if (o.style === 'black') {
    const mat = ctx.mats.get('ironBlack');
    const r = SMALL.topD / 2;
    group.add(cyl(mat, r, r, SMALL.topT, 0, H - SMALL.topT, 0, 16));
    for (let i = 0; i < 3; i++) {
      // 1本はソファーと反対側（-z）、残りの2本はソファー側の左右
      const a = Math.PI / 2 + (i * Math.PI * 2) / 3;
      const dir = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
      const top = dir.clone().multiplyScalar(SMALL.legTopR).setY(H - SMALL.topT);
      const floor = dir.clone().multiplyScalar(SMALL.legFloorR);
      group.add(bar(mat, top, floor, SMALL.leg));
    }
    const b = SMALL.blackBasket;
    basketMesh(f, ctx, b.d, b.d, b.h, 0, 0);
    return;
  }
  const mat = ctx.mats.get('oak');
  group.add(box(mat, W, t, D, 0, 0, 0)); // 底板
  group.add(box(mat, W, H - 2 * t, t, 0, t, -D / 2 + t / 2)); // 背板（ソファーと反対側）
  group.add(box(mat, W, t, D, 0, H - t, 0)); // 天板
  const b = SMALL.woodBasket;
  basketMesh(f, ctx, b.w, b.d, b.h, 0, t / 2, t);
}

/** 窓際カウンター（窓に沿った長い天板と脚） */
export function counter(_o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const mat = ctx.mats.get('lightWood');
  const { W, D, H, group } = f;
  group.add(box(mat, W, TOP, D, 0, H - TOP, 0));
  const n = Math.max(2, Math.round(W / 1.7) + 1);
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + 0.04 + ((W - 0.08) * i) / (n - 1);
    group.add(box(mat, 0.04, H - TOP, D - 0.06, x, 0, 0));
  }
}

function basketMesh(f: Frame, ctx: BuildCtx, w: number, d: number, h: number, x: number, z: number, y = 0) {
  const r = Math.min(w, d) / 2;
  const m = cyl(ctx.mats.get('rattan'), r, r * 0.8, h, x, y, z, 8);
  m.scale.x = w / d >= 1 ? w / d : 1;
  f.group.add(m);
}

/** かご（上が少し広がった8角形の円柱） */
export function basket(_o: ObjSpec, f: Frame, ctx: BuildCtx) {
  basketMesh(f, ctx, f.W, f.D, f.H, 0, 0);
}

/** メニューブック。color は表紙の色（palette のキー。ベージュの menuBeige と青の menuBlue） */
export function menuBook(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  f.group.add(box(ctx.mats.get(o.color ?? 'menuBlue'), MENU.w, MENU.t, MENU.d, 0, 0, 0));
}

/** レジ。platformY の分だけ上げた台の上に置く。正面（客側）が +z */
export function registerCounter(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const wood = ctx.mats.get('lightWood');
  const { W, D, H, group } = f;
  const p = o.platformY ?? 0;
  if (p > 0) group.add(box(ctx.mats.get('floorConcrete'), W, p, D, 0, 0, 0));
  group.add(box(wood, W, H, D, 0, p, 0));
  // plain は、L字に延ばした部分などの台だけ（上の道具は置かない）
  if (o.plain) return;
  const top = p + H;
  group.add(box(ctx.mats.get('applianceWhite'), 0.3, 0.12, 0.3, -W / 2 + 0.3, top, 0));
  group.add(box(ctx.mats.get('ironBlack'), 0.25, 0.18, 0.2, W / 2 - 0.3, top, -0.03));
  group.add(box(ctx.mats.get('oak'), 0.35, 0.15, 0.25, 0, top, 0));
  if (o.menuBoard) {
    // 客側に立てる、文字だけのメニュー板（白い板。文字は6段目で）
    group.add(box(ctx.mats.get('signWhite'), 0.32, 0.45, 0.015, W / 2 - 0.25, top, D / 2 - 0.05));
  }
}

/** キッチン（壁沿いにL字の調理台。入れない） */
export function kitchen(_o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const mat = ctx.mats.get('applianceWhite');
  const { W, D, H, group } = f;
  const depth = 0.6;
  // 奥（-z）の辺と、左（-x）の辺に沿わせる
  group.add(box(mat, W, H, depth, 0, 0, -D / 2 + depth / 2));
  group.add(box(mat, depth, H, D - depth, -W / 2 + depth / 2, 0, depth / 2));
}
