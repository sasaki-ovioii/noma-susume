// 箱庭の切り替えのフェード（9章）。画面を背景色で覆い、不透明度を変える

export class Fade {
  private readonly el: HTMLDivElement;

  constructor(color: string) {
    this.el = document.createElement('div');
    this.el.style.cssText = `position:fixed;inset:0;background:${color};opacity:0;pointer-events:none;z-index:20`;
    document.body.appendChild(this.el);
  }

  /** 0（透明）〜1（背景色で覆う） */
  set(v: number) {
    this.el.style.opacity = String(Math.max(0, Math.min(1, v)));
  }
}
