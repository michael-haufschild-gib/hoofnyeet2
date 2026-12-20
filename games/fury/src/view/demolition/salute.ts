import { Container } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { DemolitionTarget } from '../../sim/types/demolition';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { pictureOf, stuntProp } from '../gear/acts';
import type { Layout } from '../stage';
import { SCRAP_CATCH_TICK, type PrizeWatch } from './watch';

// Wheels, nozzles, chutes, cardboard, the paperwork, flags, keys and tokens.
// The passengers and the final survivor stay with the wreck.
const SALVAGE: Record<DemolitionTarget, 3 | 4 | 5> = {
  trabant: 3,
  challenger: 4,
  orphanage: 5,
  box: 4,
  binder: 3,
  moon: 3,
  planet: 3,
  cabinet: 5,
};

/** The applause and the break of both shells share the same result tick. */
export const SALUTE_TICK = 24;
const RIM = 98;

class Shell {
  private readonly side;
  private readonly layer;
  private readonly rocket;
  private readonly fragment;
  private readonly stars;

  constructor(
    art: FuryArt,
    target: DemolitionTarget,
    layer: Container,
    side: Side,
  ) {
    this.side = side;
    this.layer = layer;
    this.rocket = stuntProp(art, 'bunker', layer, 5, 122, 'fuse comet');
    this.rocket.anchor.set(0.85, 0.5);
    this.stars = Array.from({ length: 7 }, (_, i) => {
      const a = (i * Math.PI * 2) / 7 + side * 0.21;
      const size = i % 2 ? 39 : 25;
      const star = stuntProp(art, 'bunker', layer, 3, size, 'salute star');
      return { star, x: Math.cos(a), y: Math.sin(a) };
    });
    this.fragment = layer.addChild(
      pictureOf(art.scrap(target, SALVAGE[target]), 102),
    );
    this.fragment.label = 'flying salvage';
  }

  private burst(k: number, range: number, lift: number) {
    const spread = ease.outQuad(k);
    for (const { star, x, y } of this.stars) {
      star.visible = k >= 0;
      if (!star.visible) continue;
      star.x = this.side * range + x * 97 * spread;
      star.y = -lift + y * 110 * spread + 53 * k * k;
      star.rotation = this.side * (x + k * 2.6);
      star.alpha = ease.linear((1 - k) * 3);
    }
  }

  private land(watch: PrizeWatch) {
    const { fragment, side } = this;
    if (fragment.parent !== watch.view) {
      watch.view.addChildAt(fragment, 0);
      fragment.visible = true;
      fragment.scale.set(RIM / fragment.texture.height);
      fragment.rotation = 0;
    }
    fragment.position.set(side * watch.axle, 0);
  }

  pose(ticks: number, range: number, lift: number, watch: PrizeWatch) {
    if (ticks >= SCRAP_CATCH_TICK) return this.land(watch);
    const { side, rocket, fragment, layer } = this;
    const k = (ticks - SALUTE_TICK) / (SCRAP_CATCH_TICK - SALUTE_TICK);
    this.burst(k, range, lift);
    rocket.visible = k < 0;
    fragment.visible = k >= 0;
    if (rocket.visible) {
      const fly = ticks / SALUTE_TICK;
      rocket.position.set(side * range * fly, -lift * ease.outQuad(fly));
      rocket.rotation = Math.atan2(-2 * lift * (1 - fly), side * range);
      return;
    }
    // Launch and dial share the inset stage centre, even after a phone turn.
    const size = watch.view.scale.y / layer.scale.y;
    const drop = (watch.view.y - layer.y) / layer.scale.y;
    const arc = 4 * k * (1 - k);
    fragment.x = side * (range * (1 - k) + watch.axle * size * k + 48 * arc);
    fragment.y = -lift + (drop + lift) * k * k - 52 * arc;
    fragment.rotation = side * (k - 1) * 2 * Math.PI;
    fragment.scale.set(
      (102 * (1 - k) + RIM * size * k) / fragment.texture.height,
    );
  }
}

/** Twin fuses spring from the wreck, behind the costumed actors and the escape chutes. */
export class ScrapSalute {
  readonly view = new Container({ label: 'scrap salute' });
  private readonly left;
  private readonly right;
  private range = 0;
  private lift = 0;

  constructor(art: FuryArt, target: DemolitionTarget) {
    this.view.visible = false;
    this.left = new Shell(art, target, this.view, -1);
    this.right = new Shell(art, target, this.view, 1);
  }

  fit(layout: Layout, roof: number, room: Container) {
    const { safe, width } = layout;
    const span = width - safe.left - safe.right;
    const y = room.y - 67 * room.scale.y;
    const size = Math.min(span / 896, (y - roof) / 342);
    this.view.position.set(room.x, y);
    this.view.scale.set(size);
    this.range = (span * 0.318) / size;
    this.lift = ((y - roof) * 0.59) / size;
  }

  draw(ticks: number, watch: PrizeWatch) {
    this.view.visible = ticks < SCRAP_CATCH_TICK;
    this.left.pose(ticks, this.range, this.lift, watch);
    this.right.pose(ticks, this.range, this.lift, watch);
  }
}
