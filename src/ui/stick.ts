// スティックの見た目（8章）。半透明の白い円と、動く小さな円。指を置いた場所に現れ、離すと消える

export class Stick {
  private readonly base: HTMLDivElement;
  private readonly knob: HTMLDivElement;

  constructor(radius: number) {
    this.base = document.createElement('div');
    this.base.style.cssText = `position:fixed;width:${radius * 2}px;height:${radius * 2}px;margin:${-radius}px 0 0 ${-radius}px;border-radius:50%;background:rgba(255,255,255,.35);border:2px solid rgba(255,255,255,.7);pointer-events:none;display:none;z-index:5`;
    const k = Math.round(radius * 0.8);
    this.knob = document.createElement('div');
    this.knob.style.cssText = `position:absolute;left:50%;top:50%;width:${k}px;height:${k}px;margin:${-k / 2}px 0 0 ${-k / 2}px;border-radius:50%;background:rgba(255,255,255,.85);box-shadow:0 1px 3px rgba(0,0,0,.25)`;
    this.base.appendChild(this.knob);
    document.body.appendChild(this.base);
  }

  show(x: number, y: number) {
    this.base.style.left = `${x}px`;
    this.base.style.top = `${y}px`;
    this.base.style.display = 'block';
    this.moveKnob(0, 0);
  }

  moveKnob(dx: number, dy: number) {
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  hide() {
    this.base.style.display = 'none';
  }
}
