import * as THREE from 'three';
import type { StreetSpec } from '../core/data';
import type { BuildCtx } from '../objects/context';
import { buildObject, footprint, rawFrame } from '../objects';
import { handrail } from '../objects/stairProps';
import { Diorama } from './diorama';
import { box, plane } from './shapes';
import { buildStorefront } from './storefront';
import { textMaterial } from './textTexture';
import { seededRandom } from './random';

// 店の前を layout.json から組み立てる（6章）。寸法の多くは写真からの目分量（仮）

/** 建物の外壁の厚さ */
const SHELL = 0.12;
/** 地面の板の厚さ（見た目だけ） */
const GROUND = 0.2;
/** 歩道の舗装の、まだら模様の1枚の大きさ（書かれていないので見た目で決めた値） */
const PAVER = 0.5;
/** 柱が外壁より前に出る量 */
const PILLAR_OUT = 0.05;
/**
 * 外壁の表面を、外壁の面（z=0）より少しだけ前に出す量。
 * 1階は外壁の面のすぐ奥に置くので（5章）、1階の床やベンチの端が外壁の中に重なってちらつくのを隠す
 */
const FACE_OUT = 0.01;

export function buildStreet(spec: StreetSpec, offset: [number, number, number], ctx: BuildCtx) {
  const dio = new Diorama('street', offset);
  dio.hidesWalls = false;
  const { mats } = ctx;
  const root = dio.root;
  const b = spec.bounds;
  const bd = spec.building;

  // ---- 地面 ----
  const road = spec.road;
  root.add(box(mats.get('road'), b.x1 - b.x0, GROUND, road.z1 - road.z0, (b.x0 + b.x1) / 2, road.y - GROUND, (road.z0 + road.z1) / 2));
  buildPaving(root, spec, ctx);
  const t = spec.tiles;
  root.add(box(mats.get('sidewalkTile'), t.x1 - t.x0, t.y + GROUND, t.z1 - t.z0, (t.x0 + t.x1) / 2, -GROUND, (t.z0 + t.z1) / 2));
  const dk = spec.deck;
  root.add(box(mats.get('deckWood'), dk.x1 - dk.x0, dk.y, dk.z1 - dk.z0, (dk.x0 + dk.x1) / 2, 0, (dk.z0 + dk.z1) / 2));
  buildSteps(root, spec, ctx);

  addStreetCollision(dio, spec);

  dio.floors.push({ id: 'paving', x0: b.x0, x1: b.x1, z0: spec.paving.z0, z1: spec.paving.z1, y: spec.paving.y, walkable: true });
  dio.floors.push({ id: 'tiles', ...pickRect(t), y: t.y, walkable: true });
  dio.floors.push({ id: 'steps', ...pickRect(spec.steps), y: spec.steps.yBottom, walkable: true });
  dio.floors.push({ id: 'deck', ...pickRect(dk), y: dk.y, walkable: true });

  // ---- 建物 ----
  buildBuilding(dio, spec, ctx);

  // ---- 1階の右半分のダンスカフェと、隣の建物 ----
  if (bd.tenant) buildTenant(root, bd.tenant, spec, ctx);
  for (const n of spec.neighbors) buildNeighbor(root, n, spec, ctx, bd.depth);

  // ---- 小物 ----
  for (const o of spec.objects) {
    buildObject(o, ctx, root, groundAt(spec, o.x ?? 0, o.z ?? 0));
    const fp = footprint(o);
    if (fp) dio.collision.addBlockCentered(o.id, fp.x, fp.z, fp.w, fp.d);
  }

  dio.spawns = spec.spawns;
  dio.triggers = spec.triggers;
  dio.bounds = { ...b };
  return dio;
}

function pickRect(r: { x0: number; x1: number; z0: number; z1: number }) {
  return { x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1 };
}

