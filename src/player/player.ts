import * as THREE from 'three';
import type { Config } from '../core/data';
import type { Materials } from '../world/materials';
import type { CollisionMap } from '../world/collision';
import { box, sphere } from '../world/shapes';

// プレイヤーの見た目・移動・向き（4章「プレイヤーの見た目」、8章）

/** 見た目の寸法（4章：身長1.6m、脚0.75m、胴0.6m、頭の直径0.32m） */
const BODY = {
  legH: 0.75,
  legW: 0.13,
  legGap: 0.07,
  torsoH: 0.6,
  torsoW: 0.4,
  torsoD: 0.24,
  headR: 0.16,
  height: 1.6,
  armH: 0.52,
  armW: 0.09,
  handH: 0.08,
};
/** 歩くときの脚の振り（±25°）と、体の上下の揺れ（2cm） */
const LEG_SWING = (25 * Math.PI) / 180;
const BOB = 0.02;
/** 脚を1往復させるあいだに進む距離（書かれていないので、見た目で決めた値） */
const STRIDE = 1.1;

const DOWN = new THREE.Vector3(0, -1, 0);
const _v = new THREE.Vector3();
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();

export class Player {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly legL = new THREE.Group();
  private readonly legR = new THREE.Group();
  /** 箱庭の座標での位置と、床の高さ（見た目の高さは、段を上るときなめらかに追いつく） */
  x = 0;
  z = 0;
  y = 0;
  private groundY = 0;
  /** 体の向き（y 回転。0 なら +z を向く） */
  heading = 0;
  private phase = 0;
  private swing = 0;
  /** 腕（肩を支点にして回す。-x 側が [0]、+x 側が [1]） */
  private readonly arms: THREE.Group[] = [];
  /** ドアに手を伸ばす先（ワールドの座標）と、伸ばしている割合（0〜1） */
  private readonly reachTarget = new THREE.Vector3();
  private reachAmount = 0;

  constructor(
    mats: Materials,
    private readonly config: Config,
  ) {
    const cloth = mats.get('player');
    const skin = mats.get('skin');
    const pants = mats.get('pants');
    const b = BODY;
    // 脚は腰を支点にして振る
    for (const [leg, s] of [
      [this.legL, -1],
      [this.legR, 1],
    ] as const) {
      leg.position.set((s * (b.legW + b.legGap)) / 2, b.legH, 0);
      leg.add(box(pants, b.legW, b.legH, b.legW, 0, -b.legH, 0));
      this.root.add(leg);
    }
    this.body.add(box(cloth, b.torsoW, b.torsoH, b.torsoD, 0, b.legH, 0));
    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(s * (b.torsoW / 2 + b.armW / 2), b.legH + b.torsoH - 0.03, 0);
      arm.add(box(cloth, b.armW, b.armH, b.armW, 0, -b.armH, 0));
      arm.add(box(skin, b.armW * 0.9, b.handH, b.armW * 0.9, 0, -b.armH - b.handH, 0));
      this.body.add(arm);
      this.arms.push(arm);
    }
    // 頭は少し大きめの球。てっぺんが身長1.6mになるように、胴に少しめり込ませる
    this.body.add(sphere(skin, b.headR, 0, b.height - b.headR, 0, 12));
    this.root.add(this.body);
    this.root.name = 'player';
  }

  /** 出現位置に置く（facing は 0=奥, 90=右, 180=手前, 270=左） */
  place(x: number, z: number, facing: number, ground: CollisionMap) {
    this.x = x;
    this.z = z;
    this.y = this.groundY = ground.groundY(x, z) ?? 0;
    this.heading = ((180 - facing) * Math.PI) / 180;
    this.phase = 0;
    this.swing = 0;
  }

  /**
   * 1フレーム分動かす。dir は歩きたい向き（箱庭の座標の水平、長さ0〜1 = 速さの割合）
   */
  update(dt: number, dir: THREE.Vector2, ground: CollisionMap, openDoors: ReadonlySet<string>) {
    const c = this.config.controls as { walkSpeed: number; turnSpeedRad: number; playerRadius: number };
    const amount = Math.min(1, dir.length());
    let moved = 0;
    if (amount > 0) {
      const speed = c.walkSpeed * amount;
      const dx = (dir.x / dir.length()) * speed * dt;
      const dz = (dir.y / dir.length()) * speed * dt;
      const p = ground.move(this.x, this.z, dx, dz, c.playerRadius, openDoors);
      moved = Math.hypot(p.x - this.x, p.z - this.z);
      this.x = p.x;
      this.z = p.z;
      this.groundY = ground.groundY(this.x, this.z, openDoors) ?? this.groundY;
      // 歩いている方向へ、なめらかに体を向ける（1秒あたり turnSpeedRad まで）
      this.turnToward(Math.atan2(dir.x, dir.y), dt);
    }
    // 段の高さが変わったら、0.1秒くらいで追いつく（坂のときはほぼそのまま）
    this.y += (this.groundY - this.y) * Math.min(1, dt * 20);

    // 歩くと脚を振り、体を揺らす。止まるとまっすぐ立つ
    const walking = moved > 1e-4;
    this.swing += ((walking ? 1 : 0) - this.swing) * Math.min(1, dt * 10);
    if (walking) this.phase = (this.phase + moved / STRIDE) % 1;
    const a = Math.sin(this.phase * Math.PI * 2) * LEG_SWING * this.swing;
    this.legL.rotation.x = a;
    this.legR.rotation.x = -a;
    this.body.position.y = Math.abs(Math.sin(this.phase * Math.PI * 2)) * BOB * this.swing;
  }

  /** 体を向ける向き（ラジアン）へ、1秒あたり turnSpeedRad までの速さで近づける */
  turnToward(target: number, dt: number) {
    const c = this.config.controls as { turnSpeedRad: number };
    let diff = target - this.heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    const maxTurn = c.turnSpeedRad * dt;
    this.heading += Math.max(-maxTurn, Math.min(maxTurn, diff));
  }

  /** ワールドの点 (x, z) の方を向くための heading */
  headingTo(wx: number, wz: number) {
    return Math.atan2(wx - this.root.position.x, wz - this.root.position.z);
  }

  /** ドアに手を伸ばす（8章）。target はワールドの座標、amount は伸ばしている割合（0 で下ろす） */
  setReach(target: THREE.Vector3, amount: number) {
    this.reachTarget.copy(target);
    this.reachAmount = amount;
  }

  /** 箱庭の原点（offset）を足して、見た目の位置を合わせる */
  sync(offset: THREE.Vector3) {
    this.root.position.set(offset.x + this.x, offset.y + this.y, offset.z + this.z);
    this.root.rotation.y = this.heading;
    this.poseArms();
  }

  /** 手を伸ばす先に近い側の腕を、肩からその点の方へ向ける。もう一方の腕は下ろしたまま */
  private poseArms() {
    for (const a of this.arms) a.quaternion.identity();
    if (this.reachAmount <= 0) return;
    this.root.updateMatrixWorld(true);
    const local = this.body.worldToLocal(_v.copy(this.reachTarget));
    const arm = this.arms[local.x >= 0 ? 1 : 0];
    _d.copy(local).sub(arm.position).normalize();
    _q.setFromUnitVectors(DOWN, _d);
    arm.quaternion.identity().slerp(_q, this.reachAmount);
  }
}
