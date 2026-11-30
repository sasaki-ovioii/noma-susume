import type { CameraRig } from './cameraRig';
import type { DoorAction } from './doorAction';
import type { Player } from '../player/player';
import type * as THREE from 'three';

// 入口のドアを通ったときの流れ（8章）。ドアの方を向いて現れ、自分で手を伸ばしてドアを閉め、
// それから振り返る（1階では階段の方へ、カメラも一緒に回る。店の前では通りの方へ、カメラはそのまま）。
// そのあと操作できるようになる。
// 「ドアは閉めよう」と言葉で言わずに、閉めるのが当たり前のこととして見せる

export interface CloseOnEnterConfig {
  waitSec: number;
  turnSec: number;
}

const DEG = Math.PI / 180;
const ease = (t: number) => t * t * (3 - 2 * t);
/** a から b への差を、-π〜π に直す（近いほうへ回る） */
const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class CloseOnEnter {
  private phase: 'idle' | 'wait' | 'door' | 'turn' = 'idle';
  private t = 0;
  private doorId = '';
  private pane: THREE.Object3D | null = null;
  private thenFacing = 0;
  private fromYaw = 0;
  private yawDiff = 0;
  private fromHeading = 0;
  private headingDiff = 0;
  private turnCamera = true;

  constructor(
    private readonly c: CloseOnEnterConfig,
    private readonly doorAction: DoorAction,
    private readonly player: Player,
    private readonly rig: CameraRig,
  ) {}

  get running() {
    return this.phase !== 'idle';
  }

  /** 始める。thenFacing は、閉めたあとに向く向き（度。0=奥, 90=右） */
  start(doorId: string, pane: THREE.Object3D, thenFacing: number, turnCamera = true) {
    this.turnCamera = turnCamera;
    this.doorId = doorId;
    this.pane = pane;
    this.thenFacing = thenFacing;
    this.phase = 'wait';
    this.t = 0;
  }

  /** 1フレーム分進める（player.update のあと、doorAction.update の前に呼ぶ） */
  update(dt: number) {
    if (this.phase === 'idle') return;
    this.t += dt;
    if (this.phase === 'wait') {
      // 1. 少しだけ間をおいてから、ドアに手を伸ばす
      if (this.t >= this.c.waitSec && this.pane) {
        this.doorAction.start(this.doorId, this.pane);
        this.phase = 'door';
      }
    } else if (this.phase === 'door') {
      // 2. ドアが閉まって、手を下ろし始めたら振り返る
      if (!this.doorAction.holding) {
        this.phase = 'turn';
        this.t = 0;
        this.fromYaw = this.rig.yaw;
        this.fromHeading = this.player.heading;
        this.headingDiff = angleDiff(this.fromHeading, (180 - this.thenFacing) * DEG);
        // カメラは体と同じ回り方で回す（体が左回りなら、カメラも左回り。heading と yaw は同じ向きに増える）
        this.yawDiff = angleDiff(this.fromYaw, -this.thenFacing * DEG);
        if (this.yawDiff * this.headingDiff < 0) this.yawDiff += this.yawDiff < 0 ? Math.PI * 2 : -Math.PI * 2;
      }
    } else {
      // 3. 体とカメラを一緒に、階段の方へ回す
      const s = ease(Math.min(1, this.t / this.c.turnSec));
      this.player.heading = this.fromHeading + this.headingDiff * s;
      if (this.turnCamera) this.rig.yaw = this.fromYaw + this.yawDiff * s;
      if (s >= 1) this.phase = 'idle';
    }
  }
}
