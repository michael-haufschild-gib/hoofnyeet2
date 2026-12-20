import { Container, Graphics } from 'pixi.js';
import { ringLettering } from '../controls/print';

/** Most tents standing at once; forensics collects the oldest first. */
const MOST = 6;
/** Seconds a tent stands before somebody gives up and takes it away. */
const LIFE = 13;
/** Seconds between tents, however fast the bodies are piling up. */
const PACE = 2.2;
const INK = 0x1c0a14;

interface Tent {
  view: Container;
  number: ReturnType<typeof ringLettering>;
  at: number;
  age: number;
}

/** Numbered crime-scene tents, stood wherever somebody stopped being a problem. */
export class Evidence {
  readonly view = new Container();
  private readonly tents: Tent[] = [];
  private count = 0;
  private rest = 0;

  /** Stands the next numbered tent at a track position, if one is due. */
  mark(at: number, depth: number) {
    if (this.rest > 0) return;
    this.rest = PACE;
    this.count += 1;
    const view = new Container({ label: 'exhibit' });
    const number = ringLettering(14);
    number.y = -11;
    number.text = String(this.count);
    number.scale.set(Math.min(1, 15 / Math.max(1, number.width)));
    view.addChild(
      new Graphics()
        .poly([-12, 0, 12, 0, 8, -23, -8, -23])
        .fill(0xffd23a)
        .poly([-12, 0, 12, 0, 8, -23, -8, -23])
        .stroke({ color: INK, width: 3, join: 'round' }),
      number,
    );
    view.y = depth;
    this.view.addChild(view);
    this.tents.push({ view, number, at, age: 0 });
    if (this.tents.length > MOST)
      this.tents.shift()?.view.destroy({ children: true, context: true });
  }

  /** The numbered exhibits leave the track. New ones must keep counting. */
  gather(scroll: number) {
    return this.tents.splice(0).map((tent) => {
      tent.view.x = tent.at - scroll;
      return tent.view;
    });
  }

  /** Clears the scene and starts numbering again from one. */
  clear() {
    for (const tent of this.tents.splice(0))
      tent.view.destroy({ children: true, context: true });
    this.count = 0;
    this.rest = 0;
  }

  /** Keeps every tent where it was stood as the track rolls, and ages it. */
  update(scroll: number, dt: number, hanging = false) {
    this.rest = Math.max(0, this.rest - dt);
    for (let i = this.tents.length - 1; i >= 0; i -= 1) {
      const tent = this.tents[i];
      if (!tent) continue;
      tent.age += dt;
      tent.number.scale.y = tent.number.scale.x * (hanging ? -1 : 1);
      tent.view.x = tent.at - scroll;
      tent.view.scale.set(Math.min(1, tent.age / 0.12));
      tent.view.alpha = Math.min(1, (LIFE - tent.age) / 1.2);
      if (tent.age < LIFE) continue;
      tent.view.destroy({ children: true, context: true });
      this.tents.splice(i, 1);
    }
  }
}
