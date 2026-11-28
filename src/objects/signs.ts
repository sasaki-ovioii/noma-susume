import * as THREE from 'three';
import type { ObjSpec } from '../core/data';
import { box, plane } from '../world/shapes';
import { pick, range } from '../world/random';
import { textMaterial, type TextLine } from '../world/textTexture';
import type { BuildCtx, Frame } from './context';

// 文字の入った板（usage_guide, sign_aframe, pole_sign, morning_board, flyers）
// 文字はキャンバスのテクスチャ。ブラウザの標準のゴシック体（4章）

/** 使い方ガイドの文字（10章） */
const GUIDE = [
  ['BUY', '本だけのお買い物も歓迎'],
  ['CAFE', 'ドリンクや軽食だけでも歓迎'],
  ['READ', '店内の本は買う前に読めます'],
];

/** 文を「、」のあとと、max 文字ごとに区切る */
function wrap(text: string, max: number): string[] {
  const out: string[] = [];
  for (const part of text.split(/(?<=、)/)) {
    for (let i = 0; i < part.length; i += max) out.push(part.slice(i, i + max));
  }
  return out;
}

function guideMaterial(ctx: BuildCtx, w: number, h: number) {
  const ink = ctx.mats.color('ironBlack');
  const lines: TextLine[] = [];
  const aspect = h / w;
  const block = 1 / GUIDE.length;
  // 文字の大きさはキャンバスの高さに対する割合。縦長と横長で変える
  const titleSize = aspect >= 1 ? 0.07 : 0.1;
  const bodySize = aspect >= 1 ? 0.042 : 0.062;
  GUIDE.forEach(([title, body], i) => {
    const y0 = block * i;
    lines.push({ text: title, color: ink, size: titleSize, y: y0 + block * 0.36, bold: true });
    lines.push({ text: body, color: ink, size: bodySize, y: y0 + block * 0.7 });
  });
  return textMaterial({ width: 512, aspect, background: ctx.mats.color('signWhite'), lines });
}

/** 使い方ガイド。standing なら小さな台で立て、そうでなければ壁に貼る（y は板の中心） */
export function usageGuide(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const w = o.w ?? 0.6;
  const h = o.h ?? 0.8;
  const t = 0.015;
  const board = new THREE.Group();
  board.add(box(ctx.mats.get('signWhite'), w, h, t, 0, -h / 2, t / 2));
  const face = plane(guideMaterial(ctx, w, h), w, h);
  face.position.z = t + 0.001;
  board.add(face);
  if (o.standing) {
    f.group.add(box(ctx.mats.get('ironBlack'), w * 0.5, 0.02, 0.08, 0, 0, 0));
    board.position.set(0, h / 2 + 0.01, 0);
    board.rotation.x = -0.15;
  }
  f.group.add(board);
}

/** 立て看板（A字型。ironBlack の枠に白い板を張り、text の文字を書く） */
export function signAframe(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const { W, D, H, group } = f;
  const a = Math.atan2(D / 2, H);
  const len = Math.hypot(H, D / 2);
  const lines = wrap(o.text ?? '', 7);
  const ink = ctx.mats.color('ironBlack');
  const mat = textMaterial({
    width: 384,
    aspect: (len - 0.1) / (W - 0.08),
    background: ctx.mats.color('signWhite'),
    lines: lines.map((text, i) => ({
      text,
      color: ink,
      size: 0.075,
      bold: true,
      y: 0.5 + (i - (lines.length - 1) / 2) * 0.11,
    })),
  });
  for (const s of [1, -1]) {
    const leaf = new THREE.Group();
    leaf.add(box(ctx.mats.get('ironBlack'), W, len, 0.03, 0, -len / 2, 0));
    const face = plane(mat, W - 0.08, len - 0.1);
    face.position.z = 0.016;
    leaf.add(face);
    leaf.position.set(0, H / 2, (s * D) / 4);
    leaf.rotation.set(-s * a, s < 0 ? Math.PI : 0, 0, 'YXZ');
    group.add(leaf);
  }
}

/** 電柱の足元の看板。白い箱に text の文字（v0.1は昼なので光らせない） */
export function poleSign(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const { W, D, H, group } = f;
  group.add(box(ctx.mats.get('signWhite'), W, H, D, 0, 0, 0));
  const text: string[] = Array.isArray(o.text) ? o.text : [o.text ?? ''];
  const ink = ctx.mats.color('ironBlack');
  const face = plane(
    textMaterial({
      width: 256,
      aspect: (H * 0.6) / W,
      background: ctx.mats.color('signWhite'),
      lines: text.map((t, i) => ({ text: t, color: ink, size: 0.16, bold: true, y: 0.5 + (i - (text.length - 1) / 2) * 0.3 })),
    }),
    W * 0.95,
    H * 0.6,
  );
  face.position.set(0, H * 0.6, D / 2 + 0.002);
  group.add(face);
}

// ---- 階段の壁に付けるもの（座標は階段の箱庭の座標で、wall の壁グループに入れる）----

/** モーニングの案内（黒い板に白い文字で「MORNING」、下に文字の代わりの細い線）。y は板の中心 */
export function morningBoard(o: ObjSpec, f: Frame, ctx: BuildCtx, wallZ: number) {
  const w = o.w ?? 0.32;
  const h = o.h ?? 0.45;
  const white = ctx.mats.color('signWhite');
  const mat = textMaterial({
    width: 256,
    aspect: h / w,
    background: ctx.mats.color('ironBlack'),
    lines: [{ text: 'MORNING', color: white, size: 0.09, y: 0.18, bold: true }],
    rules: [0.36, 0.46, 0.56, 0.66, 0.76].map((y, i) => ({ x0: 0.15, x1: i % 2 ? 0.7 : 0.85, y, color: white, width: 0.012 })),
  });
  const g = new THREE.Group();
  g.add(box(ctx.mats.get('ironBlack'), w, h, 0.015, 0, -h / 2, 0.0075));
  const face = plane(mat, w, h);
  face.position.z = 0.016;
  g.add(face);
  g.position.set(o.x ?? 0, o.y ?? 0, wallZ);
  f.group.add(g);
}

/** チラシの一角（A4くらいの紙を12枚、少しずつ傾けて貼る） */
export function flyers(o: ObjSpec, f: Frame, ctx: BuildCtx, wallZ: number) {
  const count = o.count ?? 12;
  const [lo, hi] = (o.aboveStep as [number, number]) ?? [1.0, 1.7];
  const rows = 2;
  const perRow = Math.ceil(count / rows);
  const pw = 0.21;
  const ph = 0.3;
  const x0 = (o.x0 ?? 0) + pw / 2;
  const x1 = (o.x1 ?? 1) - pw / 2;
  for (let i = 0; i < count; i++) {
    const r = Math.floor(i / perRow);
    const c = i % perRow;
    const x = x0 + ((x1 - x0) * c) / Math.max(1, perRow - 1);
    const above = r === 0 ? lo + ph / 2 + 0.02 : hi - ph / 2 - 0.02;
    const y = (ctx.surfaceY?.(x, wallZ + 0.3) ?? 0) + above;
    const m = box(ctx.mats.hex(pick(f.rng, ctx.palette.books)), pw, ph, 0.003, 0, -ph / 2, 0);
    m.position.set(x, y, wallZ + 0.003 + i * 0.0004);
    m.rotation.z = range(f.rng, -0.09, 0.09);
    m.castShadow = false;
    f.group.add(m);
  }
}
