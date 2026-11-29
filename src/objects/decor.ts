import * as THREE from 'three';
import type { ObjSpec } from '../core/data';
import { box, cyl, geometry, shade, sphere } from '../world/shapes';
import { pick, range } from '../world/random';
import type { BuildCtx, Frame } from './context';

// 小物・照明・植物など

/** 1階・2階の天井の高さ（壁の高さ。5章） */
const CEILING = 2.7;

/** 吊り下げライト。y は笠の高さ。天井まで細いコード */
export function pendantLight(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const r = 0.16;
  const shadeGeo = geometry('pendantShade', () => new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2));
  const outer = shade(new THREE.Mesh(shadeGeo, ctx.mats.get('ironBlack')));
  f.group.add(outer);
  // 笠の内側を spotWarm で光らせる（光源は置かない）
  const inner = new THREE.Mesh(geometry('pendantInner', () => new THREE.CircleGeometry(r * 0.97, 12)), ctx.mats.glow('spotWarm'));
  inner.rotation.x = Math.PI / 2;
  inner.position.y = 0.002;
  f.group.add(inner);
  const cordH = CEILING - (o.y ?? 2);
  f.group.add(cyl(ctx.mats.get('ironBlack'), 0.006, 0.006, cordH, 0, r * 0.9, 0, 4));
}

/** 球形のライト。y は球の中心。天井まで細いコード（階段の天井は壁の上の端） */
export function globeLight(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const r = o.radius ?? 0.2;
  f.group.add(sphere(ctx.mats.glow('globeLight'), r, 0, 0, 0, 14));
  const ceiling: number = o.ceiling ?? (o.y ?? 0) + 1;
  f.group.add(cyl(ctx.mats.get('ironBlack'), 0.006, 0.006, ceiling - (o.y ?? 0) - r, 0, r, 0, 4));
}

/** スピーカー（幅0.20×高さ0.09×奥行き0.05m） */
export function speaker(_o: ObjSpec, f: Frame, ctx: BuildCtx) {
  f.group.add(box(ctx.mats.get('ironBlack'), 0.2, 0.09, 0.05, 0, 0, 0));
}

/** 時計（壁に貼った薄い円柱）。y は時計の中心の高さ */
export function clock(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const r = o.radius ?? 0.15;
  const rim = cyl(ctx.mats.get('oak'), r, r, 0.04, 0, 0, 0, 20);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 0, 0.02);
  f.group.add(rim);
  const face = cyl(ctx.mats.get('applianceWhite'), r * 0.85, r * 0.85, 0.01, 0, 0, 0, 20);
  face.rotation.x = Math.PI / 2;
  face.position.set(0, 0, 0.042);
  f.group.add(face);
  const black = ctx.mats.get('ironBlack');
  const hour = box(black, 0.012, r * 0.5, 0.004, 0, 0, 0.05);
  // 時針は10時ごろ、分針は2時ごろを指す
  hour.position.set(0, 0, 0.05);
  hour.rotation.z = 1.05;
  hour.translateY(r * 0.25);
  const minute = box(black, 0.008, r * 0.75, 0.004, 0, 0, 0.052);
  minute.position.set(0, 0, 0.052);
  minute.rotation.z = -0.35;
  minute.translateY(r * 0.37);
  f.group.add(hour, minute);
}

/** 額の絵。oak の細い枠と、落ち着いた2〜3色の色面だけ。y は額の中心の高さ */
export function wallFrame(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const w = o.w ?? 0.3;
  const h = o.h ?? 0.4;
  const t = 0.025;
  const oak = ctx.mats.get('oak');
  const g = f.group;
  g.add(box(oak, w, t, 0.02, 0, -h / 2, 0.01), box(oak, w, t, 0.02, 0, h / 2 - t, 0.01));
  g.add(box(oak, t, h, 0.02, -w / 2 + t / 2, -h / 2, 0.01), box(oak, t, h, 0.02, w / 2 - t / 2, -h / 2, 0.01));
  const calm = ['curtainBeige', 'menuBlue', 'leafLight', 'canvasWhite', 'curtainGrey', 'oak'];
  const n = 2 + Math.floor(f.rng() * 2);
  const iw = w - 2 * t;
  const ih = h - 2 * t;
  for (let i = 0; i < n; i++) {
    const m = ctx.mats.get(pick(f.rng, calm));
    g.add(box(m, iw, ih / n, 0.01, 0, -ih / 2 + (ih * i) / n, 0.008));
  }
}

