import * as THREE from 'three';
import type { StairWallSpec, StairsSpec } from '../core/data';
import { addCoverBook, type BuildCtx, type Frame } from '../objects/context';
import type { ObjSpec } from '../core/data';
import { buildObject, footprint, rawFrame } from '../objects';
import { bookLedges, handrail, landingShelf } from '../objects/stairProps';
import { flyers, morningBoard } from '../objects/signs';
import { Diorama } from './diorama';
import { box, shade } from './shapes';
import { SLAB, WALL_T, solid, wallRect, type WallLine } from './walls';

// 階段（9段＋踊り場＋6段）を layout.json から組み立てる（6章）

interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** 階段の歩く面の高さ（8章：段は見た目だけで、歩く面は坂として扱う） */
export function stairsSurface(spec: StairsSpec) {
  const lower = spec.flights.find((f) => f.id === 'lower');
  const upper = spec.flights.find((f) => f.id === 'upper');
  const landingY = lower.steps * spec.rise;
  const topY = spec.topY;
  return (x: number, z: number) => {
    if (x >= upper.x1) return topY;
    if (x >= upper.x0 && z <= upper.z1) {
      const t = (x - upper.x0) / (upper.x1 - upper.x0);
      return landingY + (topY - landingY) * Math.min(1, Math.max(0, t));
    }
    if (z <= lower.z0) return landingY;
    if (z >= lower.z1) return 0;
    return landingY * ((lower.z1 - z) / (lower.z1 - lower.z0));
  };
}

