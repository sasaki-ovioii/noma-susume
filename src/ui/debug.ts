// デバッグ表示（11章）。URLの末尾に ?debug=1 を付けると、fps、今の箱庭、プレイヤーの座標、描画回数を出す

export class DebugPanel {
  private readonly el: HTMLDivElement;
  private frames = 0;
  private acc = 0;
  private fps = 0;

  constructor() {
    this.el = document.createElement('div');
    this.el.style.cssText =
      'position:fixed;left:8px;top:calc(8px + env(safe-area-inset-top,0px));padding:6px 8px;border-radius:6px;background:rgba(0,0,0,.55);color:#fff;font:12px/1.5 ui-monospace,Menlo,monospace;white-space:pre;pointer-events:none;z-index:30';
    document.body.appendChild(this.el);
  }

  update(dt: number, info: { diorama: string; x: number; y: number; z: number; calls: number; triangles: number; lines: boolean; lowQuality: boolean }) {
    this.frames++;
    this.acc += dt;
    if (this.acc >= 0.5) {
      this.fps = this.frames / this.acc;
      this.frames = 0;
      this.acc = 0;
    }
    this.el.textContent = [
      `fps ${this.fps.toFixed(0)}${info.lowQuality ? '（影なし・画素1倍）' : ''}`,
      `箱庭 ${info.diorama}`,
      `座標 x ${info.x.toFixed(2)} y ${info.y.toFixed(2)} z ${info.z.toFixed(2)}`,
      `描画回数 ${info.calls}（三角形 ${info.triangles}）`,
      `C キー：当たり判定の線 ${info.lines ? 'ON' : 'OFF'}`,
    ].join('\n');
  }
}
