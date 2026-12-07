import * as THREE from 'three';
import type { ExtraFloorSpec, ObjSpec, RoomSpec, Side, WallSpec } from '../core/data';
import type { BuildCtx } from '../objects/context';
import { buildObject, footprint } from '../objects';
import { Diorama, type FloorArea } from './diorama';
import { box } from './shapes';
import { buildStorefront } from './storefront';
import { SLAB, TOL, WALL_T, dropTiny, lineNormal, subtract, solid, wallBox, wallRect, type Interval, type WallLine } from './walls';

// 1階・2階（四角い部屋＋部屋の外の床）を layout.json から組み立てる（6章）

export interface RoomOptions {
  /** 1階の south（ガラスの店先）のガラスの高さ。店の前の storefront から計算する */
  storefrontHeight?: number;
  /** ガラスの「open」の文字 */
  storefrontText?: string;
  /** 階段の1段の高さと奥行き（1階の上り口の見た目だけの段に使う） */
  stepRise: number;
  stepRun: number;
}

/** 開いたドアの戸口として歩ける奥行き */
const DOORWAY = 0.45;
/** 窓枠・カーテンの寸法（書かれていないので、見た目で決めた値） */
const WIN_FRAME = 0.05;
const DRAPE_T = 0.08;

function roomLines(w: number, d: number): Record<Side, WallLine> {
  return {
    north: { axis: 'x', line: 0, sign: -1, a: -WALL_T, b: w + WALL_T },
    south: { axis: 'x', line: d, sign: 1, a: -WALL_T, b: w + WALL_T },
    west: { axis: 'z', line: 0, sign: -1, a: 0, b: d },
    east: { axis: 'z', line: w, sign: 1, a: 0, b: d },
  };
}

function rectOf(f: ExtraFloorSpec) {
  return { x0: f.x - f.w / 2, x1: f.x + f.w / 2, z0: f.z - f.d / 2, z1: f.z + f.d / 2 };
}

function edgesOf(f: ExtraFloorSpec): (WallLine & { side: Side })[] {
  const r = rectOf(f);
  return [
    { side: 'north', axis: 'x', line: r.z0, sign: -1, a: r.x0, b: r.x1 },
    { side: 'south', axis: 'x', line: r.z1, sign: 1, a: r.x0, b: r.x1 },
    { side: 'west', axis: 'z', line: r.x0, sign: -1, a: r.z0, b: r.z1 },
    { side: 'east', axis: 'z', line: r.x1, sign: 1, a: r.z0, b: r.z1 },
  ];
}

export function buildRoom(id: string, spec: RoomSpec, offset: [number, number, number], ctx: BuildCtx, opt: RoomOptions) {
  const dio = new Diorama(id, offset);
  const { mats } = ctx;
  const wallMat = mats.get('wallWhite');
  const floorMat = mats.get('floorConcrete');
  const { w, d } = spec.size;
  const H = spec.wallHeight;
  const extras = spec.extraFloors ?? [];

  // ---- 床 ----
  dio.root.add(box(floorMat, w, SLAB, d, w / 2, -SLAB, d / 2));
  dio.floors.push({ id: 'room', x0: 0, x1: w, z0: 0, z1: d, y: 0, walkable: true });
  dio.collision.addWalk('room', { x0: 0, x1: w, z0: 0, z1: d }, 0);
  for (const f of extras) {
    const r = rectOf(f);
    const y = f.y ?? 0;
    dio.root.add(box(floorMat, f.w, SLAB + y, f.d, f.x, -SLAB, f.z));
    dio.floors.push({ id: f.id, ...r, y, walkable: f.walkable !== false });
    if (f.walkable !== false) dio.collision.addWalk(f.id, r, y);
    if (f.visualSteps) addVisualSteps(dio, f, ctx, opt);
    if (f.stairsDown) addStairsDown(dio, f, ctx, opt, H);
  }

  // ---- 部屋の4辺の壁 ----
  const lines = roomLines(w, d);
  // 部屋の外の床で、部屋の壁と同じ線・同じ向きの辺があれば、部屋の壁をそこまで伸ばす
  // （2階の south の窓は、絵本コーナーの前まで続いている）
  for (const f of extras) {
    for (const e of edgesOf(f)) {
      const l = lines[e.side];
      if (Math.abs(e.line - l.line) < TOL && e.sign === l.sign) {
        l.a = Math.min(l.a, e.a - WALL_T);
        l.b = Math.max(l.b, e.b + WALL_T);
      }
    }
  }
  for (const ws of spec.walls) buildRoomWall(dio, ws, lines[ws.side], H, ctx, opt);

  // ---- 部屋の外の床の壁 ----
  for (const f of extras) buildExtraFloorWalls(dio, f, extras, lines, spec.size, H, wallMat);

  // ---- 家具など ----
  for (const o of spec.objects) {
    let parent: THREE.Object3D = dio.root;
    let obj: ObjSpec = o;
    if (o.wall) {
      parent = dio.wallGroup(o.wall) ?? dio.root;
      // 壁に貼る板は、壁の内側の面にぴったり付ける
      if (o.type === 'door_prop') obj = snapToWall(o, o.wall as Side, w, d);
    }
    buildObject(obj, ctx, parent);
    const fp = footprint(o);
    if (fp) dio.collision.addBlockCentered(o.id, fp.x, fp.z, fp.w, fp.d);
  }

  dio.spawns = spec.spawns;
  dio.triggers = spec.triggers;

  dio.computeBounds();
  return dio;
}

