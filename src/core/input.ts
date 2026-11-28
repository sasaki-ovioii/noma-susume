import type { Config } from './data';
import { Stick } from '../ui/stick';

// 操作（8章）。スマホは「左半分のスティックで歩き、右半分でカメラを回す」。PCはキーボードとマウス

interface ControlsConfig {
  stickAreaRatio: number;
  stickRadiusPx: number;
  deadZone: number;
  yawDegPerPixel: number;
  pitchSwipePx: number;
}

/** カメラ用の指（またはマウス）1本分 */
interface CameraPointer {
  id: number;
  startX: number;
  startY: number;
  lastX: number;
  /** 縦スワイプと判定したら true。その指では横の回転をしない */
  vertical: boolean;
  /** 1回のスワイプで1段だけ */
  pitched: boolean;
}

/** マウスホイールで1段変えたあと、次の段を受け付けるまでの時間（ホイールは細かく何回も届くため） */
const WHEEL_GAP_MS = 250;

export class Input {
  /** スティックの倒した向き（x=右, y=上）。長さ 0〜1 */
  readonly stick = { x: 0, y: 0 };
  /** たまった左右の回転（度）。読んだら 0 に戻す */
  private yawDeg = 0;
  /** たまった角度の段の変化（+1 = 上からの角度へ） */
  private pitchSteps = 0;
  /** false のあいだは操作を受け付けない（切り替えや演出のとき） */
  enabled = true;

  private readonly c: ControlsConfig;
  private readonly keys = new Set<string>();
  private readonly ui: Stick;
  private stickId: number | null = null;
  private stickOrigin = { x: 0, y: 0 };
  private cam: CameraPointer | null = null;
  private lastWheel = 0;

  constructor(
    private readonly el: HTMLElement,
    config: Config,
  ) {
    this.c = config.controls as unknown as ControlsConfig;
    this.ui = new Stick(this.c.stickRadiusPx);
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onUp);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  /** 歩く向き（x=右, y=画面の奥）。スティックとキーボードのうち、大きいほう */
  move(): { x: number; y: number } {
    if (!this.enabled) return { x: 0, y: 0 };
    let kx = 0;
    let ky = 0;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ky += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ky -= 1;
    const kl = Math.hypot(kx, ky);
    if (kl > 0) return { x: kx / kl, y: ky / kl }; // 斜めも速さを揃える
    return { ...this.stick };
  }

  takeYawDeg() {
    const v = this.enabled ? this.yawDeg : 0;
    this.yawDeg = 0;
    return v;
  }

  takePitchSteps() {
    const v = this.enabled ? this.pitchSteps : 0;
    this.pitchSteps = 0;
    return v;
  }

  private onDown = (e: PointerEvent) => {
    const rect = this.el.getBoundingClientRect();
    const isMouse = e.pointerType === 'mouse';
    if (isMouse) {
      // マウスは左ボタンのドラッグでカメラを回す
      if (e.button !== 0 || this.cam) return;
      this.startCam(e);
      return;
    }
    const leftHalf = e.clientX - rect.left < rect.width * this.c.stickAreaRatio;
    if (leftHalf && this.stickId === null) {
      // 指を置いた場所にスティックが現れる
      this.stickId = e.pointerId;
      this.stickOrigin = { x: e.clientX, y: e.clientY };
      this.ui.show(e.clientX, e.clientY);
      this.el.setPointerCapture(e.pointerId);
    } else if (!leftHalf && !this.cam) {
      this.startCam(e);
    }
  };

  private startCam(e: PointerEvent) {
    this.cam = { id: e.pointerId, startX: e.clientX, startY: e.clientY, lastX: e.clientX, vertical: false, pitched: false };
    this.el.setPointerCapture(e.pointerId);
  }

  private onMove = (e: PointerEvent) => {
    if (e.pointerId === this.stickId) {
      const R = this.c.stickRadiusPx;
      let dx = e.clientX - this.stickOrigin.x;
      let dy = e.clientY - this.stickOrigin.y;
      const len = Math.hypot(dx, dy);
      if (len > R) {
        dx = (dx / len) * R;
        dy = (dy / len) * R;
      }
      this.ui.moveKnob(dx, dy);
      const amount = Math.min(1, len / R);
      if (amount < this.c.deadZone) {
        this.stick.x = 0;
        this.stick.y = 0;
      } else {
        // 画面の上（y が小さい方）へ倒すと奥へ歩く。速さは倒した量に比例
        this.stick.x = dx / R;
        this.stick.y = -dy / R;
      }
      return;
    }
    const c = this.cam;
    if (!c || e.pointerId !== c.id) return;
    const totalX = e.clientX - c.startX;
    const totalY = e.clientY - c.startY;
    if (!c.vertical && e.pointerType !== 'mouse' && Math.abs(totalY) >= this.c.pitchSwipePx && Math.abs(totalY) >= 2 * Math.abs(totalX)) {
      c.vertical = true;
    }
    if (c.vertical) {
      if (!c.pitched) {
        // 上へスワイプで上からの角度（55°側）へ、下へスワイプで水平寄り（25°側）へ
        this.pitchSteps += totalY < 0 ? 1 : -1;
        c.pitched = true;
      }
      return;
    }
    // 指を右へ動かすと、箱庭が指と一緒に右へ回るように見える
    this.yawDeg -= (e.clientX - c.lastX) * this.c.yawDegPerPixel;
    c.lastX = e.clientX;
  };

  private onUp = (e: PointerEvent) => {
    if (e.pointerId === this.stickId) {
      this.stickId = null;
      this.stick.x = 0;
      this.stick.y = 0;
      this.ui.hide();
    }
    if (this.cam && e.pointerId === this.cam.id) this.cam = null;
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const now = performance.now();
    if (now - this.lastWheel < WHEEL_GAP_MS || e.deltaY === 0) return;
    this.lastWheel = now;
    // ホイールを奥へ回す（上へスクロール）と上からの角度へ
    this.pitchSteps += e.deltaY < 0 ? 1 : -1;
  };
}
