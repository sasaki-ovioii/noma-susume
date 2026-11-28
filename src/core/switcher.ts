import type { Config } from './data';
import type { Fade } from '../ui/fade';

// 箱庭の切り替え（9章）。
// 1. 操作を止め、背景色へ fadeOutSec でフェードアウト 2〜3. 箱庭を入れ替えてプレイヤーを spawn に置く
// 4. fadeInSec でフェードインして操作を戻す 5. 切り替えてから cooldownSec は次の切り替えを起こさない

interface TransitionConfig {
  fadeOutSec: number;
  fadeInSec: number;
  cooldownSec: number;
}

export interface SwitchRequest {
  to: string;
  spawn: string;
  /** 初回だけの演出（lookAround） */
  event?: string;
}

export class Switcher {
  private readonly c: TransitionConfig;
  private phase: 'idle' | 'out' | 'in' = 'idle';
  private t = 0;
  private cooldown = 0;
  private pending: SwitchRequest | null = null;

  /** 箱庭を入れ替える（フェードアウトしきったところで呼ぶ） */
  onSwitch: (r: SwitchRequest) => void = () => {};
  /** フェードインが始まるところで呼ぶ（演出を同時に始めるため） */
  onFadeInStart: (r: SwitchRequest) => void = () => {};

  constructor(
    config: Config,
    private readonly fade: Fade,
  ) {
    this.c = config.transition as TransitionConfig;
  }

  /** 切り替えの途中（操作を止めるあいだ） */
  get busy() {
    return this.phase !== 'idle';
  }

  /** 切り替えを起こせるか（途中でもなく、切り替えた直後でもない） */
  get ready() {
    return this.phase === 'idle' && this.cooldown <= 0;
  }

  request(r: SwitchRequest) {
    if (!this.ready) return;
    this.pending = r;
    this.phase = 'out';
    this.t = 0;
  }

  update(dt: number) {
    if (this.cooldown > 0) this.cooldown -= dt;
    if (this.phase === 'out') {
      this.t += dt;
      this.fade.set(this.t / this.c.fadeOutSec);
      if (this.t >= this.c.fadeOutSec) {
        const r = this.pending!;
        this.onSwitch(r);
        this.cooldown = this.c.cooldownSec;
        this.phase = 'in';
        this.t = 0;
        this.onFadeInStart(r);
      }
    } else if (this.phase === 'in') {
      this.t += dt;
      this.fade.set(1 - this.t / this.c.fadeInSec);
      if (this.t >= this.c.fadeInSec) {
        this.fade.set(0);
        this.phase = 'idle';
        this.pending = null;
      }
    }
  }
}
