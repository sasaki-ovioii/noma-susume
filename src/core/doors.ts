import type { Config } from './data';
import type { Diorama } from '../world/diorama';

// ドアの状態（8章）。mainDoor は店の前と1階で同じドア。開けっぱなしにでき、どちらから見ても同じ状態になる。
// 記録は保存しない（ページを開き直すと閉まった状態から）

interface DoorState {
  /** 0 = 閉まっている、1 = 開いている */
  t: number;
  /** 動いている向き（+1 開ける、-1 閉める、0 止まっている） */
  dir: number;
}

export class Doors {
  private readonly state = new Map<string, DoorState>();
  /** 開いているドア（当たり判定に渡す）。動いている途中は「閉まっている」として扱う */
  readonly open = new Set<string>();
  private readonly openSec: number;

  constructor(
    config: Config,
    private readonly dioramas: Diorama[],
  ) {
    const d = config.door as { openSec: number; initial: string };
    this.openSec = d.openSec;
    for (const dio of dioramas) {
      for (const v of dio.doors) {
        if (!this.state.has(v.id)) this.state.set(v.id, { t: d.initial === 'open' ? 1 : 0, dir: 0 });
      }
    }
    for (const [id, s] of this.state) if (s.t === 1) this.open.add(id);
    this.apply();
  }

  isOpen(id: string) {
    return this.open.has(id);
  }

  isMoving(id: string) {
    return (this.state.get(id)?.dir ?? 0) !== 0;
  }

  /** 開け閉めする。動いている途中は押せない */
  toggle(id: string) {
    const s = this.state.get(id);
    if (!s || s.dir !== 0) return;
    s.dir = s.t >= 1 ? -1 : 1;
    this.open.delete(id);
  }

  update(dt: number) {
    let changed = false;
    for (const [id, s] of this.state) {
      if (s.dir === 0) continue;
      s.t = Math.min(1, Math.max(0, s.t + (s.dir * dt) / this.openSec));
      if (s.t === 0 || s.t === 1) {
        s.dir = 0;
        if (s.t === 1) this.open.add(id);
      }
      changed = true;
    }
    if (changed) this.apply();
  }

  /** 引き戸の見た目を、店の前と1階の両方で合わせる。左の1枚が右へスライドする */
  private apply() {
    for (const dio of this.dioramas) {
      for (const v of dio.doors) {
        const s = this.state.get(v.id);
        if (!s) continue;
        const e = s.t * s.t * (3 - 2 * s.t);
        v.pane.position.x = v.closedX + (v.openX - v.closedX) * e;
      }
    }
  }
}