function snapToWall(o: ObjSpec, side: Side, w: number, d: number): ObjSpec {
  switch (side) {
    case 'north':
      return { ...o, z: 0 };
    case 'south':
      return { ...o, z: d };
    case 'west':
      return { ...o, x: 0 };
    case 'east':
      return { ...o, x: w };
  }
}

function buildRoomWall(dio: Diorama, ws: WallSpec, l: WallLine, H: number, ctx: BuildCtx, opt: RoomOptions) {
  const { mats } = ctx;
  const wallMat = mats.get('wallWhite');
  const g = dio.addWall(ws.side, lineNormal(l), !!ws.hiddenFromStreet);
  let parts: Interval[] = [[l.a, l.b]];
  for (const op of ws.openings ?? []) {
    const a = l.axis === 'x' ? op.x0 : op.z0;
    const b = l.axis === 'x' ? op.x1 : op.z1;
    if (a !== undefined && b !== undefined) parts = subtract(parts, [a, b]);
  }
  parts = dropTiny(parts);

  // 窓や店先のある区間
  let special: Interval | null = null;
  if (ws.kind === 'window') special = [ws.windowFrom, ws.windowTo];
  if (ws.kind === 'storefront') special = [ws.glassFrom, ws.glassTo];

  for (const [a, b] of parts) {
    if (!special) {
      solid(dio, g, wallMat, l, a, b, -SLAB, H);
      continue;
    }
    for (const [pa, pb] of dropTiny(subtract([[a, b]], special))) solid(dio, g, wallMat, l, pa, pb, -SLAB, H);
    const s0 = Math.max(a, special[0]);
    const s1 = Math.min(b, special[1]);
    if (s1 - s0 <= 0) continue;
    if (ws.kind === 'window') {
      const sill: number = ws.sillHeight;
      const top: number = ws.glassTop;
      solid(dio, g, wallMat, l, s0, s1, -SLAB, sill);
      solid(dio, g, wallMat, l, s0, s1, top, H);
    } else {
      const sfH = opt.storefrontHeight ?? H;
      if (sfH < H) solid(dio, g, wallMat, l, s0, s1, sfH, H);
    }
  }

  if (ws.kind === 'window') buildWindow(g, ws, l, mats);
  if (ws.kind === 'storefront' && l.axis === 'x') {
    const { group, door } = buildStorefront(
      {
        x0: ws.glassFrom,
        x1: ws.glassTo,
        height: opt.storefrontHeight ?? H,
        door: ws.door,
        text: opt.storefrontText,
      },
      mats,
    );
    group.position.z = l.line + (l.sign * WALL_T) / 2;
    g.add(group);
    dio.doors.push(door);
    // ガラスは壁と同じでぶつかる。引き戸の部分は、閉まっているときだけ
    dio.collision.addBlock('glass', wallRect(l, ws.door.x1, ws.glassTo));
    dio.collision.addBlock(`door:${ws.door.id}`, wallRect(l, ws.glassFrom, ws.door.x1), ws.door.id);
    // 開いているときだけ歩ける戸口（ドアの外側まで。切り替え場所に届くように）
    dio.collision.addWalk(`doorway:${ws.door.id}`, { x0: ws.door.x0, x1: ws.door.x1, z0: l.line, z1: l.line + l.sign * DOORWAY }, 0, ws.door.id);
    dio.doorSpots.push({ id: ws.door.id, x: (ws.door.x0 + ws.door.x1) / 2, z: l.line });
  }
}

