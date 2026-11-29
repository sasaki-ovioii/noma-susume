// 読み込み画面（11章）。背景色の上に「nomaのすゝめ」と「Now Loading...」、進み具合のバー。
// 画面そのものは index.html に書いてあり、JavaScript が届く前から表示される

export class Loading {
  private readonly root = document.getElementById('loading');
  private readonly bar = document.getElementById('loading-bar');

  /** 0〜1 */
  set(p: number) {
    if (this.bar) this.bar.style.width = `${Math.round(Math.max(0, Math.min(1, p)) * 100)}%`;
  }

  /** 組み立てが終わったら、そのまま消す（タップを待たない） */
  hide() {
    if (!this.root) return;
    this.root.style.opacity = '0';
    setTimeout(() => this.root?.remove(), 400);
  }

  error(message: string) {
    const t = this.root?.querySelector('.loading-sub');
    if (t) t.textContent = message;
  }
}
