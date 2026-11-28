// 当たり判定（8章）。プレイヤーは半径 r の円として扱う。
// 「歩ける床」の四角の集まりの中だけを歩け、「ぶつかる物」の四角には重ならない。
// 座標は箱庭の座標（箱庭の原点から）

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** 歩ける床。y は床の高さ（階段や入口の段のように、位置で変わるものは関数）。door があるものは、そのドアが開いているときだけ歩ける（戸口） */
export interface WalkArea extends Rect {
  id: string;
  y: number | ((x: number, z: number) => number);
  door?: string;
}

/** ぶつかる物。door があるものは、そのドアが閉まっているときだけぶつかる */
export interface Block extends Rect {
  id: string;
  door?: string;
}

const NONE: ReadonlySet<string> = new Set();

export class CollisionMap {
  /** 先に入れたものほど優先して床の高さに使う（デッキはタイルより先） */
  readonly walk: WalkArea[] = [];
  readonly blocks: Block[] = [];

  addWalk(id: string, r: Rect, y: WalkArea['y'], door?: string) {
    this.walk.push({ id, x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, y, door });
  }

  addBlock(id: string, r: Rect, door?: string) {
    this.blocks.push({ id, x0: Math.min(r.x0, r.x1), x1: Math.max(r.x0, r.x1), z0: Math.min(r.z0, r.z1), z1: Math.max(r.z0, r.z1), door });
  }

  /** 中心 (x, z)、幅 w、奥行き d の四角でぶつかる物を足す */
  addBlockCentered(id: string, x: number, z: number, w: number, d: number) {
    this.addBlock(id, { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
  }

  private walkAt(x: number, z: number, openDoors: ReadonlySet<string> = NONE): WalkArea | undefined {
    return this.walk.find((a) => x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1 && (!a.door || openDoors.has(a.door)));
  }

  /** その位置の床の高さ。歩ける床の外なら null */
  groundY(x: number, z: number, openDoors: ReadonlySet<string> = NONE): number | null {
    const a = this.walkAt(x, z, openDoors);
    if (!a) return null;
    return typeof a.y === 'number' ? a.y : a.y(x, z);
  }

  /** 半径 r の円をそこに置けるか（床の外にはみ出さず、ぶつかる物に重ならない） */
  canStand(x: number, z: number, r: number, openDoors: ReadonlySet<string>): boolean {
    // 床：中心と、上下左右に r だけ離れた4点が、どれも歩ける床の上にあること
    const o = openDoors;
    if (!this.walkAt(x, z, o) || !this.walkAt(x + r, z, o) || !this.walkAt(x - r, z, o) || !this.walkAt(x, z + r, o) || !this.walkAt(x, z - r, o)) {
      return false;
    }
    for (const b of this.blocks) {
      if (b.door && openDoors.has(b.door)) continue;
      const cx = Math.max(b.x0, Math.min(x, b.x1));
      const cz = Math.max(b.z0, Math.min(z, b.z1));
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < r * r) return false;
    }
    return true;
  }

  /**
   * (x, z) から (dx, dz) だけ動く。ぶつかったら止まらずに、
   * x 方向と z 方向を別々に判定して、壁に沿って滑るように動く（8章）
   */
  move(x: number, z: number, dx: number, dz: number, r: number, openDoors: ReadonlySet<string>) {
    let nx = x;
    let nz = z;
    if (this.canStand(x + dx, z, r, openDoors)) nx = x + dx;
    if (this.canStand(nx, z + dz, r, openDoors)) nz = z + dz;
    return { x: nx, z: nz };
  }
}
