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

// 画角の狭い透視投影カメラを遠くに置いて、ほぼアイソメトリックにする（7章）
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

  private pitchIndex: number;
  private pitchFrom: number;
  private pitchT = 1;

  constructor(private readonly config: Config) {
    const c = config.camera;
    this.camera = new THREE.PerspectiveCamera(c.fovDeg, 1, 0.1, 400);
    this.yaw = c.defaultYawDeg * DEG;
    this.pitchIndex = c.defaultPitchIndex;
    this.pitch = this.pitchFrom = c.pitchLevelsDeg[this.pitchIndex] * DEG;
  }

  /** 画面の大きさが変わったら、画面の短い辺に shortSideMeters が収まる距離を計算し直す */
  resize(width: number, height: number) {
    const c = this.config.camera;
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    const halfFov = (this.camera.fov * DEG) / 2;
    this.distance = c.shortSideMeters / 2 / (Math.tan(halfFov) * Math.min(1, aspect));
  }

  /** 縦の角度を steps 段だけ変える（+1 で上からの角度へ）。0.3秒でなめらかに */
  changePitch(steps: number) {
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
  update(dt: number, goal: THREE.Vector3, bounds: TargetBounds) {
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

    // カメラの位置 ＝ 注視点 ＋ 距離 × (sin(yaw)·cos(pitch), sin(pitch), cos(yaw)·cos(pitch))
    const cp = Math.cos(this.pitch);
    this.camera.position.set(
      this.target.x + this.distance * Math.sin(this.yaw) * cp,
      this.target.y + this.distance * Math.sin(this.pitch),
      this.target.z + this.distance * Math.cos(this.yaw) * cp,
    );
    this.camera.lookAt(this.target);
  }

  /** 注視点からカメラへの水平の向き（手前の壁を消すのに使う） */
  toCamera(out: THREE.Vector3) {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }
}
