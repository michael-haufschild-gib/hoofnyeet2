import { Container, type Sprite } from 'pixi.js';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import { FITTINGS, type Fitting } from './packing';

/** One real piece of equipment. Additional joints take the recoil of the main piece. */
export class Pin {
  readonly id: Fitting;
  readonly view: Container;
  readonly part: Sprite;
  readonly page;
  private readonly art: FuryArt;
  private fired = -2;
  /** Second and third fittings on a machine carry more ammunition. */
  copies = 1;
  /** Time since activation and the remaining strength of its kick. */
  age = 2;
  force = 0;

  constructor(id: Fitting, art: FuryArt) {
    this.id = id;
    this.art = art;
    this.view = new Container({ label: id });
    const [page, index] = FITTINGS[id];
    this.page = page;
    this.part = stuntProp(art, page, this.view, index, 1, 'plate');
  }

  /** Fit this item at a joint and fasten it by the chosen point of the image. */
  fit(
    layer: Container,
    x: number,
    y: number,
    size: number,
    ax = 0.5,
    ay = 0.5,
  ) {
    layer.addChild(this.view);
    this.view.position.set(x, y);
    this.part.anchor.set(ax, ay);
    this.part.setSize(size);
    return this.part;
  }

  /** A moving part on the same sheet, made only once. */
  joint(
    index: number,
    size: number,
    label: 'muzzle' | 'jet' | 'ring' | 'squall' | 'pilot' | 'round',
  ) {
    return stuntProp(this.art, this.page, this.view, index, size, label);
  }

  /** One pull of the trigger also moves the badge attached to it. */
  fire(time: number) {
    this.fired = time;
  }

  /** Repeated activations keep the mount visibly loaded. @hot */
  sample(time: number) {
    const t = time - this.fired;
    this.age = t;
    if (t < 0 || t > 0.49) {
      this.force = 0;
      return;
    }
    const tail = 1 - t / 0.49;
    this.force = Math.sin(t * 18 + 0.32) * tail * tail;
  }
}

/** The outfit is sparse. Pieces retain their pins across changes of coat. */
export type Dressed = Partial<Record<Fitting, Pin>>;