export function buildStairs(spec: StairsSpec, offset: [number, number, number], ctx: BuildCtx) {
  const dio = new Diorama('stairs', offset);
  const { mats } = ctx;
  const tread = mats.get('stairTread');
  const nosing = mats.get('stairNosing');
  const floorMat = mats.get('floorConcrete');
  const surface = stairsSurface(spec);
  const sctx: BuildCtx = { ...ctx, surfaceY: surface };
  const rects: Rect[] = [];

  const lower = spec.flights.find((f) => f.id === 'lower');
  const landing = spec.flights.find((f) => f.id === 'landing');
  const upper = spec.flights.find((f) => f.id === 'upper');
  const landingY = lower.steps * spec.rise;

  // 下の階段（奥 -z へ上る）
  for (let i = 0; i < lower.steps; i++) {
    const zFront = lower.z1 - i * spec.run;
    const top = (i + 1) * spec.rise;
    dio.root.add(box(tread, lower.x1 - lower.x0, top, spec.run, (lower.x0 + lower.x1) / 2, 0, zFront - spec.run / 2));
    dio.root.add(box(nosing, lower.x1 - lower.x0, 0.015, 0.03, (lower.x0 + lower.x1) / 2, top - 0.012, zFront - 0.012));
  }
  // 踊り場
  dio.root.add(box(tread, landing.x1 - landing.x0, landingY, landing.z1 - landing.z0, (landing.x0 + landing.x1) / 2, 0, (landing.z0 + landing.z1) / 2));
  // 上の階段（右 +x へ上る）
  for (let i = 0; i < upper.steps; i++) {
    const xFront = upper.x0 + i * spec.run;
    const top = landingY + (i + 1) * spec.rise;
    dio.root.add(box(tread, spec.run, top, upper.z1 - upper.z0, xFront + spec.run / 2, 0, (upper.z0 + upper.z1) / 2));
    dio.root.add(box(nosing, 0.03, 0.015, upper.z1 - upper.z0, xFront + 0.012, top - 0.012, (upper.z0 + upper.z1) / 2));
  }
  rects.push(lower, landing, upper);
  dio.floors.push({ id: 'lower', x0: lower.x0, x1: lower.x1, z0: lower.z0, z1: lower.z1, y: 0, walkable: true });
  dio.floors.push({ id: 'landing', x0: landing.x0, x1: landing.x1, z0: landing.z0, z1: landing.z1, y: landingY, walkable: true });
  dio.floors.push({ id: 'upper', x0: upper.x0, x1: upper.x1, z0: upper.z0, z1: upper.z1, y: landingY, walkable: true });

  // 段は見た目だけで、歩く面は坂（8章）
  for (const r of [lower, landing, upper]) dio.collision.addWalk(r.id, r, surface);

  // 上り口と出口の床
  for (const f of spec.floors) {
    dio.root.add(box(floorMat, f.x1 - f.x0, f.y + SLAB, f.z1 - f.z0, (f.x0 + f.x1) / 2, -SLAB, (f.z0 + f.z1) / 2));
    dio.floors.push({ id: f.id, x0: f.x0, x1: f.x1, z0: f.z0, z1: f.z1, y: f.y, walkable: true });
    dio.collision.addWalk(f.id, f, f.y);
    rects.push(f);
  }

  // 線で表した壁。外向きは「階段の内側から外へ」（7章）
  const inside = (x: number, z: number) => rects.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
  const lines = spec.walls.map((w) => {
    const axis: 'x' | 'z' = Math.abs(w.x0 - w.x1) < 1e-6 ? 'z' : 'x';
    const mx = (w.x0 + w.x1) / 2;
    const mz = (w.z0 + w.z1) / 2;
    const sign: 1 | -1 = axis === 'z' ? (inside(mx + 0.05, mz) ? -1 : 1) : inside(mx, mz + 0.05) ? -1 : 1;
    const l: WallLine = axis === 'z'
      ? { axis, line: w.x0, sign, a: Math.min(w.z0, w.z1), b: Math.max(w.z0, w.z1) }
      : { axis, line: w.z0, sign, a: Math.min(w.x0, w.x1), b: Math.max(w.x0, w.x1) };
    return { spec: w, l };
  });
  const wallMat = mats.get('wallWhite');
  for (const { spec: w, l } of lines) {
    let a = l.a;
    let b = l.b;
    // 角で、もう一方の壁の外側へ伸ばすとすき間が埋まる端だけ、壁の厚さだけ伸ばす
    for (const { l: o } of lines) {
      if (o === l || o.axis === l.axis) continue;
      if (Math.abs(o.line - l.a) < 1e-6 && o.sign === -1 && (Math.abs(l.line - o.a) < 1e-6 || Math.abs(l.line - o.b) < 1e-6)) a -= WALL_T;
      if (Math.abs(o.line - l.b) < 1e-6 && o.sign === 1 && (Math.abs(l.line - o.a) < 1e-6 || Math.abs(l.line - o.b) < 1e-6)) b += WALL_T;
    }
    const nrm = l.axis === 'x' ? new THREE.Vector3(0, 0, l.sign) : new THREE.Vector3(l.sign, 0, 0);
    const g = dio.addWall(w.id, nrm);
    const under = w.topUnder ? lines.find((x) => x.spec.id === w.topUnder) : undefined;
    if (under?.spec.lean) {
      wallUnderLean(dio, g, wallMat, l, a, b, under.spec, under.l);
    } else {
      solid(dio, g, wallMat, l, a, b, -SLAB, w.height);
      if (w.lean) leanPlate(g, wallMat, w, l, a, b);
    }
  }
  const ceiling = Math.max(...spec.walls.map((w) => w.height));

  // 小物
  for (const o of spec.objects) {
    // hidden の小物は、いまは置かない（右の壁の斜めの板の本は、あとで置き直す）
    if (o.hidden) continue;
    const parent = (o.wall && dio.wallGroup(o.wall)) || dio.root;
    const wl = lines.find((x) => x.spec.id === o.wall)?.l;
    // 壁の内側の面の座標
    const face = wl ? wl.line : 0;
    switch (o.type) {
      case 'book_ledges':
        bookLedges(o, rawFrame(o, parent), sctx, face);
        break;
      case 'landing_shelf':
        landingShelf(o, rawFrame(o, parent), sctx, face);
        break;
      case 'morning_board':
        morningBoard(o, rawFrame(o, parent), sctx, face);
        break;
      case 'flyers':
        flyers(o, rawFrame(o, parent), sctx, face);
        break;
      case 'slope_books': {
        const ws = lines.find((x) => x.spec.id === o.wall);
        if (ws?.spec.lean) leanBooks(o, rawFrame(o, parent), sctx, ws.spec, ws.l);
        break;
      }
      case 'handrail':
        handrail(o.path, o.height ?? 0.85, rawFrame(o, parent), sctx);
        break;
      case 'globe_light':
        buildObject({ ...o, ceiling }, sctx, parent);
        break;
      default:
        buildObject(o, sctx, parent);
    }
    const fp = footprint(o);
    if (fp) dio.collision.addBlockCentered(o.id, fp.x, fp.z, fp.w, fp.d);
  }

  dio.spawns = spec.spawns;
  dio.triggers = spec.triggers;

  dio.computeBounds();
  return dio;
}

/** lean のある壁の斜めの板の、点 (x, z) の真上での高さ（壁の線からの距離で決まる） */
function leanY(w: StairWallSpec, l: WallLine, x: number, z: number) {
  const lean = w.lean!;
  const dist = Math.max(0, Math.min(lean.reach, l.sign * ((l.axis === 'z' ? x : z) - l.line)));
  return w.height + ((lean.topY - w.height) * dist) / lean.reach;
}

/**
 * 入って右の壁A（7章・10章）。壁の上の端から、外側へ斜めに倒した板を、2階の床の高さまで伸ばす。
 * 板の厚さは壁と同じ。壁と同じ色
 */
function leanPlate(g: THREE.Group, mat: THREE.Material, w: StairWallSpec, l: WallLine, a: number, b: number) {
  const lean = w.lean!;
  const rise = lean.topY - w.height;
  const len = Math.hypot(lean.reach, rise);
  const angle = Math.atan2(rise, lean.reach);
  const mid = l.line + (l.sign * lean.reach) / 2;
  const y = w.height + rise / 2;
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  if (l.axis === 'z') {
    m.scale.set(len, WALL_T, b - a);
    m.position.set(mid, y, (a + b) / 2);
    m.rotation.z = l.sign * angle;
  } else {
    m.scale.set(b - a, WALL_T, len);
    m.position.set((a + b) / 2, y, mid);
    m.rotation.x = -l.sign * angle;
  }
  g.add(shade(m));
}

