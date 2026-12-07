import * as THREE from 'three';
import type { StairWallSpec, StairsSpec } from '../core/data';
import type { BuildCtx } from '../objects/context';
import { buildObject, footprint, rawFrame } from '../objects';
import { bookLedges, handrail, landingShelf, slopeBooks } from '../objects/stairProps';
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
    if (w.slopeTop) slopedBlock(dio, g, wallMat, w, l, a, b);
    else solid(dio, g, wallMat, l, a, b, -SLAB, w.height);
  }
  const ceiling = Math.max(...spec.walls.map((w) => w.height));

  // 小物
  for (const o of spec.objects) {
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
        if (ws?.spec.slopeTop) slopeBooks(o, rawFrame(o, parent), sctx, ws.spec, ws.l);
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

/** 壁の線の上の位置 p（line の向きの座標）での、斜めの塊の上の面の高さ */
export function slopeTopY(w: StairWallSpec, l: WallLine, p: number) {
  const s = w.slopeTop!;
  const p0 = l.axis === 'z' ? w.z0 : w.x0;
  const p1 = l.axis === 'z' ? w.z1 : w.x1;
  return s.y0 + ((s.y1 - s.y0) * (p - p0)) / (p1 - p0);
}

/**
 * 入って右の壁（7章・10章）。壁を、上の面がなだらかな斜面になった塊にする。
 * 壁の線から外側へ outward m 広がり、上の面の高さは壁の線に沿って y0 から y1 へ変わる。壁や床と同じ色
 */
function slopedBlock(dio: Diorama, g: THREE.Group, mat: THREE.Material, w: StairWallSpec, l: WallLine, a: number, b: number) {
  const depth = Math.max(WALL_T, w.slopeTop!.outward);
  // 段の横の面と同じ面にするとちらつくので、2mm だけ外へずらす
  const c0 = l.line + l.sign * 0.002;
  const c1 = l.line + l.sign * depth;
  // 箱を作ってから、上の面の頂点だけ、その位置の斜面の高さに動かす
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const along = pos.getX(i) + 0.5; // 0..1：線の向き（a → b）
    const across = pos.getZ(i) + 0.5; // 0..1：壁の線 → 外側
    const p = a + (b - a) * along;
    const q = c0 + (c1 - c0) * across;
    const y = pos.getY(i) > 0 ? slopeTopY(w, l, p) : -SLAB;
    if (l.axis === 'z') pos.setXYZ(i, q, y, p);
    else pos.setXYZ(i, p, y, q);
  }
  geo.computeVertexNormals();
  g.add(shade(new THREE.Mesh(geo, mat)));
  const r = wallRect(l, a, b);
  const rect = l.axis === 'z'
    ? { x0: Math.min(c0, c1), x1: Math.max(c0, c1), z0: r.z0, z1: r.z1 }
    : { x0: r.x0, x1: r.x1, z0: Math.min(c0, c1), z1: Math.max(c0, c1) };
  dio.collision.addBlock(`wall:${g.name}`, rect);
}
