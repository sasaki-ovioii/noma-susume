import * as THREE from 'three';
import { box, plane } from './shapes';
import { textMaterial } from './textTexture';
import type { Materials } from './materials';
import type { DoorVisual } from './diorama';

// ガラスの店先（黒い枠で2枚に分かれ、左の1枚が引き戸。右の1枚に白い文字で「open」）。
// 店の前の建物と、1階の south の壁で同じ形を使う。group の中では x は店先の座標、y=0 がガラスの下の端、+z が外側

/** 枠の太さ（書かれていないので、写真の印象から細めにした） */
const FRAME = 0.05;

export interface StorefrontSpec {
  x0: number;
  x1: number;
  height: number;
  door: { id: string; x0: number; x1: number };
  text?: string;
}

export function buildStorefront(s: StorefrontSpec, mats: Materials): { group: THREE.Group; door: DoorVisual } {
  const g = new THREE.Group();
  const iron = mats.get('ironBlack');
  const glass = mats.get('glass', 0.3);
  const H = s.height;
  const W = s.x1 - s.x0;
  // 外枠と真ん中の縦の枠
  g.add(box(iron, W, FRAME, FRAME, s.x0 + W / 2, H - FRAME, 0));
  g.add(box(iron, W, FRAME, FRAME, s.x0 + W / 2, 0, 0));
  g.add(box(iron, FRAME, H, FRAME, s.x0 + FRAME / 2, 0, 0));
  g.add(box(iron, FRAME, H, FRAME, s.x1 - FRAME / 2, 0, 0));
  g.add(box(iron, FRAME, H, FRAME, s.door.x1, 0, 0));

  // はめ殺しのガラス（右の1枚）と「open」の文字
  const fx0 = s.door.x1;
  const fw = s.x1 - fx0;
  const fixed = box(glass, fw - FRAME, H - 2 * FRAME, 0.01, fx0 + fw / 2, FRAME, 0);
  fixed.castShadow = false;
  g.add(fixed);
  if (s.text) {
    const label = plane(
      textMaterial({
        width: 256,
        aspect: 0.4,
        background: null,
        lines: [{ text: s.text, color: mats.color('signWhite'), size: 0.6, y: 0.5 }],
      }),
      0.5,
      0.2,
    );
    label.position.set(fx0 + fw / 2, 1.35, 0.008);
    g.add(label);
  }

  // 引き戸（左の1枚）。開けると右へ、はめ殺しのガラスの内側に重なる
  const dw = s.door.x1 - s.door.x0;
  const pane = new THREE.Group();
  pane.name = `door:${s.door.id}`;
  const dGlass = box(glass, dw - 2 * FRAME, H - 3 * FRAME, 0.01, 0, FRAME * 1.5, 0);
  dGlass.castShadow = false;
  pane.add(dGlass);
  pane.add(box(iron, FRAME * 0.8, H - 2 * FRAME, 0.03, -dw / 2 + FRAME * 0.9, FRAME, 0));
  pane.add(box(iron, FRAME * 0.8, H - 2 * FRAME, 0.03, dw / 2 - FRAME * 0.9, FRAME, 0));
  pane.add(box(iron, dw - FRAME, FRAME * 0.8, 0.03, 0, FRAME, 0));
  pane.add(box(iron, dw - FRAME, FRAME * 0.8, 0.03, 0, H - FRAME * 1.8, 0));
  const closedX = s.door.x0 + dw / 2;
  pane.position.set(closedX, 0, -0.04);
  g.add(pane);

  return { group: g, door: { id: s.door.id, pane, closedX, openX: closedX + dw - FRAME } };
}
