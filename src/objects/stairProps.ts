import * as THREE from 'three';
import type { ObjSpec } from '../core/data';
import { bar, box } from '../world/shapes';
import { range } from '../world/random';
import { addBook, bookColor, type BuildCtx, type Frame } from './context';

// 階段の壁と手すり（book_ledges, landing_shelf, handrail）。座標は箱庭の座標のまま使う

/** 展示本の細い棚板の奥行き（10章） */
const LEDGE_DEPTH = 0.06;
/** 展示本の大きさ（10章：0.15 × 0.21m） */
const LEDGE_BOOK = { w: 0.15, h: 0.21 };
/** 踊り場の棚板の奥行き（書かれていないので、本が立つくらいの値にした） */
const LANDING_DEPTH = 0.15;

/**
 * 階段の壁の展示本（10章）。下の階段の左の壁（x = wallX）に、階段の傾きに合わせた斜めの細い棚板。
 * 2段目は棚板と本を並べるまで（本の傾きの作り込みは6段目）
 */
export function bookLedges(o: ObjSpec, f: Frame, ctx: BuildCtx, wallX: number) {
  const sy = ctx.surfaceY ?? (() => 0);
  const z0: number = o.z0;
  const z1: number = o.z1;
  const wood = ctx.mats.get('lightWood');
  const xMid = wallX + LEDGE_DEPTH / 2;
  for (const above of (o.heightsAboveStep as number[]) ?? [1.05, 1.45]) {
    const a = new THREE.Vector3(xMid, sy(xMid, z0) + above, z0);
    const b = new THREE.Vector3(xMid, sy(xMid, z1) + above, z1);
    const len = a.distanceTo(b);
    const m = box(wood, LEDGE_DEPTH, 0.02, len, 0, 0, 0);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.rotation.x = Math.atan2(b.y - a.y, a.z - b.z);
    f.group.add(m);
    const n = o.booksPerRow ?? 5;
    for (let i = 0; i < n; i++) {
      const z = z0 + ((z1 - z0) * (i + 0.5)) / n;
      const y = sy(xMid, z) + above + 0.01 + LEDGE_BOOK.h / 2;
      addBook(
        f,
        ctx,
        { x: wallX + 0.03, y, z },
        { x: LEDGE_BOOK.w, y: LEDGE_BOOK.h, z: 0.02 },
        bookColor(f, ctx),
        { y: Math.PI / 2, x: -0.15 },
      );
    }
  }
}

/** 踊り場の棚板（2段）。本と小さなカードを置く */
export function landingShelf(o: ObjSpec, f: Frame, ctx: BuildCtx, wallX: number) {
  const wood = ctx.mats.get('lightWood');
  const za = Math.min(o.z0, o.z1);
  const zb = Math.max(o.z0, o.z1);
  const base: number = o.y ?? 0;
  for (const hgt of (o.heights as number[]) ?? [1.0, 1.35]) {
    const y = base + hgt;
    f.group.add(box(wood, LANDING_DEPTH, 0.02, zb - za, wallX + LANDING_DEPTH / 2, y - 0.02, (za + zb) / 2));
    const n = 3;
    for (let i = 0; i < n; i++) {
      const z = za + ((zb - za) * (i + 0.5)) / n;
      if (i === 1) {
        // 小さなカード（色の付いた小さな板）
        const c = box(ctx.mats.hex(bookColor(f, ctx)), 0.008, 0.12, 0.08, wallX + 0.06, y, z);
        c.rotation.z = 0.2;
        f.group.add(c);
      } else {
        const h = range(f.rng, 0.18, 0.22);
        addBook(f, ctx, { x: wallX + 0.04, y: y + h / 2, z }, { x: 0.14, y: h, z: 0.02 }, bookColor(f, ctx), {
          y: Math.PI / 2,
          x: -0.2,
        });
      }
    }
  }
}

/**
 * 手すり。path の点 [x, z, 歩く面の高さ] を結ぶ線に沿って、
 * ironBlack の細い支柱（0.8mおき）と handrailWood の笠木。高さは歩く面から height
 */
export function handrail(path: [number, number, number][], height: number, f: Frame, ctx: BuildCtx) {
  const iron = ctx.mats.get('ironBlack');
  const wood = ctx.mats.get('handrailWood');
  const spacing = 0.8;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az, ay] = path[i];
    const [bx, bz, by] = path[i + 1];
    const a = new THREE.Vector3(ax, ay + height, az);
    const b = new THREE.Vector3(bx, by + height, bz);
    f.group.add(bar(wood, a, b, 0.05));
    const horiz = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(horiz / spacing));
    for (let k = i === 0 ? 0 : 1; k <= n; k++) {
      const t = k / n;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      const y = ay + (by - ay) * t;
      f.group.add(box(iron, 0.025, height, 0.025, x, y, z));
    }
  }
}
