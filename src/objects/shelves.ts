import type { Material } from 'three';
import type { ObjSpec } from '../core/data';
import { box } from '../world/shapes';
import { range } from '../world/random';
import { addBook, bookColor, type BuildCtx, type Frame } from './context';

// 本棚の仲間（wall_shelf, used_book_shelf, island_shelf, display_shelf, picture_book_shelf, study_shelf, pocket_rack）
// 2段目は位置と大きさがわかる形まで。10章の作り込み（本の傾き・表紙の帯・古本のくすんだ色など）は6段目

/** 棚板の厚さ（6章の表） */
const BOARD = 0.02;
/** 壁付けの本棚の、いちばん下の斜めの台の高さ */
const BASE_TOP = 0.35;
const BASE_SLANT = 0.25;

/** 段に本の背を並べる。x0〜x1 の幅の fill の割合だけ、左から詰める */
export function fillSpines(
  f: Frame,
  ctx: BuildCtx,
  x0: number,
  x1: number,
  y: number,
  gap: number,
  zFront: number,
  maxDepth: number,
  fill: number,
  dir = 1,
) {
  const limit = (x1 - x0) * fill;
  let used = 0;
  while (true) {
    const t = range(f.rng, 0.02, 0.04);
    if (used + t > limit) break;
    const h = Math.min(range(f.rng, 0.15, 0.24), gap - 0.03);
    const d = Math.min(range(f.rng, 0.13, 0.18), maxDepth);
    const x = x0 + used + t / 2;
    addBook(f, ctx, { x, y: y + h / 2, z: zFront - (dir * d) / 2 }, { x: t, y: h, z: d }, bookColor(f, ctx));
    used += t + 0.001;
  }
}

/** 段に本を表紙を前に向けて立てる */
export function fillFaceout(
  f: Frame,
  ctx: BuildCtx,
  x0: number,
  x1: number,
  y: number,
  gap: number,
  z: number,
  count: number,
  tilt: number,
  dir = 1,
  size = { w: 0.14, h: 0.2 },
) {
  const step = (x1 - x0) / count;
  for (let i = 0; i < count; i++) {
    const w = size.w * range(f.rng, 0.93, 1.07);
    const h = Math.min(size.h * range(f.rng, 0.95, 1.05), gap - 0.04);
    const t = range(f.rng, 0.02, 0.03);
    addBook(
      f,
      ctx,
      { x: x0 + step * (i + 0.5), y: y + h / 2, z },
      { x: w, y: h, z: t },
      bookColor(f, ctx),
      { x: -tilt * dir, y: dir < 0 ? Math.PI : 0 },
    );
  }
}

/** 正面が開いた箱（背板・側板・天板・底板） */
function carcass(f: Frame, mat: Material, back = true) {
  const { W, D, H, group } = f;
  if (back) group.add(box(mat, W, H, BOARD, 0, 0, -D / 2 + BOARD / 2));
  group.add(box(mat, BOARD, H, D, -W / 2 + BOARD / 2, 0, 0));
  group.add(box(mat, BOARD, H, D, W / 2 - BOARD / 2, 0, 0));
  group.add(box(mat, W, BOARD, D, 0, H - BOARD, 0));
}

/** wall_shelf と used_book_shelf の共通部分 */
function wallShelfBody(o: ObjSpec, f: Frame, ctx: BuildCtx, tiers: number, display: string, fill: number) {
  const mat = ctx.mats.get('shelfWhite');
  const { W, D, H, group } = f;
  carcass(f, mat);
  const xi0 = -W / 2 + BOARD;
  const xi1 = W / 2 - BOARD;
  const Wi = xi1 - xi0;

  // いちばん下の低い台（前を少し下げた斜めの板）
  group.add(box(mat, Wi, 0.08, D - BOARD, 0, 0, BOARD / 2));
  const slant = box(mat, Wi, BOARD, D - BOARD, 0, 0.1, BOARD / 2);
  slant.rotation.x = BASE_SLANT * 0.4;
  group.add(slant);

  const gap = (H - BOARD - BASE_TOP) / tiers;
  for (let i = 0; i < tiers; i++) {
    const y = BASE_TOP + i * gap;
    group.add(box(mat, Wi, BOARD, D - BOARD, 0, y - BOARD, BOARD / 2));
    if (display === 'faceout') {
      fillFaceout(f, ctx, xi0, xi1, y, gap, D / 2 - 0.1, 3 + Math.floor(f.rng() * 2), 0.17);
    } else {
      fillSpines(f, ctx, xi0, xi1, y, gap, D / 2 - 0.02, D - BOARD - 0.02, fill);
    }
  }
  // 斜めの台の上
  if (display === 'faceout') {
    fillFaceout(f, ctx, xi0, xi1, 0.11, BASE_TOP - 0.06, D / 2 - 0.12, 4, BASE_SLANT + 0.1);
  } else {
    fillSpines(f, ctx, xi0, xi1, 0.12, BASE_TOP - 0.12, D / 2 - 0.02, D - BOARD - 0.02, fill);
  }

  if (o.topSign) {
    group.add(box(ctx.mats.get('ironBlack'), 0.3, 0.1, 0.01, 0, H, D / 2 - 0.08));
  }
}

