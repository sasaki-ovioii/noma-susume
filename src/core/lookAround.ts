import type { Config } from './data';
import type { CameraRig, ViewMode } from './cameraRig';

// 階段→2階の見回しの演出（9章）。初めて2階に上がったときだけ流す。
// 2階に着いた瞬間から一人称で、正面を向いて始まる。そこから左へ向き、左から右へ見回す。
// 角度は、プレイヤーが向いている正面（右 +x）を0°として、左がマイナス、右がプラス。
// カメラは直接動かさず、CameraRig の視点と yaw を動かす

interface LookConfig {
  startTurnSec: number;
  sweepSec: number;
  eyeForwardM: number;
  startLeftDeg: number;
  endRightDeg: number;
}

const DEG = Math.PI / 180;
/** ゆっくり始まってゆっくり止まる */
const ease = (t: number) => t * t * (3 - 2 * t);

export class LookAround {
  private readonly c: LookConfig;
  private time = -1;
  private facingDeg = 90;
  private returnMode: ViewMode = 'third';
  private readonly toThirdSec: number;

  constructor(
    config: Config,
    private readonly rig: CameraRig,
  ) {
    this.c = config.lookAround as LookConfig;
    this.toThirdSec = (config.firstPerson as { toThirdSec: number }).toThirdSec;
  }

  get running() {
    return this.time >= 0;
  }

  /** 見回すときに、プレイヤーを出現位置から何m前へ進めるか */
  get forwardM() {
    return this.c.eyeForwardM;
  }

  /**
   * 始める。facingDeg はプレイヤーの向き（0=奥, 90=右）。
   * returnMode は、終わったあとに戻る視点（プレイヤーが選んでいる視点）
   */
  start(facingDeg: number, returnMode: ViewMode) {
    this.facingDeg = facingDeg;
    this.returnMode = returnMode;
    this.rig.setMode('first', true);
    this.rig.resetFirstPitch();
    this.setRel(0);
    this.time = 0;
  }

  /** 正面から右へ relDeg 度の向きを見る */
  private setRel(relDeg: number) {
    this.rig.yaw = -(this.facingDeg + relDeg) * DEG;
  }

  /** 1フレーム分進める。終わったら false を返す */
  update(dt: number): boolean {
    if (!this.running) return false;
    const c = this.c;
    this.time += dt;
    const t = this.time;
    const t1 = c.startTurnSec;
    const t2 = t1 + c.sweepSec;
    if (t < t1) {
      // 1. 正面から「左70°」へ向く
      this.setRel(-c.startLeftDeg * ease(t / t1));
      return true;
    }
    if (t < t2) {
      // 2. 見回し：「左70°」から「右40°」へ
      const s = ease((t - t1) / c.sweepSec);
      this.setRel(-c.startLeftDeg + (c.startLeftDeg + c.endRightDeg) * s);
      return true;
    }
    if (this.returnMode === 'first') {
      // 一人称を選んでいるときは、見回した向きのまま一人称で遊び始める
      this.time = -1;
      return false;
    }
    // 3. 三人称へ：カメラを演出の前の距離・角度・画角へ戻しながら、向きも正面へ戻す
    const t3 = t2 + this.toThirdSec;
    if (t < t3) {
      this.rig.setMode('third');
      this.setRel(c.endRightDeg * (1 - ease((t - t2) / this.toThirdSec)));
      return true;
    }
    this.setRel(0);
    this.time = -1;
    return false;
  }
}
