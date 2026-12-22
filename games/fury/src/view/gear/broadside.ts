import type { Container, PointData } from 'pixi.js';
import { type CapsPort, ease } from '../../../../../packages/core/src/index';
import type { Missile } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { PonyOutfit } from '../outfit/wardrobe';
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

function bob(d: number) {
  return 6 * Math.sin(d * 0.015);
}

/** The round is a live passenger, including through the return pass on Rubber Bones. */
export class Ewe {
  readonly player: Player;
  private shot?: Missile;
  private turn = 0;
  private from = { x: 0, y: 0 };

  constructor(art: FuryArt, layer: Container) {
    this.player = new Player('sheep', art);
    layer.addChild(this.player.view);
  }

  // The outgoing missile advances to the collision even between draws.
  // Keep its final distance so a phone turn can reproject the same takeoff.
  private rebound(side: number, span: number) {
    const depth = laneDepth(span, this.turn);
    this.from.x = -side * Math.min(this.turn - depth, span + 60);
    this.from.y = -55 - laneRise(depth) - bob(this.turn);
  }

  launch(
    outfit: PonyOutfit,
    layer: Container,
    m: Missile,
    span: number,
    rubber: CapsPort['motion'] | null,
  ) {
    const old = this.shot;
    if (old?.uid !== m.uid || old.side !== m.side) {
      this.turn = m.bounced && old?.uid === m.uid ? old.d : 0;
      if (!this.turn) this.from = departure(outfit, layer, m);
    }
    this.shot = m;
    if (this.turn) this.rebound(m.side, span);
    const { view } = this.player;
    view.visible = true;
    const t = trajectory(view, this.from, m, span, bob(m.d));
    this.tumble(m, t, rubber === 'full');
    view.alpha = rubber && !m.bounced ? 1 : ease.linear((m.end - m.d) / 68);
  }

  private tumble(m: Missile, t: number, flip: boolean) {
    const { view, facing } = this.player;
    // The arc rejoins the lane at 202, before any machine prey at 205.
    const d = this.turn ? this.turn + m.d - 60 : m.d;
    const side = this.turn ? -m.side : m.side;
    const size = this.turn ? 0.72 : 0.22 + 0.5 * ease.outQuad(t);
    view.scale.set(facing === side ? size : -size, size);
    const pitch = this.turn ? 0.19 : -0.71 + 0.9 * t;
    view.rotation = side * (pitch + Math.sin(d * 0.032) * 0.18);
    if (this.turn) {
      view.y -= 292 * t * (1 - t);
      if (flip) view.rotation += m.side * Math.PI * t;
    }
    this.player.flail(d / 245);
  }

  park() {
    this.player.view.visible = false;
    this.shot = undefined;
    this.turn = 0;
  }
}
