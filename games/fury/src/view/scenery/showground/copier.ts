import { Container, Graphics, Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { stuntProp } from '../../gear/acts';
import { costumePath } from '../../players/program';
import { midwayArc } from '../midway/mechanism';
import type { MidwayWreck } from '../midway/wreck';
import { ventImpulse } from '../vents/marks';
import { Outbox } from './paper';
import { SwivelChair } from './seat';
import type { RidgeFrame } from './ridge';

function leg(view: Container, art: FuryArt, side: Side) {
  const leg = stuntProp(art, 'wrecks', view, 9, 71, 'stuck trotter');
  leg.anchor.set(0.5, 0.1);
  leg.position.set(34 * side, 7);
  leg.scale.x *= -side;
  return leg;
}

/** The prize pig loses its pants and lands hard on the scanner. */
class PrizePig {
  readonly rump = new Container({ label: 'prize rump' });
  private readonly left;
  private readonly right;
  private readonly pants;
  private readonly face;

  constructor(layer: Container, art: FuryArt) {
    layer.addChild(this.rump);
    this.left = leg(this.rump, art, -1);
    this.right = leg(this.rump, art, 1);
    this.face = stuntProp(art, 'paddock', this.rump, 9, 75, 'prize pig');
    stuntProp(art, 'wrecks', this.rump, 8, 93, 'cheeks');
    const crease = new Graphics()
      .moveTo(0, 41)
      .bezierCurveTo(5, 30, -9, 17, 0, 5)
      .stroke({ color: 0x942638, width: 3.5, cap: 'round' })
      .moveTo(3, 35)
      .quadraticCurveTo(-2, 10, 4, 9)
      .stroke({ color: 0xffcbc6, width: 1.5 });
    this.rump.addChild(crease);
    this.pants = stuntProp(art, 'wrecks', layer, 11, 89, 'prize briefs');
  }

  /** @hot */
  pose(t: number, age: number, left: number, right: number, punch: number) {
    const swoop = ease.smoothstep(age / 0.336);
    const bounce = midwayArc(swoop, 1);
    const step = Math.sin(t * 9.1);
    const kick = Math.sin(t * 13.72);
    const turn = right - left;
    this.rump.position.set(
      -91 + 89 * swoop + 11 * turn,
      22 - 68 * swoop - 64 * bounce - 4 * step * (1 - swoop) + 12 * punch,
    );
    this.rump.rotation = 0.16 * step - 0.63 * bounce + 0.24 * turn;
    this.rump.scale.set(1 + 0.17 * punch, 1 - 0.24 * punch);
    this.face.position.set(-15 + 11 * swoop, -38 * (1 - swoop));
    this.face.rotation = -0.24 * step;
    this.left.rotation =
      0.56 * step + (1.64 + 0.39 * kick) * swoop + 0.81 * left;
    this.right.rotation =
      -0.56 * step - (1.48 + 0.29 * kick) * swoop - 0.82 * right;
    this.left.y = this.right.y = 20 - 11 * swoop;
    const strip = ease.linear((age - 0.15) / 0.48);
    this.pants.position.set(
      this.rump.x + (-108 - this.rump.x) * strip,
      this.rump.y + (57 - this.rump.y) * strip - 44 * midwayArc(strip, 1),
    );
    this.pants.rotation = this.rump.rotation * (1 - strip) - 6.42 * strip;
    this.pants.scale.set(0.67 - 0.19 * strip);
  }
}

/** A hinge really closes on the pig. Each kick pushes down the glass and turns the rollers. */
export class PaperJam {
  readonly actor = 'officeGoose';
  readonly chair;
  private readonly outbox;
  private readonly pig;
  private readonly lid;
  private readonly printer;
  private readonly tongue;
  private readonly catchTray;
  private readonly feet: Sprite[] = [];

  constructor(stage: RidgeFrame, art: FuryArt) {
    const view = stage.view;
    this.chair = new SwivelChair(stage, art);
    this.catchTray = stuntProp(art, 'jammed', view, 1, 92, 'out tray');
    this.catchTray.position.set(97, 63);
    this.printer = stuntProp(art, 'jammed', view, 4, 127, 'scanner');
    this.printer.position.set(0, 37);
    for (const sign of [-1, 1]) {
      const caster = stuntProp(art, 'jammed', view, 2, 33, 'feed roller');
      caster.position.set(sign * 37, 88);
      this.feet.push(caster);
    }
    this.pig = new PrizePig(view, art);
    this.lid = view.addChild(
      new Sprite(art.frame(costumePath('jammed'), 149, 175, 134, 47)),
    );
    this.lid.label = 'copier lid';
    this.lid.pivot.set(7, 45);
    this.lid.position.set(-52, -19);
    this.lid.scale.set(0.93);
    this.tongue = stuntProp(art, 'jammed', view, 7, 55, 'output tongue');
    this.tongue.anchor.set(0.09, 0.5);
    this.outbox = new Outbox(stage, art);
  }

  print(seconds: number, side: Side) {
    this.outbox.print(seconds, side);
  }

  track(seconds: number, body: Container) {
    this.chair.track(seconds, body);
  }

  /** The last sheet counts even when a returned stamp killed the boss on its opening shot. */
  finish(seconds: number, body: Container) {
    this.track(seconds, body);
    if (this.outbox.empty) this.outbox.print(seconds, 1);
    return this.chair.kept ? 0.22 : 1.22;
  }

  /** @hot */
  frame(t: number, w: MidwayWreck | null, seconds: number) {
    const age = w?.elapsed ?? -1;
    const down = ease.smoothstep((age - 0.29) / 0.1);
    const open = ventImpulse(age, 0, 0.2, 0.37);
    const crush = ventImpulse(age, 0.31, 0.382, 0.64);
    const left = w?.left.pulse ?? 0;
    const right = w?.right.pulse ?? 0;
    const punch = Math.max(crush, Math.min(1, left + right) * down);
    this.pig.pose(t, age, left, right, punch);
    const flutter = Math.sin(t * 3.35);
    this.printer.rotation = 0.027 * flutter + 0.04 * (right - left);
    this.printer.scale.y = (127 - 12 * punch) / 144;
    this.printer.y = 37 + 6 * punch;
    this.lid.rotation =
      -0.11 - 0.65 * down + 0.25 * punch - 0.86 * open + 0.033 * flutter;
    this.lid.y = -19 + 11 * punch;
    this.lid.scale.y = 0.93 - 0.32 * down;
    this.tongue.position.set(17, 37 + punch * 4);
    this.tongue.rotation = -0.26 - 0.51 * punch + 0.14 * flutter;
    this.tongue.scale.x = 0.31 + punch * 0.26;
    this.catchTray.rotation = 0.11 * punch;
    for (const foot of this.feet)
      foot.rotation =
        0.14 * flutter + 3 * ((w?.left.travel ?? 0) + (w?.right.travel ?? 0));
    this.chair.frame(seconds, this.pig.rump);
    this.outbox.frame(seconds, this.chair);
  }
}
