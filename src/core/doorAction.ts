import * as THREE from 'three';
import type { Doors } from './doors';
import type { Player } from '../player/player';

// ドアを開け閉めするときの仕草（8章）。自動ドアではなく手で動かす引き戸だと、なんとなく伝わるように、
// 1. ドアの方へ体を向けながら手を伸ばす → 2. 手が届いたらドアが動き出す（手はドアの近い点を追う） → 3. 手を下ろす

export interface DoorGestureConfig {
  reachSec: number;
  lowerSec: number;
  handHeight: number;
}

const ease = (t: number) => t * t * (3 - 2 * t);
const _box = new THREE.Box3();

export class DoorAction {
  private t = -1;
  private doorId = '';
  private pane: THREE.Object3D | null = null;
  private toggled = false;
  private lowerT = 0;
  private readonly target = new THREE.Vector3();

  constructor(
    private readonly c: DoorGestureConfig,
    private readonly doors: Doors,
    private readonly player: Player,
  ) {}

  get running() {
    return this.t >= 0;
  }

  /** 始める。pane は今いる箱庭の、そのドアのガラス */
  start(doorId: string, pane: THREE.Object3D) {
    if (this.running || this.doors.isMoving(doorId)) return;
    this.doorId = doorId;
    this.pane = pane;
    this.toggled = false;
    this.lowerT = 0;
    this.t = 0;
  }

  /** 1フレーム分進める（player.update のあと、player.sync の前に呼ぶ） */
  update(dt: number) {
    if (!this.running || !this.pane) return;
    this.t += dt;
    // 手を伸ばす先：ドアのガラスの中で、プレイヤーにいちばん近い点（手の高さ）
    const p = this.player.root.position;
    _box.setFromObject(this.pane);
    this.target.set(
      THREE.MathUtils.clamp(p.x, _box.min.x, _box.max.x),
      p.y + this.c.handHeight,
      THREE.MathUtils.clamp(p.z, _box.min.z, _box.max.z),
    );
    let amount: number;
    if (this.t < this.c.reachSec) {
      // 1. ドアの方を向きながら、手を伸ばす
      this.player.turnToward(this.player.headingTo(this.target.x, this.target.z), dt);
      amount = ease(this.t / this.c.reachSec);
    } else if (!this.toggled || this.doors.isMoving(this.doorId)) {
      // 2. 手が届いたら、ドアを動かす。動いているあいだは手を伸ばしたまま
      if (!this.toggled) {
        this.doors.toggle(this.doorId);
        this.toggled = true;
      }
      amount = 1;
    } else {
      // 3. 手を下ろす
      this.lowerT += dt;
      amount = 1 - ease(Math.min(1, this.lowerT / this.c.lowerSec));
      if (this.lowerT >= this.c.lowerSec) this.t = -1;
    }
    this.player.setReach(this.target, amount);
  }

  /** 手を伸ばしてからドアが止まるまで（このあいだは歩けない。手を下ろすあいだは歩ける） */
  get holding() {
    return this.running && (!this.toggled || this.doors.isMoving(this.doorId));
  }
}
