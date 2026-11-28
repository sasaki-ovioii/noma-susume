import * as THREE from 'three';
import type { Config } from './data';

const DEG = Math.PI / 180;

// 画角の狭い透視投影カメラを遠くに置いて、ほぼアイソメトリックにする（7章）
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  /** 注視点 */
  readonly target = new THREE.Vector3();
  /** 注視点から見たカメラの方向。+z から +x へ回る角度（ラジアン） */
  yaw: number;
  /** 水平からの見下ろし角（ラジアン） */
  pitch: number;
  /** 注視点からカメラまでの距離 */
  distance = 1;
  /** 2段目の確認用：画面の短い辺に収める長さを一時的に変える（null なら config の値） */
  shortSideOverride: number | null = null;

  constructor(private readonly config: Config) {
    const c = config.camera;
    this.camera = new THREE.PerspectiveCamera(c.fovDeg, 1, 0.1, 400);
    this.yaw = c.defaultYawDeg * DEG;
    this.pitch = c.pitchLevelsDeg[c.defaultPitchIndex] * DEG;
  }

  /** 画面の大きさが変わったら、画面の短い辺に shortSideMeters が収まる距離を計算し直す */
  resize(width: number, height: number) {
    const c = this.config.camera;
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    const halfFov = (this.camera.fov * DEG) / 2;
    this.distance = (this.shortSideOverride ?? c.shortSideMeters) / 2 / (Math.tan(halfFov) * Math.min(1, aspect));
  }

  /** カメラの位置 ＝ 注視点 ＋ 距離 × (sin(yaw)·cos(pitch), sin(pitch), cos(yaw)·cos(pitch)) */
  update() {
    const cp = Math.cos(this.pitch);
    this.camera.position.set(
      this.target.x + this.distance * Math.sin(this.yaw) * cp,
      this.target.y + this.distance * Math.sin(this.pitch),
      this.target.z + this.distance * Math.cos(this.yaw) * cp,
    );
    this.camera.lookAt(this.target);
  }
}