/** south の窓（窓枠・ガラス・白い半透明のカーテン・両端の厚手のカーテン） */
function buildWindow(g: THREE.Group, ws: WallSpec, l: WallLine, mats: BuildCtx['mats']) {
  const x0: number = ws.windowFrom;
  const x1: number = ws.windowTo;
  const sill: number = ws.sillHeight;
  const top: number = ws.glassTop;
  const z = l.line + (l.sign * WALL_T) / 2;
  const frame = mats.get('windowFrame');
  const gh = top - sill;
  const W = x1 - x0;
  const glass = box(mats.get('glass', 0.3), W, gh, 0.01, (x0 + x1) / 2, sill, z);
  glass.castShadow = false;
  g.add(glass);
  g.add(box(frame, W, WIN_FRAME, WIN_FRAME, (x0 + x1) / 2, sill, z));
  g.add(box(frame, W, WIN_FRAME, WIN_FRAME, (x0 + x1) / 2, top - WIN_FRAME, z));
  const panes: number = ws.panes ?? 1;
  for (let i = 0; i <= panes; i++) {
    g.add(box(frame, WIN_FRAME, gh, WIN_FRAME, x0 + (W * i) / panes, sill, z));
  }
  const inside = l.line - l.sign * 0.06;
  const c = ws.curtains ?? {};
  if (c.sheer) {
    const sheer = box(mats.get('curtainSheer', 0.75), W, gh - 0.04, 0.01, (x0 + x1) / 2, sill + 0.02, inside);
    sheer.castShadow = false;
    g.add(sheer);
  }
  for (const dr of (c.drapes ?? []) as { x0: number; x1: number; color: string }[]) {
    const dw = dr.x1 - dr.x0;
    g.add(box(mats.get(dr.color), dw, top + 0.1 - 0.02, DRAPE_T, (dr.x0 + dr.x1) / 2, 0.02, l.line - l.sign * 0.12));
  }
}

/**
 * 部屋の外の床の壁。部屋と接していない辺に立てる。
 * 部屋の外の床どうしが接する辺は、入れる床と入れない床の境目にだけ、入れる床の側に立てる（ささきの決定）
 */
function buildExtraFloorWalls(
  dio: Diorama,
  f: ExtraFloorSpec,
  all: ExtraFloorSpec[],
  roomLinesBySide: Record<Side, WallLine>,
  size: { w: number; d: number },
  H: number,
  wallMat: THREE.Material,
) {
  const walkable = f.walkable !== false;
  for (const e of edgesOf(f)) {
    // 下っていく階段がつながる辺と、noWalls の辺には壁を立てない
    if (f.stairsDown?.edge === e.side || f.noWalls?.includes(e.side)) continue;
    let parts: Interval[] = [[e.a, e.b]];
    // 部屋に接している部分（部屋の壁が受け持つ）
    const roomSpan: Interval = e.axis === 'x' ? [0, size.w] : [0, size.d];
    for (const l of Object.values(roomLinesBySide)) {
      if (l.axis !== e.axis || Math.abs(l.line - e.line) >= TOL) continue;
      if (l.sign === e.sign) parts = subtract(parts, [l.a, l.b]);
      else parts = subtract(parts, roomSpan);
    }
    // ほかの部屋の外の床に接している部分
    for (const o of all) {
      if (o === f) continue;
      const oWalk = o.walkable !== false;
      for (const oe of edgesOf(o)) {
        if (oe.axis !== e.axis || oe.sign === e.sign || Math.abs(oe.line - e.line) >= TOL) continue;
        const keep = walkable && !oWalk;
        if (!keep) parts = subtract(parts, [oe.a, oe.b]);
      }
    }
    parts = dropTiny(parts);
    if (parts.length === 0) continue;
    const g = dio.addWall(`${f.id}:${e.side}`, lineNormal(e));
    const y0 = (f.y ?? 0) - SLAB;
    for (const [a, b] of parts) {
      // 角の部分のすき間を埋めるため、床の角で終わる端は壁の厚さだけ伸ばす
      const aa = Math.abs(a - e.a) < 1e-6 ? a - WALL_T : a;
      const bb = Math.abs(b - e.b) < 1e-6 ? b + WALL_T : b;
      solid(dio, g, wallMat, e, aa, bb, y0, H);
    }
  }
}