/** エアコン */
export function aircon(_o: ObjSpec, f: Frame, ctx: BuildCtx) {
  f.group.add(box(ctx.mats.get('applianceWhite'), f.W, f.H, f.D, 0, 0, 0));
}

/** 閉じたドア（壁に貼る板）。非常口は上に緑の表示 */
export function doorProp(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const { W, H, group } = f;
  group.add(box(ctx.mats.get('doorGrey'), W, H, 0.03, 0, 0, 0.015));
  group.add(box(ctx.mats.get('ironBlack'), 0.03, 0.12, 0.03, W / 2 - 0.12, H * 0.48, 0.04));
  if (o.sign === 'exit') group.add(box(ctx.mats.get('exitGreen'), 0.36, 0.13, 0.03, 0, H + 0.08, 0.015));
}

/** 玄関マット（床に貼る薄い板。通れる） */
export function floorMat(_o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const m = box(ctx.mats.get('floorMat'), f.W, Math.max(f.H, 0.01), f.D, 0, 0, 0);
  m.castShadow = false;
  f.group.add(m);
}

/** 恐竜のぬいぐるみ（箱と円すいで高さ0.2m） */
export function dinosaur(_o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const blue = ctx.mats.get('dinoBlue');
  const g = f.group;
  // 正面（+z）が頭
  g.add(box(blue, 0.09, 0.08, 0.16, 0, 0.05, 0));
  g.add(box(blue, 0.07, 0.07, 0.08, 0, 0.12, 0.09));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(blue, 0.025, 0.05, 0.025, sx * 0.03, 0, sz * 0.05));
  const tail = cyl(blue, 0, 0.035, 0.12, 0, 0, 0, 6);
  tail.rotation.x = -Math.PI / 2 - 0.3;
  tail.position.set(0, 0.08, -0.13);
  g.add(tail);
  const yellow = ctx.mats.get('dinoYellow');
  for (let i = 0; i < 3; i++) g.add(box(yellow, 0.092, 0.081, 0.02, 0, 0.05, -0.05 + i * 0.05));
  const red = ctx.mats.get('dinoRed');
  for (let i = 0; i < 4; i++) g.add(cyl(red, 0, 0.018, 0.04, 0, 0.13 + (i === 0 ? 0.03 : 0), 0.1 - i * 0.06, 5));
}

/**
 * 観葉植物（10章）。鉢・幹・つぶした多面体の葉。
 * 幹と葉は鉢の上を支点にしたグループに入れ、userData.sway を付ける（4秒に1回、±2°揺らす。world/build.ts で集める）
 */
export function plantLarge(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const g = f.group;
  const potH = 0.4;
  if (o.pot === 'cylinder') g.add(cyl(ctx.mats.get('potDark'), 0.18, 0.18, potH, 0, 0, 0, 12));
  else g.add(cyl(ctx.mats.get('potDark'), 0.22, 0.17, potH, 0, 0, 0, 8));
  const sway = new THREE.Group();
  sway.position.y = potH;
  sway.userData.sway = { phase: f.rng() * Math.PI * 2 };
  g.add(sway);
  sway.add(cyl(ctx.mats.get('trunk'), 0.03, 0.03, 0.5, 0, 0, 0, 6));
  const top = Math.min(o.h ?? 1.6, 1.6);
  const n = 5 + Math.floor(f.rng() * 3);
  const leafGeo = geometry('leaf', () => new THREE.IcosahedronGeometry(1, 0));
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1);
    const y = 0.8 + (top - 0.8) * t;
    const s = range(f.rng, 0.22, 0.32) * (1 - t * 0.3);
    const leaf = shade(new THREE.Mesh(leafGeo, ctx.mats.get(i % 2 === 0 ? 'leaf' : 'leafLight')));
    leaf.scale.set(s, s * 0.55, s);
    const a = f.rng() * Math.PI * 2;
    leaf.position.set(Math.cos(a) * 0.12, y - potH, Math.sin(a) * 0.12);
    leaf.rotation.set(range(f.rng, -0.4, 0.4), f.rng() * 3, range(f.rng, -0.4, 0.4));
    sway.add(leaf);
  }
  if (top > 1.0) sway.add(cyl(ctx.mats.get('trunk'), 0.02, 0.025, top - 0.9, 0, 0.9 - potH, 0, 5));
}

/** 何も作らない（area、staff_area は床だけ。床は extraFloors で作る） */
export function nothing() {}

