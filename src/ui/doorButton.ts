// 入口のドアを開け閉めするボタン（8章）。ドアの近くに来ると画面の右下に出る。
// 白地に黒い文字、角を丸く。ボタンの上は、スティックや右半分のドラッグの対象から外す

export class DoorButton {
  private readonly el: HTMLButtonElement;
  onPress: () => void = () => {};

  constructor(widthPx: number, heightPx: number) {
    this.el = document.createElement('button');
    this.el.type = 'button';
    this.el.style.cssText = [
      'position:fixed',
      'right:calc(16px + env(safe-area-inset-right, 0px))',
      'bottom:calc(16px + env(safe-area-inset-bottom, 0px))',
      `width:${widthPx}px`,
      `height:${heightPx}px`,
      'border:0',
      'border-radius:12px',
      'background:#fff',
      'color:#111',
      'font:600 16px system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif',
      'box-shadow:0 2px 8px rgba(0,0,0,.2)',
      'z-index:10',
      'touch-action:none',
      'display:none',
    ].join(';');
    // 押した指がスティックやカメラ操作にならないようにする
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.el.addEventListener('click', () => {
      this.onPress();
      this.el.blur();
    });
    document.body.appendChild(this.el);
  }

  /** label が null なら隠す。disabled は動いている途中 */
  show(label: string | null, disabled = false) {
    if (label === null) {
      this.el.style.display = 'none';
      return;
    }
    this.el.style.display = 'block';
    if (this.el.textContent !== label) this.el.textContent = label;
    this.el.disabled = disabled;
    this.el.style.opacity = disabled ? '0.6' : '1';
  }
}
