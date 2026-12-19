import { Container, type Sprite } from 'pixi.js';
import { promotionCell } from '../../content/promotions';
import { isGadget, type PerkId, perkLevel } from '../../sim/types/perk-ids';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import { FITTINGS, type Fitting } from '../../content/outfit';

/** One real piece of equipment. Additional joints take the recoil of the main piece. */
export class Pin {
  readonly id: Fitting;
  readonly view: Container;
  readonly part: Sprite;
  readonly page;
  private readonly art: FuryArt;
  private fired = -2;
  readonly level: number;
  /** Time since activation and the remaining strength of its kick. */
  age = 2;
  force = 0;

  constructor(id: Fitting, art: FuryArt, held: readonly PerkId[]) {
    this.id = id;
    this.art = art;
    this.view = new Container({ label: id });
    const [page, index] = FITTINGS[id];
    this.page = page;
    this.level = isGadget(id) ? perkLevel(held, id) : 1;
    this.part =
      this.level > 1 && isGadget(id)
        ? stuntProp(
            art,
            'promotions',
            this.view,
            promotionCell(id, this.level),
            1,
            'plate',
          )
        : stuntProp(art, page, this.view, index, 1, 'plate');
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

  /** The cannon pilot gets his own helmet. Reusable hinges stay on the base sheet. */
  joint(
    index: number,
    size: number,
    label: 'muzzle' | 'jet' | 'ring' | 'squall' | 'pilot',
  ) {
    if (label === 'pilot' && this.level > 1)
      return stuntProp(
        this.art,
        'promotions',
        this.view,
        promotionCell('sheepish', this.level) + 1,
        size,
        label,
      );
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
