import * as THREE from 'three';
import type { Palette } from '../core/data';

// 素材は MeshLambertMaterial、面ごとに一色（flatShading）。同じ色の素材は使い回す（4章）
export class Materials {
  private readonly cache = new Map<string, THREE.Material>();

  constructor(readonly palette: Palette) {}

  /** palette.json のキーから色を取り出す */
  color(key: string): string {
    const c = this.palette[key];
    if (typeof c !== 'string') throw new Error(`palette.json に「${key}」がありません`);
    return c;
  }

  /** palette.json のキーの色の素材。opacity を渡すと半透明になる */
  get(key: string, opacity = 1): THREE.MeshLambertMaterial {
    return this.hex(this.color(key), opacity);
  }

  /** 色を直接渡す素材（本の色など、palette の配列から選んだ色に使う） */
  hex(hex: string, opacity = 1): THREE.MeshLambertMaterial {
    const k = `l:${hex}:${opacity}`;
    let m = this.cache.get(k) as THREE.MeshLambertMaterial | undefined;
    if (!m) {
      m = new THREE.MeshLambertMaterial({ color: hex, flatShading: true });
      if (opacity < 1) {
        m.transparent = true;
        m.opacity = opacity;
        m.depthWrite = false;
        m.side = THREE.DoubleSide;
      }
      this.cache.set(k, m);
    }
    return m;
  }

  /** 光で暗くならない素材（ライトの笠の内側、球形のライトなど。光源は置かない） */
  glow(key: string): THREE.MeshBasicMaterial {
    const k = `b:${key}`;
    let m = this.cache.get(k) as THREE.MeshBasicMaterial | undefined;
    if (!m) {
      m = new THREE.MeshBasicMaterial({ color: this.color(key) });
      this.cache.set(k, m);
    }
    return m;
  }
}