export function wallShelf(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  wallShelfBody(o, f, ctx, o.tiers ?? 6, o.display ?? 'spine', 0.8);
}

export function usedBookShelf(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  wallShelfBody(o, f, ctx, 5, 'spine', 1.0);
  const top = f.H;
  const props: string[] = o.topProps ?? [];
  const n = props.length;
  props.forEach((p, i) => {
    const x = -f.W / 2 + (f.W * (i + 0.5)) / n;
    if (p === 'plaque') {
      f.group.add(box(ctx.mats.get('lightWood'), 0.3, 0.1, 0.03, x, top, 0));
    } else if (p === 'frame') {
      f.group.add(box(ctx.mats.get('oak'), 0.22, 0.28, 0.02, x, top, 0));
      f.group.add(box(ctx.mats.get('canvasWhite'), 0.17, 0.22, 0.01, x, top + 0.03, 0.012));
    } else if (p === 'paper_stand') {
      f.group.add(box(ctx.mats.get('ironBlack'), 0.16, 0.02, 0.1, x, top, 0));
      f.group.add(box(ctx.mats.get('signWhite'), 0.15, 0.21, 0.005, x, top + 0.02, 0));
    }
  });
}

/** 両面の棚（東西の両面に棚板3段）。この関数の中では +z が東、-z が西 */
export function islandShelf(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const mat = ctx.mats.get('darkWood');
  const { W, D, H, group } = f;
  const base = 0.08;
  group.add(box(mat, W, base, D, 0, 0, 0));
  group.add(box(mat, W, H, BOARD, 0, 0, 0)); // 真ん中の仕切り
  group.add(box(mat, BOARD, H, D, -W / 2 + BOARD / 2, 0, 0));
  group.add(box(mat, BOARD, H, D, W / 2 - BOARD / 2, 0, 0));
  const xi0 = -W / 2 + BOARD;
  const xi1 = W / 2 - BOARD;
  const tiers = 3;
  const slope = !!o.topSlope;
  if (!slope) group.add(box(mat, W, BOARD, D, 0, H - BOARD, 0));
  const gap = (H - BOARD - base) / tiers;
  const half = D / 2 - BOARD / 2;
  for (const dir of [1, -1]) {
    for (let i = 0; i < tiers; i++) {
      const y = base + i * gap;
      if (i > 0) group.add(box(mat, xi1 - xi0, BOARD, half, 0, y - BOARD, (dir * (D / 2 + BOARD / 2)) / 2));
      if (slope && i === tiers - 1) {
        // 上の段は斜めの台にして、雑誌の表紙を見せる
        const s = box(mat, xi1 - xi0, BOARD, half * 1.15, 0, y + gap * 0.35, (dir * D) / 4);
        s.rotation.x = dir * 0.7;
        group.add(s);
        fillFaceout(f, ctx, xi0, xi1, y + 0.05, gap + 0.1, (dir * D) / 4 + dir * 0.02, 3, 0.8, dir, { w: 0.21, h: 0.28 });
      } else {
        fillSpines(f, ctx, xi0, xi1, y, gap, dir * (D / 2 - 0.02), half - 0.03, 0.85, dir);
      }
    }
  }
}

