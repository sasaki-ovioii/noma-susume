import * as THREE from 'three';

// 文字は、コードで描いたキャンバスのテクスチャで表す。書体はブラウザの標準のゴシック体（4章）

export const GOTHIC = "system-ui, -apple-system, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Noto Sans JP', 'Yu Gothic', sans-serif";

export interface TextLine {
  text: string;
  color: string;
  /** 文字の大きさ（キャンバスの高さに対する割合） */
  size: number;
  /** 文字の中心の高さ（上から 0〜1） */
  y: number;
  /** 文字の位置（左から 0〜1）。align が left なら左端 */
  x?: number;
  bold?: boolean;
  align?: CanvasTextAlign;
}

export interface TextTextureOptions {
  /** キャンバスの横の画素数。縦は aspect（縦÷横）から決める */
  width: number;
  aspect: number;
  background?: string | null;
  border?: { color: string; width: number };
  lines: TextLine[];
  /** 文字の代わりの細い線（[左, 上, 右] を 0〜1 で） */
  rules?: { x0: number; x1: number; y: number; color: string; width: number }[];
}

export function textTexture(o: TextTextureOptions): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = o.width;
  canvas.height = Math.round(o.width * o.aspect);
  const g = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  if (o.background) {
    g.fillStyle = o.background;
    g.fillRect(0, 0, W, H);
  }
  if (o.border) {
    const bw = o.border.width * W;
    g.strokeStyle = o.border.color;
    g.lineWidth = bw;
    g.strokeRect(bw / 2, bw / 2, W - bw, H - bw);
  }
  for (const r of o.rules ?? []) {
    g.fillStyle = r.color;
    g.fillRect(r.x0 * W, r.y * H - (r.width * H) / 2, (r.x1 - r.x0) * W, r.width * H);
  }
  g.textBaseline = 'middle';
  for (const l of o.lines) {
    g.fillStyle = l.color;
    g.textAlign = l.align ?? 'center';
    g.font = `${l.bold ? 'bold ' : ''}${Math.round(l.size * H)}px ${GOTHIC}`;
    g.fillText(l.text, (l.x ?? 0.5) * W, l.y * H);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 文字のテクスチャを貼った素材 */
export function textMaterial(o: TextTextureOptions): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({
    map: textTexture(o),
    transparent: !o.background,
    depthWrite: !!o.background,
  });
}
