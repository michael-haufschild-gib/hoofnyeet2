import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { ASSQUAKE_DROP } from '../../rigs/pony-specials';
import { SPECIAL_TICKS } from '../../sim/combat/special';
import { STEP } from '../../sim/tuning';
import type { SpecialAttack } from '../../sim/types/special';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { Colossus } from './colossus';
import { stuntProp } from '../gear/acts';
import { FlyingThrone } from './throne';

const LAND = ASSQUAKE_DROP * SPECIAL_TICKS.quake;

class FaultBlock {
  private readonly basalt: Sprite;
  private readonly steam: Sprite;
  private readonly turf: Sprite;
  private readonly side: Side;
  private readonly row: number;

  constructor(layer: Container, art: FuryArt, row: number, side: Side) {
    this.side = side;
    this.row = row;
    this.steam = stuntProp(art, 'aftershock', layer, 9, 144, 'steam');
    this.steam.anchor.set(0.5, 0.93);
    this.basalt = stuntProp(art, 'aftershock', layer, 3, 144, 'basalt');
    this.basalt.anchor.set(0.52, 0.94);
    this.turf = stuntProp(art, 'aftershock', layer, 10, 70, 'turf');
  }

  /** The ridge erupts under each patch of turf from the epicentre out. @hot */
  pose(t: number, edge: number) {
    const { side, row } = this;
    const age = t - 0.054 * row;
    const live = age > 0 && age < 0.79;
    this.steam.visible = live;
    this.basalt.visible = live;
    this.turf.visible = live && age < 0.58;
    if (!live) return;
    const x = side * (87 + row * (edge - 87) * 0.5);
    const lift = ease.outCubic(age / 0.116);
    const sink = ease.smoothstep((age - 0.21) / 0.39);
    const h = row === 1 ? 1.29 : 0.86 + 0.1 * side;
    this.basalt.position.set(x, 11);
    this.basalt.scale.set(side * 0.93 * lift, h * lift * (1 - sink));
    this.basalt.rotation = side * (0.038 + 0.14 * row + 0.27 * sink);
    const fog = ease.outCubic(age / 0.57);
    this.steam.position.set(x + side * 34 * fog, 14 - 62 * fog);
    this.steam.scale.set(side * fog, (0.68 + h) * fog);
    this.steam.alpha = 0.74 * (1 - ease.smoothstep((age - 0.27) / 0.52));
    const p = age / 0.58;
    this.turf.position.set(x + side * 103 * p, -h * 830 * p * (1 - p));
    this.turf.rotation = side * (p * (row + 5) - 0.04);
    this.turf.alpha = 1 - ease.smoothstep((age - 0.41) / 0.17);
  }
}

/** The ground stops dealing damage before all the porcelain has come back down. */
export class Aftershock {
  private readonly view = new Container({ label: 'aftershock' });
  private readonly ridge: FaultBlock[] = [];
  private readonly loo: FlyingThrone;
  private readonly gold: Colossus;
  private start = -1;

  constructor(layer: Container, art: FuryArt) {
    this.view.visible = false;
    layer.addChild(this.view);
    for (let row = 2; row >= 0; row--) {
      this.ridge.push(
        new FaultBlock(this.view, art, row, -1),
        new FaultBlock(this.view, art, row, 1),
      );
    }
    this.gold = new Colossus(this.view, art);
    this.loo = new FlyingThrone(this.view, art);
  }

  /** A new attack, death or a departing level clears the previous flight immediately. @hot */
  seek(
    tick: number,
    span: number,
    move: SpecialAttack | undefined,
    live: boolean,
  ) {
    if (move) this.start = move.id === 'quake' ? move.startTick : -1;
    const t = (tick - this.start - LAND) * STEP;
    if (!live || t >= 1.09 || tick < this.start) this.start = -1;
    this.view.visible = this.start >= 0;
    if (!this.view.visible) return;
    const edge = Math.min(317, span - 57);
    this.gold.pose(t, LAND * STEP);
    this.loo.pose(t, Math.min(244, edge - 33));
    for (let i = 0; i < this.ridge.length; i++) this.ridge[i]?.pose(t, edge);
  }
}