/** 展示棚（オーク色、両面とも開いている） */
export function displayShelf(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const mat = ctx.mats.get('oak');
  const { W, D, H, group } = f;
  carcass(f, mat, false);
  const base = 0.06;
  group.add(box(mat, W, base, D, 0, 0, 0));
  const tiers = o.tiers ?? 3;
  const gap = (H - BOARD - base) / tiers;
  const xi0 = -W / 2 + BOARD;
  const xi1 = W / 2 - BOARD;
  for (let i = 0; i < tiers; i++) {
    const y = base + i * gap;
    if (i > 0) group.add(box(mat, xi1 - xi0, BOARD, D, 0, y - BOARD, 0));
    fillFaceout(f, ctx, xi0, xi1, y, gap, 0.05, 2 + Math.floor(f.rng() * 2), 0.12);
  }
}

/** 絵本の棚（低い棚。上の段は斜めで表紙を見せ、下の段は背表紙） */
export function pictureBookShelf(_o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const mat = ctx.mats.get('lightWood');
  const { W, D, H, group } = f;
  group.add(box(mat, W, H * 0.7, BOARD, 0, 0, -D / 2 + BOARD / 2));
  group.add(box(mat, BOARD, H, D, -W / 2 + BOARD / 2, 0, 0));
  group.add(box(mat, BOARD, H, D, W / 2 - BOARD / 2, 0, 0));
  group.add(box(mat, W, 0.06, D, 0, 0, 0));
  const xi0 = -W / 2 + BOARD;
  const xi1 = W / 2 - BOARD;
  const low = H * 0.35;
  group.add(box(mat, xi1 - xi0, BOARD, D, 0, low, 0));
  fillSpines(f, ctx, xi0, xi1, 0.06, low - 0.06, D / 2 - 0.02, D - 0.05, 0.85);
  const s = box(mat, xi1 - xi0, BOARD, D * 1.1, 0, low + (H - low) / 2 - 0.05, 0);
  s.rotation.x = 0.9;
  group.add(s);
  fillFaceout(f, ctx, xi0, xi1, low + 0.12, H - low, 0.06, 4, 0.9, 1, { w: 0.22, h: 0.24 });
}

/** 学習参考書の棚（低い箱型の棚。前に教科の札） */
export function studyShelf(_o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const mat = ctx.mats.get('lightWood');
  const { W, D, H, group } = f;
  carcass(f, mat);
  group.add(box(mat, W, 0.05, D, 0, 0, 0));
  const tiers = 3;
  const gap = (H - BOARD - 0.05) / tiers;
  const xi0 = -W / 2 + BOARD;
  const xi1 = W / 2 - BOARD;
  const label = ctx.mats.get('signWhite');
  for (let i = 0; i < tiers; i++) {
    const y = 0.05 + i * gap;
    if (i > 0) group.add(box(mat, xi1 - xi0, BOARD, D - BOARD, 0, y - BOARD, BOARD / 2));
    fillSpines(f, ctx, xi0, xi1, y, gap, D / 2 - 0.03, D - 0.06, 0.85);
    for (let k = 0; k < 3; k++) {
      group.add(box(label, 0.12, 0.035, 0.005, xi0 + ((xi1 - xi0) * (k + 0.5)) / 3, y - BOARD - 0.004, D / 2 + 0.003));
    }
  }
}

/** 布のポケットのラック */
export function pocketRack(_o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const wood = ctx.mats.get('lightWood');
  const cloth = ctx.mats.get('canvasWhite');
  const { W, D, H, group } = f;
  for (const s of [-1, 1]) {
    group.add(box(wood, 0.03, H, 0.03, (s * (W - 0.03)) / 2, 0, 0));
    group.add(box(wood, 0.03, 0.02, D, (s * (W - 0.03)) / 2, 0, 0));
  }
  group.add(box(wood, W, 0.03, 0.03, 0, H - 0.03, 0));
  const top = H - 0.06;
  const bottom = 0.15;
  group.add(box(cloth, W - 0.06, top - bottom, 0.01, 0, bottom, 0));
  const rows = 3;
  const cols = 3;
  const rowH = (top - bottom) / rows;
  for (let r = 0; r < rows; r++) {
    const y = bottom + r * rowH + 0.02;
    group.add(box(cloth, W - 0.08, rowH * 0.45, 0.03, 0, y, 0.02));
    for (let c = 0; c < cols; c++) {
      const x = -W / 2 + 0.04 + ((W - 0.08) * (c + 0.5)) / cols;
      addBook(f, ctx, { x, y: y + rowH * 0.45, z: 0.02 }, { x: 0.07, y: 0.09, z: 0.02 }, bookColor(f, ctx));
    }
  }
}
