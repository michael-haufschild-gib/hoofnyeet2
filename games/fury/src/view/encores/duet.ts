import { Container } from 'pixi.js';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { laneDepth, laneRise } from '../players/runway';

interface Performer {
  pose(
    t: number,
    x: number,
    rise: number,
    tap: number,
    span: number,
    reach: number,
  ): void;
}

/** Two performers share the same strike radius but answer their own thumb. */
export abstract class Encore<Lane extends Performer = Performer> {
  readonly view: Container;
  protected readonly left: Lane;
  protected readonly right: Lane;

  protected constructor(
    decor: Container,
    art: FuryArt,
    label: string,
    Lane: new (art: FuryArt, layer: Container, side: Side) => Lane,
  ) {
    this.view = new Container({ label, visible: false });
    decor.addChild(this.view);
    const left = new Container({ label: 'left' });
    const right = new Container({ label: 'right' });
    left.scale.x = -1;
    this.view.addChild(left, right);
    this.left = new Lane(art, left, -1);
    this.right = new Lane(art, right, 1);
  }

  /** Follow the same bank as the approaching actors on a narrow stage. @hot */
  pose(
    t: number,
    reach: number,
    span: number,
    leftTap: number,
    rightTap: number,
    _ceiling = 252,
    _leftHit?: number,
    _rightHit?: number,
    _bout = false,
  ) {
    const depth = laneDepth(span, reach);
    const x = reach - depth;
    const rise = laneRise(depth);
    this.left.pose(t, x, rise, leftTap, span, reach);
    this.right.pose(t, x, rise, rightTap, span, reach);
  }
}
