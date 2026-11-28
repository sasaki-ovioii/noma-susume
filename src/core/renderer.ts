import * as THREE from 'three';
import type { Config, Palette } from './data';

// レンダラー：トーンマッピングなし・sRGB出力（4章）、画素の密度は最大 maxPixelRatio（11章）
export function createRenderer(container: HTMLElement, config: Config, palette: Palette) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(new THREE.Color(palette.background));
  renderer.shadowMap.enabled = config.graphics.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, config.graphics.maxPixelRatio));
  container.appendChild(renderer.domElement);
  return renderer;
}
