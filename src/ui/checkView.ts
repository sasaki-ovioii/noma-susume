// 2段目の確認用の画面（プレイヤーとカメラ操作ができる4段目までの仮のもの。4段目で消す）
// 上のボタンで箱庭を切り替え、ドラッグで左右に回し、「角度」ボタンかマウスホイールで見下ろす角度を変える

import type { DioramaId } from '../world/build';

export interface CheckViewHandlers {
  select: (id: DioramaId) => void;
  rotate: (dxPx: number) => void;
  pitch: (step: number) => void;
  zoom: () => void;
}

const NAMES: [DioramaId, string][] = [
  ['street', '店の前'],
  ['floor1', '1階'],
  ['stairs', '階段'],
  ['floor2', '2階'],
];

export function createCheckView(container: HTMLElement, h: CheckViewHandlers, initial: DioramaId) {
  const bar = document.createElement('div');
  bar.style.cssText =
    'position:fixed;left:8px;right:8px;top:calc(8px + env(safe-area-inset-top,0px));display:flex;flex-wrap:wrap;gap:6px;z-index:10;font-size:14px';
  const buttons = new Map<DioramaId, HTMLButtonElement>();
  const mk = (label: string, onClick: () => void) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'padding:8px 12px;border:0;border-radius:8px;background:#fff;color:#222;font:inherit;box-shadow:0 1px 3px #0003';
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', onClick);
    bar.appendChild(b);
    return b;
  };
  const mark = (id: DioramaId) => {
    for (const [k, b] of buttons) {
      b.style.background = k === id ? '#2E2724' : '#fff';
      b.style.color = k === id ? '#fff' : '#222';
    }
  };
  for (const [id, label] of NAMES) {
    buttons.set(
      id,
      mk(label, () => {
        mark(id);
        h.select(id);
      }),
    );
  }
  mk('角度', () => h.pitch(1));
  mk('全体／近く', () => h.zoom());
  mark(initial);
  const note = document.createElement('div');
  note.textContent = '2段目の確認用：ドラッグで回す';
  note.style.cssText = 'width:100%;color:#2E2724;font-size:12px;opacity:.7';
  bar.appendChild(note);
  document.body.appendChild(bar);

  let lastX: number | null = null;
  container.addEventListener('pointerdown', (e) => {
    lastX = e.clientX;
    container.setPointerCapture(e.pointerId);
  });
  container.addEventListener('pointermove', (e) => {
    if (lastX === null) return;
    h.rotate(e.clientX - lastX);
    lastX = e.clientX;
  });
  const end = () => (lastX = null);
  container.addEventListener('pointerup', end);
  container.addEventListener('pointercancel', end);
  container.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      h.pitch(e.deltaY < 0 ? 1 : -1);
    },
    { passive: false },
  );
}
