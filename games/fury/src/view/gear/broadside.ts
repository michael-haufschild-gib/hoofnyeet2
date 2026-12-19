import type { Container, PointData } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Missile } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { PonyOutfit } from '../outfit/wardrobe';
import { wardrobe } from '../players/pages';
import { Player } from '../players/player';
import { laneDepth, laneRise } from '../players/runway';

/** Once the load leaves the barrel its origin no longer follows the wearer's turns. */
export function departure(outfit: PonyOutfit, view: Container, round: Missile) {
  const from = { x: round.side * 60, y: -59 };
  if (!round.bounced || round.kind === 'gas')
    outfit.muzzle(round.kind === 'gas' ? 'beans' : 'sheepish', view, from);
  return from;
}

/** Come out of a turning machine, then take the same lane as the incoming victim. */
export function trajectory(
  view: Container,
  from: PointData,
  m: Missile,
  span: number,
  lift: number,
) {
  const { d, side } = m;
  const travel = ease.linear((d - (m.kind === 'gas' ? 56 : 60)) / 142);
  const back = laneDepth(span, d);
  const x = side * (d - back);
  const y = -55 - laneRise(back) - lift;
  view.position.set(
    from.x + (x - from.x) * travel,
    from.y + (y - from.y) * travel - 138 * travel * (1 - travel),
  );
  return travel;
}

/** The round is a live passenger, including through the return pass on Rubber Bones. */
export class Ewe {
  readonly player: Player;
  private uid = 0;
  private side = 0;
  private from = { x: 0, y: 0 };

  constructor(art: FuryArt, layer: Container) {
    this.player = new Player('sheep', wardrobe(art, 'sheep'));
    layer.addChild(this.player.view);
  }

  launch(outfit: PonyOutfit, layer: Container, m: Missile, span: number) {
    if (this.uid !== m.uid || this.side !== m.side) {
      this.uid = m.uid;
      this.side = m.side;
      this.from = departure(outfit, layer, m);
    }
    const { player } = this;
    const { view, facing } = player;
    view.visible = true;
    const t = trajectory(view, this.from, m, span, 6 * Math.sin(m.d * 0.015));
    const grow = 0.22 + 0.5 * ease.outQuad(t);
    view.scale.set(facing === m.side ? grow : -grow, grow);
    view.rotation = m.side * (-0.71 + 0.9 * t + Math.sin(m.d * 0.032) * 0.18);
    view.alpha = ease.linear((m.end - m.d) / 68);
    player.flail(m.d / 245);
  }

  park() {
    this.player.view.visible = false;
    this.uid = 0;
  }
}