/** 歩道の舗装。pavingRed と pavingGrey の2色をまだらに（1回の描画にまとめる） */
function buildPaving(root: THREE.Group, spec: StreetSpec, ctx: BuildCtx) {
  const p = spec.paving;
  const b = spec.bounds;
  const nx = Math.ceil((b.x1 - b.x0) / PAVER);
  const nz = Math.ceil((p.z1 - p.z0) / PAVER);
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
    nx * nz,
  );
  const rng = seededRandom('paving');
  const red = new THREE.Color(ctx.mats.color('pavingRed'));
  const grey = new THREE.Color(ctx.mats.color('pavingGrey'));
  const m = new THREE.Matrix4();
  let i = 0;
  for (let ix = 0; ix < nx; ix++) {
    for (let iz = 0; iz < nz; iz++) {
      const x0 = b.x0 + ix * PAVER;
      const z0 = p.z0 + iz * PAVER;
      const w = Math.min(PAVER, b.x1 - x0);
      const d = Math.min(PAVER, p.z1 - z0);
      m.compose(new THREE.Vector3(x0 + w / 2, p.y - GROUND / 2, z0 + d / 2), new THREE.Quaternion(), new THREE.Vector3(w, GROUND, d));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, rng() < 0.55 ? red : grey);
      i++;
    }
  }
  mesh.receiveShadow = true;
  mesh.name = 'paving';
  root.add(mesh);
}

/** 入口の木の段（4段）と、段の左の手すり */
function buildSteps(root: THREE.Group, spec: StreetSpec, ctx: BuildCtx) {
  const s = spec.steps;
  const wood = ctx.mats.get('deckWood');
  const run = (s.z1 - s.z0) / s.count;
  for (let k = 0; k < s.count; k++) {
    // k=0 がいちばん上（デッキの手前）の段
    const top = s.yTop - (k + 1) * s.rise;
    const z0 = s.z0 + k * run;
    root.add(box(wood, s.x1 - s.x0, top - s.yBottom, run, (s.x0 + s.x1) / 2, s.yBottom, z0 + run / 2));
  }
  if (s.handrail) {
    const x = s.handrail.x;
    const path: [number, number, number][] = [
      [x, s.z1, s.yBottom],
      [x, s.z0, s.yTop],
    ];
    handrail(path, s.handrail.height ?? 0.85, rawFrame({ id: 'sw_steps_rail', type: 'handrail' }, root), ctx);
  }
}

