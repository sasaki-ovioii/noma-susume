import * as THREE from 'three';

// 箱・円柱などの単純な形を作る小さな道具。y は「下の面の高さ」で渡す

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const geoCache = new Map<string, THREE.BufferGeometry>();

function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}

export function shade(m: THREE.Mesh, cast = true) {
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}

/** 箱。x, z は中心、y は下の面 */
export function box(mat: THREE.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(unitBox, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y + h / 2, z);
  return shade(m);
}

/** 2点のあいだを結ぶ細い角棒（手すり・針金など） */
export function bar(mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, thick: number) {
  const m = new THREE.Mesh(unitBox, mat);
  const len = a.distanceTo(b);
  m.scale.set(thick, thick, len);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  // 箱の +z を a→b の向きにそろえる
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), b.clone().sub(a).normalize());
  return shade(m);
}

/** 円柱。radialSegments を 8 にすると8角形になる */
export function cyl(
  mat: THREE.Material,
  rTop: number,
  rBottom: number,
  h: number,
  x = 0,
  y = 0,
  z = 0,
  segments = 12,
) {
  const g = cached(`c:${rTop}:${rBottom}:${h}:${segments}`, () => new THREE.CylinderGeometry(rTop, rBottom, h, segments));
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y + h / 2, z);
  return shade(m);
}

/** 球（中心で渡す） */
export function sphere(mat: THREE.Material, r: number, x = 0, y = 0, z = 0, segments = 10) {
  const g = cached(`s:${r}:${segments}`, () => new THREE.SphereGeometry(r, segments, Math.max(6, segments - 2)));
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, z);
  return shade(m);
}

/** 板（PlaneGeometry）。文字のテクスチャを貼るのに使う。+z を向く */
export function plane(mat: THREE.Material, w: number, h: number) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.receiveShadow = true;
  return m;
}

/** 輪（トーラス）。arc で一部だけにできる */
export function torus(mat: THREE.Material, r: number, tube: number, arc = Math.PI * 2) {
  const g = cached(`t:${r}:${tube}:${arc}`, () => new THREE.TorusGeometry(r, tube, 6, 16, arc));
  return shade(new THREE.Mesh(g, mat));
}

export function geometry(key: string, make: () => THREE.BufferGeometry) {
  return cached(key, make);
}
