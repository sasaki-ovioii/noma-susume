import * as THREE from 'three';
import type { Config } from './data';
import type { CameraRig } from './cameraRig';

// 階段→2階の見回しの演出（9章）。初めて2階に上がったときだけ流す。
// 角度は、プレイヤーが向いている正面（右 +x）を0°として、左がマイナス、右がプラス

interface LookConfig {
  toFirstPersonSec: number;
  sweepSec: number;
  backSec: number;
  eyeHeight: number;
  /** 見回すときのカメラを、プレイヤーの何m前に置くか */
  eyeForwardM: number;
  fovDeg: number;
  startLeftDeg: number;
  endRightDeg: number;
}

const DEG = Math.PI / 180;
/** ゆっくり始まってゆっくり止まる */
const ease = (t: number) => t * t * (3 - 2 * t);

export class LookAround {
  private readonly c: LookConfig;
  private time = -1;
  private readonly eye = new THREE.Vector3();
  private facingDeg = 90;
  private readonly fromPos = new THREE.Vector3();
  private readonly fromLook = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly tmp2 = new THREE.Vector3();
  private readonly baseFov: number;

  constructor(
    config: Config,
    private readonly rig: CameraRig,
  ) {
    this.c = config.lookAround as LookConfig;
    this.baseFov = config.camera.fovDeg;
  }

  get running() {
    return this.time >= 0;
  }

  /**
   * 一人称に近いあいだ true（壁を消す仕組みを止めて、4つの壁を全部出す）。
   * カメラが部屋の外から入ってくる途中は、壁にさえぎられないよう半分を過ぎてから
   */
  get showAllWalls() {
    if (!this.running) return false;
    const c = this.c;
    const t = this.time;
    if (t < c.toFirstPersonSec) return t > c.toFirstPersonSec / 2;
    if (t < c.toFirstPersonSec + c.sweepSec) return true;
    return t < c.toFirstPersonSec + c.sweepSec + c.backSec / 2;
  }

  /** 始める。playerPos はプレイヤーの足元（ワールドの座標）、facingDeg はプレイヤーの向き（0=奥, 90=右） */
  start(playerPos: THREE.Vector3, facingDeg: number) {
    this.facingDeg = facingDeg;
    this.dir(0, this.eye).multiplyScalar(this.c.eyeForwardM).add(playerPos);
    this.eye.setY(playerPos.y + this.c.eyeHeight);
    this.fromPos.copy(this.rig.camera.position);
    this.fromLook.copy(this.rig.target);
    this.time = 0;
  }

  /** 向き（正面から右へ何度）の方向 */
  private dir(relDeg: number, out: THREE.Vector3) {
    const f = (this.facingDeg + relDeg) * DEG;
    return out.set(Math.sin(f), 0, -Math.cos(f));
  }

  /** 1フレーム分進める。終わったら false を返す */
  update(dt: number): boolean {
    if (!this.running) return false;
    const c = this.c;
    const cam = this.rig.camera;
    const baseFov = this.baseFov;
    this.time += dt;
    const t = this.time;
    const t1 = c.toFirstPersonSec;
    const t2 = t1 + c.sweepSec;
    const t3 = t2 + c.backSec;
    const look = this.tmp;
    if (t < t1) {
      // 1. 一人称へ：目の高さへ移りながら画角を広げ、「左70°」を向く
      const s = ease(t / t1);
      cam.position.lerpVectors(this.fromPos, this.eye, s);
      look.copy(this.eye).add(this.dir(-c.startLeftDeg, this.tmp2).multiplyScalar(5));
      look.lerpVectors(this.fromLook, look, s);
      cam.fov = baseFov + (c.fovDeg - baseFov) * s;
    } else if (t < t2) {
      // 2. 見回し：「左70°」から「右40°」へ
      const s = ease((t - t1) / c.sweepSec);
      const a = -c.startLeftDeg + (c.startLeftDeg + c.endRightDeg) * s;
      cam.position.copy(this.eye);
      look.copy(this.eye).add(this.dir(a, this.tmp2).multiplyScalar(5));
      cam.fov = c.fovDeg;
    } else if (t < t3) {
      // 3. 三人称へ：1の逆。演出の前の距離・角度・画角へ戻す
      const s = ease((t - t2) / c.backSec);
      this.rig.update(0, this.rig.target, { x0: -Infinity, x1: Infinity, z0: -Infinity, z1: Infinity });
      const toPos = this.tmp2.copy(cam.position);
      cam.position.lerpVectors(this.eye, toPos, s);
      look.copy(this.eye).add(this.dir(c.endRightDeg, new THREE.Vector3()).multiplyScalar(5));
      look.lerp(this.rig.target, s);
      cam.fov = c.fovDeg + (baseFov - c.fovDeg) * s;
    } else {
      cam.fov = baseFov;
      cam.updateProjectionMatrix();
      this.time = -1;
      return false;
    }
    cam.updateProjectionMatrix();
    cam.lookAt(look);
    return true;
  }
}