function buildBuilding(dio: Diorama, spec: StreetSpec, ctx: BuildCtx) {
  const { mats } = ctx;
  const root = dio.root;
  const bd = spec.building;
  const cream = mats.get('facadeCream');
  const W = bd.x1 - bd.x0;
  const H: number = bd.height;
  const D: number = bd.depth;
  const fz: number = bd.facadeZ;
  const sf = bd.storefront;
  const cx = (bd.x0 + bd.x1) / 2;

  // 正面の外壁（ガラスの店先の部分だけ穴をあける）
  const fzc = fz - SHELL / 2;
  const sfW = sf.x1 - sf.x0;
  const T = SHELL + FACE_OUT;
  const zc = fz - SHELL / 2 + FACE_OUT / 2;
  root.add(box(cream, sfW, sf.y0, T, sf.x0 + sfW / 2, 0, zc));
  root.add(box(cream, sfW, H - sf.y1, T, sf.x0 + sfW / 2, sf.y1, zc));
  if (bd.x1 - sf.x1 > 0) root.add(box(cream, bd.x1 - sf.x1, H, T, (sf.x1 + bd.x1) / 2, 0, zc));
  if (sf.x0 - bd.x0 > 0) root.add(box(cream, sf.x0 - bd.x0, H, T, (bd.x0 + sf.x0) / 2, 0, zc));
  // 奥の壁と屋根（奥行き5mの屋根付きの箱）
  root.add(box(cream, W, H, SHELL, cx, 0, fz - D + SHELL / 2));
  if (bd.roof) root.add(box(cream, W + 0.6, SHELL, D, cx, H, fz - D / 2));

  // 両端のレンガの柱（建物の横の壁も兼ねる）
  for (const p of bd.pillars as { x0: number; x1: number }[]) {
    root.add(box(mats.get('brickTan'), p.x1 - p.x0, H, D + PILLAR_OUT, (p.x0 + p.x1) / 2, 0, fz - D / 2 + PILLAR_OUT / 2));
  }

  // ガラスの店先（左の1枚が引き戸）
  const { group, door } = buildStorefront(
    {
      x0: sf.x0,
      x1: sf.x1,
      height: sf.y1 - sf.y0,
      door: sf.door,
      text: sf.glassText?.text,
    },
    mats,
  );
  group.position.set(0, sf.y0, fzc);
  root.add(group);
  dio.doors.push(door);
  // 開いているときだけ歩ける戸口
  dio.collision.addWalk(`doorway:${sf.door.id}`, { x0: sf.door.x0, x1: sf.door.x1, z0: fz - 0.45, z1: fz }, sf.y0, sf.door.id);
  for (const it of spec.interactables ?? []) if (it.kind === 'door') dio.doorSpots.push({ id: it.id, x: it.x, z: it.z });

  // 日よけ（布の板を手前へ下げて傾ける）
  const aw = bd.awning;
  root.add(awningMesh(mats.get('awning'), aw.x0, aw.x1, aw.yTop, aw.yFront, aw.depth, fz));

  // 看板（白地に濃い枠。「noma」を青緑、「books」を黒。ロゴはまねしない）
  const fs = bd.fasciaSign;
  const sw = fs.x1 - fs.x0;
  const sh = fs.y1 - fs.y0;
  root.add(box(mats.get('signWhite'), sw, sh, 0.06, fs.x0 + sw / 2, fs.y0, fz + 0.03));
  const colors = (fs.textColors as string[]).map((k) => mats.color(k));
  const words = fs.text as string[];
  const signFace = plane(
    textMaterial({
      width: 1024,
      aspect: sh / sw,
      background: mats.color('signWhite'),
      border: { color: mats.color('signFrame'), width: 0.018 },
      lines: words.map((w, i) => ({
        text: w,
        color: colors[i],
        size: 0.5,
        bold: true,
        y: 0.52,
        x: 0.5 + (i - (words.length - 1) / 2) * 0.3,
      })),
    }),
    sw,
    sh,
  );
  signFace.position.set(fs.x0 + sw / 2, fs.y0 + sh / 2, fz + 0.061);
  root.add(signFace);

  // 2階の窓（中に白いカーテンが見える）
  const w2 = bd.floor2Window;
  const ww = w2.x1 - w2.x0;
  const wh = w2.y1 - w2.y0;
  const wcx = w2.x0 + ww / 2;
  root.add(box(mats.get(w2.curtain), ww, wh, 0.01, wcx, w2.y0, fz + 0.005));
  const glass = box(mats.get('glass', 0.3), ww, wh, 0.01, wcx, w2.y0, fz + 0.03);
  glass.castShadow = false;
  root.add(glass);
  const frame = mats.get('windowFrame');
  root.add(box(frame, ww + 0.1, 0.06, 0.06, wcx, w2.y0 - 0.03, fz + 0.03));
  root.add(box(frame, ww + 0.1, 0.06, 0.06, wcx, w2.y1 - 0.03, fz + 0.03));
  for (let i = 0; i <= w2.panes; i++) root.add(box(frame, 0.05, wh, 0.05, w2.x0 + (ww * i) / w2.panes, w2.y0, fz + 0.03));
}

function awningMesh(mat: THREE.Material, x0: number, x1: number, yTop: number, yFront: number, depth: number, fz: number) {
  const drop = yTop - yFront;
  const len = Math.hypot(depth, drop);
  const m = box(mat, x1 - x0, 0.03, len, 0, 0, 0);
  m.position.set((x0 + x1) / 2, (yTop + yFront) / 2, fz + depth / 2);
  m.rotation.x = Math.atan2(drop, depth);
  return m;
}

/** 隣の建物（いまは左隣だけ。平らな箱） */
function buildNeighbor(root: THREE.Group, n: any, spec: StreetSpec, ctx: BuildCtx, depth: number) {
  const fz: number = spec.building.facadeZ;
  const W = n.x1 - n.x0;
  root.add(box(ctx.mats.get('neighborPlain'), W, n.height, depth, (n.x0 + n.x1) / 2, 0, fz - depth / 2));
}

/**
 * 建物の1階の右半分のダンスカフェ（雰囲気だけ。店名・ロゴ・看板・窓の文字は出さない）。
 * 板張り・すりガラスの扉・前の白いタイル・玄関マット。日よけは建物の日よけがそのまま続く
 */