/** 1階の階段の上り口に置く、見た目だけの段（奥へ上っていく最初の数段） */
function addVisualSteps(dio: Diorama, f: ExtraFloorSpec, ctx: BuildCtx, opt: RoomOptions) {
  const vs = f.visualSteps!;
  const r = rectOf(f);
  const tread = ctx.mats.get('stairTread');
  const nosing = ctx.mats.get('stairNosing');
  const w = vs.x1 - vs.x0;
  const cx = (vs.x0 + vs.x1) / 2;
  for (let k = 0; k < vs.count; k++) {
    // k=0 がいちばん下（手前）の段
    const zFront = r.z0 + (vs.count - k) * opt.stepRun;
    const top = (k + 1) * opt.stepRise;
    dio.root.add(box(tread, w, top, opt.stepRun, cx, 0, zFront - opt.stepRun / 2));
    dio.root.add(box(nosing, w, 0.015, 0.03, cx, top - 0.012, zFront - 0.012));
  }
  // 見た目だけの段なので、上には乗れない（ぶつかる）
  dio.collision.addBlock(`${f.id}:steps`, { x0: vs.x0, x1: vs.x1, z0: r.z0, z1: r.z0 + vs.count * opt.stepRun });
}

/** 下り階段の、いちばん下の段の下の端（見た目だけ。段の箱はここから立てる） */
const WELL_BOTTOM_PAD = 0.1;

/**
 * 2階の階段の上り口から下っていく、見た目だけの段（いまは west の辺だけ）。
 * 両脇と突き当たりは、床より下まで壁で囲む。上り口の端には透明な壁を置き、段には下りられない
 */
function addStairsDown(dio: Diorama, f: ExtraFloorSpec, ctx: BuildCtx, opt: RoomOptions, H: number) {
  const sd = f.stairsDown!;
  if (sd.edge !== 'west') throw new Error('stairsDown はいまは west だけ作れます');
  const r = rectOf(f);
  const tread = ctx.mats.get('stairTread');
  const nosing = ctx.mats.get('stairNosing');
  const wallMat = ctx.mats.get('wallWhite');
  const width = r.z1 - r.z0;
  const cz = (r.z0 + r.z1) / 2;
  const bottom = -sd.steps * opt.stepRise - WELL_BOTTOM_PAD;
  for (let i = 0; i < sd.steps; i++) {
    const xFront = r.x0 - i * opt.stepRun; // 段の手前（上り口側）の端
    const top = -(i + 1) * opt.stepRise;
    dio.root.add(box(tread, opt.stepRun, top - bottom, width, xFront - opt.stepRun / 2, bottom, cz));
    dio.root.add(box(nosing, 0.03, 0.015, width, xFront - opt.stepRun + 0.012, top - 0.012, cz));
  }
  const xEnd = r.x0 - sd.steps * opt.stepRun;
  const lines: { id: string; l: WallLine; y0: number }[] = [
    // 両脇は、床より下の部分だけ（床より上は、となりの床の壁が受け持つ）
    { id: 'well-north', l: { axis: 'x', line: r.z0, sign: -1, a: xEnd - WALL_T, b: r.x0 }, y0: bottom },
    { id: 'well-south', l: { axis: 'x', line: r.z1, sign: 1, a: xEnd - WALL_T, b: r.x0 }, y0: bottom },
    // 突き当たりは天井まで
    { id: 'well-west', l: { axis: 'z', line: xEnd, sign: -1, a: r.z0 - WALL_T, b: r.z1 + WALL_T }, y0: bottom },
  ];
  for (const { id, l, y0 } of lines) {
    const g = dio.addWall(`${f.id}:${id}`, lineNormal(l));
    g.add(wallBox(wallMat, l, l.a, l.b, y0, id === 'well-west' ? H : -SLAB));
  }
  // 透明な壁：段には下りられない（下りるのは5段目で作る切り替え場所から）
  dio.collision.addBlock(`${f.id}:stairs-down`, { x0: r.x0 - 0.02, x1: r.x0, z0: r.z0, z1: r.z1 });
}

export type { FloorArea };
