import * as THREE from 'three';
import type { ObjSpec } from '../core/data';
import { box, cyl, sphere, torus } from '../world/shapes';
import type { BuildCtx, Frame } from './context';

// 座るもの（sofa, chair, bench, wall_bench）。どれも正面（facing）が +z、背もたれは -z 側

/** ソファーの座面の高さ（6章の表） */
const SOFA_SEAT = 0.42;
/** ソファーのクッション（幅×高さ×厚さ）と、後ろへの傾き */
const CUSHION = { w: 0.414, h: 0.345, t: 0.12, tilt: 0.2 };
/** 椅子の座面の高さ（6章の表） */
const CHAIR_SEAT = 0.45;

export function sofa(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const mat = ctx.mats.get('sofaBeige');
  const { W, D, H, group } = f;
  const backT = 0.14;
  group.add(box(mat, W, H, backT, 0, 0, -D / 2 + backT / 2));
  const seats = o.seats ?? 1;
  const seatW = W / seats;
  const seatD = D - backT;
  for (let i = 0; i < seats; i++) {
    const x = -W / 2 + seatW * (i + 0.5);
    group.add(box(mat, seatW - 0.015, SOFA_SEAT, seatD, x, 0, D / 2 - seatD / 2));
    const cushion = ctx.mats.get(i % 2 === 0 ? 'cushionBlue' : 'cushionWhite');
    // 箱の真ん中を支点に後ろへ傾けるので、傾けたときの上の後ろの角が、背もたれの面に届くところまで前に出す
    const reach = (CUSHION.h / 2) * Math.sin(CUSHION.tilt) + (CUSHION.t / 2) * Math.cos(CUSHION.tilt);
    const c = box(cushion, CUSHION.w, CUSHION.h, CUSHION.t, x, SOFA_SEAT, -D / 2 + backT + reach + 0.005);
    c.rotation.x = -CUSHION.tilt;
    group.add(c);
  }
}

function legs(group: THREE.Group, mat: THREE.Material, w: number, d: number, h: number, t = 0.03) {
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      group.add(box(mat, t, h, t, (sx * (w - t)) / 2, 0, (sz * (d - t)) / 2));
    }
  }
}

export function chair(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const { W, D, H, group } = f;
  const style: string = o.style ?? 'simple_oak';
  const colorKey =
    {
      y_chair: 'oak',
      y_chair_dark: 'darkWood',
      bentwood_black: 'ironBlack',
      bentwood_oak: 'oak',
      spindle_dark: 'darkWood',
      simple_oak: 'lightWood',
    }[style] ?? 'oak';
  const mat = ctx.mats.get(colorKey);
  const seatT = 0.04;
  const backZ = -D / 2 + 0.03;

  if (style.startsWith('bentwood')) {
    // 曲げ木：丸い座面と輪の背もたれ
    const r = Math.min(W, D) / 2;
    group.add(cyl(mat, r, r, seatT, 0, CHAIR_SEAT - seatT, 0, 12));
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const leg = cyl(mat, 0.015, 0.015, CHAIR_SEAT - seatT, Math.cos(a) * r * 0.75, 0, Math.sin(a) * r * 0.75, 6);
      group.add(leg);
    }
    const ring = torus(mat, (H - CHAIR_SEAT) / 2, 0.015);
    ring.position.set(0, CHAIR_SEAT + (H - CHAIR_SEAT) / 2, backZ);
    group.add(ring);
    return;
  }

  // 四角い座面と4本脚
  group.add(box(mat, W, seatT, D, 0, CHAIR_SEAT - seatT, 0));
  legs(group, mat, W - 0.04, D - 0.04, CHAIR_SEAT - seatT);
  const backH = H - CHAIR_SEAT;

  if (style.startsWith('y_chair')) {
    // 弓形の細い背もたれ（横に寝かせた半円の輪。後ろ側へふくらむ）と、それを支える左右の柱
    const arc = torus(mat, W / 2 - 0.02, 0.015, Math.PI);
    arc.rotation.x = -Math.PI / 2;
    arc.position.set(0, H - 0.08, -0.02);
    group.add(arc);
    for (const s of [-1, 1]) group.add(box(mat, 0.025, backH - 0.08, 0.025, s * (W / 2 - 0.03), CHAIR_SEAT, -0.02));
  } else if (style === 'spindle_dark') {
    // 背もたれに縦の棒が並ぶ
    group.add(box(mat, W, 0.05, 0.03, 0, H - 0.05, backZ));
    for (let i = 0; i < 5; i++) {
      const x = -W / 2 + 0.03 + ((W - 0.06) * i) / 4;
      group.add(box(mat, 0.02, backH - 0.05, 0.02, x, CHAIR_SEAT, backZ));
    }
  } else {
    // 四角い背もたれ
    group.add(box(mat, W, backH * 0.45, 0.03, 0, H - backH * 0.45, backZ));
    for (const s of [-1, 1]) group.add(box(mat, 0.03, backH, 0.03, s * (W / 2 - 0.015), CHAIR_SEAT, backZ));
  }
}

/** 1階のベンチ（座面と脚） */
export function bench(_o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const mat = ctx.mats.get('benchWood');
  const { W, D, H, group } = f;
  const t = 0.06;
  group.add(box(mat, W, t, D, 0, H - t, 0));
  const n = Math.max(2, Math.round(W / 1.2) + 1);
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + 0.05 + ((W - 0.1) * i) / (n - 1);
    group.add(box(mat, 0.06, H - t, D - 0.1, x, 0, 0));
  }
}

/** 壁に作り付けの腰掛け。パンダのクッション */
export function wallBench(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const { W, D, H, group } = f;
  group.add(box(ctx.mats.get('lightWood'), W, H, D, 0, 0, 0));
  const seats = o.seats ?? 1;
  const white = ctx.mats.get('cushionWhite');
  const black = ctx.mats.get('pandaBlack');
  const r = 0.17;
  for (let i = 0; i < seats; i++) {
    const x = -W / 2 + (W * (i + 0.5)) / seats;
    group.add(cyl(white, r, r, 0.04, x, H, 0, 16));
    if (o.cushion === 'panda') {
      const top = H + 0.04;
      for (const s of [-1, 1]) {
        group.add(sphere(black, 0.04, x + s * 0.11, top, -0.11, 8));
        const eye = sphere(black, 0.035, x + s * 0.06, top, 0.0, 8);
        eye.scale.set(1, 0.3, 1.4);
        eye.rotation.y = s * 0.5;
        group.add(eye);
      }
    }
  }
}
