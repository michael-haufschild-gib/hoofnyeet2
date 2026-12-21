import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { pictureOf } from '../../gear/acts';
import { ventImpulse } from '../../scenery/vents/marks';
import {
  EndAct,
  endCel,
  type FinaleFrame,
  FinaleScatter,
  stageHinge,
} from './stage';

const FISSURE = [
  [0, 126],
  [30, 126],
  [46, 151],
  [62, 139],
  [80, 162],
  [102, 144],
  [124, 167],
  [136, 155],
  [154, 169],
  [165, 152],
  [173, 155],
  [187, 141],
  [212, 157],
  [226, 127],
  [245, 147],
  [260, 130],
  [288, 130],
] as const;

class Hatchling {
  private readonly egg;
  private readonly upper;
  private readonly lower;
  private readonly brain;

  constructor(art: FuryArt, layer: Container) {
    this.egg = layer.addChild(new Container({ label: 'speckled egg' }));
    const egg = art.stuntProp('LRXRR', 6);
    this.upper = this.egg.addChild(
      stageHinge(egg, 'egg lid', FISSURE, 'upper'),
    );
    this.brain = this.egg.addChild(pictureOf(art.common('carnage/brain'), 119));
    this.brain.label = 'new idea';
    this.lower = this.egg.addChild(
      stageHinge(egg, 'egg cup', FISSURE, 'lower'),
    );
  }

  /** The crack is painted into the egg. The two arcs start on opposite lips of that line. @hot */
  hatch(f: FinaleFrame) {
    const entry = ease.outCubic(f.age / 0.17);
    const crack = ease.outCubic((f.age - f.first + 0.34) / 0.26);
    const land = ventImpulse(f.age, f.first - 0.17, f.first, f.first + 0.22);
    const tip = ease.inQuad((f.age - f.first - 0.04) / 0.4);
    this.egg.position.set(
      -0.181 * f.w * tip,
      0.539 * f.h + 131 * (1 - entry) + 25 * land,
    );
    this.egg.scale.set(0.815);
    this.egg.rotation = 0.13 * Math.sin(f.age * 30) * (1 - crack) + 0.97 * tip;
    this.egg.alpha = entry;
    this.upper.position.set(-89 * crack, -147 * crack + 114 * tip);
    this.upper.rotation = -1.35 * crack - 0.4 * tip;
    this.upper.alpha = 1 - tip;
    this.lower.position.set(0, 12 * crack + 33 * tip);
    this.lower.rotation = 1.72 * tip;
    this.lower.alpha = 1 - tip;
    this.brain.position.set(0, 66 - 115 * crack - 52 * tip);
    this.brain.visible = crack > 0 && tip < 1;
    this.brain.rotation = -0.16 + 0.7 * land;
    this.brain.alpha = 1 - tip;
  }
}

/** From a tiny idea in a spotted egg to a beak that tries to eat the board. */
export class CosmicEgg extends EndAct {
  private readonly chick;
  private readonly upper;
  private readonly lower;
  private readonly crumbs;
  private readonly idea;

  constructor(art: FuryArt) {
    super();
    this.chick = new Hatchling(art, this.rear);
    this.lower = endCel(art, this.rear, 8, 239, 'lower beak');
    this.upper = endCel(art, this.front, 7, 248, 'upper beak');
    this.upper.anchor.set(0.502, 0.975);
    this.lower.anchor.set(0.502, 0.974);
    this.idea = this.front.addChild(pictureOf(art.common('carnage/brain'), 75));
    this.idea.label = 'escaped thought';
    this.crumbs = new FinaleScatter(art, this.front, [
      'spark',
      'bone',
      'tooth',
      'spark',
      'tooth',
      'spark',
    ]);
  }

  /** The face stays on the same hinge; the white shell pops out from underneath the first peck. @hot */
  pose(f: FinaleFrame) {
    const { age, w, h, first, second, last } = f;
    const left = ease.smoothstep(
      (age - first - 0.16) / (second - first - 0.26),
    );
    const right = ease.smoothstep(
      (age - second - 0.16) / (last - second - 0.26),
    );
    const tip = f.contact(0.35);
    const index = tip === first ? 0 : tip === second ? 1 : 2;
    const t = age - tip;
    const arrive = ease.outCubic((age - first + 0.244) / 0.205);
    const leave = ease.inQuad((age - last - 0.22) / 0.54);
    const neck = ventImpulse(t, -0.23, 0, 0.309);
    const open =
      1 -
      ease.smoothstep((t + 0.137) / 0.137) +
      ease.smoothstep((t - 0.12) / 0.115);
    const actor = f.aim(index);
    const path = w * (-0.212 * left + 0.424 * right);
    const mark = actor
      ? actor.x + Math.sign(actor.x) * Math.min(27, actor.tall * 0.29)
      : path;
    const peck = actor ? actor.y - 7 : f.floor - 73;
    const x = path + (mark - path) * neck;
    const y =
      h * 0.479 + (peck - h * 0.479) * neck - 291 * (1 - arrive + leave);
    this.chick.hatch(f);
    this.lower.visible = this.upper.visible = arrive > 0;
    this.upper.position.set(x, y);
    this.lower.position.set(x, y + 79 * open);
    this.upper.rotation = 0.105 * (left - 2 * right) * open;
    this.lower.rotation = this.upper.rotation + 0.032 * open;
    this.lower.alpha = this.upper.alpha = arrive * (1 - leave);
    this.crumbs.fly(f.held(index) ? t : -1, mark, peck, 166);
    const escape = ease.outCubic((age - last - 0.035) / 0.54);
    this.idea.visible = escape > 0 && f.held(2);
    const late = f.aim(2);
    this.idea.position.set(
      (late?.x ?? 0.211 * w) * (1 - escape) - 0.26 * w * escape,
      (late?.y ?? 0.604 * h) - h * 0.35 * Math.sin(Math.PI * escape),
    );
    this.idea.scale.set(
      (ease.outBack(escape * 3) * 75) / Math.max(1, this.idea.texture.height),
    );
    this.idea.rotation = 0.51 - 5 * escape;
  }
  /** Close on a real face, pick it up in the beak, then spit it away. @hot */
  override carry(
    guest: Sprite,
    f: FinaleFrame,
    x: number,
    y: number,
    u: number,
    _at: number,
    place: number,
  ) {
    const grasp = ease.outQuad(u / 0.14);
    const throwUp = ease.outQuad((u - 0.37) / 0.63);
    const squash = grasp - throwUp;
    const side = x < 0 ? -1 : 1;
    const biteX = this.upper.x + side * ((place % 3) - 1) * 24;
    const biteY = this.upper.y + (this.lower.y - this.upper.y) * 0.42;
    const arc = 4 * throwUp * (1 - throwUp);
    guest.position.set(
      x + (biteX - x) * grasp + (side * f.w * 0.51 - biteX) * throwUp,
      y + (biteY - y) * grasp - Math.min(0.33 * f.h, biteY * 0.73) * arc,
    );
    guest.scale.x *= 1 + 0.29 * squash;
    guest.scale.y *= 1 - 0.62 * squash;
    guest.rotation = side * (u * 0.3 + throwUp * 6.3);
  }
}
