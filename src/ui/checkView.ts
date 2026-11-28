// 確認用の仮のボタン（箱庭の切り替えを作る5段目までのもの。5段目で消す）
// 押すと、その箱庭の出現位置へプレイヤーを移す

import type { DioramaId } from '../world/build';

const NAMES: [DioramaId, string][] = [
  ['street', '店の前'],
  ['floor1', '1階'],
  ['stairs', '階段'],
  ['floor2', '2階'],
];

export function createCheckView(select: (id: DioramaId) => void, initial: DioramaId) {
  const bar = document.createElement('div');
  bar.style.cssText =
    'position:fixed;left:8px;right:8px;top:calc(8px + env(safe-area-inset-top,0px));display:flex;flex-wrap:wrap;gap:6px;z-index:10;font-size:14px;pointer-events:none';
  const buttons = new Map<DioramaId, HTMLButtonElement>();
  const mark = (id: DioramaId) => {
    for (const [k, b] of buttons) {
      b.style.background = k === id ? '#2E2724' : '#fff';
      b.style.color = k === id ? '#fff' : '#222';
    }
  };
  for (const [id, label] of NAMES) {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'padding:8px 12px;border:0;border-radius:8px;background:#fff;color:#222;font:inherit;box-shadow:0 1px 3px #0003;pointer-events:auto';
    // ボタンの上は、スティックやカメラ操作の対象から外す
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', () => {
      mark(id);
      select(id);
      b.blur();
    });
    bar.appendChild(b);
    buttons.set(id, b);
  }
  const note = document.createElement('div');
  note.textContent = '確認用：ボタンでその箱庭へ移動（切り替えは5段目で作る）';
  note.style.cssText = 'width:100%;color:#2E2724;font-size:12px;opacity:.7';
  bar.appendChild(note);
  document.body.appendChild(bar);
  mark(initial);
}
