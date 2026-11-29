import * as THREE from 'three';
import type { Config } from './data';

const DEG = Math.PI / 180;

/** 注視点を収める範囲（箱庭の床の範囲を、ワールドの座標にしたもの） */
export interface TargetBounds {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** 一人称の設定（config.json の firstPerson。7章） */
interface FirstPersonConfig {
  eyeHeight: number;
  fovDeg: number;
  pitchLevelsDeg: number[];
  defaultPitchIndex: number;
  toFirstSec: number;
  toThirdSec: number;
}

export type ViewMode = 'third' | 'first';

/** ゆっくり始まってゆっくり止まる */
const ease = (t: number) => t * t * (3 - 2 * t);

// 画角の狭い透視投影カメラを遠くに置いて、ほぼアイソメトリックにする（7章）。
// 一人称（目の高さ・画角60°）にも切り替えられる。yaw は三人称と一人称で共通で、
// 一人称の見ている向きは、三人称のカメラが見ている向きと同じ（画面の奥 = (-sin yaw, -cos yaw)）
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  /** 注視点 */
  readonly target = new THREE.Vector3();
  /** 注視点から見たカメラの方向。+z から +x へ回る角度（ラジアン） */
  yaw: number;
  /** 水平からの見下ろし角（ラジアン）。pitchIndex の角度へ pitchChangeSec かけて近づく */
  pitch: number;
  /** 注視点からカメラまでの距離 */
  distance = 1;
  /** 左右の回転の制限（ラジアン）。null なら自由に360°回る */
  yawLimit: number | null = null;

  /** 選んでいる視点 */
  mode: ViewMode = 'third';
  /** 三人称(0)から一人称(1)へ、今どこまで移っているか（ゆっくりにする前の値） */
  private blendT = 0;

  private pitchIndex: number;
  private pitchFrom: number;
  private pitchT = 1;

  private readonly fp: FirstPersonConfig;
  private fpPitchIndex: number;
  private fpPitch: number;
  private fpPitchFrom: number;
  private fpPitchT = 1;
  private readonly thirdPos = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();
  private readonly look = new THREE.Vector3();

  constructor(private readonly config: Config) {
    const c = config.camera;
    this.camera = new THREE.PerspectiveCamera(c.fovDeg, 1, 0.1, 400);
    this.yaw = c.defaultYawDeg * DEG;
    this.pitchIndex = c.defaultPitchIndex;
    this.pitch = this.pitchFrom = c.pitchLevelsDeg[this.pitchIndex] * DEG;
    this.fp = config.firstPerson as FirstPersonConfig;
    this.fpPitchIndex = this.fp.defaultPitchIndex;
    this.fpPitch = this.fpPitchFrom = this.fp.pitchLevelsDeg[this.fpPitchIndex] * DEG;
  }

  /** 一人称にどれだけ近いか（0＝三人称、1＝一人称。ゆっくり始まってゆっくり止まる） */
  get firstAmount() {
    return ease(this.blendT);
  }

  /** ほぼ一人称のとき true（プレイヤーの体を隠し、4つの壁をすべて表示する） */
  get isFirstPersonish() {
    return this.firstAmount > 0.5;
  }

  /** 視点を切り替える。instant なら移り変わりなしで、すぐその視点にする */
  setMode(mode: ViewMode, instant = false) {
    this.mode = mode;
    if (instant) this.blendT = mode === 'first' ? 1 : 0;
  }

  /** 一人称の縦の向きを、ふつう（水平）に戻す */
  resetFirstPitch() {
    this.fpPitchIndex = this.fp.defaultPitchIndex;
    this.fpPitch = this.fpPitchFrom = this.fp.pitchLevelsDeg[this.fpPitchIndex] * DEG;
    this.fpPitchT = 1;
  }

  /** 画面の大きさが変わったら、画面の短い辺に shortSideMeters が収まる距離を計算し直す */
  resize(width: number, height: number) {
    const c = this.config.camera;
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    const halfFov = (c.fovDeg * DEG) / 2;
    this.distance = c.shortSideMeters / 2 / (Math.tan(halfFov) * Math.min(1, aspect));
  }

  /** 縦の角度を steps 段だけ変える（+1 で上からの角度へ）。0.3秒でなめらかに */
  changePitch(steps: number) {
    if (this.mode === 'first') {
      // 一人称では、上にスワイプすると少し上を、下にスワイプすると少し下を見る
      const fl = this.fp.pitchLevelsDeg;
      const n = Math.max(0, Math.min(fl.length - 1, this.fpPitchIndex + steps));
      if (n === this.fpPitchIndex) return;
      this.fpPitchIndex = n;
      this.fpPitchFrom = this.fpPitch;
      this.fpPitchT = 0;
      return;
    }
    const levels = this.config.camera.pitchLevelsDeg;
    const next = Math.max(0, Math.min(levels.length - 1, this.pitchIndex + steps));
    if (next === this.pitchIndex) return;
    this.pitchIndex = next;
    this.pitchFrom = this.pitch;
    this.pitchT = 0;
  }

