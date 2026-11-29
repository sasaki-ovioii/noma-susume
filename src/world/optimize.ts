import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Diorama } from './diorama';

// 軽くする工夫（11章）：動かない家具は、同じ素材ごとに形を結合して、描画の回数を減らす。
// 消える壁ごと（壁に付いた窓や本棚も含めて）に分けて結合するので、手前の壁を消す仕組みはそのまま使える。
// 動く物（引き戸、揺れる植物）と、まとめて描いている本（InstancedMesh）は結合しない

/** 結合しない物とその中身 */
function isDynamic(o: THREE.Object3D) {
  return o.name.startsWith('door:') || !!o.userData.sway || (o as THREE.InstancedMesh).isInstancedMesh === true;
}

export function mergeStatic(dio: Diorama) {
  dio.root.updateMatrixWorld(true);
  const containers: THREE.Object3D[] = [dio.root, ...dio.walls.map((w) => w.group)];
  const containerSet = new Set(containers);
  for (const c of containers) mergeContainer(c, containerSet);
}

function mergeContainer(container: THREE.Object3D, containers: Set<THREE.Object3D>) {
  const inv = new THREE.Matrix4().copy(container.matrixWorld).invert();
  const buckets = new Map<string, { mat: THREE.Material; cast: boolean; receive: boolean; geos: THREE.BufferGeometry[] }>();
  const remove: THREE.Mesh[] = [];

  const visit = (o: THREE.Object3D) => {
    for (const child of o.children) {
      if (containers.has(child) || isDynamic(child)) continue;
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh && !Array.isArray(mesh.material)) {
        const mat = mesh.material as THREE.Material;
        const key = `${mat.uuid}|${mesh.castShadow}|${mesh.receiveShadow}`;
        let b = buckets.get(key);
        if (!b) {
          b = { mat, cast: mesh.castShadow, receive: mesh.receiveShadow, geos: [] };
          buckets.set(key, b);
        }
        const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        for (const name of Object.keys(g.attributes)) {
          if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
        }
        g.clearGroups();
        g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld));
        b.geos.push(g);
        remove.push(mesh);
      }
      visit(child);
    }
  };
  visit(container);

  for (const m of remove) m.parent?.remove(m);
  for (const b of buckets.values()) {
    const merged = mergeGeometries(b.geos, false);
    for (const g of b.geos) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, b.mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.receive;
    mesh.name = 'merged';
    container.add(mesh);
  }
  // 中身がなくなったグループを片付ける（壁のグループそのものは残す）
  const empty: THREE.Object3D[] = [];
  container.traverse((o) => {
    if (o !== container && !containers.has(o) && o.type === 'Group' && o.children.length === 0) empty.push(o);
  });
  for (const e of empty) e.parent?.remove(e);
}
