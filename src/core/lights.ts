import * as THREE from 'three';
import type { Config } from './data';

// 環境光と主光源（4章「光と影」）。値はすべて config.json の lighting
export class Lights {
  readonly hemi: THREE.HemisphereLight;
  readonly sun: THREE.DirectionalLight;
  /** 光の進む向き（正規化済み） */
  private readonly dir: THREE.Vector3;

  constructor(scene: THREE.Scene, config: Config) {
    const l = config.lighting;
    this.hemi = new THREE.HemisphereLight(l.hemiSky, l.hemiGround, l.hemiIntensity);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(l.sunColor, l.sunIntensity);
    this.dir = new THREE.Vector3(...l.sunDir).normalize();
    this.sun.castShadow = config.graphics.shadows;
    this.sun.shadow.mapSize.set(config.graphics.shadowMapSize, config.graphics.shadowMapSize);
    scene.add(this.sun);
    scene.add(this.sun.target);
  }

  /**
   * 影を作る範囲を、今いる箱庭の範囲（Box3）に合わせる（11章）。
   * 光は箱庭の中心へ向け、光源は光の進む向きの逆側に置く。
   */
  fitShadowTo(box: THREE.Box3) {
    const center = box.getCenter(new THREE.Vector3());
    const radius = box.getBoundingSphere(new THREE.Sphere()).radius;
    this.sun.target.position.copy(center);
    this.sun.position.copy(center).addScaledVector(this.dir, -radius * 2);
    const cam = this.sun.shadow.camera;
    cam.left = -radius;
    cam.right = radius;
    cam.top = radius;
    cam.bottom = -radius;
    cam.near = radius * 0.5;
    cam.far = radius * 3.5;
    cam.updateProjectionMatrix();
    this.sun.target.updateMatrixWorld();
  }
}
