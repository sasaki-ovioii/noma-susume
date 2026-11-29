import * as THREE from 'three';
import { CollisionMap } from './collision';
import type { SpawnSpec, TriggerSpec } from '../core/data';

/** 消す／消さないを切り替える壁ひとつ分。付いている窓・ドア・door_prop も同じグループに入る */
export interface WallPart {
  id: string;
  group: THREE.Group;
  /** 外向きの向き（水平） */
  normal: THREE.Vector3;
  /** 店の前から見ているときは描かない（1階の south） */
  hiddenFromStreet?: boolean;
}

/** 床の四角。walkable が false なら見えるだけ */
export interface FloorArea {
  id: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y: number;
  walkable: boolean;
}

/** 引き戸の見た目（5段目で動かす） */
export interface DoorVisual {
  id: string;
  pane: THREE.Object3D;
  closedX: number;
  openX: number;
}

// 箱庭ひとつ。原点は箱庭ごとに持ち、config.json の worldOffsets の位置に置く（5章）
export class Diorama {
  readonly root = new THREE.Group();
  readonly walls: WallPart[] = [];
  readonly floors: FloorArea[] = [];
  readonly doors: DoorVisual[] = [];
  /** ドアの中心（近づくと開け閉めのボタンが出る。8章） */
  readonly doorSpots: { id: string; x: number; z: number }[] = [];
  /** 当たり判定（歩ける床とぶつかる物） */
  readonly collision = new CollisionMap();
  /** 出現位置と切り替え場所（layout.json の spawns・triggers） */
  spawns: Record<string, SpawnSpec> = {};
  triggers: TriggerSpec[] = [];
  /** 店の前のように、壁を消さない箱庭は false */
  hidesWalls = true;
  /** 見える範囲の目安（カメラの注視点を収める範囲。7章） */
  bounds = { x0: 0, x1: 0, z0: 0, z1: 0 };
  /** 店の前から一緒に描かれているとき true */
  viewedFromStreet = false;
  /** 揺れる物（観葉植物の幹と葉） */
  private swaying: THREE.Object3D[] = [];

  constructor(
    readonly id: string,
    offset: [number, number, number],
  ) {
    this.root.name = id;
    this.root.position.set(...offset);
  }

  addWall(id: string, normal: THREE.Vector3, hiddenFromStreet = false): THREE.Group {
    const group = new THREE.Group();
    group.name = `wall:${id}`;
    this.root.add(group);
    this.walls.push({ id, group, normal: normal.clone().normalize(), hiddenFromStreet });
    return group;
  }

  /** 組み立て終わったあとに、揺れる物を集める */
  collectAnimated() {
    this.swaying = [];
    this.root.traverse((o) => {
      if (o.userData.sway) this.swaying.push(o);
    });
  }

  /**
   * 動く物を動かす（表示しているときだけ呼ぶ。11章：見えない箱庭のアニメーションは止める）。
   * 観葉植物は4秒に1回、±2°だけゆらゆら揺らす（10章）
   */
  animate(time: number) {
    const amp = (2 * Math.PI) / 180;
    for (const o of this.swaying) {
      const p = o.userData.sway.phase as number;
      o.rotation.z = amp * Math.sin((time / 4) * Math.PI * 2 + p);
      o.rotation.x = amp * 0.5 * Math.sin((time / 4) * Math.PI * 2 + p + 1.3);
    }
  }

  wallGroup(id: string): THREE.Group | undefined {
    return this.walls.find((w) => w.id === id)?.group;
  }

  /** 床の範囲から bounds を計算する */
  computeBounds() {
    const b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    for (const f of this.floors) {
      b.x0 = Math.min(b.x0, f.x0);
      b.x1 = Math.max(b.x1, f.x1);
      b.z0 = Math.min(b.z0, f.z0);
      b.z1 = Math.max(b.z1, f.z1);
    }
    this.bounds = b;
  }

  /**
   * 手前の壁を消す（ドールハウス式、7章）。
   * toCamera は「注視点からカメラへの水平の向き」（正規化済み）。null なら全部の壁を出す
   */
  updateWallHiding(toCamera: THREE.Vector3 | null, threshold: number) {
    for (const w of this.walls) {
      let visible = true;
      if (this.viewedFromStreet) visible = !w.hiddenFromStreet;
      else if (this.hidesWalls && toCamera) visible = w.normal.dot(toCamera) <= threshold;
      w.group.visible = visible;
    }
  }
}