/**
 * 壁B（7章）。床から、壁Aの斜めの板の縁までを埋める壁。上の端は、板の高さに合わせて斜めになる
 */
function wallUnderLean(dio: Diorama, g: THREE.Group, mat: THREE.Material, l: WallLine, a: number, b: number, lw: StairWallSpec, ll: WallLine) {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const pos = geo.attributes.position;
  const c0 = l.line;
  const c1 = l.line + l.sign * WALL_T;
  for (let i = 0; i < pos.count; i++) {
    const p = a + (b - a) * (pos.getX(i) + 0.5);
    const q = c0 + (c1 - c0) * (pos.getZ(i) + 0.5);
    const x = l.axis === 'z' ? q : p;
    const z = l.axis === 'z' ? p : q;
    const y = pos.getY(i) > 0 ? leanY(lw, ll, x, z) : -SLAB;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  g.add(shade(new THREE.Mesh(geo, mat)));
  dio.collision.addBlock(`wall:${g.name}`, wallRect(l, a, b));
}

/** 斜めの板に置く本のもとの大きさ（幅×高さ×厚さ。階段の展示本と同じ）。scale 倍して使う */
const LEAN_BOOK = { w: 0.15, h: 0.21, t: 0.025 };
/** 本の下の辺に付ける木の台（左の壁の展示本の棚板と同じ：板から出る高さ0.06m、厚さ0.02m） */
const LEAN_LEDGE = { out: 0.06, t: 0.02, margin: 0.1 };

/**
 * 壁Aの斜めの板の上に、本を表紙を上にして置く（10章）。
 * rows の at は坂に沿った位置（板の下の端0〜上の端1）、books は壁に沿った位置（板の端0〜1）。
 * 本の上の端は坂の上の方へ向け、各段の本の下の辺に、ずり落ちないように木の台を付ける
 */
function leanBooks(o: ObjSpec, f: Frame, ctx: BuildCtx, w: StairWallSpec, l: WallLine) {
  const lean = w.lean!;
  const rise = lean.topY - w.height;
  const len = Math.hypot(lean.reach, rise);
  const c = lean.reach / len;
  const s = rise / len;
  const out = l.axis === 'z' ? new THREE.Vector3(l.sign, 0, 0) : new THREE.Vector3(0, 0, l.sign);
  const up = new THREE.Vector3(0, 1, 0);
  // 坂を上る向き u と、板の上の面の向き n（上を向き、階段の側へ少し傾く）
  const u = out.clone().multiplyScalar(c).addScaledVector(up, s);
  const n = out.clone().multiplyScalar(-s).addScaledVector(up, c);
  // 本と台の向き：横（x）＝ u × n、縦（y）＝ u、表紙（z）＝ n
  const bx = new THREE.Vector3().crossVectors(u, n);
  const basis = new THREE.Matrix4().makeBasis(bx, u, n);
  const rot = new THREE.Euler().setFromRotationMatrix(basis, 'YXZ');
  const p0 = l.axis === 'z' ? w.z0 : w.x0;
  const p1 = l.axis === 'z' ? w.z1 : w.x1;
  const k = o.scale ?? 1;
  const B = { w: LEAN_BOOK.w * k, h: LEAN_BOOK.h * k, t: LEAN_BOOK.t * k };
  const wood = ctx.mats.get('lightWood');
  /** 板の上の面の点（壁に沿って ta、坂に沿って距離 d m）から、板の面の外へ lift m */
  const at = (ta: number, d: number, lift: number) => {
    const p = p0 + (p1 - p0) * ta;
    const v = l.axis === 'z' ? new THREE.Vector3(l.line, w.height, p) : new THREE.Vector3(p, w.height, l.line);
    return v.addScaledVector(u, d).addScaledVector(n, WALL_T / 2 + lift);
  };
  const rows: { at: number; books: number[] }[] = o.rows ?? [{ at: 0.5, books: [0.5] }];
  for (const row of rows) {
    const d = len * row.at;
    for (const ta of row.books) {
      addCoverBook(f, ctx, at(ta, d, B.t / 2), { x: B.w, y: B.h, z: B.t }, { x: rot.x, y: rot.y, z: rot.z });
    }
    // 木の台：その段の本の下の辺に沿って、本の並びより少し長く
    const wa = Math.abs(p1 - p0);
    const lo = Math.min(...row.books) * wa - B.w / 2 - LEAN_LEDGE.margin;
    const hi = Math.max(...row.books) * wa + B.w / 2 + LEAN_LEDGE.margin;
    const mid = (lo + hi) / 2 / wa;
    const m = new THREE.Mesh(new THREE.BoxGeometry(hi - lo, LEAN_LEDGE.t, LEAN_LEDGE.out), wood);
    m.position.copy(at(mid, d - B.h / 2 - LEAN_LEDGE.t / 2, LEAN_LEDGE.out / 2));
    m.quaternion.setFromRotationMatrix(basis);
    f.group.add(shade(m));
  }
}
