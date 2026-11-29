import * as THREE from 'three';

// 本は、箱庭ごと（消える壁に付いた本は、その壁ごと）に InstancedMesh でまとめて描く（11章）

const unitBox = new THREE.BoxGeometry(1, 1, 1);

interface Bucket {
  matrices: THREE.Matrix4[];
  colors: THREE.Color[];
}

export class BookBatch {
  private readonly buckets = new Map<THREE.Object3D, Bucket>();
  private readonly tmp = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();

  /**
   * 本を1冊足す。frame は本を置く物の座標（親から見た行列）、
   * 位置は frame の中での本の中心、大きさは (幅, 高さ, 奥行き)。
   */
  add(
    parent: THREE.Object3D,
    frame: THREE.Matrix4,
    pos: THREE.Vector3Like,
    size: THREE.Vector3Like,
    color: string,
    rot: { x?: number; y?: number; z?: number } = {},
  ) {
    let b = this.buckets.get(parent);
    if (!b) {
      b = { matrices: [], colors: [] };
      this.buckets.set(parent, b);
    }
    this.e.set(rot.x ?? 0, rot.y ?? 0, rot.z ?? 0, 'YXZ');
    this.q.setFromEuler(this.e);
    this.tmp.compose(
      new THREE.Vector3(pos.x, pos.y, pos.z),
      this.q,
      new THREE.Vector3(size.x, size.y, size.z),
    );
    b.matrices.push(frame.clone().multiply(this.tmp));
    b.colors.push(new THREE.Color(color));
  }

  /** 親から見た行列をそのまま渡して足す（表紙の帯など、本に重ねる物に使う） */
  addMatrix(parent: THREE.Object3D, matrix: THREE.Matrix4, color: string) {
    let b = this.buckets.get(parent);
    if (!b) {
      b = { matrices: [], colors: [] };
      this.buckets.set(parent, b);
    }
    b.matrices.push(matrix.clone());
    b.colors.push(new THREE.Color(color));
  }

  /** 集めた本を InstancedMesh にして、それぞれの親に入れる */
  flush() {
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    for (const [parent, b] of this.buckets) {
      const mesh = new THREE.InstancedMesh(unitBox, mat, b.matrices.length);
      b.matrices.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, b.colors[i]);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = 'books';
      parent.add(mesh);
    }
    this.buckets.clear();
  }
}
