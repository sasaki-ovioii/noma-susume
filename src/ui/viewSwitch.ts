import type { ViewMode } from '../core/cameraRig';

// 三人称と一人称を切り替えるスイッチ（7章）。画面の右上に、2つに分かれたボタンとして置く。
// 選んでいる側を白地に黒い文字、もう一方を半透明にする。スイッチの上は、スティックや右半分のドラッグの対象から外す

export interface ViewSwitchConfig {
  widthPx: number;
  heightPx: number;
  pcKey: string;
  labelThird: string;
  labelFirst: string;
}

export class ViewSwitch {
  private readonly el: HTMLDivElement;
  private readonly third: HTMLButtonElement;
  private readonly first: HTMLButtonElement;
  onSelect: (mode: ViewMode) => void = () => {};

  constructor(c: ViewSwitchConfig) {
    this.el = document.createElement('div');
    this.el.style.cssText = [
      'position:fixed',
      'top:calc(12px + env(safe-area-inset-top, 0px))',
      'right:calc(12px + env(safe-area-inset-right, 0px))',
      `width:${c.widthPx}px`,
      `height:${c.heightPx}px`,
      'display:flex',
      'border-radius:10px',
      'overflow:hidden',
      'background:rgba(255,255,255,.45)',
      'box-shadow:0 2px 8px rgba(0,0,0,.18)',
      'z-index:10',
      'touch-action:none',
    ].join(';');
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.third = this.makeButton(c.labelThird, 'third');
    this.first = this.makeButton(c.labelFirst, 'first');
    document.body.appendChild(this.el);
  }

  private makeButton(label: string, mode: ViewMode) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = [
      'flex:1',
      'border:0',
      'margin:0',
      'padding:0',
      'background:transparent',
      'color:#111',
      'font:600 14px system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif',
      'touch-action:none',
    ].join(';');
    b.addEventListener('click', () => {
      this.onSelect(mode);
      b.blur();
    });
    this.el.appendChild(b);
    return b;
  }

  /** 選んでいる側を目立たせる。disabled は演出の途中など、押せないとき */
  show(mode: ViewMode, disabled: boolean) {
    for (const [b, m] of [
      [this.third, 'third'],
      [this.first, 'first'],
    ] as const) {
      const on = m === mode;
      b.style.background = on ? '#fff' : 'transparent';
      b.style.opacity = on ? '1' : '0.7';
      b.disabled = disabled;
    }
    this.el.style.opacity = disabled ? '0.5' : '1';
  }
}