  /** 左右に回す（度） */
  rotate(deg: number) {
    this.yaw += deg * DEG;
    this.applyYawLimit();
  }

  /** 店の前では、建物の正面が見えるように yaw を制限する */
  setYawLimit(limitRad: number | null) {
    this.yawLimit = limitRad;
    this.applyYawLimit();
  }

  private applyYawLimit() {
    // -180°〜180° に直してから制限する
    this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
    if (this.yawLimit !== null) this.yaw = Math.max(-this.yawLimit, Math.min(this.yawLimit, this.yaw));
  }

  /** 追従の遅れなしで、注視点をすぐに合わせる（箱庭の切り替えのとき。9章） */
  snapTo(p: THREE.Vector3, bounds?: TargetBounds) {
    this.target.copy(p);
    if (bounds) this.clamp(bounds);
  }

  private clamp(b: TargetBounds) {
    this.target.x = Math.max(b.x0, Math.min(b.x1, this.target.x));
    this.target.z = Math.max(b.z0, Math.min(b.z1, this.target.z));
  }

  /**
   * 毎フレームの処理。注視点を goal（プレイヤーの高さ1.0mの位置）へ followLerp の割合で近づけ、
   * 箱庭の床の範囲の中に収める。followLerp は「1/60秒あたりの割合」として、画面の速さによらず同じ動きにする
   */
  update(dt: number, goal: THREE.Vector3, bounds: TargetBounds, feet?: THREE.Vector3) {
    const c = this.config.camera;
    const k = 1 - Math.pow(1 - c.followLerp, dt * 60);
    this.target.lerp(goal, k);
    this.clamp(bounds);

    if (this.pitchT < 1) {
      this.pitchT = Math.min(1, this.pitchT + dt / c.pitchChangeSec);
      const e = this.pitchT * this.pitchT * (3 - 2 * this.pitchT); // ゆっくり始まってゆっくり止まる
      const to = c.pitchLevelsDeg[this.pitchIndex] * DEG;
      this.pitch = this.pitchFrom + (to - this.pitchFrom) * e;
    }

    if (this.fpPitchT < 1) {
      this.fpPitchT = Math.min(1, this.fpPitchT + dt / c.pitchChangeSec);
      const to = this.fp.pitchLevelsDeg[this.fpPitchIndex] * DEG;
      this.fpPitch = this.fpPitchFrom + (to - this.fpPitchFrom) * ease(this.fpPitchT);
    }

    // 三人称と一人称のあいだを、toFirstSec / toThirdSec かけて移る
    if (this.mode === 'first') this.blendT = Math.min(1, this.blendT + dt / this.fp.toFirstSec);
    else this.blendT = Math.max(0, this.blendT - dt / this.fp.toThirdSec);
    const s = this.firstAmount;

    // 三人称のカメラの位置 ＝ 注視点 ＋ 距離 × (sin(yaw)·cos(pitch), sin(pitch), cos(yaw)·cos(pitch))
    const cp = Math.cos(this.pitch);
    this.thirdPos.set(
      this.target.x + this.distance * Math.sin(this.yaw) * cp,
      this.target.y + this.distance * Math.sin(this.pitch),
      this.target.z + this.distance * Math.cos(this.yaw) * cp,
    );
    if (s <= 0 || !feet) {
      this.camera.position.copy(this.thirdPos);
      this.setFov(c.fovDeg);
      this.camera.lookAt(this.target);
      return;
    }
    // 一人称：プレイヤーの目の高さから、yaw の向き（と少しの上下）を見る
    this.eye.set(feet.x, feet.y + this.fp.eyeHeight, feet.z);
    const fc = Math.cos(this.fpPitch);
    this.look.set(-Math.sin(this.yaw) * fc, Math.sin(this.fpPitch), -Math.cos(this.yaw) * fc).multiplyScalar(5).add(this.eye);
    this.camera.position.lerpVectors(this.thirdPos, this.eye, s);
    this.look.lerpVectors(this.target, this.look, s);
    this.setFov(c.fovDeg + (this.fp.fovDeg - c.fovDeg) * s);
    this.camera.lookAt(this.look);
  }

  private setFov(fov: number) {
    if (this.camera.fov === fov) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  /** 注視点からカメラへの水平の向き（手前の壁を消すのに使う） */
  toCamera(out: THREE.Vector3) {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }
}