function buildTenant(root: THREE.Group, t: any, spec: StreetSpec, ctx: BuildCtx) {
  const { mats } = ctx;
  const fz: number = spec.building.facadeZ;
  const W = t.x1 - t.x0;
  const cx = (t.x0 + t.x1) / 2;
  // 板張りは外壁の面のすぐ前に貼る
  root.add(box(mats.get(t.boards), W, t.boardsTop, 0.03, cx, 0, fz + FACE_OUT + 0.015));
  const front = fz + FACE_OUT + 0.03;
  const ft = t.frontTiles;
  let groundY = 0;
  if (ft) {
    // 店の前のタイルの上に重ねる白いタイル（ちらつかないよう1cmだけ高くする）
    groundY = spec.tiles.y + 0.01;
    root.add(box(mats.get(ft.color), W, groundY + GROUND, ft.z1 - ft.z0, cx, -GROUND, (ft.z0 + ft.z1) / 2));
  }
  const dr = t.door;
  if (dr) {
    const dw = dr.x1 - dr.x0;
    root.add(box(mats.get(dr.frame), dw, dr.height, 0.05, dr.x0 + dw / 2, groundY, front + 0.025));
    root.add(box(mats.get(dr.glass), dw - 0.16, dr.height - 0.2, 0.02, dr.x0 + dw / 2, groundY + 0.1, front + 0.05));
  }
  if (t.mat) {
    const m = t.mat;
    root.add(box(mats.get('floorMat'), m.x1 - m.x0, 0.01, m.z1 - m.z0, (m.x0 + m.x1) / 2, groundY, (m.z0 + m.z1) / 2));
  }
}

/** 段の縁などの「越えられない線」の太さ */
const EDGE = 0.02;

/**
 * 店の前の当たり判定（8章）。歩けるのは deck・steps・tiles・paving（車道は z が paving の手前の端より先へ出られない）。
 * 入口の木の段は踏み面が深いので坂にせず、その位置の段の踏み面の高さにする（ささきの決定）。
 * デッキの縁のうち段がつながっていないところ（前の段のない部分と左右の端）と、段の左右の端からは降りられない
 */
function addStreetCollision(dio: Diorama, spec: StreetSpec) {
  const c = dio.collision;
  const dk = spec.deck;
  const st = spec.steps;
  const t = spec.tiles;
  const p = spec.paving;
  const b = spec.bounds;
  c.addWalk('deck', dk, dk.y);
  c.addWalk('steps', st, (x: number, z: number) => groundAt(spec, x, z));
  c.addWalk('tiles', t, t.y);
  c.addWalk('paving', { x0: b.x0, x1: b.x1, z0: p.z0, z1: p.z1 }, p.y);

  const edge = (id: string, x0: number, x1: number, z0: number, z1: number) =>
    c.addBlock(id, { x0: x0 - EDGE / 2, x1: x1 + EDGE / 2, z0: z0 - EDGE / 2, z1: z1 + EDGE / 2 });
  // デッキの前の、段のない部分
  if (st.x0 > dk.x0) edge('deck:front-left', dk.x0, st.x0, dk.z1, dk.z1);
  if (dk.x1 > st.x1) edge('deck:front-right', st.x1, dk.x1, dk.z1, dk.z1);
  // デッキの左右の端
  edge('deck:left', dk.x0, dk.x0, dk.z0, dk.z1);
  edge('deck:right', dk.x1, dk.x1, dk.z0, dk.z1);
  // 段の左右の端
  edge('steps:left', st.x0, st.x0, st.z0, st.z1);
  edge('steps:right', st.x1, st.x1, st.z0, st.z1);
}

/** 小物を置く地面の高さ。入口の段の上なら、その段の踏み面の高さ（坂ではなく、見た目の段の高さ） */
function groundAt(spec: StreetSpec, x: number, z: number) {
  const st = spec.steps;
  const dk = spec.deck;
  const t = spec.tiles;
  if (x >= dk.x0 && x <= dk.x1 && z >= dk.z0 && z <= dk.z1) return dk.y;
  if (x >= st.x0 && x <= st.x1 && z >= st.z0 && z <= st.z1) {
    const run = (st.z1 - st.z0) / st.count;
    const k = Math.min(st.count - 1, Math.floor((z - st.z0) / run)); // 0 がいちばん上の段
    return st.yTop - (k + 1) * st.rise;
  }
  if (x >= t.x0 && x <= t.x1 && z >= t.z0 && z <= t.z1) return t.y;
  return spec.paving.y;
}
